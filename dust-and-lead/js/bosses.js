// The five bosses. Each exposes update, draw, hitTest (weak spots and minions) and armorTest (bone and iron that only rings).
import { PALETTE as P } from './data.js';
import { drawDeacon, drawTwin, drawSal, drawVulture, drawRattlerSegment, drawRider, drawOutlaw, ink, INK } from './art.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function weakSpot(g, x, y, r, t, a = 1) {
  g.save(); g.globalAlpha = a;
  const pulse = 1 + Math.sin(t * 10) * 0.12;
  const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.2 * pulse);
  gr.addColorStop(0, 'rgba(95,242,208,0.9)'); gr.addColorStop(0.45, 'rgba(95,242,208,0.35)'); gr.addColorStop(1, 'rgba(95,242,208,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2.2 * pulse, 0, TAU); g.fill();
  g.strokeStyle = P.teal; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r * pulse, 0, TAU); g.stroke();
  g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - r * 1.5, y); g.lineTo(x - r * 0.6, y); g.moveTo(x + r * 0.6, y); g.lineTo(x + r * 1.5, y);
  g.moveTo(x, y - r * 1.5); g.lineTo(x, y - r * 0.6); g.moveTo(x, y + r * 0.6); g.lineTo(x, y + r * 1.5); g.stroke();
  g.restore();
}

function hpBar(g, name, hp, max, phase) {
  g.save();
  const x = 40, y = 100, w = 280;
  g.fillStyle = 'rgba(26,15,10,0.75)'; g.beginPath(); g.roundRect(x - 6, y - 18, w + 12, 30, 6); g.fill();
  g.fillStyle = P.parchment; g.font = '12px Rye, serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(name + (phase ? `  ·  ${phase}` : ''), x, y - 8);
  g.fillStyle = '#3A1E14'; g.fillRect(x, y, w, 6);
  g.fillStyle = P.teal; g.fillRect(x, y, w * Math.max(0, hp / max), 6);
  g.strokeStyle = INK; g.lineWidth = 1.5; g.strokeRect(x, y, w, 6);
  for (let i = 1; i < max; i++) { g.fillStyle = INK; g.fillRect(x + w * i / max - 1, y, 2, 6); }
  g.restore();
}

