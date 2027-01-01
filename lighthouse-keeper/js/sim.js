import { clamp, lerp, rng, angDiff } from './util.js';

// Boat kinds. lock = seconds of light needed, pts = score, oil = lamp oil returned on docking.
export const TYPES = {
  skiff: { len: 18, wid: 8, speed: 1.28, lock: 0.65, pts: 10, oil: 8, wander: 0.7, turn: 2.0 },
  trawler: { len: 27, wid: 11.5, speed: 1.0, lock: 1.1, pts: 15, oil: 12, wander: 0.35, turn: 1.5 },
  sail: { len: 24, wid: 10, speed: 1.06, lock: 1.0, pts: 20, oil: 11, wander: 1.25, turn: 1.7 },
  ferry: { len: 44, wid: 15, speed: 0.72, lock: 2.0, pts: 40, oil: 22, wander: 0.15, turn: 1.0 },
};

export const MAX_AIM = 1.36; // about 78 degrees either side of straight up

let simCount = 0;

export class Sim {
  constructor(cfg, W, H, opt = {}) {
    this.id = ++simCount;
    this.cfg = cfg;
    this.demo = !!cfg.demo;
    this.seed = opt.seed ?? ((Math.random() * 1e9) | 0);
    this.rand = rng(this.seed);
    this.W = W;
    this.H = H;
    this.t = 0;
    this.nid = 0;
    this.boats = [];
    this.events = [];
    this.spawned = 0;
    this.home = 0;
    this.missed = 0;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.lastDock = -99;
    this.oil = 100;
    this.beamA = 0;
    this.beamTarget = 0;
    this.beamVel = 0;
    this.flash = 0;
    this.lightT = 3 + this.rand() * 4;
    this.thunderQ = [];
    this.gust = 0;
    this.gustTarget = 0;
    this.gustT = 0;
    this.started = !cfg.tutorial || this.demo;
    this.moved = 0;
    this.lampOut = false;
    this.done = false;
    this.result = null;
    this.level = 1;
    this.levelT = 0;
    this.spawnT = this.demo ? 0.2 : 1.2;
    this.params = { interval: cfg.interval, speed: cfg.speed, beam: cfg.beam, drain: cfg.drain, wind: cfg.wind || 0 };
    this.fogNow = cfg.fog;
    this.stormNow = cfg.storm;
    this.stormTarget = cfg.storm;
    this.autoT = 0;
    this.autoTarget = null;
    this.autoFast = true;
    this.makeRocks();
    this.layout();
  }

  layout() {
    const W = this.W, H = this.H;
    this.lamp = { x: W / 2, y: H - 150 };
    this.dock = { x: W - 58, y: H - 124 };
    this.approach = { x: W - 70, y: H - 226 };
    this.turnY = H - 262;
    this.island = { x: W / 2, y: H - 96, r: 60 };
    for (const r of this.rocks) r.y = r.fy * H;
  }

  resize(W, H) {
    this.W = W;
    this.H = H;
    this.layout();
  }

  makeRocks() {
    this.rocks = [];
    const n = this.cfg.rocks || 0;
    let tries = 0;
    const H = this.H, W = this.W;
    while (this.rocks.length < n && tries++ < 400) {
      const r = 13 + this.rand() * 13;
      const x = 45 + this.rand() * (W - 90);
      const y = H * 0.3 + this.rand() * (H - 300 - H * 0.3);
      let ok = true;
      for (const o of this.rocks) if (Math.hypot(o.x - x, o.y - y) < o.r + r + 70) ok = false;
      // keep the harbor approach clear
      if (x > W - 130 && y > H - 420) ok = false;
      if (ok) this.rocks.push({ x, y, fy: y / H, r, seed: (this.rand() * 1e6) | 0 });
    }
  }

  emit(type, b = null, data = null) {
    this.events.push({ type, b, data });
  }

  // Fog field: thicker near the top of the screen, gently moving.
  fogAt(x, y) {
    const top = 1 - clamp(y / this.H, 0, 1);
    return (0.28 + 0.72 * top) * (0.8 + 0.2 * Math.sin(x * 0.012 + this.t * 0.07) * Math.cos(y * 0.009 - this.t * 0.05));
  }
  visibility(b) {
    return clamp(1 - this.fogNow * 1.25 * this.fogAt(b.x, b.y), 0.04, 1);
  }

  get beamHalf() {
    return (this.params.beam * Math.PI) / 180 * (1 - 0.3 * this.stormNow * this.gust);
  }
  get reach() {
    return this.H * (1.06 - 0.42 * this.fogNow);
  }

