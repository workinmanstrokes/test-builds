import { WORLD_W, clamp, lerp, rng } from './util.js';

const HULLS = ['#c8553d', '#e3b36a', '#4f8a8b', '#efe3c8', '#d9824b', '#86a788', '#b5523b', '#e7d3a1'];
const DECKS = ['#f1e3c6', '#f6ecd6', '#e9dcc0'];

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// Soft irregular blob, the basic watercolor mark.
function blobPath(g, cx, cy, rx, ry, jag, rand, n = 12, rot = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    const k = 1 + (rand() - 0.5) * jag;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (i === 0) g.moveTo(mx, my);
    else g.quadraticCurveTo(p[0], p[1], mx, my);
  }
  const p = pts[0], q = pts[1];
  g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  g.closePath();
}

function angularPath(g, cx, cy, rx, ry, jag, rand, n = 7, rot = 0) {
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const k = 1 + (rand() - 0.5) * jag;
    const x = cx + Math.cos(a) * rx * k, y = cy + Math.sin(a) * ry * k;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
}

// Fill a shape a few times with small offsets and a darker wet edge, like a watercolor wash.
function wash(g, draw, color, rand, alpha = 0.9, edge = 0.22) {
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = alpha * (i === 0 ? 0.6 : 0.3);
    g.save();
    g.translate((rand() - 0.5) * 1.6, (rand() - 0.5) * 1.6);
    draw();
    g.fill();
    g.restore();
  }
  g.globalAlpha = edge;
  g.strokeStyle = shade(color, -0.35);
  g.lineWidth = 1.1;
  draw();
  g.stroke();
  g.restore();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  const f = (v) => clamp(Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt), 0, 255);
  return '#' + ((1 << 24) | (f(r) << 16) | (f(gg) << 8) | f(b)).toString(16).slice(1);
}