// ---------------------------------------------------------------- Deacon Bones
class Deacon {
  constructor(sd) { this.sd = sd; this.hp = 5; this.max = 5; this.t = 0; this.x = 180; this.y = 470; this.s = 1.0; this.broken = []; this.spot = null; this.spotT = 2.0; this.minT = 3; this.throwT = 2.5; this.skulls = []; }
  update(dt) {
    const d = this.sd.diff;
    this.t += dt; this.x = 180 + Math.sin(this.t * 0.6) * 80; this.y = 470 + Math.sin(this.t * 1.2) * 4;
    this.spotT -= dt;
    if (this.spot) { this.spot.t -= dt; if (this.spot.t <= 0) { this.spot = null; this.spotT = rand(1.8, 2.8) / d; } }
    else if (this.spotT <= 0) { this.spot = { ...pick([{ dx: 0, dy: -128 }, { dx: 0, dy: -66 }, { dx: -46, dy: -40 }, { dx: 58, dy: -62 }]), t: 1.25 / d }; }
    this.minT -= dt; if (this.minT <= 0) { this.minT = rand(2.8, 3.8) / d; this.sd.spawnPopper({ forceOutlaw: true, filter: s => s.k !== 'cover', stay: 1.9 }); }
    this.throwT -= dt; if (this.throwT <= 0) { this.throwT = rand(2.4, 3.4) / d; this.skulls.push({ sx: this.x + 58, sy: this.y - 70, ex: rand(70, 290), ey: rand(560, 620), f: 0, dur: rand(1.7, 2.1) / d, rot: 0 }); this.sd.G.sfx.whistle(); }
    for (const k of this.skulls) { k.f += dt / k.dur; k.rot += dt * 8; k.x = k.sx + (k.ex - k.sx) * k.f; k.y = k.sy + (k.ey - k.sy) * k.f - Math.sin(k.f * Math.PI) * 150; k.s = 0.6 + k.f * 1.2;
      if (k.f >= 1 && !k.gone) { k.gone = true; this.sd.G.fx.dust(k.x, k.y, 1.2, 20, '#E9DFC6'); this.sd.G.sfx.boom(); this.sd.G.shake(10); this.sd.G.hurt(); this.sd.resetCombo(); } }
    this.skulls = this.skulls.filter(k => !k.gone);
  }
  spotPos() { return this.spot && { x: this.x + this.spot.dx * this.s, y: this.y + this.spot.dy * this.s }; }
  hitTest(x, y, R) {
    const out = [];
    for (const k of this.skulls) { const r = 14 + 10 * k.s + this.sd.upg.sights * 4; const d = dist(x, y, k.x, k.y); if (d < r + R) out.push({ d: d / r, apply: () => { k.gone = true; this.sd.G.fx.dust(k.x, k.y, 0.8, 14, '#E9DFC6'); this.sd.G.sfx.hit(); this.sd.scoreHit(x, y, d, r, null, true); return true; } }); }
    const p = this.spotPos();
    if (p) { const r = 18 + this.sd.upg.sights * 4 + Math.max(0, this.sd.wpn.radius); const d = dist(x, y, p.x, p.y);
      if (d <= r + R) out.push({ d: d / r - 0.5, apply: () => { this.hp--; this.sd.bossDamage(x, y); this.broken.push('rib' + (4 - this.hp)); this.sd.G.fx.sparks(p.x, p.y, 14, P.teal); this.sd.G.fx.dust(p.x, p.y, 1, 16, '#E9DFC6'); this.spot = null; this.spotT = rand(1.6, 2.4);
        if (this.hp <= 0) { this.sd.G.fx.dust(this.x, this.y - 80, 2.4, 60, '#E9DFC6'); this.dead = true; this.skulls = []; this.sd.finish(true); } return true; } }); }
    return out.length ? out : null;
  }
  armorTest(x, y) { return !this.dead && x > this.x - 50 && x < this.x + 60 && y > this.y - 185 && y < this.y + 30; }
  draw(g) {
    if (this.dead) return;
    g.fillStyle = 'rgba(20,10,5,0.35)'; g.beginPath(); g.ellipse(this.x, this.y + 34, 60, 10, 0, 0, TAU); g.fill();
    drawDeacon(g, this.x, this.y, this.s, { t: this.t, broken: this.broken });
    const p = this.spotPos(); if (p) weakSpot(g, p.x, p.y, 14, this.t, Math.min(1, this.spot.t * 3));
    for (const k of this.skulls) { g.save(); g.translate(k.x, k.y); g.rotate(k.rot); g.scale(k.s, k.s);
      g.beginPath(); g.ellipse(0, 0, 11, 12, 0, 0, TAU); ink(g, '#E9DFC6', 2); g.fillStyle = INK; g.beginPath(); g.arc(-4, -1, 3, 0, TAU); g.arc(4, -1, 3, 0, TAU); g.fill();
      g.fillStyle = P.teal; g.beginPath(); g.arc(-4, -1, 1.2, 0, TAU); g.arc(4, -1, 1.2, 0, TAU); g.fill(); g.restore(); }
  }
  drawHud(g) { hpBar(g, 'DEACON BONES', this.hp, this.max); }
}