  get lockRange() {
    return this.reach * 0.56;
  }
  // -1 outside the beam. 0 lit but too far out to guide. Up to 1 close to the lamp.
  inBeam(x, y, rad) {
    if (this.lampOut) return -1;
    const dx = x - this.lamp.x, dy = y - this.lamp.y;
    if (dy > 12) return -1;
    const d = Math.hypot(dx, dy);
    if (d > this.reach + rad) return -1;
    const ang = Math.atan2(dx, -dy);
    const lim = this.beamHalf + Math.atan(rad / Math.max(d, 1));
    if (Math.abs(angDiff(ang, this.beamA)) > lim) return -1;
    const L = this.lockRange;
    if (d > L + rad) return 0;
    if (d < L * 0.5) return 1;
    return clamp(1 - ((d - L * 0.5) / (L * 0.5)) * 0.65, 0.35, 1);
  }

  // Thumb near the bottom: left/right sweeps the beam. Thumb up in the sea: the beam points at it.
  aimAt(px, py) {
    const W = this.W;
    const xa = lerp(-MAX_AIM, MAX_AIM, clamp((px - 30) / (W - 60), 0, 1));
    const aa = Math.atan2(px - this.lamp.x, Math.max(1, this.lamp.y - py));
    const k = clamp((this.lamp.y - 50 - py) / 150, 0, 1);
    this.beamTarget = clamp(lerp(xa, aa, k), -MAX_AIM, MAX_AIM);
  }
  nudge(d) {
    this.beamTarget = clamp(this.beamTarget + d, -MAX_AIM, MAX_AIM);
  }

  pickType() {
    const mix = this.cfg.mix;
    let tot = 0;
    for (const k in mix) tot += mix[k];
    let r = this.rand() * tot;
    for (const k in mix) {
      r -= mix[k];
      if (r <= 0 && mix[k] > 0) return k;
    }
    return 'trawler';
  }

  makeBoat(type, x, y) {
    return {
      id: ++this.nid, type, T: TYPES[type], x, y, h: Math.PI / 2, state: 'drift', stage: 0,
      lit: 0, reveal: 0, inBeam: false, phase: this.rand() * 6.283, speedMul: 0.9 + this.rand() * 0.2,
      trail: [], trailT: 0, age: 0, fade: 1, dockT: 0, turnDir: 1, hue: (this.rand() * 8) | 0,
    };
  }

  spawnBoat() {
    const type = this.pickType();
    const W = this.W;
    let group = 1;
    if (this.cfg.groups && type === 'skiff' && this.rand() < 0.5) group = this.rand() < 0.4 ? 3 : 2;
    let x0 = 40 + this.rand() * (W - 80);
    if (this.cfg.tutorial && this.spawned === 0) x0 = W * 0.36;
    for (let i = 0; i < group; i++) {
      if (!this.cfg.endless && !this.demo && this.spawned >= this.cfg.boats) break;
      const b = this.makeBoat(type, clamp(x0 + (i - (group - 1) / 2) * 28, 28, W - 28), -26 - i * 16);
      this.boats.push(b);
      this.spawned++;
      this.emit('spawn', b);
    }
  }

  steerAway(b, desired, margin) {
    let vx = Math.cos(desired), vy = Math.sin(desired);
    const avoid = (ox, oy, r) => {
      const dx = b.x - ox, dy = b.y - oy;
      const d = Math.hypot(dx, dy);
      const lim = r + b.T.len * 0.5 + margin;
      if (d < lim && d > 0.01) {
        const w = ((lim - d) / margin) * 1.8;
        vx += (dx / d) * w;
        vy += (dy / d) * w;
      }
    };
    for (const r of this.rocks) avoid(r.x, r.y, r.r);
    if (b.state === 'homing') avoid(this.island.x, this.island.y, this.island.r);
    return Math.atan2(vy, vx);
  }

  autoAim(dt) {
    this.autoT -= dt;
    if (this.autoT <= 0 || (this.autoFast && this.autoTarget && (this.autoTarget.state === 'homing' || !this.boats.includes(this.autoTarget)))) {
      this.autoT = 0.3;
      let best = null, bs = -1e9;
      for (const b of this.boats) {
        if (b.state === 'homing' || b.state === 'docking' || b.y < 10) continue;
        const vis = Math.max(this.visibility(b), b.reveal);
        if (vis < 0.35) continue;
        let s = b.y + b.lit * 400 - (b.state === 'leaving' ? 150 : 0);
        if (s > bs) { bs = s; best = b; }
      }
      this.autoTarget = best;
    }
    if (this.autoFreeze > 0) { this.autoFreeze -= dt; return; }
    const b = this.autoTarget;
    if (b) this.beamTarget = clamp(Math.atan2(b.x - this.lamp.x, Math.max(1, this.lamp.y - b.y)) + (this.aimErr || 0), -MAX_AIM, MAX_AIM);
    else this.beamTarget = Math.sin(this.t * 0.45) * 1.0;
  }

