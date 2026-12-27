// Deep Charge puzzle core: a 6x12 rising stack of ore crates. Pure logic, no drawing, so the test bot can run it in Node.
export const W = 6, H = 12;
export const SWAP_T = 0.075, HANG_T = 0.09, FALL_STEP = 0.032, FLASH_T = 0.5, POP_STEP = 0.075, POP_TAIL = 0.14, CRACK_T = 0.85;
const DRILL_SPEED = 9; // rows per second while the drill lever is held

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

let uid = 1;
const block = (t, s = 'idle') => ({ t, s, tm: 0, chain: false, id: uid++, dx: 0 });

export class Board {
  constructor(o = {}) {
    this.types = o.types || 5;
    this.speed = o.speed || 0.09;        // rows per second
    this.ramp = o.ramp || 0;             // added rows/s per minute
    this.maxSpeed = o.maxSpeed || 1.2;
    this.slabEvery = o.slabEvery || 0;   // seconds between cave-in slabs, 0 = none
    this.slabW = o.slabW || [3, 4];
    this.slabMax = o.slabMax || 2;
    this.brake = o.brake || 0;           // extra stop seconds per blast
    this.chargeMul = o.chargeMul || 1;
    this.grace = o.grace || 2.2;
    this.R = rng(o.seed || 1);
    this.cells = Array.from({ length: H }, () => Array(W).fill(null));
    this.slabs = new Map();
    this.slabTimer = this.slabEvery ? this.slabEvery * 0.8 : 0;
    this.rise = 0; this.stop = 1.5; this.danger = null; this.over = false; this.drilling = false;
    this.chain = 1; this.charge = o.charge || 0;
    this.stats = { ore: 0, maxChain: 1, combos: 0, slabs: 0, depth: 0, score: 0, time: 0, chains: 0, bigChains: {}, detonates: 0 };
    this.events = [];
    this.fill(o.height || 6);
    this.next = this.genRow();
  }

  rnd(n) { return Math.floor(this.R() * n); }
  at(r, c) { return r >= 0 && r < H && c >= 0 && c < W ? this.cells[r][c] : undefined; }

  fill(h) {
    for (let c = 0; c < W; c++) {
      const ch = Math.max(2, Math.min(H - 4, h - 1 + this.rnd(3)));
      for (let r = H - 1; r >= H - ch; r--) {
        let t, guard = 0;
        do { t = this.rnd(this.types); guard++; } while (guard < 30 && (
          (c >= 2 && this.cells[r][c - 1] && this.cells[r][c - 2] && this.cells[r][c - 1].t === t && this.cells[r][c - 2].t === t) ||
          (r <= H - 3 && this.cells[r + 1][c] && this.cells[r + 2][c] && this.cells[r + 1][c].t === t && this.cells[r + 2][c].t === t) ||
          (c >= 1 && this.cells[r][c - 1] && this.cells[r][c - 1].t === t && this.R() < 0.5)));
        this.cells[r][c] = block(t);
      }
    }
  }

  genRow() {
    const row = [];
    for (let c = 0; c < W; c++) {
      let t, guard = 0;
      do { t = this.rnd(this.types); guard++; } while (guard < 30 && (
        (c >= 2 && row[c - 1] === t && row[c - 2] === t) ||
        (this.cells[H - 1][c] && this.cells[H - 2][c] && this.cells[H - 1][c].t === t && this.cells[H - 2][c].t === t)));
      row.push(t);
    }
    return row;
  }

  emit(type, d = {}) { this.events.push({ type, ...d }); }

  // ---- player actions
  canHold(cell) { return !cell || (cell.t >= 0 && (cell.s === 'idle' || cell.s === 'land')); }
  swap(r, c) {
    if (this.over || r < 0 || r >= H || c < 0 || c >= W - 1) return false;
    const a = this.cells[r][c], b = this.cells[r][c + 1];
    if (!a && !b) return false;
    if (!this.canHold(a) || !this.canHold(b)) return false;
    // no swapping into a space a crate is dropping into
    for (const [cc, other] of [[c, a], [c + 1, b]]) {
      if (!other) { const up = this.at(r - 1, cc); if (up && (up.s === 'hang' || up.s === 'fall')) return false; }
    }
    this.cells[r][c] = b; this.cells[r][c + 1] = a;
    if (a) { a.s = 'swap'; a.tm = SWAP_T; a.dx = -1; a.chain = false; }
    if (b) { b.s = 'swap'; b.tm = SWAP_T; b.dx = 1; b.chain = false; }
    this.emit('swap', { r, c });
    return true;
  }