// ---------------------------------------------------------------- The Viper Twins
class Twins {
  constructor(sd) {
    this.sd = sd; this.t = 0; this.mode = 'duo';
    this.tw = [0, 1].map(i => ({ i, hp: 4, x: 150 + i * 60, y: 470, s: 1.15, phase: 'walk', up: 1, t: 0, slot: null }));
    this.max = 8;
  }
  get hp() { return this.tw.reduce((a, b) => a + Math.max(0, b.hp), 0); }
  split() {
    this.mode = 'split';
    const slots = this.sd.slots.filter(s => s.k !== 'cover');
    this.tw.forEach(tw => { if (tw.hp > 0) this.moveTwin(tw, slots); });
  }
  moveTwin(tw, slots) {
    slots = slots || this.sd.slots.filter(s => s.k !== 'cover');
    if (tw.slot) tw.slot.busy = false;
    const free = slots.filter(s => !s.busy); tw.slot = pick(free.length ? free : slots); tw.slot.busy = true;
    tw.x = tw.slot.x; tw.y = tw.slot.y; tw.s = tw.slot.s * 1.05; tw.phase = 'hidden'; tw.up = 0; tw.t = rand(0.7, 1.4) / this.sd.diff;
  }
  update(dt) {
    this.t += dt;
    if (this.mode === 'duo') {
      this.tw.forEach((tw, i) => { tw.x = 150 + i * 60 + Math.sin(this.t * 1.3) * 60; tw.aim = Math.max(0, Math.sin(this.t * 1.1 + i)); });
      this.fireT = (this.fireT ?? 2.5) - dt; if (this.fireT <= 0) { this.fireT = 2.2; this.tw[0].muzzle = 0.12; this.sd.G.sfx.enemyShot(); this.sd.G.hurt(); this.sd.resetCombo(); }
      return;
    }
    for (const tw of this.tw) {
      if (tw.hp <= 0) continue;
      tw.t -= dt; if (tw.muzzle > 0) tw.muzzle -= dt;
      if (tw.phase === 'hidden' && tw.t <= 0) { tw.phase = 'rise'; }
      else if (tw.phase === 'rise') { tw.up = Math.min(1, tw.up + dt / 0.12); if (tw.up >= 1) { tw.phase = 'stay'; tw.t = 1.1 / this.sd.diff; } }
      else if (tw.phase === 'stay') { tw.aim = 1 - tw.t; if (tw.t <= 0) { tw.muzzle = 0.12; this.sd.G.sfx.enemyShot(); this.sd.G.hurt(); this.sd.resetCombo(); tw.phase = 'duck'; } }
      else if (tw.phase === 'duck') { tw.up = Math.max(0, tw.up - dt / 0.14); if (tw.up <= 0) this.moveTwin(tw); }
    }
  }
  pos(tw) { const rise = (1 - tw.up) * 75 * tw.s; return { x: tw.x, y: tw.y + rise - 34 * tw.s }; }
  hitTest(x, y, R) {
    const out = [];
    for (const tw of this.tw) {
      if (tw.hp <= 0 || tw.up < 0.45) continue;
      if (this.mode === 'split' && y > tw.y + 4) continue;
      const p = this.pos(tw); const r = this.sd.hitR(tw.s); const d = dist(x, y, p.x, p.y);
      if (d > r + R) continue;
      out.push({ d: d / r, apply: () => { tw.hp--; this.sd.bossDamage(x, y, tw.hp ? 'HIT' : 'TWIN DOWN'); this.sd.G.fx.dust(p.x, p.y, tw.s, 14, '#7ACB6A');
        if (tw.hp <= 0) { this.sd.G.fx.dust(p.x, p.y, 1.3, 30); this.sd.G.fx.hat(p.x, p.y - 30, tw.s, '#1E2A1E'); if (tw.slot) tw.slot.busy = false; }
        if (this.mode === 'duo') this.split(); else if (tw.hp > 0) { tw.phase = 'duck'; }
        if (this.tw.every(q => q.hp <= 0)) this.sd.finish(true); return true; } });
    }
    return out.length ? out : null;
  }
  draw(g) {
    for (const tw of this.tw) {
      if (tw.hp <= 0) continue;
      if (this.mode === 'duo') {
        g.fillStyle = 'rgba(20,10,5,0.3)'; g.beginPath(); g.ellipse(tw.x, tw.y + 44, 20, 5, 0, 0, TAU); g.fill();
        // legs
        g.save(); g.translate(tw.x, tw.y); g.scale(tw.s, tw.s); [-7, 7].forEach(dx => { g.beginPath(); g.rect(dx - 5, 4, 10, 32); ink(g, '#2A3020', 2); g.beginPath(); g.rect(dx - 5, 30, 14, 8); ink(g, '#1A1A10', 2); }); g.restore();
        drawTwin(g, tw.x, tw.y, tw.s, { t: this.t + tw.i, aim: tw.aim, muzzle: tw.muzzle > 0, seed: tw.i });
      } else {
        const r = tw.slot.r;
        g.save(); g.beginPath(); if (r) g.rect(r[0], r[1], r[2], r[3] + 1); else g.rect(-40, -400, 440, tw.y + 403); g.clip();
        drawTwin(g, tw.x, tw.y + (1 - tw.up) * 75 * tw.s, tw.s, { t: this.t + tw.i, aim: tw.aim || 0, muzzle: tw.muzzle > 0, seed: tw.i });
        g.restore();
      }
    }
  }
  drawHud(g) { hpBar(g, 'THE VIPER TWINS', this.hp, this.max); }
}

