// All drawing for Deep Charge: crates, slabs, the shaft, particles and callouts. Everything is drawn in code.
import { ORE } from './data.js';

export const FONT_HEAD = "'Alfa Slab One', 'Rockwell', serif";
export const FONT_UI = "'Bebas Neue', 'Arial Narrow', sans-serif";

const cache = new Map();
function offscreen(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

export function orePath(g, shape, cx, cy, s) {
  g.beginPath();
  if (shape === 'tri') { g.moveTo(cx, cy - s); g.lineTo(cx + s * 0.95, cy + s * 0.72); g.lineTo(cx - s * 0.95, cy + s * 0.72); }
  else if (shape === 'dia') { g.moveTo(cx, cy - s * 1.05); g.lineTo(cx + s * 0.78, cy); g.lineTo(cx, cy + s * 1.05); g.lineTo(cx - s * 0.78, cy); }
  else if (shape === 'nug') { const pts = [[0, -1], [0.7, -0.7], [1, 0.05], [0.72, 0.72], [0, 0.95], [-0.75, 0.7], [-1, -0.05], [-0.68, -0.72]]; pts.forEach(([a, b], i) => { const x = cx + a * s * 0.92, y = cy + b * s * 0.92; i ? g.lineTo(x, y) : g.moveTo(x, y); }); }
  else if (shape === 'sq') { rr(g, cx - s * 0.78, cy - s * 0.78, s * 1.56, s * 1.56, s * 0.22); return; }
  else if (shape === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? s * 0.48 : s * 1.05; const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad; i ? g.lineTo(x, y) : g.moveTo(x, y); } }
  else if (shape === 'hex') { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3, x = cx + Math.cos(a) * s, y = cy + Math.sin(a) * s; i ? g.lineTo(x, y) : g.moveTo(x, y); } }
  g.closePath();
}