  detonate() {
    if (this.over || this.charge < 100) return false;
    let r0 = -1;
    for (let r = 0; r < H && r0 < 0; r++) for (let c = 0; c < W; c++) { const x = this.cells[r][c]; if (x && x.s !== 'clear') { r0 = r; break; } }
    if (r0 < 0) return false;
    const hit = [];
    for (let r = r0; r < Math.min(H, r0 + 2); r++) for (let c = 0; c < W; c++) {
      const x = this.cells[r][c];
      if (!x || x.s === 'clear') continue;
      if (x.g) { const sl = this.slabs.get(x.g); if (sl) this.slabs.delete(x.g); }
      x.s = 'clear'; x.g = 0; if (x.t < 0) x.t = this.rnd(this.types);
      hit.push([r, c, x]);
    }
    // any slab partly hit is gone completely
    for (const [id, sl] of [...this.slabs]) {
      if (sl.r >= r0 && sl.r < r0 + 2) this.slabs.delete(id);
    }
    hit.forEach(([r, c, x], i) => { x.tm = FLASH_T * 0.6 + hit.length * 0.03 + POP_TAIL; x.pop = x.tm - (FLASH_T * 0.6 + i * 0.03); x.popped = false; x.boom = true; });
    this.charge = 0; this.stop = Math.max(this.stop, 1.2); this.drilling = false;
    this.stats.detonates++; this.stats.score += hit.length * 5;
    this.emit('detonate', { r0, n: hit.length });
    return true;
  }