// ---------------------------------------------------------------- Carrion Sal
class Sal {
  constructor(sd) { this.sd = sd; this.hp = 6; this.max = 6; this.t = 0; this.x = 180; this.y = 200; this.spread = 0; this.cycle = 2.5; this.open = 0; this.divers = []; this.diveT = 1.5; }
  update(dt) {
    this.t += dt; this.x = 180 + Math.sin(this.t * 0.55) * 110; this.y = 220 + Math.sin(this.t * 1.1) * 40;
    this.cycle -= dt;
    if (this.open > 0) { this.open -= dt; this.spread = Math.min(1, this.spread + dt * 5); if (this.open <= 0) this.cycle = rand(2.4, 3.4); }
    else { this.spread = Math.max(0, this.spread - dt * 4); if (this.cycle <= 0) { this.open = 1.8 / this.sd.diff; this.sd.G.sfx.crow(); } }
    this.diveT -= dt;
    if (this.diveT <= 0) { this.diveT = rand(1.1, 1.8) / this.sd.diff; this.divers.push({ sx: this.x + rand(-40, 40), sy: this.y - 20, ex: rand(60, 300), ey: rand(540, 620), f: 0, dur: rand(1.6, 2.1) / this.sd.diff, flap: 0, born: this.sd.elapsed }); this.sd.G.sfx.crow(); }
    for (const v of this.divers) { v.f += dt / v.dur; v.flap += dt * 14; v.x = v.sx + (v.ex - v.sx) * v.f; v.y = v.sy + (v.ey - v.sy) * v.f * v.f; v.s = 0.6 + v.f * 1.3;
      if (v.f >= 1 && !v.gone) { v.gone = true; this.sd.G.hurt(); this.sd.resetCombo(); this.sd.G.sfx.bad(); this.sd.say('CLAWED!', '#FF8A7A', 0.6); } }
    this.divers = this.divers.filter(v => !v.gone);
  }
  heart() { return { x: this.x, y: this.y - 40 }; }
  hitTest(x, y, R) {
    const out = [];
    for (const v of this.divers) { const r = 26 * v.s + 6 + this.sd.upg.sights * 4; const d = dist(x, y, v.x, v.y); if (d < r + R) out.push({ d: d / r, apply: () => { v.gone = true; this.sd.G.fx.dust(v.x, v.y, v.s * 0.8, 16, '#3A2E30'); this.sd.G.sfx.hit(); this.sd.scoreHit(x, y, d, r, v.born, true); return true; } }); }
    if (this.spread > 0.6) { const h = this.heart(); const r = 20 + this.sd.upg.sights * 4 + Math.max(0, this.sd.wpn.radius); const d = dist(x, y, h.x, h.y);
      if (d < r + R) out.push({ d: d / r - 0.5, apply: () => { this.hp--; this.sd.bossDamage(x, y); this.open = 0; this.cycle = rand(2.2, 3); this.sd.G.fx.sparks(h.x, h.y, 16, P.teal);
        if (this.hp <= 0) { this.dead = true; this.sd.G.fx.dust(this.x, this.y - 40, 2.2, 60, '#2A2226'); this.divers = []; this.sd.finish(true); } return true; } }); }
    return out.length ? out : null;
  }
  armorTest(x, y) { return !this.dead && Math.abs(x - this.x) < 80 && y > this.y - 110 && y < this.y + 20; }
  draw(g) {
    if (!this.dead) { drawSal(g, this.x, this.y, 1, { t: this.t, spread: this.spread }); if (this.spread > 0.6) { const h = this.heart(); weakSpot(g, h.x, h.y, 15, this.t); } }
    for (const v of this.divers) drawVulture(g, v.x, v.y, v.s, v.flap, v.ex > v.sx ? 1 : -1);
  }
  drawHud(g) { hpBar(g, 'CARRION SAL', this.hp, this.max); }
}