  update(dt, auto = false) {
    if (this.done) return;
    this.t += dt;
    const cfg = this.cfg, p = this.params, W = this.W;
    if (auto || this.demo) this.autoAim(dt);

    // beam follows the thumb with a little weight
    const prev = this.beamA;
    let na = lerp(this.beamA, this.beamTarget, 1 - Math.exp(-dt * 16));
    const step = 5.5 * dt;
    na = clamp(na, prev - step, prev + step);
    this.beamA = na;
    this.beamVel = dt > 0 ? (na - prev) / dt : 0;
    if (!this.started) {
      this.moved += Math.abs(na - prev);
      if (this.moved > 0.7) { this.started = true; this.emit('started'); }
    }

    // endless watch ramps up
    if (cfg.endless && !this.lampOut) {
      this.levelT += dt;
      if (this.levelT > 40) {
        this.levelT = 0;
        this.level++;
        p.interval = Math.max(0.75, p.interval * 0.92);
        p.speed = Math.min(62, p.speed + 1.8);
        p.drain = Math.min(6, p.drain + 0.25);
        this.stormTarget = this.level % 3 === 0 ? Math.min(1, 0.5 + this.level * 0.04) : 0;
        this.emit('level');
      }
      this.fogNow = clamp(0.18 + 0.3 * (0.5 - 0.5 * Math.cos(this.t * 0.045)) + this.level * 0.035, 0.1, 0.85);
      this.stormNow = lerp(this.stormNow, this.stormTarget, 1 - Math.exp(-dt * 0.4));
      p.beam = lerp(13, 9, this.stormNow);
      p.wind = 3 + this.stormNow * 20;
    }

    // weather
    this.gustT -= dt;
    if (this.gustT <= 0) { this.gustTarget = this.rand(); this.gustT = 2 + this.rand() * 3; }
    this.gust = lerp(this.gust, this.gustTarget, 1 - Math.exp(-dt * 1.5));
    if (this.stormNow > 0.05) {
      this.lightT -= dt;
      if (this.lightT <= 0) {
        this.flash = 1;
        this.lightT = (5 + this.rand() * 7) / (0.5 + this.stormNow * 0.5);
        this.thunderQ.push(0.3 + this.rand() * 1.1);
        this.emit('lightning');
      }
    }
    this.flash = Math.max(0, this.flash - dt * 2.2);
    for (let i = this.thunderQ.length - 1; i >= 0; i--) {
      this.thunderQ[i] -= dt;
      if (this.thunderQ[i] <= 0) { this.thunderQ.splice(i, 1); this.emit('thunder'); }
    }

    // lamp oil
    if (!this.demo && this.started && !this.lampOut) {
      this.oilT = (this.oilT || 0) + dt;
      this.oil -= p.drain * dt * Math.min(1, 0.3 + this.oilT / 20);
      if (this.oil <= 0) {
        this.oil = 0;
        this.lampOut = true;
        this.emit('lampout');
        for (const b of this.boats) if (b.state === 'drift') { b.state = 'turning'; b.turnDir = b.x < W / 2 ? -1 : 1; }
      }
    }

    // spawning
    const more = this.demo || cfg.endless || this.spawned < cfg.boats;
    if (this.started && !this.lampOut && more) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnBoat();
        this.spawnT = p.interval * (0.7 + this.rand() * 0.6);
        if (cfg.tutorial && this.spawned === 1) this.spawnT = p.interval * 1.5;
      }
    }

    // wind swings from one side to the other over about half a minute
    const windBase = (this.windNow = p.wind * Math.sin(this.t * 0.2 + (this.seed % 7)) * (0.55 + 0.45 * this.gust));
    for (let i = this.boats.length - 1; i >= 0; i--) {
      const b = this.boats[i];
      const T = b.T;
      b.age += dt;
      let spd = p.speed * T.speed * b.speedMul;
      const inb = this.inBeam(b.x, b.y, T.len * 0.5);
      b.inBeam = inb >= 0;
      b.guided = inb > 0;
      if (inb >= 0 || this.flash > 0.25) b.reveal = 1;
      else b.reveal = Math.max(0, b.reveal - dt * 1.3);

      if (b.state === 'drift' || b.state === 'turning' || b.state === 'leaving') {
        if (inb > 0 && b.y > -12) {
          b.lit += (dt / T.lock) * inb * (b.state === 'drift' ? 1 : 0.55);
          if (b.lit >= 1) {
            b.lit = 1;
            b.state = 'homing';
            b.stage = 0;
            this.emit('lock', b);
          }
        } else b.lit = Math.max(0, b.lit - dt * 0.9);
      }

      let desired = b.h, rate = T.turn, windMul = 1;
      switch (b.state) {
        case 'drift': {
          desired = Math.PI / 2 + Math.sin(this.t * 0.55 * (0.5 + T.wander) + b.phase) * 0.32 * T.wander;
          if (b.x < 34) desired -= 0.6;
          if (b.x > W - 34) desired += 0.6;
          desired = this.steerAway(b, desired, 22);
          if (b.y > this.turnY) {
            b.state = 'turning';
            b.turnDir = b.x < W / 2 ? -1 : 1;
            this.emit('turn', b);
          }
          break;
        }
        case 'turning': {
          spd *= 0.7;
          b.h += b.turnDir * 1.5 * dt;
          desired = b.h;
          if (Math.abs(angDiff(b.h, -Math.PI / 2)) < 0.25) b.state = 'leaving';
          break;
        }
        case 'leaving': {
          spd *= this.lampOut ? 2.2 : 1.25;
          desired = -Math.PI / 2 + Math.sin(this.t * 0.6 + b.phase) * 0.15;
          if (b.x < 30) desired += 0.4;
          if (b.x > W - 30) desired -= 0.4;
          desired = this.steerAway(b, desired, 22);
          if (b.y < -40) {
            this.boats.splice(i, 1);
            this.missed++;
            this.emit('leave', b);
            continue;
          }
          break;
        }
        case 'homing': {
          spd *= T.speed < 0.8 ? 1.5 : 1.3;
          rate *= 1.6;
          windMul = 0.3;
          const tgt = b.stage === 0 ? this.approach : this.dock;
          const d = Math.hypot(tgt.x - b.x, tgt.y - b.y);
          if (b.stage === 0 && (d < 36 || (b.y > this.approach.y - 10 && b.x > W * 0.6))) b.stage = 1;
          desired = Math.atan2(tgt.y - b.y, tgt.x - b.x);
          desired = this.steerAway(b, desired, 26);
          if (b.stage === 1) {
            spd *= clamp(d / 60, 0.45, 1);
            if (d < 10) {
              b.state = 'docking';
              b.dockT = 0;
              this.dockBoat(b);
            }
          }
          break;
        }
        case 'docking': {
          b.dockT += dt;
          b.x = lerp(b.x, this.dock.x, 1 - Math.exp(-dt * 3));
          b.y = lerp(b.y, this.dock.y + 8, 1 - Math.exp(-dt * 3));
          b.h += angDiff(Math.PI / 2, b.h) * (1 - Math.exp(-dt * 3));
          b.fade = clamp(1 - b.dockT / 0.9, 0, 1);
          if (b.dockT > 0.9) { this.boats.splice(i, 1); continue; }
          spd = 0;
          break;
        }
      }
      if (b.state !== 'turning' && b.state !== 'docking') b.h += clamp(angDiff(desired, b.h), -rate * dt, rate * dt);
      if (spd > 0) {
        b.x += (Math.cos(b.h) * spd + windBase * windMul * 0.6) * dt;
        b.y += Math.sin(b.h) * spd * dt;
      }
      b.x = clamp(b.x, 12, W - 12);
      b.trailT += dt;
      if (b.trailT > 0.09) {
        b.trailT = 0;
        b.trail.push(b.x, b.y);
        if (b.trail.length > 32) b.trail.splice(0, 2);
      }
    }

    if (!this.done && !this.demo) {
      const finished = cfg.endless ? this.lampOut : this.spawned >= cfg.boats || this.lampOut;
      if (finished && this.boats.length === 0) {
        this.done = true;
        this.result = this.makeResult();
        this.emit('end');
      }
    }
  }

  dockBoat(b) {
    this.home++;
    if (this.t - this.lastDock < 3.2) this.combo++;
    else this.combo = 1;
    this.lastDock = this.t;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const mult = 1 + 0.25 * (Math.min(this.combo, 9) - 1);
    const pts = Math.round(b.T.pts * mult);
    if (!this.demo) this.score += pts;
    if (!this.lampOut) this.oil = Math.min(100, this.oil + b.T.oil * (this.cfg.endless ? Math.max(0.3, 1 - 0.07 * (this.level - 1)) : 1));
    this.emit('dock', b, { pts, mult, combo: this.combo });
  }

  makeResult() {
    const cfg = this.cfg;
    const total = cfg.endless ? this.spawned : cfg.boats;
    const pass = cfg.endless ? true : this.home >= cfg.need;
    let stars = 0;
    if (pass && !cfg.endless) {
      stars = 1;
      if (this.home >= Math.ceil(total * 0.8)) stars = 2;
      if (this.home >= total - Math.floor(total * 0.05)) stars = 3;
    }
    const oilBonus = pass && !cfg.endless ? Math.round(this.oil) * 2 : 0;
    this.score += oilBonus;
    return { home: this.home, total, need: cfg.need, pass, stars, score: this.score, oilBonus, bestCombo: this.bestCombo, lampOut: this.lampOut, time: this.t, level: this.level };
  }
}