// One crate sprite per ore type, size and finish.
export function crateSprite(t, size, frame, variant = 'n') {
  const key = `${t}|${size}|${frame.join()}|${variant}`;
  if (cache.has(key)) return cache.get(key);
  const pad = Math.ceil(size * 0.18);
  const cv = offscreen(size + pad * 2, size + pad * 2), g = cv.getContext('2d');
  const o = ORE[t], x = pad + size * 0.04, y = pad + size * 0.04, s = size * 0.92, r = size * 0.14;
  // glow behind the crate
  if (variant === 'n') { g.shadowColor = o.hue; g.shadowBlur = size * 0.12; }
  // frame
  const fg = g.createLinearGradient(x, y, x, y + s); fg.addColorStop(0, frame[0]); fg.addColorStop(1, frame[1]);
  rr(g, x, y, s, s, r); g.fillStyle = fg; g.fill(); g.shadowBlur = 0;
  g.lineWidth = Math.max(1, size * 0.035); g.strokeStyle = 'rgba(0,0,0,.65)'; g.stroke();
  // bevel highlight
  rr(g, x + s * 0.04, y + s * 0.04, s * 0.92, s * 0.92, r * 0.8); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = Math.max(1, size * 0.025); g.stroke();
  // inner window
  const ix = x + s * 0.12, iy = y + s * 0.12, is = s * 0.76;
  const ig = g.createRadialGradient(ix + is / 2, iy + is * 0.45, is * 0.05, ix + is / 2, iy + is / 2, is * 0.7);
  ig.addColorStop(0, o.dark); ig.addColorStop(0.55, '#0B0A0C'); ig.addColorStop(1, '#050506');
  rr(g, ix, iy, is, is, r * 0.6); g.fillStyle = ig; g.fill();
  g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = Math.max(1, size * 0.03); g.stroke();
  // ore
  const cx = x + s / 2, cy = y + s / 2 + s * 0.01, os = s * 0.27;
  g.save(); g.shadowColor = o.hue; g.shadowBlur = size * 0.22;
  orePath(g, o.shape, cx, cy, os);
  const og = g.createLinearGradient(cx - os, cy - os, cx + os, cy + os); og.addColorStop(0, o.lite); og.addColorStop(0.45, o.hue); og.addColorStop(1, o.dark);
  g.fillStyle = og; g.fill(); g.restore();
  orePath(g, o.shape, cx, cy, os); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = Math.max(1, size * 0.03); g.stroke();
  // facet shine
  g.save(); orePath(g, o.shape, cx, cy, os); g.clip();
  g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(cx - os, cy - os); g.lineTo(cx + os * 0.2, cy - os); g.lineTo(cx - os, cy + os * 0.15); g.fill(); g.restore();
  // rivets
  g.fillStyle = 'rgba(0,0,0,.55)';
  for (const [a, b] of [[0.075, 0.075], [0.925, 0.075], [0.075, 0.925], [0.925, 0.925]]) { g.beginPath(); g.arc(x + s * a, y + s * b, Math.max(1, size * 0.028), 0, Math.PI * 2); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.35)';
  for (const [a, b] of [[0.07, 0.07], [0.92, 0.07], [0.07, 0.92], [0.92, 0.92]]) { g.beginPath(); g.arc(x + s * a, y + s * b, Math.max(0.6, size * 0.012), 0, Math.PI * 2); g.fill(); }
  if (variant === 'dim') { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(8,6,6,.58)'; g.fillRect(0, 0, cv.width, cv.height); }
  if (variant === 'flash') { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,250,235,.78)'; g.fillRect(0, 0, cv.width, cv.height); }
  if (variant === 'primed') { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,90,20,.35)'; g.fillRect(0, 0, cv.width, cv.height); }
  const out = { cv, pad };
  cache.set(key, out);
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return out;
}

export function clearSpriteCache() { cache.clear(); }

// A cave-in slab across w cells.
export function drawSlab(g, x, y, w, cs, t, crack, accent) {
  const pad = cs * 0.05, h = cs - pad * 2, ww = w * cs - pad * 2;
  const shake = crack > 0 ? Math.sin(t * 70) * cs * 0.03 * crack : 0;
  g.save(); g.translate(x + pad + shake, y + pad);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5A5450'); gr.addColorStop(0.5, '#3A3532'); gr.addColorStop(1, '#221E1C');
  rr(g, 0, 0, ww, h, cs * 0.12); g.fillStyle = gr; g.fill();
  g.lineWidth = Math.max(1.5, cs * 0.045); g.strokeStyle = '#0E0B0A'; g.stroke();
  // hazard bands at both ends
  g.save(); rr(g, 0, 0, ww, h, cs * 0.12); g.clip();
  for (const bx of [0, ww - cs * 0.42]) {
    g.save(); g.beginPath(); g.rect(bx, 0, cs * 0.42, h); g.clip();
    g.fillStyle = '#F2C230'; g.fillRect(bx, 0, cs * 0.42, h);
    g.fillStyle = '#141210';
    for (let k = -2; k < 6; k++) { g.beginPath(); const sx = bx + k * cs * 0.22; g.moveTo(sx, 0); g.lineTo(sx + cs * 0.11, 0); g.lineTo(sx + cs * 0.11 + h * 0.6, h); g.lineTo(sx + h * 0.6, h); g.fill(); }
    g.restore();
  }
  // rock texture specks
  g.fillStyle = 'rgba(255,255,255,.08)';
  for (let i = 0; i < w * 7; i++) { const sx = cs * 0.5 + ((i * 53) % Math.max(1, ww - cs)), sy = (i * 29) % h; g.fillRect(sx, sy, cs * 0.05, cs * 0.04); }
  g.fillStyle = 'rgba(0,0,0,.25)';
  for (let i = 0; i < w * 5; i++) { const sx = cs * 0.5 + ((i * 71 + 13) % Math.max(1, ww - cs)), sy = (i * 37 + 7) % h; g.fillRect(sx, sy, cs * 0.08, cs * 0.05); }
  g.restore();
  // top bevel
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = Math.max(1, cs * 0.03); g.beginPath(); g.moveTo(cs * 0.15, cs * 0.06); g.lineTo(ww - cs * 0.15, cs * 0.06); g.stroke();
  // cracks glow as it breaks
  if (crack > 0) {
    g.save(); g.shadowColor = accent; g.shadowBlur = cs * 0.4 * crack; g.strokeStyle = `rgba(255,${180 + 60 * crack | 0},120,${0.4 + 0.6 * crack})`; g.lineWidth = Math.max(1.5, cs * 0.06);
    g.beginPath();
    for (let i = 0; i < w; i++) { const cx = (i + 0.5) * cs - pad; g.moveTo(cx, 0); g.lineTo(cx + cs * 0.15, h * 0.35); g.lineTo(cx - cs * 0.1, h * 0.6); g.lineTo(cx + cs * 0.12 * crack, h); }
    g.stroke(); g.restore();
  }
  g.restore();
}

// Rock wall texture for one mine, tall enough to scroll.
export function rockTile(mine, w, h) {
  const key = `rock|${mine.id}|${w}|${h}`;
  if (cache.has(key)) return cache.get(key);
  const cv = offscreen(w, h), g = cv.getContext('2d');
  const [base, lite, deep] = mine.rock;
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // strata bands
  for (let y = 0; y < h; y += 18 + R() * 40) {
    g.fillStyle = R() < 0.5 ? lite : deep; g.globalAlpha = 0.25 + R() * 0.3;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 20) g.lineTo(x, y + Math.sin(x * 0.02 + y) * 6 + R() * 4);
    g.lineTo(w, y + 14 + R() * 10); g.lineTo(0, y + 12 + R() * 10); g.fill();
  }
  g.globalAlpha = 1;
  // rocks
  for (let i = 0; i < (w * h) / 900; i++) {
    const x = R() * w, y = R() * h, r = 2 + R() * 9;
    g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.25)';
    g.beginPath(); g.ellipse(x, y, r * 1.4, r, R() * 3, 0, Math.PI * 2); g.fill();
  }
  // ore veins
  g.strokeStyle = mine.accent; g.globalAlpha = 0.12; g.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) { g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (R() - 0.5) * 60; y += R() * 40; g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = 1;
  const out = cv; cache.set(key, out); return out;
}