  // ---- simulation
  update(dt) {
    if (this.over) return;
    this.stats.time += dt;
    if (this.ramp) this.speed = Math.min(this.maxSpeed, this.speed + this.ramp * dt / 60);
    // timers
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const x = this.cells[r][c]; if (!x) continue;
      if (x.s === 'swap') { x.tm -= dt; if (x.tm <= 0) { x.s = 'idle'; x.dx = 0; x.tm = 0; } }
      else if (x.s === 'clear') {
        x.tm -= dt;
        if (!x.popped && x.tm <= x.pop) { x.popped = true; this.emit('pop', { r, c, t: x.t, k: x.k || 0, chain: x.ch || 1, boom: !!x.boom }); }
        if (x.tm <= 0) { this.cells[r][c] = null; this.flagAbove(r, c); }
      }
    }
    for (const sl of this.slabs.values()) {
      if (sl.s === 'crack') {
        sl.tm -= dt;
        if (sl.tm <= 0) {
          this.slabs.delete(sl.id);
          for (let i = 0; i < sl.w; i++) { const b = block(this.rnd(this.types), 'land'); b.chain = true; b.fresh = 0.35; this.cells[sl.r][sl.c + i] = b; }
          this.emit('slabOpen', { r: sl.r, c: sl.c, w: sl.w });
        }
      }
    }
    this.gravity(dt);
    this.matches();
    // settle landed crates
    let busy = false, flagged = false;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const x = this.cells[r][c]; if (!x) continue;
      if (x.fresh) x.fresh = Math.max(0, x.fresh - dt);
      if (x.s === 'land') { x.s = 'idle'; x.chain = false; }
      if (x.s === 'idle' && x.chain) x.chain = false;
      if (x.s === 'clear' || x.s === 'hang' || x.s === 'fall') busy = true;
      if (x.chain) flagged = true;
    }
    for (const sl of this.slabs.values()) if (sl.s !== 'idle') busy = true;
    if (this.chain > 1 && !busy && !flagged) { this.emit('chainEnd', { chain: this.chain }); this.chain = 1; }
    this.rising(dt, busy);
    this.spawnSlabs(dt);
  }

  flagAbove(r, c) {
    for (let rr = r - 1; rr >= 0; rr--) {
      const x = this.cells[rr][c];
      if (!x || x.t < 0 || x.s === 'clear') break;
      if (x.s === 'idle' || x.s === 'land') x.chain = true;
    }
  }

  gravity(dt) {
    // slabs fall as one piece
    const sl = [...this.slabs.values()].sort((a, b) => b.r - a.r);
    for (const s of sl) {
      if (s.s === 'crack') continue;
      const free = () => s.r + 1 < H && [...Array(s.w).keys()].every(i => !this.cells[s.r + 1][s.c + i]);
      if (s.s === 'idle' && free()) { s.s = 'fall'; s.tm = 0; }
      if (s.s === 'fall') {
        s.tm += dt;
        while (s.tm >= FALL_STEP) {
          s.tm -= FALL_STEP;
          if (free()) { for (let i = 0; i < s.w; i++) { this.cells[s.r + 1][s.c + i] = this.cells[s.r][s.c + i]; this.cells[s.r][s.c + i] = null; } s.r++; }
          else { s.s = 'idle'; s.tm = 0; this.emit('slabLand', { r: s.r, c: s.c, w: s.w }); break; }
        }
      }
    }
    for (let r = H - 2; r >= 0; r--) for (let c = 0; c < W; c++) {
      const x = this.cells[r][c]; if (!x || x.t < 0) continue;
      const below = this.cells[r + 1][c];
      if ((x.s === 'idle' || x.s === 'land') && !below) { x.s = 'hang'; x.tm = HANG_T; }
      if (x.s === 'hang') { x.tm -= dt; if (x.tm <= 0) { x.s = 'fall'; x.tm = 0; } }
    }
    // falling crates drop one cell per step, bottom first so stacks fall together
    let acc = null;
    for (let r = H - 1; r >= 0; r--) for (let c = 0; c < W; c++) {
      const x = this.cells[r][c];
      if (x && x.s === 'fall') { x.tm += dt; acc = true; }
    }
    if (!acc) return;
    for (let step = 0; step < 4; step++) {
      let moved = false;
      for (let r = H - 1; r >= 0; r--) for (let c = 0; c < W; c++) {
        const x = this.cells[r][c];
        if (!x || x.s !== 'fall' || x.tm < FALL_STEP || x.stepped === step + 1) continue;
        x.tm -= FALL_STEP; x.stepped = step + 1;
        if (r + 1 < H && !this.cells[r + 1][c]) { this.cells[r + 1][c] = x; this.cells[r][c] = null; moved = true; }
        else { x.s = 'land'; x.tm = 0; this.emit('land', { r, c }); }
      }
      if (!moved) break;
    }
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const x = this.cells[r][c]; if (x) x.stepped = 0; }
  }

  matchable(x) { return x && x.t >= 0 && (x.s === 'idle' || x.s === 'land'); }

  matches() {
    const hit = new Set();
    for (let r = 0; r < H; r++) {
      let c = 0;
      while (c < W) {
        const x = this.cells[r][c]; let e = c + 1;
        if (this.matchable(x)) { while (e < W && this.matchable(this.cells[r][e]) && this.cells[r][e].t === x.t) e++; if (e - c >= 3) for (let i = c; i < e; i++) hit.add(r * W + i); }
        c = e;
      }
    }
    for (let c = 0; c < W; c++) {
      let r = 0;
      while (r < H) {
        const x = this.cells[r][c]; let e = r + 1;
        if (this.matchable(x)) { while (e < H && this.matchable(this.cells[e][c]) && this.cells[e][c].t === x.t) e++; if (e - r >= 3) for (let i = r; i < e; i++) hit.add(i * W + c); }
        r = e;
      }
    }
    if (!hit.size) return;
    const list = [...hit].sort((a, b) => a - b).map(k => [Math.floor(k / W), k % W]);
    const n = list.length;
    const isChain = list.some(([r, c]) => this.cells[r][c].chain);
    if (isChain) this.chain++;
    const chain = this.chain;
    const total = FLASH_T + n * POP_STEP + POP_TAIL;
    list.forEach(([r, c], i) => {
      const x = this.cells[r][c];
      x.s = 'clear'; x.tm = total; x.pop = total - (FLASH_T + i * POP_STEP); x.popped = false; x.k = i; x.ch = chain; x.chain = false;
    });
    // score, stop time, charge
    const st = this.stats;
    let pts = n * 10;
    if (n >= 4) { pts += [0, 0, 0, 0, 20, 30, 50, 60, 70, 80, 100, 140, 170, 210, 250][Math.min(n, 14)] || 300; st.combos++; }
    if (chain >= 2) { pts += [0, 0, 50, 80, 150, 300, 400, 500, 700, 900, 1100, 1300][Math.min(chain, 11)]; }
    st.score += pts; st.ore += n;
    if (isChain) { st.chains++; st.bigChains[chain] = (st.bigChains[chain] || 0) + 1; }
    st.maxChain = Math.max(st.maxChain, chain);
    let stop = 0;
    if (n >= 4) stop += 0.9 + 0.2 * (n - 4);
    if (chain >= 2) stop += 1.1 * (chain - 1);
    if (stop) this.stop = Math.max(this.stop, stop + this.brake);
    this.charge = Math.min(100, this.charge + (n * 1.6 + (n >= 4 ? 7 + (n - 4) * 4 : 0) + (chain >= 2 ? 14 * (chain - 1) : 0)) * this.chargeMul);
    // slabs touching the blast crack, and slabs touching those crack too
    const crack = new Set();
    const touch = (r, c) => { const x = this.at(r, c); if (x && x.g && this.slabs.has(x.g)) crack.add(x.g); };
    for (const [r, c] of list) { touch(r - 1, c); touch(r + 1, c); touch(r, c - 1); touch(r, c + 1); }
    const q = [...crack];
    while (q.length) {
      const s = this.slabs.get(q.pop());
      for (let i = -1; i <= s.w; i++) for (const dr of [-1, 0, 1]) {
        const x = this.at(s.r + dr, s.c + i);
        if (x && x.g && !crack.has(x.g) && this.slabs.has(x.g)) { crack.add(x.g); q.push(x.g); }
      }
    }
    for (const id of crack) { const s = this.slabs.get(id); if (s.s !== 'crack') { s.s = 'crack'; s.tm = CRACK_T + total * 0.6; st.slabs++; } }
    const [cr, cc] = list[Math.floor(n / 2)];
    this.emit('match', { cells: list.map(([r, c]) => [r, c, this.cells[r][c].t]), n, chain, isChain, pts, r: cr, c: cc, slabs: crack.size });
  }

  topped() { for (let c = 0; c < W; c++) if (this.cells[0][c]) return true; return false; }
  height() { for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (this.cells[r][c]) return H - r; return 0; }

  rising(dt, busy) {
    const top = this.topped();
    if (top && !busy) {
      if (this.stop > 0) this.stop -= dt;
      else {
        if (this.danger === null) { this.danger = this.grace; this.emit('danger'); }
        this.danger -= dt;
        if (this.danger <= 0) { this.over = true; this.emit('over'); }
      }
      return;
    }
    if (!top) this.danger = null;
    if (busy || top) return;
    if (this.drilling) { this.stop = 0; this.rise += DRILL_SPEED * dt; }
    else if (this.stop > 0) { this.stop -= dt; return; }
    else this.rise += this.speed * dt;
    while (this.rise >= 1) {
      if (this.topped()) { this.rise = Math.min(this.rise, 0.999); break; }
      this.rise -= 1; this.shift();
    }
  }

  shift() {
    for (let r = 0; r < H - 1; r++) this.cells[r] = this.cells[r + 1];
    this.cells[H - 1] = this.next.map(t => block(t));
    for (const s of this.slabs.values()) s.r--;
    this.next = this.genRow();
    this.stats.depth++;
    if (this.drilling) this.stats.score += 2;
    this.emit('shift', { drill: this.drilling });
  }

  spawnSlabs(dt) {
    if (!this.slabEvery || this.over) return;
    this.slabTimer -= dt;
    if (this.slabTimer > 0) return;
    if (this.slabs.size >= this.slabMax || this.height() > 8) { this.slabTimer = 1; return; }
    const w = this.slabW[0] + this.rnd(this.slabW[1] - this.slabW[0] + 1);
    const c = this.rnd(W - w + 1);
    for (let i = 0; i < w; i++) if (this.cells[0][c + i] || this.cells[1][c + i]) { this.slabTimer = 1; return; }
    const id = uid++;
    const s = { id, r: 0, c, w, s: 'idle', tm: 0 };
    for (let i = 0; i < w; i++) this.cells[0][c + i] = { t: -1, g: id, s: 'idle', id: uid++, tm: 0, dx: 0 };
    this.slabs.set(id, s);
    this.slabTimer = this.slabEvery * (0.75 + this.R() * 0.5);
    this.emit('slabDrop', { c, w });
  }
}