// ---------------------------------------------------------------- Old Rattler
class Rattler {
  constructor(sd) {
    this.sd = sd; this.t = 0; this.u = 0; this.n = 13; this.max = 4; this.hp = 4;
    this.seg = Array.from({ length: this.n }, (_, i) => ({ i, hp: 2, broken: i === 0 || i === this.n - 1 ? null : false }));
    this.lunge = 0; this.lungeT = 5; this.need = 8; this.shake = 0; this.shakeT = 2;
  }
  path(u) { return { x: 180 + 175 * Math.sin(u * 0.7), y: 250 + 95 * Math.sin(u * 1.6) + 20 * Math.sin(u * 3.1) }; }
  update(dt) {
    this.t += dt;
    if (this.lunge > 0) { this.lunge -= dt; if (this.lunge <= 0 && !this.recoil) { this.sd.G.hurt(); this.sd.resetCombo(); this.sd.G.sfx.bad(); this.sd.say('BITTEN!', '#FF8A7A', 0.7); this.lungeT = rand(4, 6); } if (this.lunge <= 0) this.recoil = false; }
    else { this.u += dt * 0.85 * this.sd.diff; this.lungeT -= dt; if (this.lungeT <= 0) { this.lunge = 1.3 / this.sd.diff; this.sd.say('HE STRIKES!', P.gold, 0.6); this.sd.G.sfx.whistle(); } }
    if (this.shake > 0) this.shake -= dt; else { this.shakeT -= dt; if (this.shakeT <= 0 && this.brokenCount() >= this.need) { this.shake = 1.6 / this.sd.diff; this.shakeT = rand(1.6, 2.4); } }
  }
  segPos(i) { const p = this.path(this.u - i * 0.13); const q = this.path(this.u - i * 0.13 - 0.02); return { ...p, rot: Math.atan2(p.y - q.y, p.x - q.x), r: 15 - i * 0.45 }; }
  headScale() { return this.lunge > 0 ? 1 + (1 - this.lunge / (1.3 / this.sd.diff)) * 1.6 : 1; }
  brokenCount() { return this.seg.filter(s => s.broken === true).length; }
  hitTest(x, y, R) {
    const out = [];
    // head during a lunge: shoot it to make him recoil
    if (this.lunge > 0) { const h = this.segPos(0); const hs = this.headScale(); const r = 24 * hs; const d = dist(x, y, h.x, h.y);
      if (d < r + R) out.push({ d: 0, apply: () => { this.recoil = true; this.lunge = 0.01; this.lungeT = rand(4, 6); this.sd.scoreHit(x, y, d, r, null, true); this.sd.G.fx.sparks(h.x, h.y, 10, '#E9DFC6'); this.sd.G.sfx.tink(); return true; } }); }
    for (const s of this.seg) {
      if (s.broken !== false) continue;
      const p = this.segPos(s.i); const r = p.r + 8 + this.sd.upg.sights * 3; const d = dist(x, y, p.x, p.y);
      if (d < r + R) out.push({ d: d / r, apply: () => { s.hp--; if (s.hp > 0) { this.sd.scoreHit(x, y, d, r, null, true); this.sd.G.fx.sparks(p.x, p.y, 8, '#E9DFC6'); this.sd.G.sfx.tink(); return true; }
        s.broken = true; this.sd.scoreHit(x, y, d, r, null, true); this.sd.G.fx.dust(p.x, p.y, 0.7, 16, '#E9DFC6'); this.sd.G.sfx.hit();
        if (this.brokenCount() === this.need) { this.sd.say('THE RATTLE IS BARE', P.teal, 1.2); } return true; } });
    }
    if (this.brokenCount() >= this.need && this.shake > 0) { const p = this.segPos(this.n - 1); const r = 18 + this.sd.upg.sights * 4 + Math.max(0, this.sd.wpn.radius); const d = dist(x, y, p.x, p.y);
      if (d < r + R) out.push({ d: d / r - 0.5, apply: () => { this.hp--; this.shake = 0; this.shakeT = rand(1.4, 2.0); this.sd.bossDamage(x, y); this.sd.G.fx.sparks(p.x, p.y, 16, P.teal);
        if (this.hp <= 0) { this.dead = true; for (let i = 0; i < this.n; i++) { const q = this.segPos(i); this.sd.G.fx.dust(q.x, q.y, 0.9, 12, '#E9DFC6'); } this.sd.finish(true); } return true; } }); }
    return out.length ? out : null;
  }
  armorTest(x, y) { if (this.dead) return false; for (let i = 0; i < this.n; i++) { const p = this.segPos(i); if (dist(x, y, p.x, p.y) < p.r + 6) return true; } return false; }
  draw(g) {
    if (this.dead) return;
    for (let i = this.n - 1; i >= 0; i--) {
      const p = this.segPos(i);
      if (i === this.n - 1) { // rattle
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot + Math.sin(this.t * 30) * (this.shake > 0 ? 0.5 : 0.08));
        for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(-k * 9, 0, 7, 9 - k, 0, 0, TAU); ink(g, '#D9CFB6', 2); }
        g.restore();
        if (this.brokenCount() >= this.need && this.shake > 0) weakSpot(g, p.x, p.y, 13, this.t);
        else { g.strokeStyle = 'rgba(95,242,208,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 16, 0, TAU); g.stroke(); }
      } else if (i === 0) {
        const hs = this.headScale();
        drawRattlerSegment(g, p.x, p.y, 15 * hs, true, p.rot, false);
        if (this.lunge > 0) { g.strokeStyle = '#FF5A3A'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 30 * hs, 0, TAU); g.stroke(); }
      } else { drawRattlerSegment(g, p.x, p.y, p.r, false, p.rot, this.seg[i].broken); if (this.seg[i].hp === 1 && !this.seg[i].broken) { g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.x - p.r * 0.6, p.y - p.r * 0.5); g.lineTo(p.x, p.y + 1); g.lineTo(p.x + p.r * 0.5, p.y - p.r * 0.2); g.stroke(); } }
    }
  }
  drawHud(g) { hpBar(g, 'OLD RATTLER', this.hp, this.max, this.brokenCount() < this.need ? `BREAK BONES ${this.brokenCount()}/${this.need}` : 'SHOOT THE RATTLE WHEN IT SHAKES'); }
}

