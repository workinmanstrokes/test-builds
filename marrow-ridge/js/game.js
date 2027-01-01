/* Battle simulation. Plain-data state, no DOM: the renderer only reads it, and it can be saved whole. */
(function (g) {
  'use strict';
  var MR = g.MR, TS = MR.TILE, T = MR.T, dist = MR.dist, clamp = MR.clamp;
  var R = 12; /* body radius */
  var SAVE_KEYS = ['mid', 'diff', 'up', 'rs', 'time', 'units', 'bullets', 'nades', 'shells', 'gas', 'picks', 'props', 'charges',
    'objs', 'oi', 'supplies', 'morale', 'stats', 'order', 'nextId', 'flares', 'shellT', 'gasT', 'flareT', 'air', 'nadesLeft', 'start', 'spot', 'waveN'];
  /* mission order before the campaign grew, so older saves still open */
  MR.OLD_IDS = ['standto', 'overtop', 'listening', 'harvest', 'greenfog', 'relieved', 'concrete', 'whistle'];
  MR.def = function (mid) { return mid === 'stand' ? MR.STAND : MR.MISSIONS[mid]; };
  MR.indexOf = function (id) { for (var i = 0; i < MR.MISSIONS.length; i++) if (MR.MISSIONS[i].id === id) return i; return -1; };

  function Game(mid, o) {
    o = o || {};
    var def = this.def = MR.def(mid);
    this.mid = mid;
    this.diff = o.diff === undefined ? 1 : o.diff;
    this.up = o.up || {};
    this.rs = { s: (o.seed || def.seed) | 0 };
    this.ev = [];
    this.over = null;
    var b = new MR.Builder(def.w, def.h, def.seed);
    def.build(b);
    this.map = b.m;
    this.W = def.w * TS; this.H = def.h * TS;
    this.time = 0; this.units = []; this.bullets = []; this.nades = []; this.shells = []; this.gas = []; this.charges = []; this.flares = [];
    this.nextId = 1; this.oi = -1; this.order = 'follow';
    this.supplies = def.supplies; this.morale = def.morale;
    this.shellT = 4; this.gasT = 2; this.flareT = 6; this.air = 1;
    this.stats = { kills: 0, shots: 0, hits: 0, lost: 0, taken: 0, blade: 0, tanks: 0 };
    this.spot = 0; this.waveN = 0; this.calm = MR.CALM;
    this.start = [c(b.start[0]), c(b.start[1])];
    this.picks = b.picks.map(function (p) { return { k: p.k, x: c(p.x), y: c(p.y) }; });
    this.props = b.props.map(function (p) { return { k: p.k, x: c(p.x), y: c(p.y), hot: p.hot || 0, dead: 0, a: p.a || 0 }; });
    this.objs = b.objs.map(function (o) {
      var q = { type: o.type, text: o.text, say: o.say || [], time: o.time || 0, t: 0, prog: 0, integ: 100, tag: o.tag || '',
        r: (o.r || 0) * TS, shell: o.shell || 0, gas: o.gas || 0, flare: o.flare || 0, limit: o.limit || 0, wt: 7 };
      if (o.way) q.way = pix(o.way);
      if (o.at) { q.x = c(o.at[0]); q.y = c(o.at[1]); }
      if (o.targets) q.targets = o.targets.map(function (t) { return { x: c(t.x), y: c(t.y), done: 0, set: 0 }; });
      if (o.items) q.targets = o.items.map(function (t) { return { x: c(t[0]), y: c(t[1]), done: 0, set: 0 }; });
      q.waves = (o.waves || []).map(function (w) { return { at: w.at, k: w.k, x: c(w.x), y: c(w.y), done: 0, tag: w.tag || '', way: w.way ? pix(w.way) : null, hp: w.hp || 0 }; });
      return q;
    });
    var W = MR.WEAPONS, wid = o.weapon && W[o.weapon] ? o.weapon : 'rifle', web = 1 + 0.25 * (this.up.web || 0);
    var p = this.add('player', this.start[0], this.start[1], 0);
    p.max = p.hp = 100 + 15 * (this.up.coat || 0);
    p.guns = [{ id: wid, mag: W[wid].mag, res: Math.round(W[wid].res * web) }, { id: 'pistol', mag: W.pistol.mag, res: -1 }];
    p.cd = 0; p.w = 0; p.rl = 0; p.use = 0; p.uk = ''; p.quiet = 9; p.a = -Math.PI / 2;
    this.nadesLeft = this.maxNades();
    var i, self = this;
    b.pals.forEach(function (u) { self.add(u.k, c(u.x), c(u.y), 0).tag = u.tag || ''; });
    for (i = 0; i < (this.up.squad || 0); i++) this.add('pal', this.start[0] + (i - 1) * 26, this.start[1], 0);
    b.foes.forEach(function (u) { var q = self.map.nearestOpen(u.x, u.y), e = self.add(u.k, c(q[0]), c(q[1]), 1); e.tag = u.tag; if (u.k === 'o' && u.tag) e.max = e.hp = e.hp * 1.9; });
    this.nextObjective();
  }
  function c(t) { return (t + 0.5) * TS; }
  function pix(w) { var o = []; w.forEach(function (p) { o.push(c(p[0]), c(p[1])); }); return o; }
  var P = Game.prototype;

  Game.restore = function (json) {
    var s = typeof json === 'string' ? JSON.parse(json) : json;
    if (!s || (s.v !== 1 && s.v !== 2)) return null;
    var mid = s.v === 1 ? MR.indexOf(MR.OLD_IDS[s.mid]) : s.id === 'stand' ? 'stand' : MR.indexOf(s.id);
    if (mid === -1) return null;
    var q = Object.create(P);
    SAVE_KEYS.forEach(function (k) { q[k] = s[k]; });
    q.mid = mid; q.spot = q.spot || 0; q.waveN = q.waveN || 0; q.stats.blade = q.stats.blade || 0; q.stats.tanks = q.stats.tanks || 0;
    q.def = MR.def(mid); q.ev = []; q.over = null; q.calm = MR.CALM;
    q.W = q.def.w * TS; q.H = q.def.h * TS;
    q.map = new MR.Map(q.def.w, q.def.h); q.map.decode(s.tiles); q.map.bunkers = s.bunkers;
    return q;
  };
  P.save = function () {
    var s = { v: 2, id: this.def.id, tiles: this.map.encode(), bunkers: this.map.bunkers }, self = this;
    SAVE_KEYS.forEach(function (k) { s[k] = self[k]; });
    return JSON.stringify(s, function (k, v) { return k === 'px' || k === 'py' ? undefined : typeof v === 'number' && v % 1 ? Math.round(v * 1000) / 1000 : v; });
  };
  P.rnd = function () { return MR.rand(this.rs); };
  P.emit = function (t, o) { o = o || {}; o.t = t; if (this.ev.length < 400) this.ev.push(o); };
  P.say = function (s) { this.emit('say', { s: s }); };
  Object.defineProperty(P, 'player', { get: function () { return this.units[0]; } });
  /* Veteran is a flat rule, eased on the missions where it compounds with the ground. */
  P.dif = function () { return (this.diff === 2 && this.def.vet) || MR.DIFF[this.diff]; };
  P.maxNades = function () { return 3 + (this.up.bombs || 0); };
  P.maxRes = function (id) { var r = MR.WEAPONS[id].res; return r < 0 ? -1 : Math.round(r * (1 + 0.25 * (this.up.web || 0))); };
  P.weapon = function () { var p = this.player; return MR.WEAPONS[p.guns[p.w].id]; };
  P.byId = function (id) {
    for (var i = 0; id && i < this.units.length; i++) if (this.units[i].id === id) return this.units[i];
    return null;
  };
  P.add = function (k, x, y, side) {
    var K = MR.KINDS[k], hp = K.hp * (side ? this.dif().hp : 1);
    var u = { id: this.nextId++, k: k, side: side, x: x, y: y, hx: x, hy: y, a: side ? Math.PI / 2 : -Math.PI / 2, hp: hp, max: hp,
      lv: MR.LEVEL[this.map.at(x, y)] === 1 ? 1 : 0, mode: side ? 'guard' : 'squad', tgt: 0, see: 0, lx: 0, ly: 0, al: 0,
      path: [], pi: 0, rp: 0, gx: -1, gy: -1, th: this.rnd() * 0.3, cd: 0.4 + this.rnd(), bl: K.burst || 0, ra: 0, st: 0, adv: 0,
      sup: 0, fl: 0, hurt: 0, walk: this.rnd() * 6, mv: 0, bomb: 2 + this.rnd() * 4, sx: 0, sy: 0, vx: 0, vy: 0, ft: 0, fx: 0, fy: 0, tag: '', stk: 0 };
    if (K.r) { u.r = K.r; u.ha = u.a; u.way = []; u.wi = 0; u.sap = 0; }
    this.units.push(u);
    return u;
  };

  /* ---------- Movement ---------- */
  P.move = function (u, dx, dy) {
    var ox = u.x, oy = u.y;
    u.x += dx; u.y += dy;
    var m = this.map, ct = m.at(u.x, u.y);
    if (MR.SOLID[ct] || (u.lv === 1 && MR.LEVEL[m.at(ox, oy)] === 1 && MR.LEVEL[ct] === 0)) {
      /* centre would enter something solid or climb a trench wall: slide on one axis */
      var tx = m.at(ox + dx, oy), ty = m.at(ox, oy + dy), from = m.at(ox, oy);
      if (m.canStep(from, tx)) { u.x = ox + dx; u.y = oy; }
      else if (m.canStep(from, ty)) { u.x = ox; u.y = oy + dy; }
      else { u.x = ox; u.y = oy; }
      ct = m.at(u.x, u.y);
    }
    var inT = MR.LEVEL[ct] === 1;
    for (var pass = 0; pass < 2; pass++) {
      var x0 = Math.floor((u.x - R) / TS), x1 = Math.floor((u.x + R) / TS), y0 = Math.floor((u.y - R) / TS), y1 = Math.floor((u.y + R) / TS);
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
        var t = m.get(x, y);
        if (!MR.SOLID[t] && !(inT && MR.LEVEL[t] === 0)) continue;
        var nx = clamp(u.x, x * TS, (x + 1) * TS), ny = clamp(u.y, y * TS, (y + 1) * TS);
        var ax = u.x - nx, ay = u.y - ny, d = Math.sqrt(ax * ax + ay * ay);
        if (d > 0 && d < R) { var p = Math.min(R - d, 3) / d; u.x += ax * p; u.y += ay * p; }
      }
    }
    if (MR.SOLID[m.at(u.x, u.y)]) { u.x = ox; u.y = oy; }
    var lv = MR.LEVEL[m.at(u.x, u.y)] === 1 ? 1 : 0;
    if (lv !== u.lv) { u.lv = lv; if (lv) this.emit('drop', { x: u.x, y: u.y }); }
    var moved = dist(ox, oy, u.x, u.y);
    u.walk += moved * 0.16;
    return moved;
  };
  P.goTo = function (u, x, y) {
    if (dist(u.gx, u.gy, x, y) > 30 || u.rp <= 0 || u.pi >= u.path.length) {
      if (u.rp > 0.9 && u.pi < u.path.length) return;
      u.gx = x; u.gy = y; u.rp = 1.6 + this.rnd() * 0.8; u.pi = 0;
      u.path = this.map.path(u.x, u.y, x, y).map(Math.round);
    }
  };
  P.halt = function (u) { u.path = []; u.pi = 0; u.gx = -1; };
  P.follow = function (u, dt, speed) {
    if (u.pi >= u.path.length) return 0;
    var wx = u.path[u.pi], wy = u.path[u.pi + 1], d = dist(u.x, u.y, wx, wy);
    if (d < 9) { u.pi += 2; return 0; }
    var s = speed * MR.SPEED[this.map.at(u.x, u.y)] * dt, m = this.move(u, (wx - u.x) / d * Math.min(s, d), (wy - u.y) / d * Math.min(s, d));
    if (m < s * 0.25) { u.stk += dt; if (u.stk > 0.8) { u.stk = 0; u.rp = 0; this.halt(u); this.move(u, (this.rnd() - 0.5) * 5, (this.rnd() - 0.5) * 5); } } else u.stk = 0;
    return m;
  };

  /* ---------- Combat ---------- */
  P.fire = function (u, a, w, spread, dmg) {
    var n = w.pellets || 1;
    for (var i = 0; i < n; i++) {
      var q = a + (this.rnd() + this.rnd() - 1) * spread;
      this.bullets.push({ x: u.x + Math.cos(q) * 14, y: u.y + Math.sin(q) * 14, vx: Math.cos(q) * 860, vy: Math.sin(q) * 860, d: dmg,
        side: u.side, own: u.id, lv: u.lv, out: u.lv ? 0 : 1, go: 0, max: w.range * 1.25, seen: 0, p: w.pierce || 0 });
    }
    u.fl = 0.8;
    this.emit('shot', { x: u.x + Math.cos(a) * 26, y: u.y + Math.sin(a) * 26, a: a, k: u.k === 'player' ? u.guns[u.w].id : u.k, side: u.side });
    if (!u.side) this.alarm(u.x, u.y, 270);
  };
  P.alarm = function (x, y, r) {
    for (var i = 0; i < this.units.length; i++) {
      var e = this.units[i];
      if (e.side && !e.al && dist(e.x, e.y, x, y) < r) { e.al = 5; e.lx = x; e.ly = y; }
    }
  };
  P.hurt = function (u, d, src, by, from) {
    if (u.hp <= 0) return;
    var K = MR.KINDS[u.k];
    if (K.armour) { d *= src === 'shot' ? 0.05 : src === 'fire' ? 0.3 : src === 'stab' ? 0 : 1; if (d < 0.01) return; }
    if (u.k === 'player') {
      if (src !== 'gas') d *= this.dif().dmg;
      this.stats.taken += d; u.quiet = 0; this.mood(-d * 0.12);
    }
    u.hp -= d; u.hurt = 0.18;
    this.emit('hit', { x: u.x, y: u.y, id: u.id, p: u.k === 'player' ? 1 : 0, d: d, src: src, by: by, me: by === this.player.id ? 1 : 0, arm: K.armour ? 1 : 0, a: from });
    if (u.hp <= 0) {
      u.hp = 0;
      this.emit('die', { x: u.x, y: u.y, a: u.a, k: u.k, side: u.side, lv: u.lv, me: by === this.player.id ? 1 : 0 });
      if (K.armour) { this.props.push({ k: 'wreck', x: u.x, y: u.y, hot: 0, dead: 1, a: u.ha }); this.stats.tanks += u.side ? 1 : 0; this.blast(u.x, u.y, 105, 55, 2, 1); }
      else if (u.k === 'f') this.blast(u.x, u.y, 66, 48, 2, 0);
      if (this.over) return;
      if (u.k === 'player') { this.finish('lose', 'You were killed in action.'); return; }
      if (u.side) {
        this.stats.kills++; if (src === 'stab') this.stats.blade++; this.mood(u.k === 'o' ? 10 : K.armour ? 14 : 1.4);
        if (u.k === 'o') { this.supplies += 2; this.say('Officer down. +2 supplies.'); }
        if (this.rnd() < 0.2) this.picks.push({ k: this.rnd() < 0.6 ? 'ammo' : 'bombs', x: u.x, y: u.y, small: 1 });
      } else { this.stats.lost++; this.mood(K.armour ? -20 : -6); }
    }
  };
  P.mood = function (d) { this.morale = clamp(this.morale + d, 0, 100); };
  P.blast = function (x, y, r, dmg, side, big) {
    var i, m = this.map, blastLv = MR.LEVEL[m.at(x, y)] === 1 ? 1 : 0;
    this.emit('boom', { x: x, y: y, r: r, big: big ? 1 : 0 });
    for (i = 0; i < this.units.length; i++) {
      var u = this.units[i], d = dist(u.x, u.y, x, y);
      if (u.r) d = Math.max(0, d - u.r + R);
      if (u.hp <= 0 || d > r + R) continue;
      if (!m.los(x, y, u.x, u.y)) continue;
      var k = 1 - 0.75 * clamp(d / (r + R), 0, 1);
      if (u.lv !== blastLv) k *= 0.4;
      if (side === 0 && u.side === 0) k *= u.k === 'player' ? 0.25 : 0.15;
      if (side === 1 && u.side === 1) k *= 0.3;
      if (side === 2 && u.side === 0 && u.k !== 'player') k *= 0.5;
      this.hurt(u, dmg * k, 'blast', side === 0 ? this.player.id : 0, Math.atan2(y - u.y, x - u.x)); u.sup = 1;
    }
    var rr = r * 0.62, x0 = Math.floor((x - rr) / TS), x1 = Math.floor((x + rr) / TS), y0 = Math.floor((y - rr) / TS), y1 = Math.floor((y + rr) / TS);
    for (var ty = y0; ty <= y1; ty++) for (var tx = x0; tx <= x1; tx++) {
      var t = m.get(tx, ty), cd = dist(c(tx), c(ty), x, y), nt = -1;
      if (cd > rr) continue;
      if (t === T.WIRE || t === T.TREE) nt = T.MUD;
      else if (t === T.BAG) nt = T.RUBBLE;
      else if (t === T.BRICK && big) nt = T.RUBBLE;
      else if (t === T.MUD && big && cd < 27) nt = T.CRATER;
      if (nt >= 0) { m.set(tx, ty, nt); this.emit('tile', { x: tx, y: ty }); }
    }
    this.alarm(x, y, 260);
  };
  P.stepBullets = function (dt) {
    var m = this.map, out = [], L = MR.LEVEL;
    for (var i = 0; i < this.bullets.length; i++) {
      var b = this.bullets[i], live = true;
      for (var s = 0; s < 2 && live; s++) {
        b.x += b.vx * dt / 2; b.y += b.vy * dt / 2; b.go += 430 * dt;
        var t = m.at(b.x, b.y);
        if (L[t] === 0) b.out = 1;
        if (MR.OPAQUE[t] || (t === T.BAG && b.go > MR.LIP && b.bag !== 1 && !(b.bag = this.rnd() < 0.8 ? 0 : 1)) ||
            ((t === T.PROP || t === T.PROPT) && b.go > 60 && this.rnd() < 0.3) || (t === T.TREE && this.rnd() < 0.25)) {
          this.emit('puff', { x: b.x, y: b.y, k: t === T.WALL || t === T.BRICK ? 1 : 0 }); live = false; break;
        }
        for (var j = 0; j < this.units.length; j++) {
          var u = this.units[j];
          if (u.hp <= 0 || u.side === b.side || u.id === b.seen) continue;
          var d = dist(u.x, u.y, b.x, b.y);
          if (d < 34 && u.k !== 'player' && !u.r) u.sup = Math.min(1, u.sup + 0.12);
          if (d > (u.r || R) + 1) continue;
          b.seen = u.id;
          /* a shieldman's plate stops anything from the front except an armour-piercing round */
          if (u.k === 'h' && !b.p && Math.abs(MR.angDiff(u.a, Math.atan2(-b.vy, -b.vx))) < 0.95 && this.rnd() < 0.92) { this.emit('clang', { x: b.x, y: b.y }); live = false; break; }
          if (u.r) this.emit('clang', { x: b.x, y: b.y });
          var ut = m.at(u.x, u.y), hit = 1;
          if (u.lv === 1 && b.out && b.go > 70) hit = 0.42;
          else if (ut === T.CRATER) hit = 0.62;
          if (this.rnd() > hit) { this.emit('puff', { x: b.x, y: b.y, k: 2 }); continue; }
          if (b.own === this.player.id) this.stats.hits++;
          this.hurt(u, b.d * (b.p && u.r ? 5 : 1), 'shot', b.own, Math.atan2(-b.vy, -b.vx));
          if (u.side && !u.al) { u.al = 5; u.lx = u.x - b.vx * 0.2; u.ly = u.y - b.vy * 0.2; }
          live = false; break;
        }
        if (b.go > b.max) live = false;
      }
      if (live) out.push(b);
    }
    this.bullets = out;
  };
  P.toss = function (u, x, y) {
    var d = dist(u.x, u.y, x, y), max = 240;
    if (d > max) { x = u.x + (x - u.x) * max / d; y = u.y + (y - u.y) * max / d; }
    /* bombs do not pass through concrete */
    var m = this.map, lx = x, ly = y, ux = u.x, uy = u.y, hit = 0;
    m.ray(ux, uy, x, y, function (tx, ty, t) {
      if (MR.OPAQUE[t]) { hit = 1; return true; }
      lx = c(tx); ly = c(ty); return false;
    });
    if (hit) { x = lx; y = ly; }
    this.nades.push({ x0: u.x, y0: u.y, x: u.x, y: u.y, tx: x, ty: y, t: 0, fly: 0.35 + Math.min(d, max) / 420, fuse: 0.75, side: u.side });
    this.emit('toss', { x: u.x, y: u.y });
  };
  P.stepExplosives = function (dt) {
    var i, self = this;
    this.nades = this.nades.filter(function (n) {
      n.t += dt;
      var k = Math.min(1, n.t / n.fly);
      n.x = MR.lerp(n.x0, n.tx, k); n.y = MR.lerp(n.y0, n.ty, k);
      if (n.t < n.fly + n.fuse) return true;
      self.blast(n.x, n.y, 82, n.side ? 46 : 105, n.side, 0);
      return false;
    });
    this.shells = this.shells.filter(function (s) {
      s.t -= dt;
      if (s.t > 0) return true;
      self.blast(s.x, s.y, s.gas ? 40 : 84, s.gas ? 12 : 62, s.ally ? 0 : 2, !s.gas);
      if (s.gas) self.gas.push({ x: s.x, y: s.y, r: 20, max: 105 + self.rnd() * 40, t: 0, life: 17 });
      if (dist(s.x, s.y, self.player.x, self.player.y) < 190) self.mood(-2);
      return false;
    });
    this.charges = this.charges.filter(function (q) {
      q.t -= dt;
      var car = q.u ? self.byId(q.u) : null;
      if (car) { q.x = car.x + Math.cos(car.ha + q.oa) * 30; q.y = car.y + Math.sin(car.ha + q.oa) * 30; }
      if (q.t > 0) return true;
      if (q.u) { if (car) self.hurt(car, 280, 'sap', self.player.id); self.blast(q.x, q.y, 90, 70, 0, 1); return false; }
      self.blast(q.x, q.y, 120, 130, 0, 1);
      var o = self.objs[q.o], t = o && o.targets && o.targets[q.i];
      if (t) t.done = 1;
      for (i = 0; i < self.props.length; i++) {
        var p = self.props[i];
        if (p.hot && !p.dead && dist(p.x, p.y, q.x, q.y) < 5) {
          p.dead = 1;
          var tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS), lv = MR.LEVEL[self.map.get(tx, ty)];
          self.map.set(tx, ty, lv === 1 ? T.TRENCH : T.CRATER); self.emit('tile', { x: tx, y: ty });
          if (p.k === 'gas') self.gas.push({ x: p.x, y: p.y, r: 30, max: 170, t: 0, life: 16 });
        }
      }
      self.mood(6);
      return false;
    });
    var w = this.def.env.wind || [3, 4];
    this.gas = this.gas.filter(function (q) {
      q.t += dt; q.r = Math.min(q.max, q.r + dt * 26); q.x += w[0] * dt; q.y += w[1] * dt;
      return q.t < q.life;
    });
    this.flares = this.flares.filter(function (f) { f.t -= dt; f.y += 6 * dt; return f.t > 0; });
  };
  P.inGas = function (u) {
    for (var i = 0; i < this.gas.length; i++) {
      var q = this.gas[i];
      if (q.t < q.life - 1.5 && dist(q.x, q.y, u.x, u.y) < q.r * 0.85) return true;
    }
    return false;
  };
  P.lit = function (u) {
    if (u.fl > 0) return true;
    for (var i = 0; i < this.flares.length; i++) if (dist(this.flares[i].x, this.flares[i].y, u.x, u.y) < 260) return true;
    return false;
  };
  P.sightOn = function (u, e) {
    var s = MR.KINDS[u.k].sight;
    if (e.r) return s * 1.2;
    if ((this.def.env.time === 'night' || this.def.env.time === 'under') && !this.lit(e)) s *= u.side ? 0.46 : 0.75;
    return s;
  };
  P.findTarget = function (u) {
    var best = null, bd = 1e9;
    for (var i = 0; i < this.units.length; i++) {
      var e = this.units[i];
      if (e.side === u.side || e.hp <= 0) continue;
      var d = dist(e.x, e.y, u.x, u.y);
      if (d > this.sightOn(u, e)) continue;
      var k = d * (e.id === u.tgt ? 0.75 : 1) * (e.r && !MR.KINDS[u.k].bombs ? 2.2 : 1);
      if (k < bd && this.map.los(u.x, u.y, e.x, e.y)) { bd = k; best = e; }
    }
    return best;
  };

  /* ---------- Soldier AI ---------- */
  P.think = function (u) {
    var K = MR.KINDS[u.k], pl = this.player, e = this.findTarget(u), d = 0, i;
    if (e) {
      if (!u.tgt) u.ra = K.react * (0.7 + this.rnd() * 0.6) * (u.side ? 1 : 0.8);
      d = dist(u.x, u.y, e.x, e.y);
      u.tgt = e.id; u.lx = e.x; u.ly = e.y; u.al = 6; if (e === pl) this.spot = 4;
      u.see = d < K.range && this.map.clearShot(u.x, u.y, e.x, e.y) ? 1 : 0;
      if (u.side && u.k !== 's') for (i = 0; i < this.units.length; i++) {
        var f = this.units[i];
        if (f.side && !f.al && dist(f.x, f.y, u.x, u.y) < 170) { f.al = 5; f.lx = e.x; f.ly = e.y; }
      }
    } else { u.tgt = 0; u.see = 0; }
    /* get away from things about to explode */
    var danger = null, dd = 1e9, L = this.nades.concat(this.shells, this.charges);
    for (i = 0; i < L.length; i++) {
      var q = L[i], qx = q.tx === undefined ? q.x : q.tx, qy = q.ty === undefined ? q.y : q.ty, qd = dist(qx, qy, u.x, u.y);
      if (qd < 95 && qd < dd && !(q.fly && q.side === u.side && u.side)) { danger = [qx, qy]; dd = qd; }
    }
    if (danger && K.speed && this.rnd() < 0.55) {
      var n = Math.max(1, dd); u.ft = 0.5; u.fx = (u.x - danger[0]) / n; u.fy = (u.y - danger[1]) / n;
    }
    if (!K.speed) return;
    var o = this.objs[this.oi];
    if (u.side) {
      if (u.mode === 'assault') {
        var zx = u.hx, zy = u.hy;
        if (o && o.type === 'defend') { zx = o.x + u.sx; zy = o.y + u.sy; }
        else { zx = pl.x + u.sx * 0.5; zy = pl.y + u.sy * 0.5; }
        if (e && K.rush && u.see && d < K.rush) return this.halt(u);
        if (e && (u.k === 'a' || K.rush) && d < 230) return this.goTo(u, e.x, e.y);
        if (u.st <= 0) { u.adv = u.adv ? 0 : 1; u.st = u.adv ? 1.3 + this.rnd() * 1.4 : 1 + this.rnd() * 1.2; }
        if (u.see && !u.adv && d < K.range * 0.9) return this.halt(u);
        if (dist(u.x, u.y, zx, zy) < 34) return this.halt(u);
        return this.goTo(u, zx, zy);
      }
      if (e) {
        if (K.rush && u.see && d < K.rush) return this.halt(u);
        if (u.k === 'a' || K.rush || !u.see) return this.goTo(u, e.x, e.y);
        if (u.st <= 0) {
          u.st = 1.6 + this.rnd() * 2;
          if (this.rnd() < 0.5) {
            var sx = u.x + (this.rnd() - 0.5) * 170, sy = u.y + (this.rnd() - 0.5) * 130, t = this.map.at(sx, sy);
            if (!MR.SOLID[t] && (MR.LEVEL[t] === 1) === (u.lv === 1)) { u.rp = 0; return this.goTo(u, sx, sy); }
          }
          this.halt(u);
        }
        return;
      }
      if (u.al > 0 && dist(u.x, u.y, u.hx, u.hy) < 380) return this.goTo(u, u.lx, u.ly);
      u.al = 0;
      if (dist(u.x, u.y, u.hx, u.hy) > 30) this.goTo(u, u.hx, u.hy); else this.halt(u);
      return;
    }
    /* friendly section */
    var ox, oy;
    if (this.order === 'hold') { ox = u.hx; oy = u.hy; }
    else {
      var ang = u.id * 2.4, rad = 52 + (u.id % 3) * 26;
      ox = pl.x + Math.cos(ang) * rad; oy = pl.y + Math.sin(ang) * rad;
      var ot = this.map.at(ox, oy);
      if (MR.SOLID[ot] || (pl.lv === 1) !== (MR.LEVEL[ot] === 1)) { ox = pl.x; oy = pl.y; }
    }
    var far = dist(u.x, u.y, ox, oy);
    if (u.see && far < 250) { if (u.st <= 0) { u.st = 1; this.halt(u); } return; }
    if (far > 46) this.goTo(u, ox, oy); else this.halt(u);
  };
  /* Bearing to where a moving target will be when the round arrives. */
  P.lead = function (u, e, k) {
    var t = dist(u.x, u.y, e.x, e.y) / 860 * k;
    return Math.atan2(e.y + e.vy * t - u.y, e.x + e.vx * t - u.x);
  };
  /* Landships: follow a fixed lane, cross trenches, flatten wire, bags and trees. */
  P.stepTank = function (u, dt) {
    var pl = this.player, m = this.map, o = this.objs[this.oi], go = u.wi < u.way.length, i, x, y;
    if (u.sap > 0) u.sap -= dt;
    if (!u.side) go = go && o && o.type === 'escort' && dist(u.x, u.y, pl.x, pl.y) < 300 && !(pl.use > 0 && this.avail && this.avail.k === 'repair');
    u.mv = 0;
    if (go) {
      var wx = u.way[u.wi], wy = u.way[u.wi + 1], d = dist(u.x, u.y, wx, wy);
      if (d < 8) u.wi += 2;
      else {
        var da = MR.angDiff(u.ha, Math.atan2(wy - u.y, wx - u.x)), s = MR.KINDS[u.k].drive * dt;
        u.ha += clamp(da, -0.9 * dt, 0.9 * dt);
        if (Math.abs(da) < 0.35) { u.x += (wx - u.x) / d * s; u.y += (wy - u.y) / d * s; u.mv = 1; u.walk += s; }
        for (i = 0; i < 9; i++) {
          x = Math.floor((u.x + (i % 3 - 1) * 28) / TS); y = Math.floor((u.y + (Math.floor(i / 3) - 1) * 28) / TS);
          var t = m.get(x, y), nt = t === T.WIRE || t === T.TREE ? T.MUD : t === T.BAG || t === T.BRICK ? T.RUBBLE : -1;
          if (nt >= 0) { m.set(x, y, nt); this.emit('tile', { x: x, y: y }); this.emit('puff', { x: c(x), y: c(y), k: 0 }); }
        }
      }
    }
    /* men on the surface are shouldered aside, men in a trench are passed over */
    for (i = 0; i < this.units.length; i++) {
      var v = this.units[i]; if (v === u || v.hp <= 0 || v.lv || v.r) continue;
      var ax = v.x - u.x, ay = v.y - u.y, q = Math.sqrt(ax * ax + ay * ay), lim = u.r + 9;
      if (q < lim && q > 0.1) this.move(v, ax / q * Math.min(3, lim - q), ay / q * Math.min(3, lim - q));
    }
    var e = this.byId(u.tgt); u.bomb -= dt;
    if (e && u.bomb <= 0 && u.ra <= 0 && !(u.side && this.calm > 0)) {
      var ed = dist(e.x, e.y, u.x, u.y);
      if (ed > 130 && ed < 420) {
        u.bomb = 5 + this.rnd() * 2.5;
        this.shells.push({ x: e.x + e.vx * 0.5 + (this.rnd() - 0.5) * 50, y: e.y + e.vy * 0.5 + (this.rnd() - 0.5) * 50, t: 1.5, m: 1.5, gas: 0, ally: u.side ? 0 : 1 });
        this.emit('cannon', { x: u.x + Math.cos(u.a) * 48, y: u.y + Math.sin(u.a) * 48, a: u.a });
      }
    }
  };
  P.stepUnits = function (dt) {
    this.spot = Math.max(0, this.spot - dt);
    var D = this.dif(), pl = this.player, i, u, m01 = this.morale / 100;
    for (i = 1; i < this.units.length; i++) {
      u = this.units[i];
      if (u.hp <= 0) continue;
      var K = MR.KINDS[u.k];
      u.th -= dt; u.cd -= dt; u.rp -= dt; u.ra -= dt; u.st -= dt; u.bomb -= dt; u.ft -= dt;
      u.al = Math.max(0, u.al - dt); u.fl = Math.max(0, u.fl - dt); u.hurt = Math.max(0, u.hurt - dt); u.sup = Math.max(0, u.sup - dt * 0.5);
      if (u.th <= 0) {
        var asleep = u.side && !u.al && u.mode === 'guard' && dist(u.x, u.y, pl.x, pl.y) > 900;
        u.th = asleep ? 1.2 : 0.2 + this.rnd() * 0.14;
        this.think(u);
      }
      var mv = 0, bx = u.x, by = u.y;
      if (u.r) this.stepTank(u, dt);
      else if (u.ft > 0) mv = this.move(u, u.fx * K.speed * 1.2 * dt, u.fy * K.speed * 1.2 * dt);
      else if (K.speed) mv = this.follow(u, dt, K.speed * (1 - u.sup * 0.3) * (!u.side && u.pi < u.path.length && dist(u.x, u.y, pl.x, pl.y) > 200 ? 1.25 : 1));
      if (!u.r) u.mv = mv > dt * 12 ? 1 : 0;
      if (K.mortar && u.bomb <= 0 && this.spot > 0 && !this.calm) {
        var md = dist(pl.x, pl.y, u.x, u.y);
        if (md > 130 && md < 640) {
          u.bomb = 5.5 + this.rnd() * 2.5;
          this.shells.push({ x: pl.x + pl.vx * 0.7 + (this.rnd() - 0.5) * 90, y: pl.y + pl.vy * 0.7 + (this.rnd() - 0.5) * 90, t: 2.1, m: 2.1, gas: 0 });
          this.emit('thump', { x: u.x, y: u.y });
        }
      }
      if (K.calls && u.bomb <= 0 && u.tgt && u.ra <= 0 && !(u.side && this.calm > 0)) {
        var ce = this.byId(u.tgt), cd2 = ce ? dist(ce.x, ce.y, u.x, u.y) : 0;
        if (ce && ce.hp > 0 && cd2 > 120 && cd2 < this.sightOn(u, ce) && this.map.los(u.x, u.y, ce.x, ce.y)) {
          u.bomb = K.calls * (0.85 + this.rnd() * 0.3);
          this.shells.push({ x: ce.x + ce.vx * 0.6 + (this.rnd() - 0.5) * 110, y: ce.y + ce.vy * 0.6 + (this.rnd() - 0.5) * 110, t: 2.5, m: 2.5, gas: 0 });
          this.emit('spot', { x: u.x, y: u.y, tx: this.shells[this.shells.length - 1].x, ty: this.shells[this.shells.length - 1].y });
          if (!this.called) { this.called = 1; this.say('An observer has your position. Keep moving, or find him.'); }
        }
      }
      u.vx = MR.lerp(u.vx, (u.x - bx) / dt, 0.2); u.vy = MR.lerp(u.vy, (u.y - by) / dt, 0.2);
      var e = this.byId(u.tgt), want = null;
      if (e && e.hp > 0) want = this.lead(u, e, u.side ? D.lead : 0.7);
      else if (u.mv && u.pi < u.path.length) want = Math.atan2(u.path[u.pi + 1] - u.y, u.path[u.pi] - u.x);
      else if (u.al > 0) want = Math.atan2(u.ly - u.y, u.lx - u.x);
      if (want !== null) { var da = MR.angDiff(u.a, want), tr = (K.turn || 8) * dt; u.a += clamp(da, -tr, tr); }
      if (e && e.hp > 0 && u.ra <= 0 && !(u.side && this.calm > 0)) {
        var d = dist(e.x, e.y, u.x, u.y);
        if (K.flame) {
          if (u.cd <= 0 && d < K.range + 14 && Math.abs(MR.angDiff(u.a, want)) < 0.3 && this.map.los(u.x, u.y, e.x, e.y)) {
            u.cd = 0.2; u.fl = 0.8; this.emit('flame', { x: u.x + Math.cos(u.a) * 22, y: u.y + Math.sin(u.a) * 22, a: u.a, r: K.range });
            for (var fi = 0; fi < this.units.length; fi++) {
              var fv = this.units[fi], fd = dist(fv.x, fv.y, u.x, u.y);
              if (fv.side === u.side || fv.hp <= 0 || fd > K.range + (fv.r || 8) || Math.abs(MR.angDiff(u.a, Math.atan2(fv.y - u.y, fv.x - u.x))) > 0.34 || !this.map.los(u.x, u.y, fv.x, fv.y)) continue;
              this.hurt(fv, K.flame * (fv.lv !== u.lv ? 0.5 : 1), 'fire', u.id, Math.atan2(u.y - fv.y, u.x - fv.x));
              if (this.over) return;
            }
          }
        } else if (K.melee && d < 32 && u.lv === e.lv) {
          if (u.cd <= 0) { u.cd = 0.85; this.emit('stab', { x: e.x, y: e.y }); this.hurt(e, K.melee, 'stab', u.id, Math.atan2(u.y - e.y, u.x - e.x)); }
        } else if (K.bombs && u.bomb <= 0 && d > 95 && d < 235 && this.map.los(u.x, u.y, e.x, e.y)) {
          u.bomb = 6 + this.rnd() * 4; this.toss(u, e.x + (this.rnd() - 0.5) * 60, e.y + (this.rnd() - 0.5) * 60);
        } else if (u.see && u.cd <= 0 && Math.abs(MR.angDiff(u.a, want)) < 0.2 && this.map.clearShot(u.x, u.y, e.x, e.y)) {
          var sp = K.spread * (1 + u.sup * 1.4 + (u.mv ? 0.8 : 0)) * (u.side ? D.spread : 1.45 - 0.7 * m01);
          this.fire(u, u.a, K, sp, K.dmg);
          if (K.burst) { if (--u.bl <= 0) { u.bl = K.burst; u.cd = K.pause * (0.8 + this.rnd() * 0.5); } else u.cd = K.rate; }
          else u.cd = K.rate * (0.85 + this.rnd() * 0.4);
        }
      }
      if (u.k === 'medic') {
        var self = this;
        this.units.forEach(function (f) {
          if (!f.side && !f.r && f.hp > 0 && f.hp < f.max && f.id !== u.id && dist(f.x, f.y, u.x, u.y) < 85) f.hp = Math.min(f.max, f.hp + (f === self.player ? 2.2 : 3) * dt);
        });
      }
      if (this.map.at(u.x, u.y) === T.WIRE && u.mv) this.hurtWire(u, 3, dt);
    }
    /* keep bodies from stacking */
    for (i = 1; i < this.units.length; i++) {
      u = this.units[i];
      if (u.hp <= 0 || !MR.KINDS[u.k].speed) continue;
      for (var j = 0; j < this.units.length; j++) {
        var v = this.units[j];
        if (v === u || v.hp <= 0) continue;
        var ax = u.x - v.x, ay = u.y - v.y, q = ax * ax + ay * ay;
        if (q < 440 && q > 0.01) { q = Math.sqrt(q); this.move(u, ax / q * 38 * dt, ay / q * 38 * dt); }
      }
    }
    var p0 = pl;
    this.units = this.units.filter(function (x) { return x.hp > 0 || x === p0; });
  };
  P.hurtWire = function (u, dps, dt) {
    u.hp = Math.max(1, u.hp - dps * dt);
    if (this.rnd() < dt * 2) this.emit('wire', { x: u.x, y: u.y });
  };

  /* ---------- Player ---------- */
  P.autoTarget = function (range, face, min) {
    var p = this.player, best = null, bs = 1e9;
    for (var i = 1; i < this.units.length; i++) {
      var e = this.units[i];
      if (!e.side || e.hp <= 0) continue;
      var d = dist(e.x, e.y, p.x, p.y);
      if (d > range || d < (min || 0) || d > this.sightOn(p, e)) continue;
      var s = d * (this.map.clearShot(p.x, p.y, e.x, e.y) ? 1 : 2.4);
      if (face !== null) s *= 1 + 0.35 * Math.abs(MR.angDiff(face, Math.atan2(e.y - p.y, e.x - p.x)));
      if (e.id === p.tgt) s *= 0.8;
      if (e.r) s *= 2.5; /* rifles are wasted on armour: prefer the men around it */
      if (s < bs && this.map.los(p.x, p.y, e.x, e.y)) { bs = s; best = e; }
    }
    return best;
  };
  P.reloadTime = function (w) { return w.reload * (1 - 0.1 * (this.up.drill || 0)) * (1.25 - this.morale / 100 * 0.45); };
  P.reload = function () {
    var p = this.player, gun = p.guns[p.w], w = this.weapon();
    if (p.rl > 0 || gun.mag >= w.mag || gun.res === 0) return false;
    p.rl = p.rlm = this.reloadTime(w); this.emit('reload'); return true;
  };
  P.swap = function () { var p = this.player; p.w = p.w ? 0 : 1; p.rl = 0; p.cd = Math.max(p.cd, 0.25); this.emit('swap'); };
  /* Pushing into the edge of an opening slides round the corner instead of sticking. */
  P.corner = function (p, dx, dy, sp) {
    var m = this.map, here = m.at(p.x, p.y);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.8) return 0;
    for (var k = 8; k <= 26; k += 6) for (var s = -1; s < 2; s += 2) {
      var x = p.x - dy * s * k, y = p.y + dx * s * k;
      if (m.canStep(here, m.at(x, y)) && m.canStep(m.at(x, y), m.at(x + dx * 24, y + dy * 24)) &&
          m.canStep(m.at(x, y), m.at(x + dx * 24 - dy * s * 9, y + dy * 24 + dx * s * 9))) return this.move(p, -dy * s * sp * 0.85, dx * s * sp * 0.85);
    }
    return 0;
  };
  /* Someone shoving at a trench wall is looking for the way out: show the ladder. */
  P.wallHint = function (p, dx, dy, stuck, dt) {
    var m = this.map, t = m.at(p.x + dx * 26, p.y + dy * 26), best = null, bs = 1e9;
    if (!stuck || p.lv !== 1 || MR.LEVEL[t] !== 0 || t === T.ROCK || t === T.WALL) { p.shove = Math.max(0, (p.shove || 0) - dt * 2); return; }
    p.shove = (p.shove || 0) + dt;
    if (p.shove < 0.6) return;
    p.shove = 0;
    for (var y = 0; y < m.h; y++) for (var x = 0; x < m.w; x++) if (m.get(x, y) === T.RAMP) {
      var ex = c(x) - p.x, ey = c(y) - p.y, d = Math.sqrt(ex * ex + ey * ey) - (ex * dx + ey * dy) * 0.4;
      if (d < bs) { bs = d; best = { x: c(x), y: c(y), t: 5 }; }
    }
    if (!best) return;
    if (!this.hint) this.say('Too steep to climb. Follow the arrow to a ladder.');
    this.hint = best;
  };
  P.stepPlayer = function (dt, inp) {
    var p = this.player, w = this.weapon(), gun = p.guns[p.w], mx = inp.mx || 0, my = inp.my || 0, ml = Math.sqrt(mx * mx + my * my);
    if (ml > 1) { mx /= ml; my /= ml; ml = 1; }
    p.cd -= dt; p.fl = Math.max(0, p.fl - dt); p.hurt = Math.max(0, p.hurt - dt); p.quiet += dt;
    var here = this.map.at(p.x, p.y), sp = MR.KINDS.player.speed * MR.SPEED[here] * w.move * dt;
    p.mv = 0;
    var bx = p.x, by = p.y;
    if (ml > 0.08) {
      var went = this.move(p, mx * sp, my * sp);
      if (went < sp * ml * 0.5) went += this.corner(p, mx / ml, my / ml, sp * ml);
      p.mv = went > dt * 10 ? 1 : 0;
      this.wallHint(p, mx / ml, my / ml, went < sp * ml * 0.3, dt);
    }
    p.vx = MR.lerp(p.vx, (p.x - bx) / dt, 0.2); p.vy = MR.lerp(p.vy, (p.y - by) / dt, 0.2);
    if (here === T.WIRE && p.mv) { this.hurtWire(p, 5, dt); p.quiet = 0; }
    var face = ml > 0.2 ? Math.atan2(my, mx) : p.a, want = null, e = null;
    if (inp.aim !== null && inp.aim !== undefined) {
      want = inp.aim;
      if (!inp.noAssist) {
        var bestA = 0.17;
        for (var i = 1; i < this.units.length; i++) {
          var f = this.units[i];
          if (!f.side || dist(f.x, f.y, p.x, p.y) > w.range) continue;
          var fa = this.lead(p, f, 0.9), df = Math.abs(MR.angDiff(inp.aim, fa));
          if (df < bestA && this.map.los(p.x, p.y, f.x, f.y)) { bestA = df; want = fa; e = f; }
        }
      }
      p.tgt = e ? e.id : 0;
    } else {
      e = this.autoTarget(w.range, face);
      p.tgt = e ? e.id : 0;
      want = e ? this.lead(p, e, 0.9) : ml > 0.2 ? face : null;
    }
    if (want !== null) { var da = MR.angDiff(p.a, want), tr = 16 * dt; p.a += clamp(da, -tr, tr); }
    if (inp.swap) { this.swap(); w = this.weapon(); gun = p.guns[p.w]; }
    if (inp.reload) this.reload();
    if (p.rl > 0) {
      p.rl -= dt;
      if (p.rl <= 0) {
        var need = w.mag - gun.mag, got = gun.res < 0 ? need : Math.min(need, gun.res);
        gun.mag += got; if (gun.res > 0) gun.res -= got;
        this.emit('loaded');
      }
    }
    /* a quick tap during the bolt cycle still counts */
    p.fb = inp.tap ? 0.3 : Math.max(0, (p.fb || 0) - dt);
    if ((inp.fire || p.fb > 0) && p.cd <= 0) {
      var foe = null, fd = 40;
      for (var j = 1; j < this.units.length; j++) {
        var z = this.units[j], zd = z.side ? dist(z.x, z.y, p.x, p.y) : 99;
        if (zd < fd && !z.r && this.map.los(p.x, p.y, z.x, z.y)) { fd = zd; foe = z; }
      }
      if (foe) {
        p.cd = 0.5; p.fb = 0; p.a = Math.atan2(foe.y - p.y, foe.x - p.x); this.emit('stab', { x: foe.x, y: foe.y, p: 1 }); this.hurt(foe, 75 + 25 * (this.up.blade || 0), 'stab', p.id);
      } else if (p.rl <= 0) {
        if (gun.mag > 0) {
          if (want === null || Math.abs(MR.angDiff(p.a, want)) < 0.3) {
            gun.mag--; p.cd = w.rate; p.fb = 0; this.stats.shots++;
            this.fire(p, p.a, w, w.spread * (1.35 - 0.6 * this.morale / 100) * (p.mv ? 1.5 : 1), w.dmg);
            if (gun.mag === 0) this.reload();
          }
        } else if (!this.reload()) {
          if (gun.res === 0 && p.w === 0) { this.swap(); this.say('Out of ammunition. Drew the revolver.'); }
        }
      }
    }
    if (inp.nade) {
      if (this.nadesLeft > 0) {
        var gx, gy;
        if (inp.nade === true) {
          var ne = this.autoTarget(240, p.a, MR.NADE_MIN); /* never at a man close enough for the blast to reach you */
          gx = ne ? ne.x : p.x + Math.cos(p.a) * 170; gy = ne ? ne.y : p.y + Math.sin(p.a) * 170;
        } else { gx = p.x + inp.nade.x; gy = p.y + inp.nade.y; }
        this.nadesLeft--; this.toss(p, gx, gy);
      } else this.emit('empty');
    }
    if (inp.order) {
      this.order = this.order === 'follow' ? 'hold' : 'follow';
      if (this.order === 'hold') this.units.forEach(function (u) { if (!u.side) { u.hx = u.x; u.hy = u.y; } });
      this.emit('whistle'); this.say(this.order === 'hold' ? 'Section: hold here.' : 'Section: on me.');
    }
    /* gas and recovery */
    var cap = 8 * (1 + 0.4 * (this.up.mask || 0));
    p.gas = this.inGas(p) ? 1 : 0;
    if (p.gas) {
      this.air = Math.max(0, this.air - dt / cap); this.mood(-0.8 * dt);
      if (this.air <= 0) { p.gt = (p.gt || 0) + dt; if (p.gt > 0.5) { p.gt = 0; this.hurt(p, 6, 'gas'); } }
    } else this.air = Math.min(1, this.air + dt / 5);
    if (p.quiet > 6 && p.hp > 0 && p.hp < p.max * (0.45 + 0.15 * (this.up.grit || 0))) p.hp += (4 + 2 * (this.up.grit || 0)) * dt;
    for (var fr = 0; fr < this.props.length; fr++) if (this.props[fr].k === 'fire' && dist(this.props[fr].x, this.props[fr].y, p.x, p.y) < 24) { p.bt = (p.bt || 0) + dt; if (p.bt > 0.4) { p.bt = 0; this.hurt(p, 5, 'fire'); } }
    if (this.hint && ((this.hint.t -= dt) <= 0 || p.lv !== 1)) this.hint = null;
    this.stepUse(dt, inp.use);
    this.stepPicks();
  };
  P.stepPicks = function () {
    var p = this.player, self = this;
    this.picks = this.picks.filter(function (k) {
      if (dist(k.x, k.y, p.x, p.y) > 28) return true;
      var gun = p.guns[0], mx = self.maxRes(gun.id);
      if (k.k === 'ammo') {
        if (gun.res >= mx) return true;
        gun.res = Math.min(mx, gun.res + Math.ceil(MR.WEAPONS[gun.id].mag * (k.small ? 1 : 3))); self.say('Ammunition');
      } else if (k.k === 'aid') {
        if (p.hp >= p.max) return true;
        p.hp = Math.min(p.max, p.hp + 50); self.say('Field dressing: +50 health');
      } else if (k.k === 'bombs') {
        if (self.nadesLeft >= self.maxNades()) return true;
        self.nadesLeft = Math.min(self.maxNades(), self.nadesLeft + (k.small ? 1 : 2)); self.say('Grenades');
      } else if (k.k === 'supply') { self.supplies += 2; self.say('Supply crate: +2 supplies'); }
      else if (k.k === 'mask') { if (self.air >= 1) return true; self.air = 1; self.say('Fresh mask filter'); }
      else if (k.k === 'rum') { self.mood(20); self.say('Rum ration: +20 morale'); }
      self.emit('pick', { k: k.k, x: k.x, y: k.y });
      return false;
    });
  };
  /* What the USE button would do right now. */
  P.usable = function () {
    var p = this.player, o = this.objs[this.oi], i, best = null, bd = 1e9;
    if (o && (o.type === 'destroy' || o.type === 'rescue')) for (i = 0; i < o.targets.length; i++) {
      var t = o.targets[i], d = dist(t.x, t.y, p.x, p.y);
      if (!t.done && !t.set && d < (o.type === 'destroy' ? 66 : 50)) return { k: o.type, key: o.type + i, i: i, hold: o.type === 'destroy' ? 1.5 : 1.3, label: o.type === 'destroy' ? 'Set charge' : 'Treat', x: t.x, y: t.y };
    }
    for (i = 1; i < this.units.length; i++) {
      var tk = this.units[i]; if (!tk.r || tk.hp <= 0 || p.lv || dist(tk.x, tk.y, p.x, p.y) > tk.r + 34) continue;
      if (tk.side && tk.sap <= 0) return { k: 'sap', key: 'sap' + tk.id, i: tk.id, hold: 0.9, label: 'Plant charge', x: tk.x, y: tk.y };
      if (!tk.side && tk.hp < tk.max * 0.95) return { k: 'repair', key: 'fix' + tk.id, i: tk.id, hold: 1.4, label: 'Repair', x: tk.x, y: tk.y };
    }
    for (i = 0; i < this.props.length; i++) {
      var q = this.props[i];
      if (q.k === 'depot' && dist(q.x, q.y, p.x, p.y) < 74) return { k: 'depot', key: 'depot' + i, hold: 0, label: 'Supplies', x: q.x, y: q.y };
    }
    var tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS);
    for (var y = ty - 2; y <= ty + 2; y++) for (var x = tx - 2; x <= tx + 2; x++) {
      var tt = this.map.get(x, y), dd = dist(c(x), c(y), p.x, p.y);
      if (dd > 62 || dd > bd) continue;
      if (tt === T.RUBBLE && this.supplies > 0 && dd > 34) { best = { k: 'build', key: 'b' + x + ',' + y, hold: 1.1, label: 'Rebuild (1)', x: c(x), y: c(y) }; bd = dd; }
      else if (tt === T.WIRE) { best = { k: 'cut', key: 'w' + x + ',' + y, hold: 0.9, label: 'Cut wire', x: c(x), y: c(y) }; bd = dd; }
    }
    return best;
  };
  P.stepUse = function (dt, held) {
    var p = this.player, u = this.usable();
    this.avail = u;
    if (!held || !u) { p.use = 0; p.uk = held ? p.uk : ''; return; }
    if (p.uk === 'done' ) return; /* released button required between uses */
    if (p.uk !== u.key) { p.uk = u.key; p.use = 0; }
    p.use += dt;
    if (p.use < u.hold) return;
    p.use = 0; p.uk = 'done';
    var o = this.objs[this.oi], tx = Math.floor(u.x / TS), ty = Math.floor(u.y / TS);
    if (u.k === 'depot') { if (o && o.type === 'depot') o.prog = 1; this.emit('depot'); }
    else if (u.k === 'destroy') { o.targets[u.i].set = 1; this.charges.push({ x: u.x, y: u.y, t: 4, o: this.oi, i: u.i }); this.emit('charge'); this.say('Charge set. Get clear!'); }
    else if (u.k === 'sap') {
      var tk = this.byId(u.i); tk.sap = 7;
      this.charges.push({ x: p.x, y: p.y, t: 2.6, u: u.i, oa: Math.atan2(p.y - tk.y, p.x - tk.x) - tk.ha }); this.emit('charge'); this.say('Charge on the hull. Run!');
    } else if (u.k === 'repair') { var bt = this.byId(u.i); bt.hp = Math.min(bt.max, bt.hp + 110); p.uk = ''; this.emit('cut'); }
    else if (u.k === 'rescue') {
      o.targets[u.i].done = 1; this.mood(8);
      var n = this.add('pal', u.x, u.y, 0); n.hp = 50; this.emit('pick', { k: 'aid', x: u.x, y: u.y }); this.say('He\'s up. He joins your section.');
    } else if (u.k === 'cut') { this.map.set(tx, ty, T.MUD); this.emit('tile', { x: tx, y: ty }); this.emit('cut'); }
    else if (u.k === 'build') {
      for (var i = 0; i < this.units.length; i++) if (Math.abs(this.units[i].x - u.x) < TS / 2 + R && Math.abs(this.units[i].y - u.y) < TS / 2 + R) { this.say('Someone is standing there.'); return; }
      this.supplies--; this.map.set(tx, ty, T.BAG); this.emit('tile', { x: tx, y: ty }); this.emit('cut');
    }
  };
  P.buy = function (id) {
    var it = MR.SHOP.filter(function (s) { return s.id === id; })[0], p = this.player, i;
    if (!it || this.supplies < it.cost) return 'Not enough supplies';
    if (id === 'ammo') {
      var full = p.guns.every(function (q) { var r = this.maxRes(q.id); return q.mag >= MR.WEAPONS[q.id].mag && (r < 0 || q.res >= r); }, this);
      if (full) return 'Pouches are already full';
      for (i = 0; i < p.guns.length; i++) { p.guns[i].res = this.maxRes(p.guns[i].id); p.guns[i].mag = MR.WEAPONS[p.guns[i].id].mag; }
      p.rl = 0;
    } else if (id === 'bombs') { if (this.nadesLeft >= this.maxNades()) return 'Bomb bag is already full'; this.nadesLeft = this.maxNades(); }
    else if (id === 'aid') { if (p.hp >= p.max && this.air >= 1) return 'You are not wounded'; p.hp = Math.min(p.max, p.hp + 70); this.air = 1; }
    else if (id === 'rum') { if (this.morale >= 100) return 'Morale is already at its best'; this.mood(25); }
    else if (id === 'men' || id === 'gunner') {
      if (this.section() >= 8) return 'Your section is at full strength';
      if (id === 'gunner') this.add('lg', p.x + 1, p.y, 0);
      else { this.add('pal', p.x - 1, p.y, 0); this.add('pal', p.x + 1, p.y, 0); }
    }
    this.supplies -= it.cost; this.emit('buy');
    return '';
  };

  P.section = function () { return this.units.filter(function (u) { return !u.side && u.k !== 'player' && !u.r; }).length; };

  /* ---------- Objectives ---------- */
  P.nextObjective = function () {
    var old = this.objs[this.oi];
    if (old) { this.emit('objdone', { s: old.text }); this.mood(12); this.supplies += 1; }
    this.oi++;
    var o = this.objs[this.oi];
    if (!o) { this.finish('win', ''); return; }
    o.t = 0; this.shellT = 3.5; this.gasT = 1; this.flareT = 5;
    if (o.way) this.units.forEach(function (u) { if (u.r && !u.side) { u.way = o.way; u.wi = 0; } });
    this.emit('obj', { s: o.text });
    for (var i = 0; i < o.say.length; i++) this.say(o.say[i]);
    if (old) this.emit('checkpoint');
  };
  P.finish = function (r, why) {
    if (this.over) return;
    this.over = r; this.why = why; this.emit(r);
  };
  P.zone = function (o) {
    var n = { us: 0, them: 0, me: 0 };
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.hp <= 0 || dist(u.x, u.y, o.x, o.y) > o.r) continue;
      if (u.side) n.them++; else { n.us++; if (!i) n.me = 1; }
    }
    return n;
  };
  P.focus = function () { /* where the objective marker should point */
    var o = this.objs[this.oi], p = this.player, best = null, bd = 1e9;
    if (!o) return null;
    if (o.targets) {
      o.targets.forEach(function (t) { var d = dist(t.x, t.y, p.x, p.y); if (!t.done && !t.set && d < bd) { bd = d; best = t; } });
      return best;
    }
    if (o.type === 'escort') return this.units.filter(function (u) { return u.r && !u.side; })[0] || null;
    if (o.type === 'kill') { for (var i = 1; i < this.units.length; i++) if (this.units[i].tag === o.tag) return this.units[i]; return null; }
    return o;
  };
  P.tagged = function (tag) { return this.units.filter(function (u) { return u.tag === tag; }).length; };
  P.spawn = function (w) {
    for (var i = 0; i < w.k.length; i++) {
      if (w.k[i] === 'k') { var t = this.add('k', w.x, w.y, 1); t.tag = w.tag; t.way = w.way || []; t.mode = 'assault'; t.al = 6; if (w.hp) t.max = t.hp = t.hp * w.hp; continue; }
      var s = this.map.nearestOpen(Math.floor(w.x / TS) + (i % 3) - 1, Math.floor(w.y / TS) + Math.floor(i / 3));
      var u = this.add(w.k[i], c(s[0]), c(s[1]), 1);
      u.mode = 'assault'; u.tag = w.tag || ''; u.sx = (this.rnd() - 0.5) * 160; u.sy = (this.rnd() - 0.5) * 60; u.adv = 1; u.st = 2 + this.rnd() * 2;
    }
    this.emit('wave');
  };
  /* Last Stand: waves with a budget that grows, buying nastier men as it goes. */
  P.stepStand = function (dt, o) {
    var foes = 0, i; for (i = 1; i < this.units.length; i++) if (this.units[i].side) foes++;
    o.wt -= dt;
    if (!foes && this.waveN && !o.calm) { o.calm = 1; o.wt = Math.min(o.wt, 9); this.supplies += this.waveN % 5 ? 1 : 3; this.mood(8); this.emit('objdone', { s: '' }); this.say('Wave ' + this.waveN + ' broken. +' + (this.waveN % 5 ? '1 supply.' : '3 supplies.')); }
    if (o.wt > 0) return;
    var n = ++this.waveN, left = 2.5 + n * 1.5, xs = [6, 12, 19], cost = { r: 1, a: 1.5, g: 1.6, h: 2, f: 2.6, x: 1.8 }, from = { r: 1, a: 2, g: 3, h: 4, f: 6, x: 5 }, group = ['', '', ''], g = 0;
    o.calm = 0; o.wt = 26 + Math.min(16, n); o.shell = n > 4 && n % 3 === 0 ? 1 : 0;
    if (n % 8 === 0) { left -= 6; i = n % 16 ? 7 : 18; this.spawn({ k: 'k', x: c(i), y: c(4), tag: '', way: pix([[i, 13], [12, 16]]) }); this.say('Landship on the wire! Bombs, or a charge on the hull.'); }
    if (n % 5 === 0) { left -= 3; group[1] += 'o'; }
    while (left >= 1 && this.units.length + group.join('').length < 40) {
      var ks = 'rrraaghhfx'.split('').filter(function (k) { return n >= from[k] && cost[k] <= left; }), k = ks[Math.floor(this.rnd() * ks.length)];
      if (!k) break; left -= cost[k]; group[g++ % (n < 3 ? 1 : n < 6 ? 2 : 3)] += k;
    }
    var off = Math.floor(this.rnd() * 3), self = this;
    group.forEach(function (s, q) { if (s) self.spawn({ k: s, x: c(xs[(q + off) % 3]), y: c(3) }); });
    if (n % 2 === 0) { var pk = ['ammo', 'aid', 'bombs', 'rum'][Math.floor(this.rnd() * 4)], at = this.map.nearestOpen(8 + Math.floor(this.rnd() * 10), Math.floor(o.y / TS)); this.picks.push({ k: pk, x: c(at[0]), y: c(at[1]) }); }
    this.emit('standwave', { n: n });
  };
  P.stepObjective = function (dt) {
    var o = this.objs[this.oi], p = this.player, self = this, z;
    if (!o || this.over) return;
    o.t += dt;
    o.waves.forEach(function (w) {
      if (w.done || o.t < w.at) return;
      w.done = 1;
      if (self.units.length > 44 && !w.tag) return;
      self.spawn(w);
    });
    if (o.limit && o.t > o.limit) { this.finish('lose', 'You did not get out in time.'); return; }
    var done = false;
    if (o.type === 'depot') done = o.prog > 0;
    else if (o.type === 'reach') done = dist(p.x, p.y, o.x, o.y) < o.r;
    else if (o.type === 'capture') {
      z = this.zone(o); o.con = z.us && z.them ? 1 : 0;
      if (z.me && !z.them) o.prog += dt * (1 + 0.12 * Math.min(4, z.us - 1)) / o.time;
      else if (!z.us) o.prog = Math.max(0, o.prog - dt * 0.05);
      done = o.prog >= 1;
      if (done) this.emit('capture');
    } else if (o.type === 'escort') {
      var bess = this.focus();
      if (!bess) { this.finish('lose', 'The landship was lost.'); return; }
      o.prog = o.way.length ? bess.wi / o.way.length : 1; done = bess.wi >= o.way.length;
    } else if (o.type === 'defend' || o.type === 'stand') {
      if (o.type === 'stand') this.stepStand(dt, o);
      z = this.zone(o); o.con = z.us && z.them ? 1 : 0; o.prog = o.time ? o.t / o.time : 0;
      if (z.them && !z.us) o.integ -= 9 * dt; else if (z.them > z.us) o.integ -= 3 * dt; else if (z.us && !z.them) o.integ = Math.min(100, o.integ + 2 * dt);
      if (!z.me && dist(p.x, p.y, o.x, o.y) > o.r * 2.2) o.integ -= 2 * dt;
      if (o.integ <= 0) { this.finish('lose', 'The position was overrun.'); return; }
      done = o.time > 0 && o.t >= o.time;
    } else if (o.type === 'collect') {
      o.targets.forEach(function (t) { if (!t.done && dist(t.x, t.y, p.x, p.y) < 30) { t.done = 1; self.emit('pick', { k: 'item', x: t.x, y: t.y }); } });
      done = o.targets.every(function (t) { return t.done; });
    } else if (o.type === 'destroy' || o.type === 'rescue') done = o.targets.every(function (t) { return t.done; });
    else if (o.type === 'kill') done = !this.tagged(o.tag) && o.waves.every(function (w) { return w.done || w.tag !== o.tag; });
    if (done) this.nextObjective();
  };
  P.stepHazards = function (dt) {
    var o = this.objs[this.oi], p = this.player;
    if (!o) return;
    if (o.shell) {
      this.shellT -= dt;
      if (this.shellT <= 0) {
        this.shellT = (o.shell > 1 ? 2.6 : 4.4) + this.rnd() * 2.6;
        var n = 1 + (this.rnd() < 0.4 ? 1 : 0);
        for (var i = 0; i < n; i++) this.shells.push({ x: clamp(p.x + (this.rnd() - 0.5) * 340, 60, this.W - 60), y: clamp(p.y + (this.rnd() - 0.62) * 380, 60, this.H - 60), t: 1.9 + i * 0.35, m: 1.9 + i * 0.35, gas: 0 });
        this.emit('incoming');
      }
    }
    if (o.gas) {
      this.gasT -= dt;
      if (this.gasT <= 0) {
        this.gasT = 5 + this.rnd() * 3;
        this.shells.push({ x: clamp(p.x + (this.rnd() - 0.5) * 420, 60, this.W - 60), y: clamp(p.y - 60 + (this.rnd() - 0.6) * 420, 60, this.H - 60), t: 1.9, m: 1.9, gas: 1 });
        this.emit('incoming');
      }
    }
    if (o.flare) {
      this.flareT -= dt;
      if (this.flareT <= 0) {
        this.flareT = 11 + this.rnd() * 5;
        this.flares.push({ x: clamp(p.x + (this.rnd() - 0.5) * 300, 60, this.W - 60), y: p.y - 80 - this.rnd() * 160, t: 6 });
        this.emit('flare');
      }
    }
  };
  P.step = function (dt, inp) {
    if (this.over) { this.stepBullets(dt); this.stepExplosives(dt); return; }
    this.time += dt; this.calm = Math.max(0, (this.calm || 0) - dt);
    this.stepPlayer(dt, inp);
    this.stepUnits(dt); this.stepBullets(dt); this.stepExplosives(dt); this.stepHazards(dt);
    this.stepObjective(dt);
    this.morale += (50 - this.morale) * 0.004 * dt;
  };
  P.medals = function () {
    return [this.over === 'win', this.over === 'win' && this.time <= this.def.par, this.over === 'win' && this.morale >= 60];
  };
  MR.Game = Game;
})(typeof globalThis !== 'undefined' ? globalThis : this);