export class Renderer {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.fx = [];
    this.texts = [];
    this.rain = [];
    this.waves = [];
    this.puffs = [];
    this.shimmer = [];
    this.bolt = null;
    this.rockKey = null;
    this.pierPulse = 0;
    this.quality = 1;
    this.makePuffSprites();
    this.makeGlowSprite();
  }

  resize(cssW, cssH, dpr) {
    this.dpr = dpr;
    this.cssW = cssW;
    this.cssH = cssH;
    this.c.width = Math.round(cssW * dpr);
    this.c.height = Math.round(cssH * dpr);
    this.s = cssW / WORLD_W;
    this.W = WORLD_W;
    this.H = cssH / this.s;
    this.px = this.s * dpr; // device pixels per world unit
    this.buildStatic();
    this.buildBeam();
    this.rockKey = null;
    this.initAmbient();
  }

  layer() {
    const c = mk(this.c.width, this.c.height);
    const g = c.getContext('2d');
    g.setTransform(this.px, 0, 0, this.px, 0, 0);
    return [c, g];
  }

  // A soft cone of light pointing up from its apex at the bottom centre, drawn once per size.
  buildBeam() {
    const H0 = 0.2, R0 = 1000;
    const q = Math.min(this.px, 1.1);
    if (this.beam && this.beam.q === q) return;
    const halfW = R0 * Math.tan(H0 * 2.2);
    const w = Math.round(halfW * 2 * q), h = Math.round(R0 * q);
    const c = mk(w, h), g = c.getContext('2d');
    const img = g.createImageData(w, h);
    const d = img.data;
    const rand = rng(5);
    const streak = [];
    for (let i = 0; i < 64; i++) streak.push(rand());
    for (let y = 0; y < h; y++) {
      const dy = (h - y) / q;
      for (let x = 0; x < w; x++) {
        const dx = (x - w / 2) / q;
        const dist = Math.hypot(dx, dy);
        if (dist > R0) continue;
        const th = Math.atan2(dx, dy) / H0; // 1.0 at the beam edge
        const core = Math.exp(-Math.pow(Math.abs(th) / 0.95, 3.2));
        const halo = Math.exp(-th * th / 3.2) * 0.22;
        let ang = core + halo;
        if (ang < 0.004) continue;
        const si = (th * 14 + 32) | 0;
        const st = streak[((si % 64) + 64) % 64];
        ang *= 0.9 + 0.2 * st;
        const k = dist / R0;
        const rad = Math.pow(1 - k, 1.4) * (0.55 + 0.45 * Math.exp(-k * 7));
        const a = Math.min(1, ang * rad * (0.96 + rand() * 0.08));
        const i4 = (y * w + x) * 4;
        d[i4] = 255;
        d[i4 + 1] = 178 + 50 * rad;
        d[i4 + 2] = 70 + 80 * rad;
        d[i4 + 3] = a * 255;
      }
    }
    g.putImageData(img, 0, 0);
    this.beam = { c, H0, R0, halfW, q };
  }

  makeGlowSprite() {
    const c = mk(128, 128), g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,236,170,1)');
    gr.addColorStop(0.25, 'rgba(255,210,120,0.55)');
    gr.addColorStop(0.6, 'rgba(255,180,90,0.14)');
    gr.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    this.glow = c;
  }

  makePuffSprites() {
    this.puffSprites = [];
    const rand = rng(77);
    for (let k = 0; k < 3; k++) {
      const c = mk(256, 256), g = c.getContext('2d');
      for (let i = 0; i < 34; i++) {
        const x = 128 + (rand() - 0.5) * 140, y = 128 + (rand() - 0.5) * 80, r = 30 + rand() * 60;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(214,226,238,0.13)');
        gr.addColorStop(1, 'rgba(214,226,238,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 256, 256);
      }
      this.puffSprites.push(c);
    }
  }

  buildStatic() {
    const W = this.W, H = this.H;
    const rand = rng(1234);
    // ---- sea ----
    const [sea, g] = this.layer();
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#0a1a31');
    gr.addColorStop(0.45, '#102c4d');
    gr.addColorStop(1, '#17425f');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    const blues = ['#0c2342', '#1a4470', '#235a85', '#081630', '#2d6a8f', '#14395e'];
    for (let i = 0; i < 240; i++) {
      const x = rand() * W, y = rand() * H, r = 18 + rand() * 90;
      g.globalAlpha = 0.03 + rand() * 0.05;
      g.fillStyle = blues[(rand() * blues.length) | 0];
      blobPath(g, x, y, r, r * (0.4 + rand() * 0.5), 0.5, rand, 10, rand() * 3);
      g.fill();
    }
    // wet edges
    g.globalAlpha = 0.06;
    g.strokeStyle = '#061226';
    g.lineWidth = 1.4;
    for (let i = 0; i < 40; i++) {
      blobPath(g, rand() * W, rand() * H, 30 + rand() * 80, 14 + rand() * 30, 0.6, rand, 9, rand() * 3);
      g.stroke();
    }
    // moonlight pooled at the top right
    g.globalAlpha = 1;
    const mg = g.createRadialGradient(W * 0.78, H * 0.1, 0, W * 0.78, H * 0.1, H * 0.45);
    mg.addColorStop(0, 'rgba(150,185,220,0.22)');
    mg.addColorStop(1, 'rgba(150,185,220,0)');
    g.fillStyle = mg;
    g.fillRect(0, 0, W, H);
    this.grain(g, W, H, rand, 2600);
    this.sea = sea;

    // ---- shore, lighthouse and harbor ----
    const [shore, s] = this.layer();
    this.drawShore(s, W, H, rand);
    this.shore = shore;

    // ---- vignette ----
    const [vig, v] = this.layer();
    const vg = v.createRadialGradient(W / 2, H * 0.48, H * 0.3, W / 2, H * 0.5, H * 0.82);
    vg.addColorStop(0, 'rgba(3,8,20,0)');
    vg.addColorStop(1, 'rgba(3,8,20,0.55)');
    v.fillStyle = vg;
    v.fillRect(0, 0, W, H);
    s.drawImage(vig, 0, 0, W, H);
  }

  grain(g, W, H, rand, n) {
    g.save();
    for (let i = 0; i < n; i++) {
      g.globalAlpha = 0.03 + rand() * 0.05;
      g.fillStyle = rand() < 0.5 ? '#000814' : '#cfe0f0';
      const r = 0.3 + rand() * 0.9;
      g.fillRect(rand() * W, rand() * H, r, r);
    }
    g.restore();
  }

  drawShore(g, W, H, rand) {
    const lampY = H - 150, cx = W / 2;
    // harbor basin, lighter calm water on the right
    g.save();
    g.globalAlpha = 0.18;
    g.fillStyle = '#2a6688';
    blobPath(g, W - 50, H - 70, 60, 50, 0.3, rand, 12);
    g.fill();
    g.restore();

    // land along the bottom with a notch for the harbor
    const land = () => {
      g.beginPath();
      g.moveTo(-10, H + 10);
      g.lineTo(-10, H - 88);
      const r2 = rng(9);
      for (let x = 0; x <= W * 0.66; x += 14) {
        const base = x < cx - 60 ? H - 80 : x < cx + 60 ? H - 70 : H - 66;
        g.lineTo(x, base + (r2() - 0.5) * 9);
      }
      g.lineTo(W * 0.7, H - 52);
      g.lineTo(W * 0.78, H - 40);
      g.lineTo(W - 30, H - 38);
      g.lineTo(W - 14, H - 56);
      g.lineTo(W + 10, H - 60);
      g.lineTo(W + 10, H + 10);
      g.closePath();
    };
    wash(g, land, '#1d2b2a', rand, 1, 0.3);
    // grassy top edge
    g.save();
    g.globalAlpha = 0.5;
    g.strokeStyle = '#3e5640';
    g.lineWidth = 3;
    g.beginPath();
    const r3 = rng(9);
    for (let x = 0; x <= W * 0.66; x += 14) {
      const base = x < cx - 60 ? H - 80 : x < cx + 60 ? H - 70 : H - 66;
      const y = base + (r3() - 0.5) * 9 + 2;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.restore();
    // breakwater: a curved wall of stones on the far right
    const bw = (t) => [W - 4 - Math.sin(t * 1.6) * 20, H - 44 - t * 96];
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#1e2530';
    g.lineWidth = 15;
    g.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) { const [x, y] = bw(t); t === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
    g.restore();
    const stones = ['#2c3441', '#343d4c', '#283039', '#3a4353'];
    for (let t = 0; t <= 1; t += 0.03) {
      const [x, y] = bw(t);
      for (const off of [-4, 1, 5]) {
        const sx = x + off + (rand() - 0.5) * 2.5, sy = y + (rand() - 0.5) * 3, r = 2.8 + rand() * 2.2;
        g.fillStyle = stones[(rand() * 4) | 0];
        angularPath(g, sx, sy, r, r * 0.8, 0.5, rand, 6, rand() * 3);
        g.fill();
        g.fillStyle = 'rgba(110,124,145,0.35)';
        angularPath(g, sx - r * 0.3, sy - r * 0.35, r * 0.45, r * 0.3, 0.4, rand, 5, 0);
        g.fill();
      }
    }
    this.breakwater = bw;

    // pier
    const px = W - 58;
    g.save();
    g.fillStyle = '#5b4634';
    g.fillRect(px - 5, H - 122, 10, 84);
    g.strokeStyle = 'rgba(30,20,12,0.6)';
    g.lineWidth = 0.8;
    for (let y = H - 120; y < H - 40; y += 5) {
      g.beginPath();
      g.moveTo(px - 5, y);
      g.lineTo(px + 5, y);
      g.stroke();
    }
    g.fillStyle = '#3a2b20';
    for (let y = H - 120; y < H - 40; y += 20) {
      g.fillRect(px - 7, y, 2.5, 2.5);
      g.fillRect(px + 4.5, y, 2.5, 2.5);
    }
    g.restore();

    // lighthouse island rocks
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      const x = cx + Math.cos(a) * 44 * (0.8 + rand() * 0.3), y = H - 72 + Math.sin(a) * 18 + rand() * 6;
      wash(g, () => blobPath(g, x, y, 14 + rand() * 8, 10 + rand() * 5, 0.45, rand, 9), ['#2f3847', '#3b4556', '#273040'][i % 3], rand, 1, 0.35);
    }
    wash(g, () => blobPath(g, cx, H - 64, 46, 20, 0.25, rand, 14), '#2b3442', rand, 1, 0.3);

    // keeper's cottage on the left
    const hx = 64, hy = H - 86;
    wash(g, () => { g.beginPath(); g.rect(hx - 16, hy - 12, 32, 20); }, '#d8c8a8', rand, 1, 0.4);
    wash(g, () => { g.beginPath(); g.moveTo(hx - 20, hy - 11); g.lineTo(hx, hy - 27); g.lineTo(hx + 20, hy - 11); g.closePath(); }, '#8a3b30', rand, 1, 0.4);
    g.fillStyle = '#3a2d25';
    g.fillRect(hx + 7, hy - 26, 5, 9);
    g.fillStyle = '#2a2320';
    g.fillRect(hx - 4, hy - 2, 7, 10);
    this.cottageWindow = { x: hx + 8, y: hy - 4 };
    // little path of stones to the lighthouse
    g.fillStyle = 'rgba(200,190,170,0.25)';
    for (let i = 0; i < 9; i++) {
      blobPath(g, hx + 26 + i * 11, hy + 12 - Math.sin(i / 3) * 4, 2.6, 1.6, 0.3, rand, 6);
      g.fill();
    }

    // ---- the lighthouse ----
    const baseY = H - 70, topY = lampY + 12;
    const bh = 17, th = 11.5;
    const tower = () => {
      g.beginPath();
      g.moveTo(cx - bh, baseY);
      g.lineTo(cx - th, topY);
      g.lineTo(cx + th, topY);
      g.lineTo(cx + bh, baseY);
      g.closePath();
    };
    wash(g, tower, '#efe5cf', rand, 1, 0.3);
    g.save();
    tower();
    g.clip();
    g.fillStyle = '#b8433a';
    const hgt = baseY - topY;
    for (const [a, b] of [[0.16, 0.32], [0.52, 0.68]]) {
      g.globalAlpha = 0.9;
      g.fillRect(cx - 30, topY + hgt * a, 60, hgt * (b - a));
    }
    // shading
    const sh = g.createLinearGradient(cx - bh, 0, cx + bh, 0);
    sh.addColorStop(0, 'rgba(20,30,50,0.05)');
    sh.addColorStop(0.55, 'rgba(20,30,50,0.0)');
    sh.addColorStop(1, 'rgba(20,30,50,0.42)');
    g.globalAlpha = 1;
    g.fillStyle = sh;
    g.fillRect(cx - 30, topY, 60, hgt);
    g.restore();
    // door and windows
    g.fillStyle = '#3a2b22';
    g.beginPath();
    g.moveTo(cx - 4.5, baseY);
    g.lineTo(cx - 4.5, baseY - 9);
    g.arc(cx, baseY - 9, 4.5, Math.PI, 0);
    g.lineTo(cx + 4.5, baseY);
    g.fill();
    g.fillStyle = '#2b2f3a';
    g.fillRect(cx - 2, topY + hgt * 0.4, 4, 5);
    this.towerWindow = { x: cx, y: topY + hgt * 0.4 + 2.5 };
    // gallery
    g.fillStyle = '#242a36';
    g.fillRect(cx - 17, topY - 2, 34, 4.5);
    g.strokeStyle = '#242a36';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(cx - 16, topY - 2);
    g.lineTo(cx - 16, topY - 8);
    g.lineTo(cx + 16, topY - 8);
    g.lineTo(cx + 16, topY - 2);
    for (let x = -12; x <= 12; x += 4) {
      g.moveTo(cx + x, topY - 2);
      g.lineTo(cx + x, topY - 8);
    }
    g.stroke();
    // lantern room frame (glass glow is drawn live)
    g.strokeStyle = '#1d222c';
    g.lineWidth = 1.2;
    g.strokeRect(cx - 8.5, lampY - 9, 17, 19);
    g.beginPath();
    g.moveTo(cx, lampY - 9);
    g.lineTo(cx, lampY + 10);
    g.stroke();
    // dome
    wash(g, () => { g.beginPath(); g.arc(cx, lampY - 9, 10.5, Math.PI, 0); g.closePath(); }, '#9b3a32', rand, 1, 0.4);
    g.strokeStyle = '#1d222c';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(cx, lampY - 19);
    g.lineTo(cx, lampY - 26);
    g.stroke();
    g.fillStyle = '#1d222c';
    g.beginPath();
    g.arc(cx, lampY - 26, 1.6, 0, Math.PI * 2);
    g.fill();

    this.grain(g, W, H, rand, 0);
  }

  buildRocks(sim) {
    const [c, g] = this.layer();
    g.drawImage(this.sea, 0, 0, this.W, this.H);
    for (const r of sim.rocks) {
      const rand = rng(r.seed);
      g.save();
      g.globalAlpha = 0.4;
      g.fillStyle = '#061222';
      blobPath(g, r.x + 3, r.y + 5, r.r * 1.35, r.r * 0.95, 0.35, rand, 10);
      g.fill();
      g.restore();
      const chunks = [[0, 0, 1], [(rand() - 0.5) * r.r * 1.3, r.r * (0.15 + rand() * 0.3), 0.5 + rand() * 0.2], [(rand() - 0.5) * r.r * 1.1, -r.r * 0.3, 0.35 + rand() * 0.15]];
      for (const [ox, oy, k] of chunks) {
        const cx = r.x + ox, cy = r.y + oy, rr = r.r * k, rot = rand() * 3;
        const seedA = rand() * 1e6;
        const shape = () => angularPath(g, cx, cy, rr, rr * 0.78, 0.45, rng(seedA), 7, rot);
        g.fillStyle = '#262e3b';
        shape();
        g.fill();
        g.save();
        shape();
        g.clip();
        g.fillStyle = '#434e61';
        angularPath(g, cx - rr * 0.35, cy - rr * 0.4, rr * 0.85, rr * 0.6, 0.5, rand, 6, rot);
        g.fill();
        g.fillStyle = 'rgba(120,136,158,0.55)';
        angularPath(g, cx - rr * 0.45, cy - rr * 0.55, rr * 0.38, rr * 0.22, 0.4, rand, 5, rot);
        g.fill();
        g.restore();
        g.strokeStyle = 'rgba(6,10,18,0.55)';
        g.lineWidth = 0.9;
        shape();
        g.stroke();
      }
    }
    this.rocksLayer = c;
    this.rockKey = sim.id + ':' + this.c.width + 'x' + this.c.height;
  }

  initAmbient() {
    const W = this.W, H = this.H;
    const rand = rng(42);
    this.waves = [];
    for (let i = 0; i < 70; i++) this.waves.push({ x: rand() * W, y: rand() * H, len: 5 + rand() * 11, ph: rand() * 6.28, sp: 2 + rand() * 4 });
    this.shimmer = [];
    for (let i = 0; i < 16; i++) this.shimmer.push({ x: W * 0.78 + (rand() - 0.5) * 60, y: H * 0.06 + rand() * H * 0.3, len: 4 + rand() * 10, ph: rand() * 6.28 });
    this.puffs = [];
    for (let i = 0; i < 26; i++) this.puffs.push({ x: rand() * (W + 200) - 100, y: rand() * H * 0.95, sc: 0.8 + rand() * 1.1, spr: i % 3, sp: 3 + rand() * 6, order: rand() });
    this.rain = [];
    for (let i = 0; i < 170; i++) this.rain.push({ x: rand() * W, y: rand() * H, l: 8 + rand() * 12, s: 420 + rand() * 260 });
  }

  // ---- effects from sim events ----
  onLock(b) {
    this.fx.push({ kind: 'ring', x: b.x, y: b.y, t: 0, dur: 0.55, r0: 6, r1: b.T.len * 1.3, color: '255,214,120' });
  }
  onDock(sim, b, data) {
    const d = sim.dock;
    this.fx.push({ kind: 'ring', x: d.x, y: d.y + 6, t: 0, dur: 0.9, r0: 4, r1: 26, color: '210,235,255' });
    this.fx.push({ kind: 'ring', x: d.x, y: d.y + 6, t: -0.18, dur: 0.9, r0: 4, r1: 18, color: '210,235,255' });
    let label = '+' + data.pts;
    this.texts.push({ x: d.x - 12, y: d.y - 14, t: 0, dur: 1.2, text: label, sub: data.combo > 1 ? 'x' + data.mult.toFixed(2).replace(/\.?0+$/, '') : '' });
    this.pierPulse = 1;
  }
  onLightning(sim) {
    const W = this.W, H = this.H;
    const rand = Math.random;
    let x = W * (0.15 + rand() * 0.7), y = -5;
    const pts = [[x, y]];
    const end = H * (0.2 + rand() * 0.25);
    while (y < end) {
      y += 14 + rand() * 22;
      x += (rand() - 0.5) * 36;
      pts.push([x, y]);
    }
    this.bolt = { pts, t: 0 };
  }

  // ---- frame ----
  draw(sim, dt, opts = {}) {
    const g = this.ctx, W = this.W, H = this.H, t = sim ? sim.t : 0;
    const now = (this.clock = (this.clock || 0) + dt);
    g.setTransform(this.px, 0, 0, this.px, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    if (!sim) { g.drawImage(this.sea, 0, 0, W, H); return; }
    if (this.rockKey !== sim.id + ':' + this.c.width + 'x' + this.c.height) this.buildRocks(sim);
    g.drawImage(this.rocksLayer, 0, 0, W, H); // sea with this night's rocks painted in

    const fog = sim.fogNow, storm = sim.stormNow, wind = sim.windNow || 0;

    // waves
    g.lineCap = 'round';
    g.lineWidth = 1;
    for (const w of this.waves) {
      w.y += (w.sp + storm * 6) * dt;
      w.x += wind * 0.2 * dt;
      if (w.y > H + 10) { w.y = -10; w.x = Math.random() * W; }
      if (w.x > W + 20) w.x = -20;
      if (w.x < -20) w.x = W + 20;
      const a = (0.05 + 0.09 * (0.5 + 0.5 * Math.sin(now * 0.9 + w.ph))) * (1 + storm * 0.8);
      g.strokeStyle = `rgba(170,205,235,${a.toFixed(3)})`;
      g.beginPath();
      g.moveTo(w.x - w.len, w.y);
      g.quadraticCurveTo(w.x, w.y + w.len * 0.35, w.x + w.len, w.y);
      g.stroke();
    }
    // moon shimmer
    for (const m of this.shimmer) {
      const a = 0.08 + 0.12 * (0.5 + 0.5 * Math.sin(now * 1.7 + m.ph));
      g.strokeStyle = `rgba(215,230,245,${a.toFixed(3)})`;
      g.beginPath();
      g.moveTo(m.x - m.len / 2, m.y);
      g.lineTo(m.x + m.len / 2, m.y);
      g.stroke();
    }

    // foam around the rocks
    g.lineCap = 'round';
    for (let i = 0; i < sim.rocks.length; i++) {
      const r = sim.rocks[i];
      for (let k = 0; k < 6; k++) {
        const p = 0.5 + 0.5 * Math.sin(now * 1.4 + i * 2 + k * 1.7);
        const a0 = k * 1.05 + now * 0.08 + i;
        const rad = r.r * (1.18 + p * 0.22);
        g.strokeStyle = `rgba(225,238,250,${(0.1 + 0.22 * p + storm * 0.12).toFixed(3)})`;
        g.lineWidth = 0.8 + p * 0.8;
        g.beginPath();
        g.ellipse(r.x, r.y + 2, rad, rad * 0.78, 0, a0, a0 + 0.45 + p * 0.3);
        g.stroke();
      }
    }
    // foam along the breakwater
    if (this.breakwater) {
      for (let k = 0; k < 9; k++) {
        const t = k / 8, [x, y] = this.breakwater(t);
        const p = 0.5 + 0.5 * Math.sin(now * 1.3 + k * 1.9);
        g.strokeStyle = `rgba(225,238,250,${(0.08 + 0.2 * p + storm * 0.12).toFixed(3)})`;
        g.lineWidth = 1;
        g.beginPath();
        g.arc(x - 9 - p * 3, y, 5 + p * 3, Math.PI * 0.6, Math.PI * 1.4);
        g.stroke();
      }
    }

    // wakes
    for (const b of sim.boats) this.drawWake(g, b, sim);

    // fog below the boats
    this.drawFog(g, sim, dt, fog, wind);

    // boats
    for (const b of sim.boats) this.drawBoat(g, b, sim, now);

    // the beam
    this.drawBeam(g, sim, now);

    // lanterns glowing through the fog
    g.globalCompositeOperation = 'lighter';
    for (const b of sim.boats) {
      if (b.state === 'homing' || b.state === 'docking') {
        const r = (b.T.len * 0.9 + 14) * (0.9 + 0.1 * Math.sin(now * 5 + b.id));
        g.globalAlpha = 0.7 * b.fade;
        g.drawImage(this.glow, b.x - r, b.y - r, r * 2, r * 2);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

    // lock progress rings
    for (const b of sim.boats) {
      if (b.lit > 0.02 && b.lit < 1 && b.state !== 'homing') {
        const r = b.T.len * 0.72 + 4;
        g.lineWidth = 2;
        g.strokeStyle = 'rgba(255,230,170,0.22)';
        g.beginPath();
        g.arc(b.x, b.y, r, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = b.guided ? 'rgba(255,214,120,0.95)' : 'rgba(255,214,120,0.5)';
        g.beginPath();
        g.arc(b.x, b.y, r, -Math.PI / 2, -Math.PI / 2 + b.lit * Math.PI * 2);
        g.stroke();
      }
    }

    // shore, lighthouse, harbor
    g.drawImage(this.shore, 0, 0, W, H);
    this.drawMoored(g, sim, now);
    this.drawLamp(g, sim, now);
    this.drawHarborLights(g, sim, now, dt);

    // rain and lightning
    if (storm > 0.03) this.drawRain(g, dt, storm, wind);
    if (this.bolt) {
      this.bolt.t += dt;
      if (this.bolt.t < 0.22) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = `rgba(230,240,255,${(1 - this.bolt.t / 0.22).toFixed(3)})`;
        g.lineWidth = 2;
        g.shadowColor = 'rgba(200,220,255,0.9)';
        g.shadowBlur = 12;
        g.beginPath();
        this.bolt.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
        g.restore();
      } else this.bolt = null;
    }
    if (sim.flash > 0) {
      g.fillStyle = `rgba(215,228,255,${(sim.flash * (this.reduced ? 0.08 : 0.3)).toFixed(3)})`;
      g.fillRect(0, 0, W, H);
    }

    // effects
    this.drawFx(g, dt);

    // lamp out: the night goes darker
    if (sim.lampOut) {
      sim._dark = Math.min(1, (sim._dark || 0) + dt * 0.8);
      g.fillStyle = `rgba(2,6,16,${(sim._dark * 0.45).toFixed(3)})`;
      g.fillRect(0, 0, W, H);
    }

  }

  drawWake(g, b, sim) {
    const tr = b.trail;
    if (tr.length < 6 || (this.lowFx && b.state !== 'homing')) return;
    const a0 = (b.state === 'homing' ? 0.3 : 0.18) * b.fade * Math.max(sim.visibility(b), b.reveal);
    g.lineWidth = 1.1;
    const n = tr.length / 2;
    for (let i = 1; i < n; i++) {
      const k = i / n;
      g.strokeStyle = `rgba(210,230,248,${(a0 * k).toFixed(3)})`;
      const x0 = tr[(i - 1) * 2], y0 = tr[(i - 1) * 2 + 1], x1 = tr[i * 2], y1 = tr[i * 2 + 1];
      const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d, spread = (1 - k) * b.T.wid * 0.9 + b.T.wid * 0.25;
      g.beginPath();
      g.moveTo(x0 + nx * spread, y0 + ny * spread);
      g.lineTo(x1 + nx * (spread - 0.6), y1 + ny * (spread - 0.6));
      g.moveTo(x0 - nx * spread, y0 - ny * spread);
      g.lineTo(x1 - nx * (spread - 0.6), y1 - ny * (spread - 0.6));
      g.stroke();
    }
  }

  drawFog(g, sim, dt, fog, wind) {
    if (fog < 0.02) return;
    const W = this.W, H = this.H;
    // the fog is soft, so it is painted on a small canvas and stretched, which is far cheaper on a phone
    const k = 0.33;
    const fw = Math.ceil(W * k), fh = Math.ceil(H * k);
    if (!this.fogC || this.fogC.width !== fw || this.fogC.height !== fh) this.fogC = mk(fw, fh);
    const f = this.fogC.getContext('2d');
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.clearRect(0, 0, fw, fh);
    f.setTransform(k, 0, 0, k, 0, 0);
    const veil = f.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, `rgba(160,182,205,${(fog * 0.6).toFixed(3)})`);
    veil.addColorStop(0.55, `rgba(150,172,196,${(fog * 0.28).toFixed(3)})`);
    veil.addColorStop(1, `rgba(140,165,190,${(fog * 0.06).toFixed(3)})`);
    f.fillStyle = veil;
    f.fillRect(0, 0, W, H);
    const n = this.lowFx ? Math.round(3 + fog * 5) : Math.round(6 + fog * 20);
    for (let i = 0; i < n && i < this.puffs.length; i++) {
      const p = this.puffs[i];
      const sz = p.sc * 250;
      p.x += (p.sp + wind * 0.6) * dt;
      if (p.x > W + sz * 0.5) p.x = -sz * 0.5;
      if (p.x < -sz * 0.5) p.x = W + sz * 0.5;
      const top = 1 - p.y / H;
      f.globalAlpha = clamp(fog * (0.35 + 0.9 * top) * 1.1, 0, 1);
      f.drawImage(this.puffSprites[p.spr], p.x - sz / 2, p.y - sz * 0.3, sz, sz * 0.6);
    }
    f.globalAlpha = 1;
    g.drawImage(this.fogC, 0, 0, fw / k, fh / k);
  }

  drawBoat(g, b, sim, now) {
    const T = b.T;
    const vis = b.state === 'homing' || b.state === 'docking' ? Math.max(0.9, sim.visibility(b)) : Math.max(sim.visibility(b), b.reveal);
    const alpha = clamp(vis, 0.05, 1) * b.fade;
    const L = T.len, Wd = T.wid;
    const bob = Math.sin(now * 2.2 + b.phase) * 0.06;
    g.save();
    g.translate(b.x, b.y);
    g.rotate(b.h + Math.PI / 2 + bob);
    const sc = b.state === 'docking' ? 1 - (1 - b.fade) * 0.4 : 1;
    g.scale(sc, sc);
    g.globalAlpha = alpha * 0.35;
    g.fillStyle = '#04101f';
    g.beginPath();
    g.ellipse(1.5, 2.5, Wd * 0.62, L * 0.55, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = alpha;
    const hull = HULLS[b.hue % HULLS.length];
    const deck = DECKS[b.hue % DECKS.length];
    // hull
    g.fillStyle = hull;
    g.beginPath();
    if (b.type === 'ferry') {
      g.moveTo(0, -L / 2);
      g.quadraticCurveTo(Wd / 2, -L * 0.36, Wd / 2, -L * 0.15);
      g.lineTo(Wd / 2, L * 0.42);
      g.quadraticCurveTo(Wd / 2, L / 2, 0, L / 2);
      g.quadraticCurveTo(-Wd / 2, L / 2, -Wd / 2, L * 0.42);
      g.lineTo(-Wd / 2, -L * 0.15);
      g.quadraticCurveTo(-Wd / 2, -L * 0.36, 0, -L / 2);
    } else {
      g.moveTo(0, -L / 2);
      g.quadraticCurveTo(Wd * 0.62, -L * 0.1, Wd * 0.42, L / 2);
      g.lineTo(-Wd * 0.42, L / 2);
      g.quadraticCurveTo(-Wd * 0.62, -L * 0.1, 0, -L / 2);
    }
    g.fill();
    g.strokeStyle = 'rgba(20,14,10,0.45)';
    g.lineWidth = 0.8;
    g.stroke();
    // deck
    g.fillStyle = deck;
    g.globalAlpha = alpha * 0.9;
    g.beginPath();
    if (b.type === 'ferry') g.rect(-Wd * 0.34, -L * 0.3, Wd * 0.68, L * 0.68);
    else g.ellipse(0, L * 0.05, Wd * 0.28, L * 0.36, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = alpha;
    const lit = b.state === 'homing' || b.state === 'docking';
    if (b.type === 'trawler') {
      g.fillStyle = '#3b4a5a';
      g.fillRect(-Wd * 0.3, L * 0.08, Wd * 0.6, L * 0.24);
      g.fillStyle = lit ? '#ffe3a0' : '#1c2530';
      g.fillRect(-Wd * 0.18, L * 0.12, Wd * 0.36, L * 0.07);
      g.strokeStyle = 'rgba(40,30,20,0.8)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(0, -L * 0.15);
      g.lineTo(-Wd * 0.75, -L * 0.32);
      g.moveTo(0, -L * 0.15);
      g.lineTo(Wd * 0.75, -L * 0.32);
      g.stroke();
    } else if (b.type === 'ferry') {
      g.fillStyle = '#e9e1cf';
      g.fillRect(-Wd * 0.28, -L * 0.18, Wd * 0.56, L * 0.5);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = lit ? '#ffd987' : '#27313e';
        g.fillRect(-Wd * 0.2, -L * 0.13 + i * L * 0.085, Wd * 0.14, L * 0.045);
        g.fillRect(Wd * 0.06, -L * 0.13 + i * L * 0.085, Wd * 0.14, L * 0.045);
      }
      g.fillStyle = '#b8433a';
      g.beginPath();
      g.arc(0, L * 0.38, Wd * 0.13, 0, Math.PI * 2);
      g.fill();
    } else if (b.type === 'sail') {
      const sway = Math.sin(now * 1.3 + b.phase) * 0.15 + (sim.windNow || 0) * 0.01;
      g.save();
      g.rotate(sway);
      g.fillStyle = '#f6efe0';
      g.beginPath();
      g.moveTo(0, -L * 0.32);
      g.quadraticCurveTo(Wd * 0.95, L * 0.02, 0.5, L * 0.36);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(60,45,30,0.6)';
      g.lineWidth = 0.7;
      g.stroke();
      g.restore();
    } else {
      // skiff: seats and a rower
      g.strokeStyle = 'rgba(60,45,30,0.6)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(-Wd * 0.3, 0);
      g.lineTo(Wd * 0.3, 0);
      g.moveTo(-Wd * 0.24, L * 0.22);
      g.lineTo(Wd * 0.24, L * 0.22);
      g.stroke();
      g.fillStyle = '#2d3946';
      g.beginPath();
      g.arc(0, L * 0.1, 1.9, 0, Math.PI * 2);
      g.fill();
      const oar = Math.sin(now * 4 + b.phase) * 0.35;
      g.strokeStyle = 'rgba(90,65,40,0.9)';
      g.beginPath();
      g.moveTo(0, L * 0.1);
      g.lineTo(-Wd * 1.1, L * 0.1 + oar * 6);
      g.moveTo(0, L * 0.1);
      g.lineTo(Wd * 1.1, L * 0.1 + oar * 6);
      g.stroke();
    }
    // lantern at the bow
    g.fillStyle = lit ? '#fff1c4' : '#e07a4a';
    g.globalAlpha = lit ? alpha : alpha * 0.8;
    g.beginPath();
    g.arc(0, -L * 0.3, lit ? 2 : 1.3, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // a warm wash over boats standing in the light
    if (b.inBeam && !lit) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.25;
      const r = L * 0.9;
      g.drawImage(this.glow, b.x - r, b.y - r, r * 2, r * 2);
      g.restore();
    }
    // faint dot so a boat deep in fog can still be spotted by someone looking closely
    if (alpha < 0.3 && !lit) {
      g.fillStyle = `rgba(255,160,110,${(0.22 * b.fade).toFixed(3)})`;
      g.beginPath();
      g.arc(b.x, b.y, 1.2, 0, Math.PI * 2);
      g.fill();
    }
  }

  drawBeam(g, sim, now) {
    if (sim.lampOut && (sim._dark || 0) > 0.5) return;
    const L = sim.lamp;
    const dir = sim.beamA - Math.PI / 2;
    const half = sim.beamHalf;
    const reach = sim.reach;
    let I = 0.85 + 0.35 * sim.fogNow;
    if (sim.oil < 20) I *= 0.7 + 0.3 * Math.abs(Math.sin(now * 13) * Math.sin(now * 7.1));
    if (sim.lampOut) I *= Math.max(0, 1 - (sim._dark || 0) * 2);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const B = this.beam;
    g.translate(L.x, L.y);
    g.rotate(sim.beamA);
    g.scale(Math.tan(half) / Math.tan(B.H0), reach / B.R0);
    // a warm wash first so the blue sea turns golden, then light added on top
    if (!this.lowFx) {
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = clamp(0.42 * I, 0, 1);
      g.drawImage(B.c, -B.halfW, -B.R0, B.halfW * 2, B.R0);
    }
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = clamp((this.lowFx ? 0.75 : 0.5) * I, 0, 1);
    g.drawImage(B.c, -B.halfW, -B.R0, B.halfW * 2, B.R0);
    g.restore();
    g.save();
    g.globalCompositeOperation = 'lighter';
    // mark where the light can still guide a boat
    const lr = sim.lockRange;
    g.strokeStyle = `rgba(255,225,150,${(0.12 * I).toFixed(3)})`;
    g.lineWidth = 1.2;
    g.setLineDash([2, 5]);
    g.beginPath();
    g.arc(L.x, L.y, lr, dir - half, dir + half);
    g.stroke();
    g.setLineDash([]);
    g.restore();
  }

  drawLamp(g, sim, now) {
    const L = sim.lamp;
    let I = sim.lampOut ? Math.max(0, 1 - (sim._dark || 0) * 1.5) : 1;
    if (sim.oil < 20 && !sim.lampOut) I *= 0.75 + 0.25 * Math.abs(Math.sin(now * 11));
    g.save();
    g.fillStyle = `rgba(255,${Math.round(200 + 30 * I)},${Math.round(120 * I + 40)},${(0.3 + 0.7 * I).toFixed(3)})`;
    g.fillRect(L.x - 7.5, L.y - 8, 15, 17);
    g.globalCompositeOperation = 'lighter';
    const r = 34 + 4 * Math.sin(now * 2);
    g.globalAlpha = 0.9 * I;
    g.drawImage(this.glow, L.x - r, L.y - r, r * 2, r * 2);
    // cottage and tower windows
    const cw = this.cottageWindow;
    if (cw) {
      g.globalAlpha = 0.6 + 0.1 * Math.sin(now * 3.1);
      g.drawImage(this.glow, cw.x - 9, cw.y - 9, 18, 18);
    }
    g.restore();
    if (cw) {
      g.fillStyle = '#ffd98a';
      g.fillRect(cw.x - 2.5, cw.y - 2.5, 5, 5);
    }
  }

  drawMoored(g, sim, now) {
    const n = Math.min(sim.home, 8);
    const d = sim.dock;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const x = d.x + side * 11, y = d.y + 14 + Math.floor(i / 2) * 15;
      g.save();
      g.translate(x, y + Math.sin(now * 1.5 + i) * 0.4);
      g.fillStyle = HULLS[(i * 3) % HULLS.length];
      g.beginPath();
      g.moveTo(0, -7);
      g.quadraticCurveTo(4, -1, 3, 6);
      g.lineTo(-3, 6);
      g.quadraticCurveTo(-4, -1, 0, -7);
      g.fill();
      g.fillStyle = 'rgba(255,220,140,0.9)';
      g.fillRect(-0.8, -4.5, 1.6, 1.6);
      g.restore();
    }
  }

  drawHarborLights(g, sim, now, dt) {
    const d = sim.dock;
    this.pierPulse = Math.max(0, this.pierPulse - dt * 1.5);
    const blink = 0.55 + 0.45 * Math.sin(now * 2.4);
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const [dx, col] of [[-7, '#ff7a64'], [7, '#78f0aa']]) {
      const r = 8 + this.pierPulse * 14;
      g.globalAlpha = clamp(0.55 * blink + this.pierPulse * 0.4, 0, 1);
      g.drawImage(this.glow, d.x + dx - r, d.y + 4 - r, r * 2, r * 2);
      g.globalAlpha = clamp(0.5 + 0.5 * blink, 0, 1);
      g.fillStyle = col;
      g.beginPath();
      g.arc(d.x + dx, d.y + 4, 1.8, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  drawRain(g, dt, storm, wind) {
    const W = this.W, H = this.H;
    const n = Math.round(this.rain.length * storm * (this.lowFx ? 0.5 : 1));
    const slant = (wind || 0) * 0.02 + 0.12;
    g.strokeStyle = `rgba(190,210,235,${(0.3 * storm).toFixed(3)})`;
    g.lineWidth = 0.8;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const r = this.rain[i];
      r.y += r.s * dt;
      r.x += r.s * slant * dt;
      if (r.y > H) { r.y = -r.l; r.x = Math.random() * W; }
      if (r.x > W) r.x -= W;
      if (r.x < 0) r.x += W;
      g.moveTo(r.x, r.y);
      g.lineTo(r.x - r.l * slant, r.y - r.l);
    }
    g.stroke();
  }

  drawFx(g, dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      if (f.t < 0) continue;
      const k = f.t / f.dur;
      if (k >= 1) { this.fx.splice(i, 1); continue; }
      g.strokeStyle = `rgba(${f.color},${((1 - k) * 0.8).toFixed(3)})`;
      g.lineWidth = 1.5 * (1 - k) + 0.5;
      g.beginPath();
      g.arc(f.x, f.y, lerp(f.r0, f.r1, 1 - (1 - k) * (1 - k)), 0, Math.PI * 2);
      g.stroke();
    }
    g.textAlign = 'center';
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const f = this.texts[i];
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) { this.texts.splice(i, 1); continue; }
      const y = f.y - 26 * (1 - (1 - k) * (1 - k));
      const a = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4);
      g.globalAlpha = a;
      g.font = '600 15px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Noto Serif", serif';
      g.fillStyle = 'rgba(4,10,20,0.6)';
      g.fillText(f.text, f.x + 1, y + 1);
      g.fillStyle = '#ffe3a0';
      g.fillText(f.text, f.x, y);
      if (f.sub) {
        g.font = 'italic 11px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
        g.fillStyle = '#f3e9d2';
        g.fillText(f.sub, f.x, y + 13);
      }
    }
    g.globalAlpha = 1;
  }
}