// ---------------------------------------------------------------- The Pale Rider
class Rider {
  constructor(sd) { this.sd = sd; this.t = 0; this.phase = 1; this.hp = 4; this.max = 4; this.win = 0; this.winT = 1.5; this.x = -80; this.dir = 1; this.y = 450; this.s = 1.05; this.spot = null; this.spotT = 1; this.orbs = []; this.fireT = 2.5; this.minT = 2; this.trans = 0; }
  update(dt) {
    this.t += dt;
    if (this.trans > 0) { this.trans -= dt; return; }
    const d = this.sd.diff;
    if (this.phase === 1) {
      this.x += this.dir * 150 * d * dt; if (this.x > 430) this.dir = -1; if (this.x < -70) this.dir = 1;
      this.fireT -= dt; if (this.fireT <= 0) { this.fireT = rand(2.2, 3) / d; this.shootOrb(); }
    } else if (this.phase === 2) {
      this.x = 180 + Math.sin(this.t * 0.7) * 60; this.y = 470;
      this.spotT -= dt; if (this.spot) { this.spot.t -= dt; if (this.spot.t <= 0) { this.spot = null; this.spotT = 0.6; } }
      else if (this.spotT <= 0) this.spot = { ...pick([{ dx: 0, dy: -54 }, { dx: 0, dy: -22 }, { dx: 30, dy: -46 }]), t: 1.4 / d };
      this.minT -= dt; if (this.minT <= 0) { this.minT = rand(1.8, 2.6) / d; this.sd.spawnPopper({ forceOutlaw: true, stay: 1.7 }); }
    } else {
      this.x = 180 + Math.sin(this.t * 0.9) * 100; this.y = 360 + Math.sin(this.t * 1.7) * 50;
      this.eye = Math.floor(this.t / 1.2) % 2;
      this.fireT -= dt; if (this.fireT <= 0) { this.fireT = rand(1.4, 2.0) / d; this.shootOrb(); }
    }
    if (this.phase !== 2) { if (this.win > 0) this.win -= dt; else { this.winT -= dt; if (this.winT <= 0) { this.win = (this.phase === 1 ? 1.5 : 1.3) / d; this.winT = rand(1.4, 2.2) / d; } } }
    for (const o of this.orbs) { o.f += dt / o.dur; o.x = o.sx + (o.ex - o.sx) * o.f; o.y = o.sy + (o.ey - o.sy) * o.f - Math.sin(o.f * Math.PI) * 80; o.s = 0.5 + o.f * 1.2;
      if (o.f >= 1 && !o.gone) { o.gone = true; this.sd.G.fx.boom(o.x, o.y, 1); this.sd.G.sfx.boom(); this.sd.G.shake(12); this.sd.G.hurt(); this.sd.resetCombo(); } }
    this.orbs = this.orbs.filter(o => !o.gone);
  }
  shootOrb() { const sp = { x: this.x, y: this.y - (this.phase === 3 ? 80 : 60) }; this.orbs.push({ sx: sp.x, sy: sp.y, ex: rand(60, 300), ey: rand(560, 620), f: 0, dur: rand(1.7, 2.2) / this.sd.diff }); this.sd.G.sfx.enemyShot(); }
  weakPos() {
    if (this.phase === 1) return this.win > 0 ? { x: this.x + 4 * this.dir, y: this.y - 34 * this.s - 30 * this.s } : null;
    if (this.phase === 2) return this.spot ? { x: this.x + this.spot.dx * 1.2, y: this.y + this.spot.dy * 1.2 } : null;
    return this.win > 0 ? { x: this.x + (this.eye ? 12 : -12) * 1.3, y: this.y - 64 * 1.3 } : null;
  }
  hitTest(x, y, R) {
    const out = [];
    for (const o of this.orbs) { const r = 16 + 10 * o.s + this.sd.upg.sights * 4; const d = dist(x, y, o.x, o.y); if (d < r + R) out.push({ d: d / r, apply: () => { o.gone = true; this.sd.G.fx.sparks(o.x, o.y, 12, P.teal); this.sd.G.sfx.pop(); this.sd.scoreHit(x, y, d, r, null, true); return true; } }); }
    const w = this.trans > 0 ? null : this.weakPos();
    if (w) { const r = (this.phase === 1 ? 16 : 17) + this.sd.upg.sights * 4 + Math.max(0, this.sd.wpn.radius); const d = dist(x, y, w.x, w.y);
      if (d < r + R) out.push({ d: d / r - 0.5, apply: () => { this.hp--; this.sd.bossDamage(x, y); this.sd.G.fx.sparks(w.x, w.y, 16, P.teal); this.spot = null; this.spotT = rand(1.2, 1.8); this.win = 0; this.winT = rand(1.2, 1.8);
        if (this.hp <= 0) this.nextPhase(); return true; } }); }
    return out.length ? out : null;
  }
  nextPhase() {
    const fx = this.sd.G.fx;
    if (this.phase === 3) { this.dead = true; fx.dust(this.x, this.y - 80, 2.6, 70, '#F4F1EA'); this.orbs = []; this.sd.finish(true); return; }
    if (this.phase === 1) { fx.dust(this.x, this.y - 20, 2, 50, '#E9DFC6'); this.sd.say('THE HORSE FALLS', P.parchment, 1.2); }
    else { fx.dust(this.x, this.y - 40, 1.6, 40, '#E9DFC6'); this.sd.say('HE RISES AS A GHOST', P.teal, 1.4); }
    this.phase++; this.hp = 4; this.trans = 1.2; this.win = 0; this.winT = 1.2; this.sd.G.sfx.bell(); this.sd.G.shake(10);
  }
  armorTest(x, y) { if (this.dead) return false; const top = this.phase === 1 ? this.y - 120 : this.y - 140, bot = this.y + 40; return Math.abs(x - this.x) < (this.phase === 1 ? 70 : 50) && y > top && y < bot; }
  draw(g) {
    if (this.dead) return;
    const a = this.trans > 0 ? 0.4 + Math.sin(this.t * 30) * 0.3 : 1;
    g.save(); g.globalAlpha = a;
    if (this.phase < 3) { g.fillStyle = 'rgba(20,10,5,0.3)'; g.beginPath(); g.ellipse(this.x, this.y + 32, this.phase === 1 ? 54 : 22, 7, 0, 0, TAU); g.fill(); }
    if (this.phase === 2) { g.save(); g.translate(this.x, this.y); g.scale(1.2, 1.2); [-7, 7].forEach(dx => { g.beginPath(); g.rect(dx - 5, 4, 10, 32); ink(g, '#D8D4CC', 2); }); g.restore(); }
    drawRider(g, this.x, this.y, this.phase === 1 ? this.s : this.phase === 2 ? 1.2 : 1.3, { t: this.t, phase: this.phase, dir: this.phase === 1 ? this.dir : 1 });
    g.restore();
    const w = this.trans > 0 ? null : this.weakPos(); if (w) weakSpot(g, w.x, w.y, this.phase === 1 ? 11 : 13, this.t);
    for (const o of this.orbs) { g.save(); const gr = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, 18 * o.s); gr.addColorStop(0, 'rgba(240,255,250,1)'); gr.addColorStop(0.4, 'rgba(95,242,208,0.85)'); gr.addColorStop(1, 'rgba(95,242,208,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(o.x, o.y, 18 * o.s, 0, TAU); g.fill();
      g.fillStyle = INK; g.beginPath(); g.arc(o.x - 3 * o.s, o.y - 2 * o.s, 1.8 * o.s, 0, TAU); g.arc(o.x + 3 * o.s, o.y - 2 * o.s, 1.8 * o.s, 0, TAU); g.fill(); g.restore(); }
  }
  drawHud(g) { hpBar(g, 'THE PALE RIDER', this.hp, this.max, `PHASE ${this.phase}/3`); }
}

export function makeBoss(id, sd) {
  switch (id) {
    case 'deacon': return new Deacon(sd);
    case 'twins': return new Twins(sd);
    case 'sal': return new Sal(sd);
    case 'rattler': return new Rattler(sd);
    case 'rider': return new Rider(sd);
  }
}

export { drawOutlaw };
