// One showdown: spawns, hit tests, scoring and the 10 rule types (bosses live in bosses.js).
import { W, H, BANDANAS, SCORE, comboMult, WEAPONS, PALETTE as P } from './data.js';
import { SCENES, drawOutlaw, drawFolk, drawVulture, drawBottle, drawCan, drawDynamite, drawTrain, drawHat, ink, INK } from './art.js';
import { sfx, musicTempo } from './audio.js';
import { makeBoss } from './bosses.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const COLORS = Object.keys(BANDANAS);

// ------------------------------------------------------------------ particles
export class FX {
  constructor() { this.p = []; this.texts = []; }
  add(o) { this.p.push(o); if (this.p.length > 500) this.p.shift(); }
  dust(x, y, s = 1, n = 22, color = '#C9A878') {
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(20, 120) * s;
      this.add({ t: 'dot', x: x + rand(-12, 12) * s, y: y + rand(-30, 10) * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 160, r: rand(1.5, 4.5) * s, life: rand(0.5, 1.1), max: 1, c: pick([color, '#8C6A44', '#E0C89A']) }); }
    for (let i = 0; i < 5; i++) this.add({ t: 'puff', x: x + rand(-14, 14) * s, y: y + rand(-30, 0) * s, vx: rand(-15, 15), vy: rand(-30, -10), r: rand(8, 16) * s, gr: 22, life: rand(0.6, 1), max: 1, c: '200,170,120' });
  }
  smoke(x, y, s = 1) { for (let i = 0; i < 4; i++) this.add({ t: 'puff', x: x + rand(-4, 4), y: y + rand(-4, 4), vx: rand(-12, 12), vy: rand(-40, -15), r: rand(5, 10) * s, gr: 26, life: rand(0.5, 0.9), max: 1, c: '230,225,215' }); }
  sparks(x, y, n = 10, c = '#FFD27A') { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(80, 260); this.add({ t: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 400, life: rand(0.2, 0.45), max: 0.45, c }); } }
  glass(x, y) { for (let i = 0; i < 16; i++) { const a = rand(0, TAU), v = rand(60, 220); this.add({ t: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, g: 600, rot: rand(0, 6), vr: rand(-12, 12), r: rand(2, 5), life: rand(0.5, 0.9), max: 0.9, c: pick(['#7ABF6A', '#BFE8B0', '#A87A3E', '#FFFFFF']) }); } }
  boom(x, y, s = 1) {
    this.add({ t: 'flash', x, y, r: 70 * s, life: 0.18, max: 0.18 });
    for (let i = 0; i < 26; i++) { const a = rand(0, TAU), v = rand(60, 260) * s; this.add({ t: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 120, r: rand(2, 5) * s, life: rand(0.4, 0.9), max: 0.9, c: pick(['#FFE08A', '#F2A03A', '#E8743B', '#3A2A1A']) }); }
    for (let i = 0; i < 10; i++) this.add({ t: 'puff', x: x + rand(-20, 20) * s, y: y + rand(-20, 20) * s, vx: rand(-30, 30), vy: rand(-50, -10), r: rand(14, 26) * s, gr: 30, life: rand(0.7, 1.3), max: 1.3, c: '90,70,60' });
  }
  hat(x, y, s, color) { this.add({ t: 'hat', x, y, vx: rand(-90, 90), vy: rand(-320, -220), g: 700, rot: 0, vr: rand(-14, 14), s, c: color, life: 1.6, max: 1.6 }); }
  muzzle(x, y) { this.add({ t: 'flash', x, y, r: 26, life: 0.07, max: 0.07 }); }
  // a spiky white impact star where a bullet lands on a target
  impact(x, y, s = 1, c = '#FFF6DA') { this.add({ t: 'impact', x, y, r: 16 * s, rot: rand(0, TAU), c, life: 0.14, max: 0.14 }); }
  // a short knockdown: the target jolts back, tips over and drops out of sight instead of vanishing
  ko(o) { this.add({ t: 'ko', life: 0.42, max: 0.42, dir: o.dir || (Math.random() < 0.5 ? -1 : 1), ...o }); }
  hole(x, y) { this.add({ t: 'hole', x, y, life: 1.2, max: 1.2 }); }
  trail(x0, y0, x1, y1, kind) { this.add({ t: 'trail', x0, y0, x1, y1, kind, life: 0.16, max: 0.16 }); if (kind === 'ghost') for (let i = 0; i < 6; i++) { const f = i / 6; this.add({ t: 'puff', x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, vx: 0, vy: -10, r: 6, gr: 18, life: 0.6, max: 0.6, c: '95,242,208' }); } }
  text(x, y, str, c = P.gold, size) { size = size || (/HAT|CLEAN|THROW/.test(str) ? 22 : /^-|TOWNSFOLK|NOT WANTED/.test(str) ? 21 : 19); this.texts.push({ x, y, str, c, size, life: 0.9, max: 0.9 }); }
  update(dt) {
    for (const q of this.p) { q.life -= dt; if (q.vx !== undefined) { q.x += q.vx * dt; q.y += q.vy * dt; } if (q.g) q.vy += q.g * dt; if (q.gr) q.r += q.gr * dt; if (q.vr) q.rot += q.vr * dt; if (q.t === 'puff') { q.vx *= 0.96; q.vy *= 0.96; } }
    this.p = this.p.filter(q => q.life > 0);
    for (const t of this.texts) { t.life -= dt; t.y -= 34 * dt; }
    this.texts = this.texts.filter(t => t.life > 0);
  }
  draw(g) {
    for (const q of this.p) {
      const a = Math.max(0, q.life / q.max);
      switch (q.t) {
        case 'dot': g.fillStyle = q.c; g.globalAlpha = a; g.fillRect(q.x - q.r / 2, q.y - q.r / 2, q.r, q.r); break;
        case 'puff': g.globalAlpha = a * 0.55; g.fillStyle = `rgba(${q.c},1)`; g.beginPath(); g.arc(q.x, q.y, Math.max(0.1, q.r), 0, TAU); g.fill(); break;
        case 'spark': g.globalAlpha = a; g.strokeStyle = q.c; g.lineWidth = 2; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); g.stroke(); break;
        case 'shard': g.globalAlpha = a; g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.fillStyle = q.c; g.fillRect(-q.r, -q.r / 2, q.r * 2, q.r); g.restore(); break;
        case 'flash': { g.globalAlpha = a; const gr = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r); gr.addColorStop(0, 'rgba(255,248,210,1)'); gr.addColorStop(0.4, 'rgba(255,200,90,0.8)'); gr.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = gr; g.beginPath(); g.arc(q.x, q.y, q.r, 0, TAU); g.fill(); break; }
        case 'hat': g.globalAlpha = Math.min(1, a * 2); drawHat(g, q.x, q.y, q.s, q.c, q.rot); break;
        case 'impact': { g.globalAlpha = a; g.save(); g.translate(q.x, q.y); g.rotate(q.rot); const rr = q.r * (1.25 - a * 0.5);
          g.beginPath(); for (let i = 0; i < 16; i++) { const an = i / 16 * TAU, rad = i % 2 ? rr * 0.38 : rr; g.lineTo(Math.cos(an) * rad, Math.sin(an) * rad); } g.closePath();
          g.fillStyle = q.c; g.fill(); g.lineWidth = 2; g.strokeStyle = INK; g.stroke(); g.restore(); break; }
        case 'ko': {
          const p = 1 - a, e = p * p * (3 - 2 * p), s = q.s;
          g.save();
          if (q.clip) { g.beginPath(); g.rect(q.clip[0], q.clip[1], q.clip[2], q.clip[3]); g.clip(); }
          g.globalAlpha = Math.min(1, a * 2.2);
          const jolt = p < 0.15 ? Math.sin(p / 0.15 * Math.PI) * 5 * s : 0;
          if (q.legs) { g.translate(q.x + q.dir * jolt, q.y + 36 * s); g.rotate(q.dir * e * 1.35); g.translate(0, -36 * s); } // standing: topple over the feet
          else { g.translate(q.x + q.dir * jolt, q.y + e * 70 * s); g.rotate(q.dir * e * 0.95); } // behind cover: tip back and drop
          if (q.legs) drawLegs(g, 0, 0, s, 0, q.legs);
          if (q.folk) drawFolk(g, 0, 0, s, { t: 0, miner: q.miner, lady: q.lady });
          else drawOutlaw(g, 0, 0, s, { band: q.band, hat: false, t: 0, seed: q.seed, aim: 0, eyeGlow: 0 });
          // first frames: a white hit flash over the body
          if (p < 0.22) { g.globalAlpha = (1 - p / 0.22) * 0.75; g.globalCompositeOperation = 'lighter'; g.fillStyle = '#FFE9C0';
            g.beginPath(); g.ellipse(0, -34 * s, 24 * s, 40 * s, 0, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; }
          g.restore(); break; }
        case 'hole': g.globalAlpha = a; g.fillStyle = INK; g.beginPath(); g.arc(q.x, q.y, 2.6, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,230,180,0.6)'; g.lineWidth = 1; g.beginPath(); g.arc(q.x, q.y, 4.5, 0, TAU); g.stroke(); break;
        case 'trail': {
          g.globalAlpha = a; const k = q.kind;
          g.strokeStyle = k === 'gold' ? '#FFD76A' : k === 'sparks' ? '#FF9A3A' : k === 'ghost' ? '#5FF2D0' : 'rgba(255,240,200,0.8)';
          g.lineWidth = k === 'none' ? 1.5 : 3; g.beginPath(); g.moveTo(q.x0, q.y0); g.lineTo(q.x1, q.y1); g.stroke();
          if (k === 'gold') { g.fillStyle = '#FFE9A0'; for (let i = 0; i < 8; i++) { const f = Math.random(); g.fillRect(q.x0 + (q.x1 - q.x0) * f + rand(-3, 3), q.y0 + (q.y1 - q.y0) * f + rand(-3, 3), 2, 2); } }
          if (k === 'sparks') { g.fillStyle = '#FFD27A'; for (let i = 0; i < 6; i++) { const f = Math.random(); g.fillRect(q.x0 + (q.x1 - q.x0) * f + rand(-5, 5), q.y0 + (q.y1 - q.y0) * f + rand(-5, 5), 2.5, 2.5); } }
          break; }
      }
    }
    g.globalAlpha = 1;
    for (const t of this.texts) {
      const a = Math.min(1, t.life / t.max * 2), age = t.max - t.life;
      const sc = age < 0.08 ? 0.5 + age / 0.08 * 0.9 : 1 + 0.4 * Math.max(0, 1 - (age - 0.08) / 0.14); // pop to 140%, settle to 100%
      g.save(); g.globalAlpha = a; g.translate(t.x, t.y); g.scale(sc, sc);
      g.font = `${t.size}px "Bebas Neue", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = INK; g.strokeText(t.str, 0, 0); g.fillStyle = t.c; g.fillText(t.str, 0, 0); g.restore();
    }
    g.globalAlpha = 1;
  }
}

// ------------------------------------------------------------------ legs for runners and duelists
function drawLegs(g, x, y, s, phase, color = '#3A2A20') {
  g.save(); g.translate(x, y); g.scale(s, s);
  [-1, 1].forEach(d => { const sw = Math.sin(phase + (d > 0 ? Math.PI : 0)) * 0.5;
    g.save(); g.translate(d * 7, 4); g.rotate(sw);
    g.beginPath(); g.moveTo(-5, 0); g.lineTo(5, 0); g.lineTo(4, 30); g.lineTo(-4, 30); g.closePath(); ink(g, color, 2);
    g.beginPath(); g.moveTo(-5, 28); g.lineTo(8, 28); g.lineTo(9, 36); g.lineTo(-5, 36); g.closePath(); ink(g, '#2A1A10', 2);
    g.restore(); });
  g.restore();
}

// ------------------------------------------------------------------ the showdown
export class Showdown {
  constructor(o) {
    Object.assign(this, o); // bi, sd, mode, weapon, upg, outlaw, hats, G (game services), onEnd
    this.scene = SCENES[this.sceneId];
    const wpn = WEAPONS[this.weapon] || WEAPONS.revolver;
    this.wpn = wpn;
    this.maxAmmo = this.weapon === 'revolver' && this.upg.dual ? 12 : wpn.shots;
    this.ammo = this.maxAmmo;
    this.reloadTime = this.weapon === 'revolver' ? [0.4, 0.3, 0.2][this.upg.hands] : wpn.reload * [1, 0.85, 0.7][this.upg.hands];
    this.reloading = 0;
    this.steadyDur = [2, 3, 4][this.upg.steady];
    this.steadyUsed = false; this.steady = 0;
    this.diff = this.outlaw ? 1.3 : 1;
    const sd = this.sd;
    this.timeLimit = sd.type === 'boss' ? sd.time : (this.mode === 'standoff' ? Infinity : 30);
    this.time = this.timeLimit; this.elapsed = 0;
    this.goal = sd.goal ? Math.ceil(sd.goal * (this.outlaw && ['clean', 'wanted', 'lantern', 'trick', 'dynamite'].includes(sd.type) ? 1.2 : 1)) : 0;
    this.progress = 0; this.score = 0; this.shots = 0; this.hits = 0; this.combo = 0; this.bestCombo = 0; this.townsHit = 0;
    this.entities = []; this.spawnT = 0.6; this.state = 'play'; this.endT = 0; this.result = null;
    this.hitStop = 0; this.slowmo = 0; this.msg = null; this.dark = !!(sd.type === 'lantern' || sd.dark);
    this.slots = this.scene.slots.map(s => ({ ...s, busy: false }));
    this.wantedColor = sd.color === 'mixed' ? pick(COLORS) : sd.color;
    this.wantedT = 7;
    this.landed = 0; this.lost = 0; this.saved = 0; this.spawned = 0;
    this.trains = []; this.trainQueue = [];
    if (sd.train) for (let i = 0; i < sd.train; i++) this.trainQueue.push(4 + i * (24 / sd.train) + rand(0, 3));
    this.lantern = { x: 180, y: 300, a: 0 };
    this.setup();
  }

  setup() {
    const sd = this.sd;
    if (sd.type === 'bottles') {
      const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].sort(() => Math.random() - 0.5);
      this.nextBottle = 1;
      nums.forEach((n, i) => { const row = i < 5 ? 0 : 1, col = i % 5;
        this.entities.push({ k: 'bottle', n, row, x: 44 + col * 68 + (row ? 34 : 0), y: row ? 430 : 300, hue: n, wob: 0, s: row ? 1.08 : 0.94 }); });
    }
    if (sd.type === 'trick') { this.canQueue = []; for (let i = 0; i < sd.cans; i++) this.canQueue.push(0.3 + i * 0.9); }
    if (sd.type === 'quickdraw') { this.duel = { n: 0, wins: 0, losses: 0, phase: 'gap', t: 1.0, who: [] }; }
    if (sd.type === 'lastsix') { this.ammo = 6; this.maxAmmo = 6; this.noReload = true; this.sixLeft = 6; }
    if (sd.type === 'escort') { this.folkQueue = sd.folk; this.spawnT = 0.8; }
    if (sd.type === 'boss') { this.boss = makeBoss(sd.boss, this); this.G.bell(); }
  }

  // ---------------- helpers
  freeSlot(filter) {
    const free = this.slots.filter(s => !s.busy && (!filter || filter(s)));
    if (!free.length) return null;
    // on short screens the top bar can hide the highest slots; skip those while any other slot is free
    const top = this.G.fieldTop ? this.G.fieldTop() + 8 : -Infinity;
    const seen = free.filter(s => s.y - 32 * s.s > top);
    return pick(seen.length ? seen : free);
  }
  hitR(s) { return Math.max(20, 27 * s) + this.upg.sights * 4 + this.wpn.radius; }
  say(text, color = P.parchment, dur = 0.9) { this.msg = { text, color, t: dur, max: dur }; }
  popText(x, y, str, c) { this.G.fx.text(x, y, str, c); }

  spawnPopper(opts = {}) {
    const sd = this.sd;
    const slot = opts.slot || this.freeSlot(opts.filter);
    if (!slot) return null;
    slot.busy = true;
    let kind = 'outlaw';
    if (!opts.forceOutlaw && sd.folk && sd.type !== 'escort' && Math.random() < sd.folk) kind = 'folk';
    let band = pick(COLORS);
    if (sd.type === 'wanted') band = Math.random() < 0.55 ? this.wantedColor : pick(COLORS.filter(c => c !== this.wantedColor));
    else if (band === 'blue' && Math.random() < 0.5) band = 'red';
    const stay = (opts.stay || sd.stay || 2) / this.diff;
    const e = { k: kind, slot, x: slot.x + rand(-3, 3), y: slot.y, s: slot.s, band, hat: true, up: 0, phase: 'rise', t: 0, stay,
      peek: !opts.noPeek && sd.peek && Math.random() < sd.peek, peeks: 0, seed: rand(0, 10), born: this.elapsed, miner: this.sceneId === 'mine', lady: Math.random() < 0.4,
      aimAt: opts.aimAt || null, thrower: opts.thrower || false };
    if (e.peek) e.stay = 0.55 / this.diff;
    this.entities.push(e);
    return e;
  }

  spawnRunner(dirLeft = Math.random() < 0.5, opts = {}) {
    const lane = (this.scene.lane || 440) + (opts.laneOff || 0);
    const sp = (opts.speed || rand(85, 125)) * this.diff;
    const e = { k: opts.folk ? 'runfolk' : 'runner', x: dirLeft ? 390 : -30, y: lane, s: opts.s || 0.95, vx: dirLeft ? -sp : sp, band: opts.band || pick(COLORS), hat: true, phase: 'run', t: 0, seed: rand(0, 10), born: this.elapsed, chase: opts.chase || null, lady: Math.random() < 0.5, miner: this.sceneId === 'mine' };
    this.entities.push(e); return e;
  }

  spawnVulture() {
    const left = Math.random() < 0.5;
    const yr = this.scene.sky || [100, 280];
    const e = { k: 'vulture', x: left ? -40 : 400, y: rand(yr[0], yr[1]), vx: (left ? 1 : -1) * rand(120, 170) * this.diff, s: rand(0.8, 1.0), flap: 0, born: this.elapsed, baseY: 0, t: 0 };
    e.baseY = e.y; this.entities.push(e); this.G.sfx.crow(); return e;
  }

  spawnDynamite(from) {
    const sx = from ? from.x : rand(40, 320), sy = from ? from.y - 40 * from.s : rand(80, 160);
    const e = { k: 'dyn', sx, sy, ex: rand(60, 300), ey: rand(560, 620), t: 0, dur: rand(1.6, 2.1) / this.diff, rot: rand(0, 6), vr: rand(-8, 8), x: sx, y: sy, s: 0.6, born: this.elapsed };
    this.entities.push(e); return e;
  }

  // ---------------- update
  update(dt, realDt) {
    if (this.msg) { this.msg.t -= realDt; if (this.msg.t <= 0) this.msg = null; }
    if (this.reloading > 0) { this.reloading -= realDt; if (this.reloading <= 0) { this.reloading = 0; this.ammo = this.maxAmmo; } }
    if (this.steady > 0) { this.steady -= realDt; this.hbT = (this.hbT || 0) - realDt; if (this.hbT <= 0) { this.G.sfx.heartbeat(); this.hbT = 0.75; } if (this.steady <= 0) this.G.setSlow(false); }
    if (this.state === 'end') { this.endT -= realDt; this.updateEntities(dt, true); if (this.endT <= 0 && !this.ended) { this.ended = true; this.onEnd(this.buildResult()); } return; }
    if (this.hitStop > 0) { this.hitStop -= realDt; return; }

    this.elapsed += dt;
    if (this.timeLimit !== Infinity) {
      this.time -= dt;
      musicTempo(this.time < 5 ? 1.35 : 1);
      if (this.time <= 0) { this.time = 0; return this.finish(this.timeUpSuccess()); }
    }
    if (this.mode === 'standoff') musicTempo(Math.min(1.5, 1 + this.elapsed / 120));

    this.typeUpdate(dt);
    this.updateEntities(dt, false);
    this.updateTrains(dt);
    if (this.dark) { this.lantern.a = Math.sin(this.elapsed * 1.05) * 0.85; this.lantern.x = 180 + Math.sin(this.lantern.a) * 230; this.lantern.y = 96 + Math.cos(this.lantern.a) * 230; }
  }

  timeUpSuccess() {
    const t = this.sd.type;
    if (t === 'dynamite') return this.progress >= this.goal;
    if (t === 'escort') return this.saved >= this.goal;
    return this.progress >= this.goal;
  }

  typeUpdate(dt) {
    const sd = this.sd, t = sd.type;
    if (t === 'clean' || t === 'wanted' || t === 'lantern' || this.mode === 'standoff') {
      if (sd.color === 'mixed') { this.wantedT -= dt; if (this.wantedT <= 0) { this.wantedT = 7; const prev = this.wantedColor; this.wantedColor = pick(COLORS.filter(c => c !== prev)); this.say(`NOW WANTED: ${BANDANAS[this.wantedColor].name.toUpperCase()}`, BANDANAS[this.wantedColor].hex, 1.4); this.G.sfx.whistle(); } }
      let interval = (sd.spawn || 1) / this.diff;
      if (this.mode === 'standoff') interval = Math.max(0.34, 1.05 - this.elapsed / 140);
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = interval * rand(0.75, 1.25);
        const r = Math.random();
        if (sd.fly && r < sd.fly) this.spawnVulture();
        else if (r > 0.88 && t !== 'lantern') this.spawnRunner(undefined, { folk: sd.folk && Math.random() < sd.folk });
        else this.spawnPopper(this.mode === 'standoff' ? { stay: Math.max(1.0, 2.2 - this.elapsed / 90) } : {});
      }
    }
    if (t === 'lastsix') {
      const active = this.entities.some(e => (e.k === 'outlaw' || e.k === 'vulture') && e.phase !== 'gone');
      if (!active && this.sixLeft > 0) { this.spawnT -= dt; if (this.spawnT <= 0) { this.sixLeft--; this.spawnT = 0.5;
        if (sd.fly && Math.random() < sd.fly) this.spawnVulture(); else this.spawnPopper({ forceOutlaw: true }); } }
      if (!active && this.sixLeft === 0 && !this.entities.some(e => e.k === 'outlaw')) return this.finish(this.progress >= this.goal);
      if (this.ammo === 0 && this.progress < this.goal && !active) return this.finish(false);
    }
    if (t === 'bottles') {
      if (sd.speed) for (const b of this.entities) if (b.k === 'bottle') { b.x += (b.row ? -1 : 1) * sd.speed * this.diff * dt; if (b.x > 370) b.x -= 380; if (b.x < -10) b.x += 380; }
      for (const b of this.entities) if (b.wob > 0) b.wob -= dt;
    }
    if (t === 'trick') {
      for (let i = this.canQueue.length - 1; i >= 0; i--) { this.canQueue[i] -= dt; if (this.canQueue[i] <= 0) { this.canQueue.splice(i, 1); this.tossCan(); } }
    }
    if (t === 'dynamite') {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = (sd.rate || 1.2) / this.diff * rand(0.75, 1.2);
        if (sd.outlaws && Math.random() < 0.6) { const e = this.spawnPopper({ forceOutlaw: true, thrower: true, stay: 0.9, noPeek: true }); if (!e) this.spawnDynamite(); }
        else this.spawnDynamite();
      }
    }
    if (t === 'escort') {
      this.spawnT -= dt;
      if (this.spawnT <= 0 && this.folkQueue > 0) {
        this.folkQueue--; this.spawnT = rand(2.3, 2.8) / this.diff;
        const laneOff = pick([0, -26]);
        const f = this.spawnRunner(false, { folk: true, speed: 60, laneOff, s: laneOff ? 0.86 : 0.95 });
        const c = this.spawnRunner(false, { speed: 74, laneOff, s: f.s, chase: f });
        c.x = f.x - rand(60, 90); f.escort = true;
      }
      // window gunmen who take aim at townsfolk
      this.shooterT = (this.shooterT ?? 3) - dt;
      if (this.shooterT <= 0) { this.shooterT = rand(2.4, 3.6) / this.diff; const target = this.entities.find(e => e.k === 'runfolk' && e.x > 40 && e.x < 300);
        if (target) this.spawnPopper({ forceOutlaw: true, aimAt: target, stay: 1.5, noPeek: true, filter: s => s.k !== 'cover' }); }
      if (this.folkQueue === 0 && !this.entities.some(e => e.k === 'runfolk')) return this.finish(this.saved >= this.goal);
      if (this.lost > sd.folk - this.goal) return this.finish(false);
    }
    if (t === 'quickdraw') this.duelUpdate(dt);
    if (t === 'boss') this.boss.update(dt);
  }

  duelUpdate(dt) {
    const d = this.duel, sd = this.sd;
    d.t -= dt;
    if (d.phase === 'gap' && d.t <= 0) {
      if (d.wins >= this.goal) return this.finish(true);
      if (d.losses > sd.duels - this.goal || d.n >= sd.duels) return this.finish(d.wins >= this.goal);
      d.n++; d.phase = 'ready'; d.t = rand(1.2, 2.6);
      const pair = sd.pair && Math.random() < sd.pair;
      d.who = (pair ? [120, 240] : [180]).map((x, i) => ({ k: 'duelist', x: x + rand(-14, 14), y: 470, s: 1.25, band: pick(COLORS), hat: true, phase: 'ready', t: 0, seed: i * 3, aim: 0 }));
      d.who.forEach(e => this.entities.push(e));
      this.say(`DUEL ${d.n} OF ${sd.duels}`, P.parchment, 1);
    } else if (d.phase === 'ready' && d.t <= 0) {
      d.phase = 'draw'; d.t = sd.window / this.diff; d.drawAt = this.elapsed;
      this.say('DRAW!', P.gold, 0.6); this.G.sfx.whistle(); this.G.haptic(15);
      d.who.forEach(e => e.phase = 'draw');
    } else if (d.phase === 'draw') {
      if (d.who.every(e => e.phase === 'dead')) { d.wins++; d.phase = 'gap'; d.t = 0.9; this.popText(180, 360, 'WON', P.gold); this.G.sfx.coin(); }
      else if (d.t <= 0) { // they fire
        d.who.forEach(e => { if (e.phase !== 'dead') { e.muzzle = 0.12; e.phase = 'fired'; } });
        this.G.sfx.enemyShot(); this.G.hurt(); this.resetCombo(); d.losses++; d.phase = 'gap'; d.t = 1.1; this.say('TOO SLOW', '#FF8A7A', 1);
        setTimeout(() => this.entities = this.entities.filter(e => e.k !== 'duelist'), 700);
      }
    }
    if (d.phase === 'gap') this.entities = this.entities.filter(e => e.k !== 'duelist' || e.phase === 'dead' && e.t < 0.6);
  }

  tossCan() {
    this.entities.push({ k: 'can', x: rand(80, 280), y: 640, vx: rand(-40, 40), vy: rand(-860, -780), rot: 0, vr: rand(-6, 6), s: 1.15, born: this.elapsed });
    this.G.sfx.tink();
  }

  updateTrains(dt) {
    for (let i = this.trainQueue.length - 1; i >= 0; i--) {
      const at = this.trainQueue[i];
      if (this.elapsed >= at - 1.4 && !this.trainWarned?.[i]) { (this.trainWarned ||= {})[i] = true; this.say('TRAIN!', P.gold, 1.2); this.G.sfx.whistle(); }
      if (this.elapsed >= at) { this.trainQueue.splice(i, 1); this.trains.push({ x: -20, v: 330 }); }
    }
    for (const tr of this.trains) tr.x += tr.v * dt;
    this.trains = this.trains.filter(tr => tr.x < W + 640);
  }
  trainBlocks(x, y) {
    const L = this.scene.trainLane; if (!L) return false;
    return this.trains.some(tr => y > L[0] && y < L[1] && x > tr.x - 600 && x < tr.x + 14);
  }

  updateEntities(dt, frozen) {
    for (const e of this.entities) {
      e.t = (e.t || 0) + dt;
      if (e.muzzle > 0) e.muzzle -= dt;
      switch (e.k) {
        case 'outlaw': case 'folk': this.updatePopper(e, dt, frozen); break;
        case 'runner': case 'runfolk': {
          if (e.phase !== 'run') break;
          e.x += e.vx * dt;
          if (e.k === 'runner' && e.chase) { const f = e.chase; if (f.phase === 'run' && e.x >= f.x - 14) { f.phase = 'gone'; this.lost++; this.G.fx.dust(f.x, f.y - 30, 0.9, 12, '#E0D0C0'); this.say('GRABBED!', '#FF8A7A'); this.G.sfx.bad(); this.resetCombo(); }
            if (f.phase !== 'run') e.vx = Math.abs(e.vx) * 1.6; }
          if (e.x < -50 || e.x > 410) { if (e.k === 'runfolk' && e.escort) { if (e.phase === 'run') { this.saved++; this.popText(330, e.y - 70, 'SAFE', P.teal); this.G.sfx.coin(); } } e.phase = 'gone'; }
          break; }
        case 'vulture': {
          e.flap += dt * 12; e.x += e.vx * dt; e.y = e.baseY + Math.sin(e.t * 3) * 18;
          if (e.x < -60 || e.x > 420) e.phase = 'gone';
          break; }
        case 'bottle': break;
        case 'can': {
          if (frozen) break;
          e.vy += 820 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.vr * dt;
          if (e.x < 20) { e.x = 20; e.vx = Math.abs(e.vx); } if (e.x > 340) { e.x = 340; e.vx = -Math.abs(e.vx); }
          if (e.y > 660 && e.vy > 0) { e.phase = 'gone'; this.G.sfx.tink(); this.resetCombo(); this.say('DROPPED', '#FF8A7A', 0.7); if (this.state === 'play') this.canQueue.push(1.1); }
          break; }
        case 'dyn': {
          if (frozen) break;
          e.t2 = (e.t2 || 0) + dt; const f = Math.min(1, e.t2 / e.dur);
          e.x = e.sx + (e.ex - e.sx) * f; e.y = e.sy + (e.ey - e.sy) * f - Math.sin(f * Math.PI) * 160; e.s = 0.6 + f * 1.1; e.rot += e.vr * dt;
          if (f >= 1) { e.phase = 'gone'; this.landed++; this.G.fx.boom(e.x, e.y, 1.6); this.G.sfx.boom(); this.G.shake(18); this.G.hurt(); this.resetCombo();
            this.say(`LANDED ${this.landed}/${this.sd.maxLand + 1}`, '#FF8A7A');
            if (this.landed > this.sd.maxLand && this.state === 'play') this.finish(false); }
          break; }
        case 'duelist': {
          if (e.phase === 'draw') e.aim = Math.min(1, e.aim + dt * 2.5);
          break; }
      }
    }
    if (this.boss && !frozen) this.boss.updateEntities?.(dt);
    // free slots
    this.entities = this.entities.filter(e => { if (e.phase === 'gone') { if (e.slot) e.slot.busy = false; return false; } return true; });
  }

  updatePopper(e, dt, frozen) {
    if (e.phase === 'rise') { e.up = Math.min(1, e.up + dt / (e.peek ? 0.12 : 0.2)); if (e.up >= 1) { e.phase = 'stay'; e.t = 0; } }
    else if (e.phase === 'stay') {
      if (e.aimAt && e.aimAt.phase !== 'run') e.aimAt = null;
      if (e.k === 'outlaw') e.aim = Math.max(0, (e.t - (e.stay - 0.5)) / 0.5);
      if (e.t >= e.stay && !frozen) {
        if (e.peek && e.peeks < 2) { e.phase = 'duck'; e.t = 0; e.peeks++; e.reup = rand(0.45, 0.8) / this.diff; }
        else if (e.k === 'outlaw') this.enemyFires(e);
        else { e.phase = 'duck'; e.t = 0; }
      }
    } else if (e.phase === 'duck') {
      e.up = Math.max(0, e.up - dt / 0.16);
      if (e.up <= 0) {
        if (e.reup !== undefined && e.reup > 0) { e.reup -= dt; if (e.reup <= 0) { e.reup = undefined; e.phase = 'rise'; e.t = 0; } }
        else e.phase = 'gone';
      }
    }
  }

  enemyFires(e) {
    e.muzzle = 0.12; e.phase = 'duck'; e.t = 0; e.reup = undefined;
    this.G.sfx.enemyShot();
    if (e.thrower) { this.spawnDynamite(e); return; }
    if (e.aimAt) { const f = e.aimAt; f.phase = 'gone'; this.lost++; this.G.fx.dust(f.x, f.y - 30, 0.9, 12, '#E0D0C0'); this.say('THEY GOT ONE', '#FF8A7A'); this.resetCombo(); return; }
    if (this.sd.type === 'lastsix') return; // an escaped target in last six is just a lost target
    this.G.hurt(); this.resetCombo();
    if (this.mode === 'standoff') { this.loseHatStandoff(); }
  }

  loseHatStandoff() {
    this.hats--; this.G.hatLost();
    if (this.hats <= 0 && this.state === 'play') this.finish(true);
  }

  resetCombo() { this.combo = 0; }
  dropCombo() { const c = this.combo; this.combo = c >= 20 ? 10 : c >= 10 ? 5 : 0; }

  // ---------------- input
  canShoot() { return this.state === 'play' && this.reloading === 0 && this.hitStop <= 0; }

  reload() {
    if (this.noReload || this.reloading > 0 || this.ammo === this.maxAmmo || this.state !== 'play') return false;
    this.reloading = this.reloadTime; this.G.sfx.reload(this.reloadTime); this.G.haptic(8); return true;
  }

  startSteady() {
    if (this.steadyUsed || this.state !== 'play') return false;
    this.steadyUsed = true; this.steady = this.steadyDur; this.hbT = 0; this.G.setSlow(true); this.say('STEADY HAND', P.teal, 1); return true;
  }

  tap(x, y, from) {
    if (this.state !== 'play') return;
    if (this.reloading > 0) return;
    if (this.ammo <= 0) { this.G.sfx.click(); this.say(this.noReload ? 'OUT OF LEAD' : 'RELOAD', '#FF8A7A', 0.7); return; }
    this.ammo--; this.shots++;
    this.G.sfx.shot(this.weapon); this.G.kick(); this.G.haptic(12);
    this.G.fx.muzzle(x, y); this.G.fx.trail(from.x, from.y, x, y, this.G.trail);
    // quick draw foul
    if (this.sd.type === 'quickdraw' && this.duel.phase === 'ready') {
      this.duel.losses++; this.duel.phase = 'gap'; this.duel.t = 1.1; this.say('FOUL!', '#FF8A7A', 1.1); this.G.sfx.bad(); this.G.haptic([30, 40, 30]); this.resetCombo();
      this.entities = this.entities.filter(e => e.k !== 'duelist'); return;
    }
    if (this.trainBlocks(x, y)) { this.G.sfx.ricochet(); this.G.fx.sparks(x, y, 12); this.miss(x, y, true); return; }

    const R = this.wpn.spread ? 26 : 0;
    const cands = [];
    if (this.boss) { const b = this.boss.hitTest(x, y, R); if (b) cands.push(...[].concat(b)); }
    for (const e of this.entities) { const h = this.entityHit(e, x, y, R); if (h) cands.push(h); }
    if (!cands.length) {
      if (this.boss && this.boss.armorTest && this.boss.armorTest(x, y)) { this.G.sfx.tink(); this.G.fx.sparks(x, y, 8, '#E9DFC6'); this.miss(x, y, true); return; }
      return this.miss(x, y);
    }
    cands.sort((a, b) => a.d - b.d);
    const list = this.wpn.spread ? cands : [cands[0]];
    let anyGood = false;
    for (const h of list) { if (h.apply(x, y)) anyGood = true; }
    if (anyGood) { this.hits++; }
  }

  miss(x, y, silent) {
    this.dropCombo(); this.G.fx.hole(x, y); this.G.fx.smoke(x, y, 0.6);
    if (!silent && Math.random() < 0.35) this.G.sfx.ricochet();
  }

  // returns {d, apply} or null
  entityHit(e, x, y, R) {
    const rad = (base) => base + R;
    switch (e.k) {
      case 'outlaw': case 'folk': case 'runner': case 'runfolk': case 'duelist': {
        if (e.phase === 'dead' || e.phase === 'gone') return null;
        const popped = e.k === 'outlaw' || e.k === 'folk';
        if (popped && (e.up < 0.45)) return null;
        if (e.k === 'duelist' && e.phase !== 'draw' && e.phase !== 'ready') return null;
        const s = e.s, rise = popped ? (1 - e.up) * 75 * s : 0;
        const cy = e.y + rise - 32 * s;
        // the slot clip: if the point is below the clip line it hits cover
        if (popped && y > e.y + 4) return null;
        if (popped && e.slot.k === 'window') { const r = e.slot.r; if (x < r[0] - 6 || x > r[0] + r[2] + 6 || y < r[1] - 30 || y > r[1] + r[3] + 4) return null; }
        // hat shot
        const hx = e.x, hy = e.y + rise - 61 * s;
        if (e.hat && e.k !== 'folk' && e.k !== 'runfolk' && dist(x, y, hx, hy) < 11 * s + 3 && !this.wpn.spread) {
          return { d: 0, apply: () => { e.hat = false; this.G.fx.hat(hx, hy, s, '#3A2A1E'); this.G.sfx.hat(); this.addPoints(SCORE.hat, x, y - 10, 'HAT SHOT', true); this.combo++; this.bump(); return true; } };
        }
        const r = this.hitR(s), d = dist(x, y, e.x, cy);
        if (d > rad(r)) return null;
        return { d: d / r, apply: () => this.hitPerson(e, x, y, d, r, cy) };
      }
      case 'vulture': {
        const d = dist(x, y, e.x, e.y); const r = 30 * e.s + this.upg.sights * 4 + this.wpn.radius;
        if (d > rad(r)) return null;
        return { d: d / r, apply: () => { e.phase = 'gone'; this.G.fx.dust(e.x, e.y + 10, 0.8, 16, '#3A2E30'); this.G.fx.sparks(e.x, e.y, 6, P.teal); this.G.sfx.hit(); this.scoreHit(x, y, d, r, e.born, true); this.goalHit(); return true; } };
      }
      case 'bottle': {
        if (e.broken) return null;
        const cy = e.y - 22 * e.s; const d = dist(x, y, e.x, cy); const r = 20 * e.s + this.upg.sights * 3 + Math.max(-4, this.wpn.radius);
        if (d > rad(r)) return null;
        return { d: d / r, apply: () => {
          if (e.n !== this.nextBottle) { e.wob = 0.4; this.G.sfx.tink(); this.say('OUT OF ORDER', '#FF8A7A', 0.7); this.dropCombo(); return false; }
          e.broken = true; e.phase = 'gone'; this.G.fx.glass(e.x, cy); this.G.sfx.glass(); this.nextBottle++; this.scoreHit(x, y, d, r, null, false); this.progress++;
          if (this.progress >= this.goal) this.finish(true); return true; } };
      }
      case 'can': {
        const d = dist(x, y, e.x, e.y); const r = 30 + this.upg.sights * 4 + this.wpn.radius;
        if (d > rad(r)) return null;
        return { d: d / r, apply: () => { e.vy = -rand(560, 640); e.vx = (e.x - x) * 4 + rand(-60, 60); e.vr = rand(-14, 14); this.G.sfx.tink(); this.G.fx.sparks(x, y, 6); this.scoreHit(x, y, d, r, null, false); this.progress++; if (this.progress >= this.goal) this.finish(true); return true; } };
      }
      case 'dyn': {
        const d = dist(x, y, e.x, e.y); const r = (18 + 14 * e.s) + this.upg.sights * 4 + this.wpn.radius;
        if (d > rad(r)) return null;
        return { d: d / r, apply: () => { e.phase = 'gone'; this.G.fx.boom(e.x, e.y, 0.7 + e.s * 0.3); this.G.sfx.pop(); this.scoreHit(x, y, d, r, null, false); this.progress++; if (this.progress >= this.goal) this.finish(true); return true; } };
      }
    }
    return null;
  }

  hitPerson(e, x, y, d, r, cy) {
    const isFolk = e.k === 'folk' || e.k === 'runfolk';
    const wanted = this.sd.type === 'wanted' || this.sd.color === 'mixed';
    const wrongBand = !isFolk && wanted && e.band !== this.wantedColor;
    // drop them
    const popped = e.k === 'outlaw' || e.k === 'folk', rise = popped ? (1 - e.up) * 75 * e.s : 0;
    const bob = e.k === 'runner' || e.k === 'runfolk' ? Math.abs(Math.sin((e.t || 0) * 10)) * 4 : 0;
    const clip = !popped ? null : e.slot && e.slot.k === 'window' ? [e.slot.r[0], e.slot.r[1], e.slot.r[2], e.slot.r[3] + 1] : [-40, -400, W + 80, e.y + 403];
    this.G.fx.ko({ x: e.x, y: e.y + rise - bob, s: e.s, band: e.band, seed: e.seed, folk: isFolk, miner: e.miner, lady: e.lady && !e.miner, clip,
      legs: popped ? null : isFolk ? '#4A4A52' : '#3A2A20', dir: x < e.x ? 1 : -1 });
    this.G.fx.impact(x, y, Math.max(0.8, e.s));
    e.phase = 'dead'; e.t = 0; if (e.slot) e.slot.busy = false; e.phase = 'gone';
    if (e.hat) this.G.fx.hat(e.x, cy - 30 * e.s, e.s, isFolk ? '#3A3A3E' : '#3A2A1E');
    this.G.fx.dust(e.x, cy, e.s, isFolk ? 14 : 24, isFolk ? '#F0E8DC' : '#C9A878');
    if (isFolk || wrongBand) {
      this.addPoints(SCORE.bad, x, y - 10, isFolk ? 'TOWNSFOLK!' : 'NOT WANTED', false, '#FF6A5A');
      this.resetCombo(); this.townsHit += isFolk ? 1 : 0; if (!isFolk) this.wrongHits = (this.wrongHits || 0) + 1;
      this.G.sfx.bad(); this.G.haptic([25, 50, 25]); this.G.hurt(0.5);
      if (isFolk && e.escort) { this.lost++; }
      if (this.mode === 'standoff' && isFolk) this.loseHatStandoff();
      return false;
    }
    if (e.k === 'duelist') { e.phase = 'dead'; e.t = 0; }
    this.G.sfx.hit(); this.G.hitStop();
    this.scoreHit(x, y, d, r, e.born, true);
    this.goalHit(e);
    return true;
  }

  addPoints(p, x, y, label, mult, color) {
    const m = mult ? comboMult(this.combo) : 1;
    const v = p > 0 ? p * m : p;
    this.score = Math.max(0, this.score + v);
    this.popText(x, y, (label ? label + ' ' : '') + (v > 0 ? '+' : '') + v, color || (v > 0 ? P.gold : '#FF6A5A'));
  }

  scoreHit(x, y, d, r, born, isTarget) {
    let pts = SCORE.hit; let label = '';
    if (d < r / 3) { pts += SCORE.clean * this.wpn.clean; label = 'CLEAN'; }
    if (born !== null && born !== undefined && this.elapsed - born < 0.7) { pts += SCORE.fast; label = label ? label + ' + FAST' : 'FAST'; }
    this.combo++; if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    this.addPoints(pts, x, y - 12, label, true);
    this.bump();
  }
  bump() { if (comboMult(this.combo) !== comboMult(this.combo - 1) && this.combo > 1) { this.say(`x${comboMult(this.combo)} COMBO`, P.gold, 0.8); this.G.sfx.coin(); } }

  goalHit(e) {
    if (this.mode === 'standoff') return;
    const t = this.sd.type;
    if (t === 'dynamite' && e && e.thrower) { this.progress++; this.popText(e.x, e.y - 80 * e.s, 'THROW STOPPED', P.teal); if (this.progress >= this.goal) this.finish(true); return; }
    if (t === 'clean' || t === 'wanted' || t === 'lantern' || t === 'lastsix') { this.progress++; if (this.progress >= this.goal && t !== 'lastsix') this.finish(true); if (t === 'lastsix' && this.progress >= this.goal) this.finish(true); }
  }

  bossDamage(x, y, label = 'WEAK SPOT') {
    this.combo++; if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    this.addPoints(SCORE.weak, x, y - 14, label, true); this.G.sfx.hit(); this.G.hitStop(); this.G.haptic(25); this.bump();
  }

  finish(success) {
    if (this.state !== 'play') return;
    this.state = 'end'; this.success = success;
    this.timeBonus = success && this.timeLimit !== Infinity ? Math.floor(this.time) * SCORE.perSecond : 0;
    const bossKill = this.sd.type === 'boss' && success;
    this.endT = bossKill ? 2.4 : 1.2;
    if (bossKill) { this.G.setSlowMo(2.0); } else if (success && this.mode !== 'standoff') this.G.setSlowMo(0.5);
    if (this.steady > 0) { this.steady = 0; this.G.setSlow(false); }
    this.say(this.mode === 'standoff' ? 'HATS GONE' : success ? (bossKill ? 'BOUNTY COLLECTED' : 'SHOWDOWN WON') : (this.time <= 0 ? "TIME'S UP" : 'SHOWDOWN LOST'), success && this.mode !== 'standoff' ? P.gold : '#FF8A7A', 2.5);
    musicTempo(1);
  }

  buildResult() {
    const success = this.success, acc = this.shots ? Math.min(1, this.hits / this.shots) : 0;
    this.score += this.timeBonus;
    let stars = 0;
    if (success && this.mode !== 'standoff') { stars = 1; if (acc >= 0.75) stars = 2; if (acc >= 0.9 && this.townsHit === 0) stars = 3; }
    return this.result = { success, score: this.score, acc, stars, bestCombo: this.bestCombo, timeBonus: this.timeBonus, hits: this.hits, shots: this.shots, townsHit: this.townsHit, elapsed: this.elapsed };
  }

  // ---------------- drawing (core coordinates)
  drawSlotEntities(g, layer) {
    // layer: 'back' = window/roof poppers (drawn after front layer), 'cover' = cover poppers (before near layer)
    for (const e of this.entities) {
      if (e.k !== 'outlaw' && e.k !== 'folk') continue;
      const sk = e.slot.k;
      if ((layer === 'back') !== (sk !== 'cover')) continue;
      this.drawPopper(g, e);
    }
  }

  drawPopper(g, e) {
    const s = e.s, rise = (1 - e.up) * 75 * s;
    g.save();
    if (e.slot.k === 'window') { const r = e.slot.r; g.beginPath(); g.rect(r[0], r[1], r[2], r[3] + 1); g.clip(); }
    else { g.beginPath(); g.rect(-40, -400, W + 80, e.y + 400 + 3); g.clip(); }
    if (e.k === 'outlaw') {
      drawOutlaw(g, e.x, e.y + rise, s, { band: e.band, hat: e.hat, t: e.t, seed: e.seed, aim: e.aim || 0, muzzle: e.muzzle > 0, eyeGlow: 1 });
      if (e.thrower && e.phase === 'stay') drawDynamite(g, e.x - 16 * s, e.y + rise - 40 * s, s * 0.8, -0.6, e.t);
    } else drawFolk(g, e.x, e.y + rise, s, { t: e.t, miner: e.miner, lady: e.lady && !e.miner });
    g.restore();
    // telegraph: glint when about to fire
    if (e.k === 'outlaw' && e.phase === 'stay' && e.aim > 0.05) {
      const a = e.aim; g.save(); g.globalAlpha = a; g.strokeStyle = '#FF5A3A'; g.lineWidth = 2;
      const cx = e.x, cy = e.y - 34 * s; g.beginPath(); g.arc(cx, cy, 30 * s * (1.6 - a * 0.6), 0, TAU); g.stroke(); g.restore();
    }
    if (e.aimAt && e.phase === 'stay') { // dotted line to the townsperson being aimed at
      g.save(); g.setLineDash([4, 6]); g.strokeStyle = 'rgba(255,90,60,0.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(e.x, e.y - 30 * s); g.lineTo(e.aimAt.x, e.aimAt.y - 30 * e.aimAt.s); g.stroke(); g.restore();
    }
  }

  drawFree(g) {
    const t = this.elapsed;
    // bottles fence
    if (this.sd.type === 'bottles') {
      [300, 430].forEach((y, row) => { const s = row ? 1.08 : 0.94;
        g.fillStyle = '#7A5233'; g.strokeStyle = INK; g.lineWidth = 2.2;
        g.beginPath(); g.rect(-10, y, W + 20, 9 * s); g.fill(); g.stroke();
        for (let x = 10; x < W; x += 60) { g.beginPath(); g.rect(x, y, 8 * s, 50 * s); g.fill(); g.stroke(); }
      });
    }
    // runners (with legs), sorted by y
    const people = this.entities.filter(e => e.k === 'runner' || e.k === 'runfolk' || e.k === 'duelist').sort((a, b) => a.y - b.y);
    for (const e of people) {
      const dir = e.vx ? Math.sign(e.vx) : 1, phase = e.k === 'duelist' ? 0 : t * 14 + e.seed;
      const bob = e.k === 'duelist' ? 0 : Math.abs(Math.sin(phase)) * 3;
      if (e.phase === 'dead' && e.k === 'duelist') continue;
      // shadow
      g.fillStyle = 'rgba(30,15,8,0.3)'; g.beginPath(); g.ellipse(e.x, e.y + 40 * e.s, 18 * e.s, 4 * e.s, 0, 0, TAU); g.fill();
      drawLegs(g, e.x, e.y - bob, e.s, phase, e.k === 'runfolk' ? '#4A4A52' : '#3A2A20');
      if (e.k === 'runfolk') drawFolk(g, e.x, e.y - bob, e.s, { t: t + e.seed, miner: e.miner, lady: e.lady && !e.miner });
      else drawOutlaw(g, e.x, e.y - bob, e.s, { band: e.band, hat: e.hat, t: t + e.seed, aim: e.k === 'duelist' ? e.aim : 0.3, muzzle: e.muzzle > 0, seed: e.seed });
    }
    if (this.sd.type === 'escort') {
      g.save(); g.translate(334, (this.scene.lane || 440) - 120);
      g.fillStyle = '#6B4527'; g.fillRect(-3, 0, 6, 60); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(-3, 0, 6, 60);
      g.beginPath(); g.moveTo(-26, -6); g.lineTo(20, -6); g.lineTo(30, 6); g.lineTo(20, 18); g.lineTo(-26, 18); g.closePath(); ink(g, P.parchment, 2.2);
      g.fillStyle = INK; g.font = '13px Rye, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SAFE', -2, 7); g.restore();
    }
    for (const e of this.entities) {
      if (e.k === 'vulture') drawVulture(g, e.x, e.y, e.s, e.flap, Math.sign(e.vx));
      else if (e.k === 'bottle') { const w = e.wob > 0 ? Math.sin(e.wob * 40) * 0.15 : 0; g.save(); g.translate(e.x, e.y); g.rotate(w); drawBottle(g, 0, 0, e.n, e.s, e.hue);
        if (e.n === this.nextBottle) { g.strokeStyle = P.gold; g.lineWidth = 2; g.globalAlpha = 0.6 + Math.sin(t * 8) * 0.4; g.beginPath(); g.arc(0, -24 * e.s, 24 * e.s, 0, TAU); g.stroke(); }
        g.restore(); }
      else if (e.k === 'can') drawCan(g, e.x, e.y, e.s, e.rot);
      else if (e.k === 'dyn') { g.fillStyle = 'rgba(30,15,8,0.25)'; const f = Math.min(1, (e.t2 || 0) / e.dur); g.beginPath(); g.ellipse(e.sx + (e.ex - e.sx) * f, e.sy + (e.ey - e.sy) * f + 10, 10 * e.s, 3 * e.s, 0, 0, TAU); g.fill();
        drawDynamite(g, e.x, e.y, e.s, e.rot, t); }
    }
    if (this.boss) this.boss.draw(g);
    for (const tr of this.trains) { const L = this.scene.trainLane; drawTrain(g, tr.x, L[0], L[1], t); }
  }

  drawDark(g, LW, LH, ox, oy) {
    if (!this.dark) return;
    const L = this.lantern;
    // rope and lantern
    g.strokeStyle = '#2A2020'; g.lineWidth = 2; g.beginPath(); g.moveTo(180, 96); g.lineTo(L.x, L.y); g.stroke();
    g.save(); g.globalCompositeOperation = 'source-over';
    const gr = g.createRadialGradient(L.x, L.y + 20, 20, L.x, L.y + 20, 150);
    gr.addColorStop(0, 'rgba(8,5,3,0)'); gr.addColorStop(0.55, 'rgba(8,5,3,0.35)'); gr.addColorStop(1, 'rgba(8,5,3,0.97)');
    g.fillStyle = gr; g.fillRect(-ox - 5, -oy - 5, LW + 10, LH + 10);
    g.restore();
    // warm tint
    const gr2 = g.createRadialGradient(L.x, L.y + 20, 0, L.x, L.y + 20, 120); gr2.addColorStop(0, 'rgba(242,193,78,0.18)'); gr2.addColorStop(1, 'rgba(242,193,78,0)');
    g.fillStyle = gr2; g.fillRect(L.x - 130, L.y - 110, 260, 260);
    // glowing eyes show faintly in the dark
    for (const e of this.entities) if (e.k === 'outlaw' && e.up > 0.6) { const dd = dist(e.x, e.y - 52 * e.s, L.x, L.y + 20); if (dd > 110) { g.fillStyle = 'rgba(95,242,208,0.55)'; g.beginPath(); g.arc(e.x - 4 * e.s, e.y - 54 * e.s + (1 - e.up) * 75 * e.s, 1.6, 0, TAU); g.arc(e.x + 4 * e.s, e.y - 54 * e.s + (1 - e.up) * 75 * e.s, 1.6, 0, TAU); g.fill(); } }
    // lantern body
    g.save(); g.translate(L.x, L.y); g.rotate(-L.a * 0.5);
    g.fillStyle = '#FFE9A0'; g.shadowColor = '#F2C14E'; g.shadowBlur = 24; g.beginPath(); g.ellipse(0, 12, 7, 10, 0, 0, TAU); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(-8, 0, 16, 24); g.beginPath(); g.moveTo(-9, 0); g.lineTo(0, -6); g.lineTo(9, 0); g.stroke();
    g.restore();
  }
}