export function drawHazardStrip(g, x, y, w, h, t, danger) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = danger ? (Math.floor(t * 6) % 2 ? '#FF3B2F' : '#F2C230') : '#F2C230'; g.fillRect(x, y, w, h);
  g.fillStyle = '#121010';
  const step = h * 1.6, off = (t * (danger ? 40 : 8)) % step;
  for (let sx = x - step * 2 + off; sx < x + w + step; sx += step) { g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + step / 2, y); g.lineTo(sx + step / 2 + h, y + h); g.lineTo(sx + h, y + h); g.fill(); }
  g.restore();
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x, y + h, w, 2);
}

export function drawBeam(g, x, y, w, h) {
  const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, '#6A747F'); gr.addColorStop(0.5, '#3A4148'); gr.addColorStop(1, '#1C2025');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  g.fillStyle = 'rgba(255,255,255,.22)';
  for (let xx = x + h; xx < x + w - h / 2; xx += h * 3) { g.beginPath(); g.arc(xx, y + h / 2, Math.max(1, h * 0.16), 0, Math.PI * 2); g.fill(); }
}

export function drawGirder(g, x, y, w, h) {
  const gr = g.createLinearGradient(x, y, x + w, y); gr.addColorStop(0, '#2B3036'); gr.addColorStop(0.5, '#59626C'); gr.addColorStop(1, '#22272C');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  // cross bracing
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = Math.max(1, w * 0.12);
  const seg = w * 2.4;
  for (let yy = y; yy < y + h; yy += seg) { g.beginPath(); g.moveTo(x + 2, yy); g.lineTo(x + w - 2, yy + seg); g.moveTo(x + w - 2, yy); g.lineTo(x + 2, yy + seg); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.25)';
  for (let yy = y + 6; yy < y + h; yy += seg) { g.beginPath(); g.arc(x + w / 2, yy, Math.max(1.2, w * 0.12), 0, Math.PI * 2); g.fill(); }
}

export function drawLamp(g, x, y, s, color, t, flicker = 1) {
  const f = 0.85 + 0.15 * Math.sin(t * 13.1 + x) * Math.sin(t * 7.3) * flicker;
  g.save();
  const gl = g.createRadialGradient(x, y, 0, x, y, s * 7);
  gl.addColorStop(0, hexA(color, 0.42 * f)); gl.addColorStop(0.35, hexA(color, 0.12 * f)); gl.addColorStop(1, hexA(color, 0));
  g.fillStyle = gl; g.beginPath(); g.arc(x, y, s * 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1A1714'; rr(g, x - s * 0.8, y - s * 1.1, s * 1.6, s * 0.6, s * 0.15); g.fill();
  g.shadowColor = color; g.shadowBlur = s * 2;
  g.fillStyle = hexA(color, f); g.beginPath(); g.ellipse(x, y, s * 0.6, s * 0.75, 0, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0; g.strokeStyle = '#1A1714'; g.lineWidth = Math.max(1, s * 0.18);
  g.beginPath(); g.moveTo(x - s * 0.6, y); g.lineTo(x + s * 0.6, y); g.moveTo(x, y - s * 0.75); g.lineTo(x, y + s * 0.75); g.stroke();
  g.restore();
}

export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---- particles
export class FX {
  constructor() { this.p = []; this.pops = []; this.shake = 0; this.flash = 0; this.flashColor = '#fff'; }
  burst(x, y, cs, t, n = 10, strong = 1) {
    const o = ORE[t] || ORE[2];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = cs * (2 + Math.random() * 5) * strong;
      this.p.push({ k: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - cs * 3, life: 0.6 + Math.random() * 0.5, age: 0, s: cs * (0.06 + Math.random() * 0.1), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20, c: Math.random() < 0.5 ? o.hue : o.lite });
    }
    for (let i = 0; i < 6 * strong; i++) {
      const a = Math.random() * Math.PI * 2, v = cs * (4 + Math.random() * 8);
      this.p.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + Math.random() * 0.3, age: 0, c: '#FFD27A' });
    }
    for (let i = 0; i < 2; i++) this.p.push({ k: 'smoke', x: x + (Math.random() - 0.5) * cs * 0.4, y, vx: (Math.random() - 0.5) * cs, vy: -cs * (0.6 + Math.random()), life: 0.8 + Math.random() * 0.5, age: 0, s: cs * 0.2 });
    this.p.push({ k: 'ring', x, y, life: 0.3, age: 0, s: cs * 0.9, c: o.lite });
  }
  dust(x, y, w, cs) {
    for (let i = 0; i < 6; i++) this.p.push({ k: 'smoke', x: x + Math.random() * w, y, vx: (Math.random() - 0.5) * cs * 1.5, vy: -cs * Math.random() * 0.6, life: 0.6 + Math.random() * 0.5, age: 0, s: cs * 0.22 });
  }
  rubble(x, y, w, cs) {
    for (let i = 0; i < w * 6; i++) { const a = -Math.PI * Math.random(); const v = cs * (2 + Math.random() * 5);
      this.p.push({ k: 'shard', x: x + Math.random() * w * cs, y: y + Math.random() * cs, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 + Math.random() * 0.5, age: 0, s: cs * (0.06 + Math.random() * 0.12), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16, c: Math.random() < 0.5 ? '#6A625C' : '#3A3532' }); }
    this.dust(x, y + cs * 0.5, w * cs, cs);
  }
  popup(x, y, text, color, size, life = 1.1) { this.pops.push({ x, y, text, color, size, life, age: 0 }); }
  update(dt) {
    for (const q of this.p) { q.age += dt; if (q.k === 'shard') { q.vy += 2600 * dt * (q.s / 6); q.vx *= 0.99; q.rot += q.vr * dt; } else if (q.k === 'spark') { q.vy += 900 * dt; q.vx *= 0.94; q.vy *= 0.94; } else if (q.k === 'smoke') { q.vx *= 0.97; q.s += dt * q.s * 0.6; } q.x += (q.vx || 0) * dt; q.y += (q.vy || 0) * dt; }
    this.p = this.p.filter(q => q.age < q.life);
    if (this.p.length > 700) this.p.splice(0, this.p.length - 700);
    for (const q of this.pops) q.age += dt;
    this.pops = this.pops.filter(q => q.age < q.life);
    this.shake = Math.max(0, this.shake - dt * 30); this.flash = Math.max(0, this.flash - dt * 3);
  }
  draw(g) {
    for (const q of this.p) {
      const k = 1 - q.age / q.life;
      if (q.k === 'shard') { g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.globalAlpha = Math.min(1, k * 2); g.fillStyle = q.c; g.beginPath(); g.moveTo(-q.s, -q.s * 0.6); g.lineTo(q.s, -q.s * 0.2); g.lineTo(q.s * 0.2, q.s); g.closePath(); g.fill(); g.restore(); }
      else if (q.k === 'spark') { g.globalAlpha = k; g.strokeStyle = q.c; g.lineWidth = 2; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); g.stroke(); }
      else if (q.k === 'smoke') { g.globalAlpha = k * 0.22; g.fillStyle = '#8A8079'; g.beginPath(); g.arc(q.x, q.y, q.s, 0, Math.PI * 2); g.fill(); }
      else if (q.k === 'ring') { g.globalAlpha = k; g.strokeStyle = q.c; g.lineWidth = 3 * k + 1; g.beginPath(); g.arc(q.x, q.y, q.s * (1.2 - k), 0, Math.PI * 2); g.stroke(); }
    }
    g.globalAlpha = 1;
    for (const q of this.pops) {
      const k = q.age / q.life, sc = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : k < 0.25 ? 1.2 - (k - 0.15) * 2 : 1;
      g.font = `${q.size}px ${FONT_HEAD}`;
      const half = g.measureText(q.text).width / 2 + q.size * 0.2, maxX = g.canvas.width / (g.getTransform().a || 1);
      const px = Math.max(half + 4, Math.min(maxX - half - 4, q.x));
      g.save(); g.translate(px, q.y - k * q.size * 1.2); g.scale(sc, sc); g.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
      g.font = `${q.size}px ${FONT_HEAD}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = q.size * 0.18; g.strokeStyle = '#120D0A'; g.lineJoin = 'round'; g.strokeText(q.text, 0, 0);
      g.fillStyle = q.color; g.fillText(q.text, 0, 0);
      g.restore();
    }
  }
}

// App icon drawing, used by the icon generator page.
export function drawIcon(g, S, maskable) {
  const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#2B221D'); gr.addColorStop(1, '#0E0B09');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const m = maskable ? 0.2 : 0.08;
  // hazard band
  g.save(); g.beginPath(); g.rect(0, S * (m + 0.02), S, S * 0.09); g.clip(); g.fillStyle = '#F2C230'; g.fillRect(0, 0, S, S); g.fillStyle = '#121010';
  for (let x = -S; x < S * 2; x += S * 0.14) { g.beginPath(); g.moveTo(x, S * (m + 0.02)); g.lineTo(x + S * 0.07, S * (m + 0.02)); g.lineTo(x + S * 0.16, S * (m + 0.11)); g.lineTo(x + S * 0.09, S * (m + 0.11)); g.fill(); } g.restore();
  const cs = Math.round(S * (maskable ? 0.25 : 0.33)), gap = cs * 0.04, gw = cs * 2 + gap;
  const ox = (S - gw) / 2, oy = S * (maskable ? 0.34 : 0.245);
  const glow = g.createRadialGradient(S / 2, oy + gw / 2, 0, S / 2, oy + gw / 2, S * 0.5);
  glow.addColorStop(0, 'rgba(255,170,60,.38)'); glow.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = glow; g.fillRect(0, 0, S, S);
  const fr = ['#8C97A4', '#3C444E'];
  const sp = [[2, 0, 0], [0, 1, 0], [1, 0, 1], [2, 1, 1]];
  for (const [t, cx, cy] of sp) { const s = crateSprite(t, cs, fr); g.drawImage(s.cv, ox + cx * (cs + gap) - s.pad, oy + cy * (cs + gap) - s.pad); }
  // blast flare where the crates meet
  g.save(); g.translate(S / 2, oy + gw / 2); g.shadowColor = '#FFB347'; g.shadowBlur = S * 0.06; g.fillStyle = '#FFF0C8';
  g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = i % 2 ? S * 0.025 : S * 0.09; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.restore();
}
