// Everything is drawn from code: bold Western comic style, heavy ink outlines.
import { W, H, PALETTE as P, BANDANAS } from './data.js';

export const INK = '#1A0F0A';
const TAU = Math.PI * 2;

export function ink(g, fill, lw = 2.2) {
  if (fill) { g.fillStyle = fill; g.fill(); }
  g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke();
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
function poly(g, pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); }
function lerp(a, b, t) { return a + (b - a) * t; }
function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp(pa >> 16, pb >> 16, t)), gg = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${gg},${bl})`;
}
// deterministic noise for texture details
function hash(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }

// ---------------------------------------------------------------- scenes
// Each scene: sky colors, layer painters (core coords 0..W, 0..H) and spawn slots.
// Slot kinds: window (clip to rect), cover/roof (clip above a line). y = clip line (target waist).

const SKIES = {
  main:   { top: '#3A1E3A', mid: '#C2452B', low: '#F0A04B', ground: '#B5703A', ground2: '#7A4122', sun: '#FFD27A' },
  rail:   { top: '#24183A', mid: '#7E2F45', low: '#D8603A', ground: '#6E4630', ground2: '#3E2619', sun: '#FFB46A' },
  canyon: { top: '#0C0A1E', mid: '#1E1B3A', low: '#3E2E5C', ground: '#5A2A1E', ground2: '#2C1410', sun: '#F1E3C6' },
  mine:   { top: '#0B0807', mid: '#1A120D', low: '#2A1D14', ground: '#2B1E15', ground2: '#140E0A', sun: '#F2C14E' },
  hill:   { top: '#5B6FA0', mid: '#F0A35A', low: '#FFE08A', ground: '#8C6A3E', ground2: '#5A4024', sun: '#FFF2B0' },
};

export function skyFor(id) { return SKIES[id]; }

function gradSky(g, sky, y0, y1) {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, sky.top); gr.addColorStop(0.55, sky.mid); gr.addColorStop(1, sky.low);
  return gr;
}

function mesas(g, y, color, seed, amp = 40) {
  g.beginPath(); g.moveTo(-20, y + 60);
  let x = -20;
  while (x < W + 30) {
    const w = 30 + hash(seed + x) * 70, h = hash(seed + x * 1.7) * amp;
    if (hash(seed + x * 3.1) > 0.45) { // flat top mesa
      g.lineTo(x + 8, y - h); g.lineTo(x + w - 8, y - h); g.lineTo(x + w, y);
    } else { g.lineTo(x + w * 0.5, y - h * 0.5); g.lineTo(x + w, y); }
    x += w;
  }
  g.lineTo(W + 30, y + 60); g.closePath(); g.fillStyle = color; g.fill();
}

function plank(g, x, y, w, h, c1, c2, horizontal = true, seed = 1) {
  g.save(); rr(g, x, y, w, h, 0); g.clip();
  g.fillStyle = c1; g.fillRect(x, y, w, h);
  g.strokeStyle = c2; g.lineWidth = 1.2;
  if (horizontal) { for (let yy = y + 7; yy < y + h; yy += 8) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke(); } }
  else { for (let xx = x + 9; xx < x + w; xx += 10) { g.beginPath(); g.moveTo(xx, y); g.lineTo(xx, y + h); g.stroke(); } }
  // grain flecks
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < w * h / 160; i++) { const px = x + hash(seed + i) * w, py = y + hash(seed * 3 + i) * h; g.fillRect(px, py, 3 + hash(i) * 6, 1); }
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 2.2; g.strokeRect(x, y, w, h);
}

function sign(g, x, y, w, h, text, bg = '#2A1A10', fg = P.parchment, size = 14) {
  rr(g, x, y, w, h, 3); ink(g, bg, 2.2);
  g.fillStyle = fg; g.font = `${size}px Rye, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, x + w / 2, y + h / 2 + 1);
}

function windowFrame(g, x, y, w, h, interior = '#1C1210', shutters = '#5A3A22') {
  rr(g, x, y, w, h, 2); ink(g, interior, 2.4);
  // warm lamp glow inside
  // lamplight: a warm pool low in the frame, so outlaws read as dark shapes against a lit room
  const gr = g.createRadialGradient(x + w / 2, y + h * 0.78, 1, x + w / 2, y + h * 0.7, w * 0.95);
  gr.addColorStop(0, 'rgba(255,205,110,0.62)'); gr.addColorStop(0.45, 'rgba(232,150,60,0.3)'); gr.addColorStop(1, 'rgba(242,193,78,0)');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(26,15,10,0.55)'; g.lineWidth = 1.4; // window muntins
  g.beginPath(); g.moveTo(x + w / 2, y + 1); g.lineTo(x + w / 2, y + h * 0.45); g.moveTo(x + 1, y + h * 0.45); g.lineTo(x + w - 1, y + h * 0.45); g.stroke();
  // shutters
  g.fillStyle = shutters; g.strokeStyle = INK; g.lineWidth = 2;
  g.fillRect(x - 9, y, 8, h); g.strokeRect(x - 9, y, 8, h);
  g.fillRect(x + w + 1, y, 8, h); g.strokeRect(x + w + 1, y, 8, h);
  // sill
  rr(g, x - 4, y + h - 1, w + 8, 5, 1); ink(g, '#7A5233', 2);
}

function barrel(g, x, y, w = 34, h = 44, c = '#7A4A26') {
  // x center, y top
  g.beginPath(); g.ellipse(x, y + h, w / 2, 5, 0, 0, Math.PI); g.lineTo(x - w / 2, y + 4);
  g.ellipse(x, y + 4, w / 2, 5, 0, Math.PI, TAU); g.closePath(); ink(g, c, 2.4);
  g.strokeStyle = '#3A2414'; g.lineWidth = 3;
  [0.3, 0.75].forEach(f => { g.beginPath(); g.ellipse(x, y + 4 + (h - 4) * f, w / 2, 4.5, 0, 0, Math.PI); g.stroke(); });
  g.beginPath(); g.ellipse(x, y + 4, w / 2, 5, 0, 0, TAU); ink(g, '#5A3418', 2.2);
  g.fillStyle = 'rgba(255,220,160,0.18)'; g.fillRect(x - w / 2 + 4, y + 8, 5, h - 12);
}

function crate(g, x, y, w, h, c = '#9A6A3A') {
  rr(g, x, y, w, h, 1); ink(g, c, 2.4);
  g.strokeStyle = '#5A3A1E'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 3, y + 3); g.lineTo(x + w - 3, y + h - 3); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(x + 3, y + 3, w - 6, h - 6);
}

function cactus(g, x, y, s = 1, c = '#3E6B3A') {
  g.save(); g.translate(x, y); g.scale(s, s);
  rr(g, -7, -70, 14, 70, 7); ink(g, c, 2.4);
  rr(g, -22, -50, 10, 26, 5); ink(g, c, 2.2); rr(g, -22, -30, 18, 9, 4); ink(g, c, 2.2);
  rr(g, 12, -60, 10, 30, 5); ink(g, c, 2.2); rr(g, 4, -36, 18, 9, 4); ink(g, c, 2.2);
  g.restore();
}

function gravestone(g, x, y, w, h, c = '#9C9486') {
  g.beginPath(); g.moveTo(x - w / 2, y + h); g.lineTo(x - w / 2, y + w / 2); g.arc(x, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y + h); g.closePath();
  ink(g, c, 2.4);
  g.strokeStyle = 'rgba(26,15,10,0.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - w * 0.25, y + w * 0.6); g.lineTo(x + w * 0.25, y + w * 0.6); g.stroke();
  g.beginPath(); g.moveTo(x - w * 0.2, y + w * 0.8); g.lineTo(x + w * 0.15, y + w * 0.8); g.stroke();
}
function cross(g, x, y, s = 1, c = '#6B4A2E') {
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(0.06);
  rr(g, -3, -40, 6, 46, 1); ink(g, c, 2); rr(g, -14, -30, 28, 6, 1); ink(g, c, 2); g.restore();
}

function hitchPost(g, x, y) {
  rr(g, x - 4, y, 8, 60, 1); ink(g, '#6B4527', 2.2);
}

function tumbleweedShape(g, r) {
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = 'rgba(160,120,70,0.55)'; g.fill();
  g.strokeStyle = '#6A4A28'; g.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(Math.cos(i) * r * 0.3, Math.sin(i * 1.7) * r * 0.3, r * (0.45 + hash(i) * 0.5), i, i + 3.5); g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
}
export function drawTumbleweed(g, x, y, r, rot) { g.save(); g.translate(x, y); g.rotate(rot); tumbleweedShape(g, r); g.restore(); }

// ---------- Main Street
const MAIN = {
  far(g, sky) {
    g.fillStyle = gradSky(g, sky, 0, 340); g.fillRect(-20, 0, W + 40, 340);
    // sun with rings
    const sx = 250, sy = 255;
    const gr = g.createRadialGradient(sx, sy, 10, sx, sy, 150); gr.addColorStop(0, 'rgba(255,214,122,0.85)'); gr.addColorStop(1, 'rgba(255,214,122,0)');
    g.fillStyle = gr; g.fillRect(-20, 60, W + 40, 300);
    g.beginPath(); g.arc(sx, sy, 46, 0, TAU); g.fillStyle = sky.sun; g.fill();
    g.fillStyle = 'rgba(194,69,43,0.5)'; [0, 1, 2].forEach(i => g.fillRect(sx - 60, sy + 6 + i * 11, 120, 3));
    mesas(g, 290, '#8C2F1B', 11, 60); mesas(g, 310, '#5E2014', 29, 34);
  },
  mid(g) { // far rooftops
    g.fillStyle = '#3B1A16';
    [[0, 250, 60], [55, 262, 40], [300, 245, 70], [270, 270, 40]].forEach(([x, y, w]) => { g.fillRect(x, y, w, 120); });
    g.beginPath(); g.moveTo(90, 270); g.lineTo(120, 245); g.lineTo(150, 270); g.fill();
    // windmill
    g.strokeStyle = '#3B1A16'; g.lineWidth = 3; g.beginPath(); g.moveTo(195, 300); g.lineTo(203, 215); g.lineTo(211, 300); g.stroke();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.beginPath(); g.moveTo(203, 212); g.lineTo(203 + Math.cos(a) * 18, 212 + Math.sin(a) * 18); g.stroke(); }
  },
  front(g) {
    // street
    const gr = g.createLinearGradient(0, 380, 0, H); gr.addColorStop(0, '#C07A40'); gr.addColorStop(1, '#7A4122');
    g.fillStyle = gr; g.fillRect(-20, 380, W + 40, H - 380);
    g.strokeStyle = 'rgba(90,45,20,0.35)'; g.lineWidth = 2;
    for (let i = 0; i < 14; i++) { const y = 400 + i * 22; g.beginPath(); g.moveTo(-20, y); g.bezierCurveTo(100, y + 6, 240, y - 6, W + 20, y + 3); g.stroke(); }
    // wagon ruts
    g.strokeStyle = 'rgba(70,32,14,0.4)'; g.lineWidth = 3;
    [130, 230].forEach(x => { g.beginPath(); g.moveTo(x, 390); g.lineTo(x + (x - 180) * 2.2, H); g.stroke(); });
    // Saloon
    plank(g, -4, 110, 132, 270, '#9A5A30', '#6E3D1E', true, 3);
    poly(g, [-4, 110, 30, 96, 94, 96, 128, 110]); ink(g, '#8A4E28');
    sign(g, 14, 120, 100, 26, 'SALOON', '#2A1A10', P.gold, 15);
    windowFrame(g, 16, 165, 40, 46); windowFrame(g, 72, 165, 40, 46);
    rr(g, -4, 228, 132, 8, 0); ink(g, '#5A3418'); // balcony
    for (let x = 4; x < 128; x += 12) { g.fillStyle = '#5A3418'; g.fillRect(x, 236, 3, 16); }
    rr(g, -4, 250, 132, 5, 0); ink(g, '#5A3418');
    rr(g, 38, 300, 52, 80, 2); ink(g, '#170E0A'); // doorway
    // swing doors
    [[40, 24], [64, 24]].forEach(([x, w]) => { rr(g, x, 318, w, 34, 3); ink(g, '#B87A44', 2); g.strokeStyle = '#6E3D1E'; g.lineWidth = 1.5;
      for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x + 3, 318 + i * 8); g.lineTo(x + w - 3, 318 + i * 8); g.stroke(); } });
    windowFrame(g, 100, 300, 22, 40);
    // Bank
    plank(g, 128, 138, 108, 242, '#C9B48A', '#9C8660', true, 7);
    rr(g, 124, 132, 116, 12, 1); ink(g, '#8C7A58');
    sign(g, 146, 148, 72, 24, 'BANK', '#1E2A2A', P.parchment, 15);
    windowFrame(g, 142, 188, 34, 44, '#1A1414', '#3F4D4D'); windowFrame(g, 190, 188, 34, 44, '#1A1414', '#3F4D4D');
    rr(g, 158, 298, 48, 82, 2); ink(g, '#2B201A');
    g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(182, 298); g.lineTo(182, 380); g.stroke();
    g.fillStyle = P.gold; g.beginPath(); g.arc(176, 340, 2.5, 0, TAU); g.arc(188, 340, 2.5, 0, TAU); g.fill();
    // General store
    plank(g, 236, 124, 128, 256, '#7C8C6A', '#5A6A4A', false, 13);
    poly(g, [236, 124, 236, 110, 364, 110, 364, 124]); ink(g, '#5A6A4A');
    sign(g, 246, 132, 108, 24, 'GENERAL STORE', '#3A2A16', P.parchment, 10.5);
    windowFrame(g, 256, 176, 36, 46, '#161210', '#6A4A2E'); windowFrame(g, 312, 176, 36, 46, '#161210', '#6A4A2E');
    // porch roof
    poly(g, [236, 262, 364, 262, 364, 276, 236, 280]); ink(g, '#6E3D1E');
    windowFrame(g, 252, 302, 40, 40, '#161210', '#6A4A2E'); rr(g, 306, 300, 40, 80, 2); ink(g, '#2A1C12');
    // porch posts and boardwalk
    [4, 124, 134, 232, 240, 356].forEach(x => { g.fillStyle = '#5A3418'; g.fillRect(x, 255, 5, 125); g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(x, 255, 5, 125); });
    plank(g, -4, 378, W + 8, 14, '#8A5A30', '#5A3418', false, 21);
  },
  near(g) {
    barrel(g, 46, 412, 38, 48); barrel(g, 78, 424, 30, 38, '#6E4020');
    // trough
    rr(g, 148, 444, 84, 30, 3); ink(g, '#6E4527', 2.4); rr(g, 152, 448, 76, 8, 2); ink(g, '#3E6E8A', 1.5);
    [154, 222].forEach(x => { g.fillStyle = '#4A2C16'; g.fillRect(x, 474, 6, 14); });
    barrel(g, 306, 410, 38, 50); crate(g, 270, 430, 30, 30);
    hitchPost(g, 20, 560); hitchPost(g, 120, 560); rr(g, 14, 566, 112, 7, 2); ink(g, '#6B4527', 2);
    hitchPost(g, 250, 556); hitchPost(g, 346, 556); rr(g, 244, 562, 108, 7, 2); ink(g, '#6B4527', 2);
  },
  slots: [
    { k: 'window', x: 36, y: 211, s: 0.72, r: [16, 165, 40, 46] },
    { k: 'window', x: 92, y: 211, s: 0.72, r: [72, 165, 40, 46] },
    { k: 'window', x: 159, y: 232, s: 0.7, r: [142, 188, 34, 44] },
    { k: 'window', x: 207, y: 232, s: 0.7, r: [190, 188, 34, 44] },
    { k: 'window', x: 274, y: 222, s: 0.72, r: [256, 176, 36, 46] },
    { k: 'window', x: 330, y: 222, s: 0.72, r: [312, 176, 36, 46] },
    { k: 'window', x: 64, y: 352, s: 0.88, r: [38, 300, 52, 52] },
    { k: 'window', x: 182, y: 352, s: 0.88, r: [158, 298, 48, 54] },
    { k: 'roof', x: 64, y: 97, s: 0.68 },
    { k: 'roof', x: 300, y: 111, s: 0.68 },
    { k: 'cover', x: 48, y: 416, s: 1 },
    { k: 'cover', x: 190, y: 448, s: 1.04 },
    { k: 'cover', x: 300, y: 414, s: 1 },
  ],
  lane: 440,
};

// ---------- Rail Yard
const RAIL = {
  far(g, sky) {
    g.fillStyle = gradSky(g, sky, 0, 340); g.fillRect(-20, 0, W + 40, 340);
    g.beginPath(); g.arc(120, 300, 60, 0, TAU); g.fillStyle = 'rgba(255,180,106,0.8)'; g.fill();
    mesas(g, 300, '#4A1E2E', 5, 46); mesas(g, 318, '#2E1420', 17, 24);
  },
  mid(g) {
    // telegraph poles
    g.strokeStyle = '#2A1418'; g.lineWidth = 3;
    [30, 150, 270].forEach(x => { g.beginPath(); g.moveTo(x, 330); g.lineTo(x, 250); g.moveTo(x - 10, 258); g.lineTo(x + 10, 258); g.stroke(); });
    g.lineWidth = 1; g.beginPath(); g.moveTo(-20, 262); g.quadraticCurveTo(90, 275, 150, 260); g.quadraticCurveTo(210, 275, 380, 260); g.stroke();
  },
  front(g) {
    const gr = g.createLinearGradient(0, 330, 0, H); gr.addColorStop(0, '#7A5034'); gr.addColorStop(1, '#3E2619');
    g.fillStyle = gr; g.fillRect(-20, 330, W + 40, H - 330);
    // water tower
    [[24, 330], [84, 330]].forEach(([x]) => { g.strokeStyle = INK; g.lineWidth = 2; g.fillStyle = '#4A2E1C'; g.fillRect(x, 200, 7, 140); g.strokeRect(x, 200, 7, 140); });
    g.strokeStyle = '#4A2E1C'; g.lineWidth = 3; g.beginPath(); g.moveTo(28, 230); g.lineTo(88, 300); g.moveTo(88, 230); g.lineTo(28, 300); g.stroke();
    rr(g, 6, 120, 104, 80, 6); ink(g, '#8A5A34'); g.strokeStyle = '#4A2E1C'; g.lineWidth = 3;
    [140, 165, 188].forEach(y => { g.beginPath(); g.moveTo(8, y); g.lineTo(108, y); g.stroke(); });
    poly(g, [0, 122, 58, 92, 116, 122]); ink(g, '#5A3420');
    rr(g, 0, 198, 116, 6, 1); ink(g, '#5A3420');
    // boxcar A
    rr(g, 120, 214, 160, 106, 3); ink(g, '#8C2F1B', 2.6);
    g.strokeStyle = '#5E2014'; g.lineWidth = 1.6; for (let x = 130; x < 280; x += 12) { g.beginPath(); g.moveTo(x, 218); g.lineTo(x, 316); g.stroke(); }
    rr(g, 172, 224, 56, 92, 1); ink(g, '#170E0A', 2.4);
    sign(g, 128, 296, 40, 14, 'P.G.R.R.', '#5E2014', P.parchment, 8);
    rr(g, 116, 208, 168, 8, 2); ink(g, '#4A1810');
    // boxcar B
    rr(g, 288, 226, 90, 94, 3); ink(g, '#5A4A3A', 2.6);
    rr(g, 306, 240, 40, 76, 1); ink(g, '#120C08', 2.4);
    rr(g, 284, 220, 98, 8, 2); ink(g, '#3A2E22');
    // wheels
    [140, 180, 222, 262, 300, 350].forEach(x => { g.beginPath(); g.arc(x, 326, 10, 0, TAU); ink(g, '#2A201A'); });
    // back track
    g.fillStyle = '#3A2A1E'; g.fillRect(-20, 334, W + 40, 6);
    // main track (train lane)
    for (let x = -10; x < W + 20; x += 18) { rr(g, x, 470, 12, 10, 1); ink(g, '#4A3020', 1.6); }
    g.fillStyle = '#8A8A8A'; g.fillRect(-20, 468, W + 40, 4); g.fillRect(-20, 480, W + 40, 4);
    g.strokeStyle = INK; g.lineWidth = 1.5; g.strokeRect(-20, 468, W + 40, 4); g.strokeRect(-20, 480, W + 40, 4);
    // gravel
    g.fillStyle = 'rgba(30,20,14,0.35)'; for (let i = 0; i < 200; i++) g.fillRect(hash(i) * W, 340 + hash(i + 9) * 420, 2, 2);
  },
  near(g) {
    crate(g, 24, 402, 44, 40); crate(g, 36, 370, 30, 32, '#8A5A2A');
    barrel(g, 196, 404, 34, 42, '#5A4A3A');
    crate(g, 290, 396, 48, 46); crate(g, 250, 414, 36, 28, '#7A4A22');
    // switch lever + signal
    g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(330, 600); g.lineTo(330, 520); g.stroke();
    g.beginPath(); g.arc(330, 514, 9, 0, TAU); ink(g, '#B3261E'); g.beginPath(); g.arc(330, 514, 4, 0, TAU); g.fillStyle = '#FFB0A0'; g.fill();
    rr(g, 20, 560, 70, 40, 2); ink(g, '#6E4527'); rr(g, 20, 560, 70, 9, 2); ink(g, '#4A2C16');
  },
  slots: [
    { k: 'roof', x: 58, y: 93, s: 0.62 },
    { k: 'roof', x: 30, y: 197, s: 0.62 },
    { k: 'roof', x: 90, y: 197, s: 0.62 },
    { k: 'window', x: 200, y: 316, s: 0.86, r: [172, 224, 56, 92] },
    { k: 'roof', x: 150, y: 209, s: 0.7 },
    { k: 'roof', x: 250, y: 209, s: 0.7 },
    { k: 'window', x: 326, y: 316, s: 0.8, r: [306, 240, 40, 76] },
    { k: 'cover', x: 48, y: 370, s: 0.9 },
    { k: 'cover', x: 196, y: 408, s: 0.98 },
    { k: 'cover', x: 312, y: 398, s: 0.98 },
  ],
  lane: 460, trainLane: [372, 488],
};

// ---------- Buzzard Canyon
const CANYON = {
  far(g, sky) {
    g.fillStyle = gradSky(g, sky, 0, 380); g.fillRect(-20, 0, W + 40, 380);
    // stars
    g.fillStyle = '#F1E3C6'; for (let i = 0; i < 70; i++) { const s = hash(i * 5) * 1.8 + 0.4; g.globalAlpha = 0.3 + hash(i) * 0.7; g.fillRect(hash(i * 3) * W, hash(i * 7) * 260, s, s); }
    g.globalAlpha = 1;
    // moon
    const mx = 200, my = 150;
    const gr = g.createRadialGradient(mx, my, 30, mx, my, 160); gr.addColorStop(0, 'rgba(241,227,198,0.4)'); gr.addColorStop(1, 'rgba(241,227,198,0)');
    g.fillStyle = gr; g.fillRect(-20, 0, W + 40, 340);
    g.beginPath(); g.arc(mx, my, 58, 0, TAU); g.fillStyle = '#F4E8CC'; g.fill();
    g.fillStyle = 'rgba(180,165,140,0.5)'; [[-18, -12, 12], [14, 10, 9], [-6, 22, 6], [22, -20, 7]].forEach(([x, y, r]) => { g.beginPath(); g.arc(mx + x, my + y, r, 0, TAU); g.fill(); });
    mesas(g, 330, '#2A1E40', 3, 70);
  },
  mid(g) {
    g.fillStyle = '#3E1A24'; g.beginPath(); g.moveTo(-20, 360);
    for (let x = -20; x <= W + 20; x += 20) g.lineTo(x, 300 + Math.sin(x * 0.05) * 20 + hash(x) * 18);
    g.lineTo(W + 20, 400); g.lineTo(-20, 400); g.fill();
  },
  front(g) {
    const gr = g.createLinearGradient(0, 360, 0, H); gr.addColorStop(0, '#6A2E1E'); gr.addColorStop(1, '#2C1410');
    g.fillStyle = gr; g.fillRect(-20, 360, W + 40, H - 360);
    // left cliff
    const cl = '#8C2F1B', cs = '#5E1E12';
    poly(g, [-20, 120, 70, 130, 96, 210, 78, 214, 120, 330, 110, 380, -20, 380]); ink(g, cl, 2.6);
    g.fillStyle = cs; poly(g, [-20, 220, 60, 226, 78, 214, 96, 210, 60, 230, 20, 240, -20, 236]); g.fill();
    rr(g, 20, 206, 80, 9, 3); ink(g, '#A8452A'); // ledge
    rr(g, 50, 318, 74, 9, 3); ink(g, '#A8452A');
    // right cliff
    poly(g, [380, 100, 296, 112, 270, 178, 292, 184, 246, 300, 262, 380, 380, 380]); ink(g, cl, 2.6);
    rr(g, 262, 174, 90, 9, 3); ink(g, '#A8452A');
    rr(g, 236, 292, 84, 9, 3); ink(g, '#A8452A');
    // strata lines
    g.strokeStyle = 'rgba(40,10,6,0.5)'; g.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(-20, 150 + i * 28); g.lineTo(60 + i * 5, 155 + i * 28); g.stroke(); g.beginPath(); g.moveTo(380, 130 + i * 28); g.lineTo(300 - i * 4, 136 + i * 28); g.stroke(); }
    // moonlight rim
    g.strokeStyle = 'rgba(241,227,198,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(70, 130); g.lineTo(96, 210); g.moveTo(296, 112); g.lineTo(270, 178); g.stroke();
  },
  near(g) {
    poly(g, [130, 450, 150, 412, 200, 404, 236, 420, 244, 452]); ink(g, '#7A2A1A', 2.6);
    poly(g, [-10, 470, 10, 436, 60, 430, 84, 460]); ink(g, '#6A2416', 2.6);
    poly(g, [290, 470, 304, 440, 350, 432, 372, 470]); ink(g, '#6A2416', 2.6);
    cactus(g, 110, 560, 1, '#2E5A3A'); cactus(g, 320, 600, 0.8, '#2E5A3A');
    // bones
    g.strokeStyle = '#E9DFC6'; g.lineWidth = 3; g.beginPath(); g.moveTo(180, 580); g.lineTo(214, 586); g.stroke();
    g.beginPath(); g.arc(230, 588, 9, 0, TAU); ink(g, '#E9DFC6', 2);
  },
  slots: [
    { k: 'roof', x: 44, y: 206, s: 0.72 },
    { k: 'roof', x: 80, y: 318, s: 0.82 },
    { k: 'roof', x: 300, y: 174, s: 0.72 },
    { k: 'roof', x: 272, y: 292, s: 0.82 },
    { k: 'cover', x: 190, y: 410, s: 1 },
    { k: 'cover', x: 40, y: 438, s: 1 },
    { k: 'cover', x: 330, y: 440, s: 1 },
  ],
  lane: 470, sky: [90, 300],
};

// ---------- Silver Mine
const MINE = {
  far(g, sky) {
    g.fillStyle = '#120C08'; g.fillRect(-20, 0, W + 40, H);
    // rock wall texture
    for (let i = 0; i < 140; i++) { const x = hash(i) * W, y = hash(i + 50) * 460; g.fillStyle = `rgba(${60 + hash(i) * 40},${40 + hash(i) * 20},30,0.35)`;
      g.beginPath(); g.ellipse(x, y, 10 + hash(i * 2) * 26, 6 + hash(i * 3) * 14, hash(i) * 3, 0, TAU); g.fill(); }
    // silver veins
    g.strokeStyle = 'rgba(201,206,214,0.45)'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { g.beginPath(); let x = hash(i * 9) * W, y = hash(i * 11) * 400; g.moveTo(x, y);
      for (let j = 0; j < 5; j++) { x += 14 - hash(i + j) * 20; y += 12; g.lineTo(x, y); } g.stroke(); }
    // far tunnel mouth
    const gr = g.createRadialGradient(180, 300, 10, 180, 300, 90); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(60, 180, 240, 240);
  },
  mid(g) {
    // side tunnels
    [[40, 300], [320, 300]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 34, 44, 0, Math.PI, TAU); g.lineTo(x + 34, y + 60); g.lineTo(x - 34, y + 60); g.closePath(); ink(g, '#050302', 2.4); });
  },
  front(g) {
    const gr = g.createLinearGradient(0, 380, 0, H); gr.addColorStop(0, '#3A281C'); gr.addColorStop(1, '#140E0A');
    g.fillStyle = gr; g.fillRect(-20, 380, W + 40, H - 380);
    // timber frames
    const wood = '#6B4527';
    [[-6, 18], [342, 18]].forEach(([x, w]) => { rr(g, x, 80, w + 6, 340, 1); ink(g, wood, 2.4); });
    rr(g, -10, 70, W + 20, 20, 1); ink(g, '#5A3820', 2.6);
    poly(g, [12, 90, 52, 90, 12, 130]); ink(g, wood, 2); poly(g, [348, 90, 308, 90, 348, 130]); ink(g, wood, 2);
    [120, 240].forEach(x => { rr(g, x, 160, 12, 220, 1); ink(g, '#5A3820', 2); });
    rr(g, 110, 150, 152, 14, 1); ink(g, '#5A3820', 2);
    // rails converging
    g.strokeStyle = '#8A8A8A'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(160, 380); g.lineTo(60, H); g.moveTo(200, 380); g.lineTo(300, H); g.stroke();
    g.strokeStyle = '#4A3020'; g.lineWidth = 5;
    for (let i = 0; i < 9; i++) { const t = i / 8, y = 390 + t * t * 390, x0 = lerp(158, 50, t * t), x1 = lerp(202, 310, t * t); g.beginPath(); g.moveTo(x0 - 6, y); g.lineTo(x1 + 6, y); g.stroke(); }
    // hanging lantern hook
    g.strokeStyle = '#2A2020'; g.lineWidth = 2; g.beginPath(); g.moveTo(180, 90); g.lineTo(180, 96); g.stroke();
  },
  near(g) {
    // mine carts
    const cart = (x, y) => { poly(g, [x - 44, y, x + 44, y, x + 36, y + 40, x - 36, y + 40]); ink(g, '#5A5A5E', 2.6);
      g.strokeStyle = '#3A3A3E'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 40, y + 14); g.lineTo(x + 40, y + 14); g.stroke();
      g.fillStyle = '#9A9AA6'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x - 30 + i * 12, y - 2 + hash(i + x) * 3, 7, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke(); }
      [x - 24, x + 24].forEach(wx => { g.beginPath(); g.arc(wx, y + 44, 8, 0, TAU); ink(g, '#2A2A2E'); }); };
    cart(80, 420); cart(286, 416);
    // ore pile
    poly(g, [140, 470, 170, 438, 196, 432, 228, 448, 240, 472]); ink(g, '#4A3A30', 2.4);
    rr(g, 14, 570, 60, 30, 2); ink(g, '#6B4527'); sign(g, 250, 560, 92, 26, 'DANGER', '#3A0E0A', P.parchment, 11);
  },
  slots: [
    { k: 'window', x: 40, y: 352, s: 0.78, r: [6, 256, 68, 104] },
    { k: 'window', x: 320, y: 352, s: 0.78, r: [286, 256, 68, 104] },
    { k: 'window', x: 180, y: 360, s: 0.7, r: [132, 220, 96, 140] },
    { k: 'cover', x: 80, y: 418, s: 1 },
    { k: 'cover', x: 286, y: 414, s: 1 },
    { k: 'cover', x: 190, y: 436, s: 0.96 },
    { k: 'roof', x: 180, y: 151, s: 0.66 },
  ],
  lane: 440, dark: true,
};

// ---------- Boot Hill
const HILL = {
  far(g, sky) {
    g.fillStyle = gradSky(g, sky, 0, 340); g.fillRect(-20, 0, W + 40, 340);
    const sx = 110, sy = 300;
    const gr = g.createRadialGradient(sx, sy, 20, sx, sy, 220); gr.addColorStop(0, 'rgba(255,242,176,0.95)'); gr.addColorStop(1, 'rgba(255,242,176,0)');
    g.fillStyle = gr; g.fillRect(-20, 60, W + 40, 300);
    // god rays
    g.save(); g.globalAlpha = 0.18; g.fillStyle = '#FFF6D0';
    for (let i = 0; i < 7; i++) { const a = -2.6 + i * 0.32; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a) * 420, sy + Math.sin(a) * 420); g.lineTo(sx + Math.cos(a + 0.1) * 420, sy + Math.sin(a + 0.1) * 420); g.fill(); }
    g.restore();
    g.beginPath(); g.arc(sx, sy, 40, Math.PI, TAU); g.fillStyle = '#FFF2B0'; g.fill();
    mesas(g, 304, '#B06A4A', 41, 40);
  },
  mid(g) {
    g.fillStyle = '#7A5A3A'; g.beginPath(); g.moveTo(-20, 330); g.quadraticCurveTo(140, 270, 380, 320); g.lineTo(380, 400); g.lineTo(-20, 400); g.fill();
    // far fence
    g.strokeStyle = '#4A3420'; g.lineWidth = 2;
    for (let x = -10; x < 200; x += 14) { g.beginPath(); g.moveTo(x, 322 - x * 0.12); g.lineTo(x, 306 - x * 0.12); g.stroke(); }
  },
  front(g) {
    const gr = g.createLinearGradient(0, 360, 0, H); gr.addColorStop(0, '#A07A48'); gr.addColorStop(1, '#5A4024');
    g.fillStyle = gr; g.fillRect(-20, 350, W + 40, H - 350);
    // church
    plank(g, 200, 220, 170, 170, '#E9DFC6', '#BFB298', false, 31);
    poly(g, [192, 224, 285, 160, 378, 224]); ink(g, '#6B3A2A', 2.6);
    // bell tower
    plank(g, 252, 70, 66, 154, '#E9DFC6', '#BFB298', false, 37);
    poly(g, [246, 74, 285, 22, 324, 74]); ink(g, '#6B3A2A', 2.6);
    g.fillStyle = '#4A2A1E'; g.fillRect(282, 4, 6, 22); g.fillRect(274, 10, 22, 5);
    rr(g, 266, 92, 38, 46, 19); ink(g, '#1C1210', 2.4); // belfry (slot)
    // bell
    g.beginPath(); g.moveTo(276, 112); g.quadraticCurveTo(285, 96, 294, 112); g.lineTo(297, 122); g.lineTo(273, 122); g.closePath(); ink(g, '#C9A23A', 2);
    // door
    rr(g, 262, 300, 46, 90, 22); ink(g, '#3A1E12', 2.6);
    g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(285, 300); g.lineTo(285, 390); g.stroke();
    // round window
    g.beginPath(); g.arc(285, 254, 14, 0, TAU); ink(g, '#3E6E8A', 2.2);
    g.strokeStyle = INK; g.lineWidth = 1.4; g.beginPath(); g.moveTo(271, 254); g.lineTo(299, 254); g.moveTo(285, 240); g.lineTo(285, 268); g.stroke();
    // steps
    rr(g, 252, 388, 66, 8, 1); ink(g, '#9C9486'); rr(g, 244, 396, 82, 8, 1); ink(g, '#8C8476');
    // dead tree
    g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(50, 400); g.lineTo(60, 250); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(58, 290); g.lineTo(20, 250); g.moveTo(60, 270); g.lineTo(110, 220); g.moveTo(80, 250); g.lineTo(90, 200); g.stroke();
    g.strokeStyle = '#3A2A1A'; g.lineWidth = 3; g.beginPath(); g.moveTo(50, 400); g.lineTo(60, 250); g.stroke();
    // noose-free hanging lantern? just a crow perch
  },
  near(g) {
    gravestone(g, 34, 420, 40, 50); gravestone(g, 120, 398, 34, 44, '#8C8476'); gravestone(g, 196, 428, 42, 50, '#A49C8E');
    cross(g, 86, 470, 0.9); cross(g, 160, 474, 1); cross(g, 340, 486, 1.1);
    // front fence
    g.strokeStyle = INK; g.lineWidth = 2; g.fillStyle = '#5A3A22';
    for (let x = 0; x < W; x += 18) { poly(g, [x, 600, x + 8, 600, x + 8, 556, x + 4, 548, x, 556]); g.fill(); g.stroke(); }
    rr(g, -10, 566, W + 20, 6, 1); ink(g, '#5A3A22', 1.8); rr(g, -10, 586, W + 20, 6, 1); ink(g, '#5A3A22', 1.8);
  },
  slots: [
    { k: 'window', x: 285, y: 138, s: 0.6, r: [266, 92, 38, 46] },
    { k: 'window', x: 285, y: 390, s: 0.92, r: [262, 300, 46, 90] },
    { k: 'roof', x: 230, y: 196, s: 0.66 },
    { k: 'roof', x: 340, y: 196, s: 0.66 },
    { k: 'cover', x: 34, y: 424, s: 0.98 },
    { k: 'cover', x: 120, y: 402, s: 0.92 },
    { k: 'cover', x: 196, y: 432, s: 1 },
  ],
  lane: 470,
};

export const SCENES = { main: MAIN, rail: RAIL, canyon: CANYON, mine: MINE, hill: HILL };

// Cache a scene's four layers into offscreen canvases at device resolution.
export function buildLayers(id, pxScale) {
  const sc = SCENES[id], sky = SKIES[id];
  const pad = 16;
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.ceil((W + pad * 2) * pxScale); c.height = Math.ceil(H * pxScale); const g = c.getContext('2d');
    g.setTransform(pxScale, 0, 0, pxScale, pad * pxScale, 0); return [c, g]; };
  const out = { pad };
  [['far', sc.far], ['mid', sc.mid], ['front', sc.front], ['near', sc.near]].forEach(([k, fn]) => { const [c, g] = mk(); fn.call(sc, g, sky); out[k] = c; });
  return out;
}

// ---------------------------------------------------------------- characters
// (x, y) is the waist point (the clip line). s = scale. Drawn upright, facing the camera.
export function drawOutlaw(g, x, y, s, o = {}) {
  const t = o.t || 0;
  g.save(); g.translate(x, y); g.scale(s, s);
  const coat = o.coat || '#4A3426', skin = '#9C8C66', band = BANDANAS[o.band]?.hex || '#C8322A';
  const sway = Math.sin(t * 2.2 + (o.seed || 0)) * 1.2;
  g.rotate(sway * 0.01);
  // torso (tattered duster)
  poly(g, [-20, 6, -16, -36, 16, -36, 20, 6]); ink(g, coat, 2.4);
  // tatters
  g.fillStyle = coat; poly(g, [-20, 6, -16, 12, -12, 6, -7, 13, -2, 6, 4, 12, 9, 6, 14, 13, 20, 6]); g.fill();
  // shirt + lapels
  poly(g, [-7, -36, 7, -36, 4, 4, -4, 4]); ink(g, '#6A5A44', 1.8);
  poly(g, [-9, -36, -2, -18, -12, 0]); ink(g, '#3A281C', 1.6); poly(g, [9, -36, 2, -18, 12, 0]); ink(g, '#3A281C', 1.6);
  // gunbelt
  rr(g, -19, -4, 38, 5, 1); ink(g, '#2A1A10', 1.6); g.fillStyle = P.gold; g.fillRect(-2, -3.5, 4, 4);
  // arms: left arm hangs, right arm raises revolver
  const aim = o.aim || 0; // 0..1 raise
  poly(g, [-16, -34, -26, -16, -22, -2, -16, -6, -18, -18]); ink(g, coat, 2);
  g.beginPath(); g.arc(-23, -2, 4, 0, TAU); ink(g, skin, 1.6);
  g.save(); g.translate(15, -32); g.rotate(-0.4 - aim * 0.9);
  rr(g, -4, 0, 9, 24, 3); ink(g, coat, 2);
  g.beginPath(); g.arc(0.5, 25, 4, 0, TAU); ink(g, skin, 1.6);
  rr(g, -2, 26, 5, 6, 1); ink(g, '#3A3A3A', 1.4); rr(g, -1.5, 30, 3, 12, 1); ink(g, '#5A5A5A', 1.4);
  if (o.muzzle) { g.beginPath(); g.arc(0, 46, 6 + Math.random() * 4, 0, TAU); g.fillStyle = '#FFE08A'; g.fill(); }
  g.restore();
  // neck + head
  rr(g, -4, -42, 8, 7, 2); ink(g, skin, 1.6);
  g.beginPath(); g.ellipse(0, -51, 10, 11.5, 0, 0, TAU); ink(g, skin, 2.2);
  // sunken cheeks
  g.strokeStyle = 'rgba(40,30,20,0.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-7, -51); g.lineTo(-5, -46); g.moveTo(7, -51); g.lineTo(5, -46); g.stroke();
  // bandana over lower face
  poly(g, [-10.5, -49, 10.5, -49, 7, -41, 0, -37, -7, -41]); ink(g, band, 1.8);
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(-3, -45, 1, 0, TAU); g.arc(3, -43, 1, 0, TAU); g.fill();
  // glowing eyes
  const eg = o.eyeGlow ?? 1;
  g.shadowColor = P.teal; g.shadowBlur = 8 * eg;
  g.fillStyle = P.teal; g.beginPath(); g.ellipse(-4, -54, 2.2, 1.5, 0, 0, TAU); g.ellipse(4, -54, 2.2, 1.5, 0, 0, TAU); g.fill();
  g.shadowBlur = 0;
  // hat
  if (o.hat !== false) drawHat(g, 0, -59, 1, o.hatColor || '#3A2A1E');
  g.restore();
}

export function drawHat(g, x, y, s, c = '#3A2A1E', rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.beginPath(); g.ellipse(0, 1, 18, 4, 0, 0, TAU); ink(g, c, 2);
  poly(g, [-10, 0, -9, -11, -3, -13, 0, -11, 3, -13, 9, -11, 10, 0]); ink(g, c, 2);
  rr(g, -10, -3, 20, 3, 1); ink(g, '#1E140E', 1.2);
  g.restore();
}

export function drawFolk(g, x, y, s, o = {}) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const skin = '#E8B892';
  const miner = o.miner;
  // torso: white shirt
  poly(g, [-17, 6, -14, -36, 14, -36, 17, 6]); ink(g, '#F4EFE6', 2.4);
  if (miner) { g.strokeStyle = '#5A3A22'; g.lineWidth = 3; g.beginPath(); g.moveTo(-8, -36); g.lineTo(-6, 6); g.moveTo(8, -36); g.lineTo(6, 6); g.stroke(); }
  else { poly(g, [-11, -20, 11, -20, 13, 6, -13, 6]); ink(g, '#FFFFFF', 1.8); g.strokeStyle = '#C9C0B0'; g.lineWidth = 1; g.beginPath(); g.moveTo(-11, -20); g.lineTo(0, -30); g.lineTo(11, -20); g.stroke(); }
  // arms up (scared)
  [-1, 1].forEach(d => { g.save(); g.translate(d * 13, -33); g.rotate(d * -2.5 + d * Math.sin((o.t || 0) * 9) * 0.15);
    rr(g, -4, 0, 8, 22, 3); ink(g, '#F4EFE6', 2); g.beginPath(); g.arc(0, 24, 4, 0, TAU); ink(g, skin, 1.6); g.restore(); });
  rr(g, -4, -42, 8, 7, 2); ink(g, skin, 1.6);
  g.beginPath(); g.ellipse(0, -51, 10, 11, 0, 0, TAU); ink(g, skin, 2.2);
  // face: wide eyes, open mouth, mustache
  g.fillStyle = INK; g.beginPath(); g.arc(-3.6, -53, 1.6, 0, TAU); g.arc(3.6, -53, 1.6, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(0, -45, 2.4, 3, 0, 0, TAU); g.fill();
  if (!o.lady) { g.strokeStyle = '#5A3420'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-5, -48); g.quadraticCurveTo(0, -50, 5, -48); g.stroke(); }
  if (miner) {
    g.beginPath(); g.arc(0, -58, 11, Math.PI, TAU); ink(g, '#C9A23A', 2); rr(g, -13, -59, 26, 3, 1); ink(g, '#A8842A', 1.4);
    g.beginPath(); g.arc(0, -64, 3.4, 0, TAU); ink(g, '#FFF2B0', 1.4);
  } else if (o.lady) {
    g.beginPath(); g.arc(0, -55, 13, Math.PI * 1.05, Math.PI * 1.95); ink(g, '#D88AA0', 2); rr(g, -4, -44, 8, 3, 1); g.fillStyle = '#D88AA0'; g.fill();
  } else { // bowler
    g.beginPath(); g.ellipse(0, -60, 13, 3, 0, 0, TAU); ink(g, '#3A3A3E', 1.8); g.beginPath(); g.arc(0, -61, 8.5, Math.PI, TAU); ink(g, '#3A3A3E', 1.8);
  }
  g.restore();
}

export function drawVulture(g, x, y, s, flap, dir = 1) {
  g.save(); g.translate(x, y); g.scale(s * dir, s);
  const w = Math.sin(flap) * 0.9;
  ['#2A2226', '#2A2226'].forEach((c, i) => { const d = i ? -1 : 1; g.save(); g.scale(d, 1); g.rotate(-w * 0.6);
    poly(g, [4, -2, 22, -14 - w * 10, 40, -10 - w * 14, 34, -2, 44, 2, 30, 4, 36, 8, 20, 6]); ink(g, c, 2); g.restore(); });
  g.beginPath(); g.ellipse(0, 2, 12, 8, 0, 0, TAU); ink(g, '#3A2E30', 2);
  // ruff + bald head
  g.beginPath(); g.ellipse(10, -3, 6, 5, 0, 0, TAU); ink(g, '#E9DFC6', 1.6);
  g.beginPath(); g.ellipse(16, -6, 5, 4.4, 0, 0, TAU); ink(g, '#C98A7A', 1.6);
  poly(g, [20, -7, 26, -4, 20, -3]); ink(g, '#E9C46A', 1.4);
  g.fillStyle = P.teal; g.shadowColor = P.teal; g.shadowBlur = 6; g.beginPath(); g.arc(17, -7, 1.4, 0, TAU); g.fill(); g.shadowBlur = 0;
  g.restore();
}

export function drawBottle(g, x, y, n, s = 1, hue = 0) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const c = ['#3E7A3A', '#7A4A1E', '#2E5E6E'][hue % 3];
  g.beginPath(); g.moveTo(-8, 0); g.lineTo(-8, -26); g.quadraticCurveTo(-8, -34, -3, -38); g.lineTo(-3, -48); g.lineTo(3, -48); g.lineTo(3, -38); g.quadraticCurveTo(8, -34, 8, -26); g.lineTo(8, 0); g.closePath();
  ink(g, c, 2);
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-5, -30, 2.5, 24);
  rr(g, -7, -22, 14, 14, 2); ink(g, P.parchment, 1.4);
  g.fillStyle = INK; g.font = '12px "Bebas Neue", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 0, -14.5);
  g.restore();
}

export function drawCan(g, x, y, s, rot) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  rr(g, -9, -12, 18, 24, 2); ink(g, '#B8B8C0', 2);
  rr(g, -9, -6, 18, 12, 0); ink(g, '#B3261E', 1.4);
  g.fillStyle = P.parchment; g.font = '8px Rye, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BEANS', 0, 0.5);
  g.beginPath(); g.ellipse(0, -12, 9, 2.5, 0, 0, TAU); ink(g, '#D8D8E0', 1.4);
  g.restore();
}

export function drawDynamite(g, x, y, s, rot, t) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  rr(g, -4, -16, 8, 32, 2); ink(g, '#C8322A', 1.8);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(-4, -4, 8, 3);
  g.strokeStyle = '#3A2A1A'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -16); g.quadraticCurveTo(5, -22, 3, -26); g.stroke();
  const fl = 3 + Math.sin(t * 40) * 1.5;
  g.fillStyle = '#FFE08A'; g.shadowColor = '#FFB040'; g.shadowBlur = 10; g.beginPath(); g.arc(3, -27, fl, 0, TAU); g.fill(); g.shadowBlur = 0;
  g.restore();
}

export function drawTrain(g, x, y0, y1, t) {
  // engine + cars moving; x = front of train
  const h = y1 - y0;
  g.save();
  const car = (cx, w, color, label) => { rr(g, cx, y0 + 10, w, h - 30, 3); ink(g, color, 2.6);
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1.5; for (let xx = cx + 10; xx < cx + w; xx += 12) { g.beginPath(); g.moveTo(xx, y0 + 14); g.lineTo(xx, y1 - 24); g.stroke(); }
    if (label) { g.fillStyle = P.parchment; g.font = '14px Rye, serif'; g.textAlign = 'center'; g.fillText(label, cx + w / 2, y0 + h / 2); }
    [cx + 18, cx + w - 18].forEach(wx => { g.beginPath(); g.arc(wx, y1 - 14, 12, 0, TAU); ink(g, '#2A201A'); }); };
  // engine
  rr(g, x - 150, y0 + 30, 110, h - 50, 6); ink(g, '#2A2A2E', 2.6);
  rr(g, x - 60, y0 + 6, 50, h - 26, 3); ink(g, '#3A3A40', 2.6);
  rr(g, x - 52, y0 + 14, 30, 22, 2); ink(g, '#FFD27A', 2);
  rr(g, x - 140, y0 + 6, 18, 28, 2); ink(g, '#1A1A1E', 2);
  poly(g, [x - 10, y1 - 20, x + 14, y1 - 6, x - 10, y1 - 6]); ink(g, '#B3261E', 2);
  [x - 130, x - 96, x - 62, x - 30].forEach((wx, i) => { g.beginPath(); g.arc(wx, y1 - 14, i < 3 ? 14 : 10, 0, TAU); ink(g, '#B3261E', 2.4);
    g.save(); g.translate(wx, y1 - 14); g.rotate(-x * 0.08); g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.stroke(); g.restore(); });
  car(x - 300, 140, '#8C2F1B', 'P.G.R.R.');
  car(x - 450, 140, '#5A4A3A');
  car(x - 600, 140, '#6E3D1E', 'SILVER');
  g.restore();
}

// ---------------------------------------------------------------- hero portrait (title screen)
export function drawRansom(g, x, y, s, outfit = '#6B4A2E', t = 0) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const sway = Math.sin(t * 1.3) * 3;
  // coat tails blowing
  poly(g, [-60, 0, -44, -170, 44, -170, 70 + sway, 0, 40 + sway, 10, 10, -4, -20, 12, -50, 6]); ink(g, outfit, 3);
  if (outfit === '#9A4A2A') { // poncho pattern
    g.strokeStyle = P.gold; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-50 + i * 4, -120 + i * 30); g.lineTo(50 + sway * 0.5, -120 + i * 30); g.stroke(); }
  }
  if (outfit === '#4A3B2A') { // vest + star
    poly(g, [-24, -168, 24, -168, 28, -60, -28, -60]); ink(g, '#2E241A', 2.4);
    starPath(g, -14, -130, 9, 4); ink(g, P.gold, 2);
  }
  // shirt + bandana
  poly(g, [-16, -170, 16, -170, 10, -110, -10, -110]); ink(g, '#C9B48A', 2.4);
  poly(g, [-20, -176, 20, -176, 0, -150]); ink(g, '#8C2F1B', 2.4);
  // belt + holster + revolver
  rr(g, -46, -70, 92, 12, 2); ink(g, '#2A1A10', 2.4); g.fillStyle = P.gold; g.fillRect(-6, -68, 12, 8);
  rr(g, 30, -66, 18, 44, 4); ink(g, '#4A2C16', 2.2); rr(g, 33, -86, 12, 22, 3); ink(g, '#E9DFC6', 2);
  // arms
  poly(g, [-44, -168, -64, -90, -54, -60, -40, -64, -44, -110]); ink(g, outfit, 2.6);
  poly(g, [44, -168, 60, -100, 50, -72, 38, -78, 40, -110]); ink(g, outfit, 2.6);
  // head
  rr(g, -9, -196, 18, 22, 4); ink(g, '#C08A62', 2.2);
  g.beginPath(); g.ellipse(0, -218, 22, 26, 0, 0, TAU); ink(g, '#C08A62', 2.6);
  // stubble shadow + jaw
  g.fillStyle = 'rgba(60,30,20,0.25)'; g.beginPath(); g.ellipse(0, -204, 18, 12, 0, 0, Math.PI); g.fill();
  // eyes in shadow, scar over left eye
  g.fillStyle = 'rgba(30,15,10,0.55)'; g.fillRect(-22, -232, 44, 12);
  g.fillStyle = '#F1E3C6'; g.fillRect(-12, -227, 7, 2.5); g.fillRect(6, -227, 7, 2.5);
  g.strokeStyle = '#8C2F1B'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-14, -240); g.lineTo(-4, -214); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(-8, -206); g.lineTo(8, -207); g.stroke();
  // hat
  g.beginPath(); g.ellipse(0, -238, 52, 10, -0.04, 0, TAU); ink(g, '#2E2018', 2.8);
  poly(g, [-28, -238, -24, -268, -8, -272, 0, -266, 8, -272, 24, -268, 28, -238]); ink(g, '#2E2018', 2.8);
  rr(g, -27, -246, 54, 7, 1); ink(g, '#8C2F1B', 1.6);
  g.restore();
}

export function starPath(g, x, y, r, inner = r * 0.45, pts = 5) {
  g.beginPath();
  for (let i = 0; i < pts * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / pts, rr2 = i % 2 ? inner : r; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
  g.closePath();
}

// ---------------------------------------------------------------- revolver HUD
export function drawRevolver(g, x, y, s, o = {}) {
  // a side view revolver, barrel pointing up-right
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(o.rot || 0);
  const grip = o.grip || '#E9DFC6';
  const steel = '#5A5E66', dark = '#2E3036';
  // grip
  g.beginPath(); g.moveTo(-10, 8); g.quadraticCurveTo(-26, 30, -18, 58); g.lineTo(4, 58); g.quadraticCurveTo(0, 32, 10, 12); g.closePath(); ink(g, grip, 2.6);
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1.5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-14 + i * 2, 24 + i * 8); g.lineTo(0 + i * 1.5, 22 + i * 8); g.stroke(); }
  // frame
  poly(g, [-14, 0, 30, -4, 34, 12, 10, 16, -12, 12]); ink(g, steel, 2.6);
  // trigger guard
  g.beginPath(); g.arc(8, 20, 9, 0, Math.PI); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  // barrel
  rr(g, 28, -4, 66, 11, 2); ink(g, steel, 2.6); rr(g, 28, 7, 50, 6, 2); ink(g, dark, 2);
  rr(g, 88, -8, 5, 5, 1); ink(g, dark, 1.6);
  // hammer
  poly(g, [-14, 0, -24, -10, -18, -12, -8, -2]); ink(g, dark, 2);
  // heat glow on barrel by combo
  if (o.heat > 0) { g.globalAlpha = Math.min(1, o.heat); g.fillStyle = '#FF7A2A'; g.shadowColor = '#FF5A10'; g.shadowBlur = 14; rr(g, 60, -2, 32, 7, 2); g.fill(); g.shadowBlur = 0; g.globalAlpha = 1; }
  g.restore();
}

export function drawCylinder(g, x, y, r, n, loaded, spin = 0, flashIdx = -1) {
  g.save(); g.translate(x, y); g.rotate(spin);
  g.beginPath(); g.arc(0, 0, r, 0, TAU); ink(g, '#4A4E56', 2.6);
  g.beginPath(); g.arc(0, 0, r * 0.82, 0, TAU); g.fillStyle = '#5A5E66'; g.fill();
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + i * TAU / n, cx = Math.cos(a) * r * 0.58, cy = Math.sin(a) * r * 0.58, cr = r * (n > 6 ? 0.18 : 0.24);
    g.beginPath(); g.arc(cx, cy, cr, 0, TAU);
    if (i < loaded) { ink(g, '#C9A23A', 1.6); g.beginPath(); g.arc(cx, cy, cr * 0.45, 0, TAU); g.fillStyle = '#F2C14E'; g.fill(); }
    else { ink(g, '#141416', 1.6); }
  }
  g.beginPath(); g.arc(0, 0, r * 0.14, 0, TAU); ink(g, '#2E3036', 1.4);
  g.restore();
}

// ---------------------------------------------------------------- bosses
export function drawDeacon(g, x, y, s, o) {
  // giant skeleton preacher, waist at y; o.bones = array of broken bone ids, o.t
  const t = o.t || 0;
  g.save(); g.translate(x, y); g.scale(s, s);
  const bone = '#E9DFC6';
  // tattered black coat
  poly(g, [-52, 30, -40, -100, 40, -100, 52, 30, 30, 22, 10, 36, -12, 22, -34, 36]); ink(g, '#1E1A1E', 3);
  // white collar strip
  rr(g, -8, -100, 16, 14, 2); ink(g, '#F4EFE6', 2);
  // ribcage (breakable plates)
  for (let i = 0; i < 4; i++) {
    if (o.broken?.includes('rib' + i)) continue;
    g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.ellipse(0, -70 + i * 14, 26 - i * 2, 6, 0, 0.2, Math.PI - 0.2); g.stroke();
    g.strokeStyle = bone; g.lineWidth = 4; g.stroke();
  }
  // bible in left hand
  g.save(); g.translate(-46, -40); g.rotate(-0.2 + Math.sin(t * 2) * 0.1);
  rr(g, -14, -10, 28, 22, 2); ink(g, '#3A1E12', 2.4); g.fillStyle = P.gold; g.fillRect(-2, -6, 4, 14); g.fillRect(-6, -2, 12, 4); g.restore();
  // arm bones
  g.strokeStyle = bone; g.lineWidth = 6; g.beginPath(); g.moveTo(-36, -96); g.lineTo(-46, -50); g.moveTo(36, -96); g.lineTo(58, -60 + Math.sin(t * 3) * 6); g.stroke();
  // skull
  g.beginPath(); g.ellipse(0, -128, 26, 28, 0, 0, TAU); ink(g, bone, 3);
  g.fillStyle = INK; g.beginPath(); g.ellipse(-10, -130, 7, 8, 0, 0, TAU); g.ellipse(10, -130, 7, 8, 0, 0, TAU); g.fill();
  poly(g, [0, -122, -4, -114, 4, -114]); g.fill();
  g.fillStyle = INK; for (let i = -3; i <= 3; i++) g.fillRect(i * 5 - 1.5, -106, 3, 6);
  // glowing eyes
  g.fillStyle = P.teal; g.shadowColor = P.teal; g.shadowBlur = 14; g.beginPath(); g.arc(-10, -130, 3, 0, TAU); g.arc(10, -130, 3, 0, TAU); g.fill(); g.shadowBlur = 0;
  // preacher hat
  g.beginPath(); g.ellipse(0, -150, 40, 7, 0, 0, TAU); ink(g, '#1E1A1E', 2.6);
  rr(g, -22, -180, 44, 30, 3); ink(g, '#1E1A1E', 2.6);
  g.restore();
}

export function drawTwin(g, x, y, s, o) {
  drawOutlaw(g, x, y, s, { ...o, band: o.left ? 'green' : 'green', coat: '#2E3A2A', hatColor: '#1E2A1E' });
  // viper fangs on bandana: a small snake emblem
  g.save(); g.translate(x, y); g.scale(s, s);
  g.strokeStyle = '#7ACB6A'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-6, -44); g.quadraticCurveTo(-2, -48, 0, -44); g.quadraticCurveTo(2, -40, 6, -44); g.stroke();
  g.restore();
}

export function drawSal(g, x, y, s, o) {
  const t = o.t || 0, spread = o.spread || 0;
  g.save(); g.translate(x, y); g.scale(s, s);
  // feather cloak wings
  [-1, 1].forEach(d => { g.save(); g.scale(d, 1); g.rotate(-spread * 0.8 + Math.sin(t * 4) * 0.05);
    poly(g, [8, -60, 70, -80 - spread * 30, 96, -40 - spread * 20, 80, -20, 90, 0, 60, -4, 64, 14, 30, 6]); ink(g, '#2A2226', 2.6);
    g.strokeStyle = '#4A3E44'; g.lineWidth = 1.5; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(20 + i * 12, -50 + i * 6); g.lineTo(40 + i * 12, -10 + i * 3); g.stroke(); } g.restore(); });
  // body dress
  poly(g, [-22, 10, -16, -60, 16, -60, 22, 10]); ink(g, '#5A2E3A', 2.4);
  // skull-like face with wild hair
  g.fillStyle = '#E9DFC6'; g.strokeStyle = INK;
  for (let i = 0; i < 9; i++) { g.save(); g.translate(0, -80); g.rotate(-1.3 + i * 0.32); poly(g, [-3, 0, 0, -30 - hash(i) * 10, 3, 0]); ink(g, '#B8B0A8', 1.4); g.restore(); }
  g.beginPath(); g.ellipse(0, -80, 14, 16, 0, 0, TAU); ink(g, '#C8B8A0', 2.4);
  // vulture skull mask beak
  poly(g, [-6, -78, 6, -78, 0, -62]); ink(g, '#E9C46A', 2);
  g.fillStyle = INK; g.beginPath(); g.arc(-6, -84, 4, 0, TAU); g.arc(6, -84, 4, 0, TAU); g.fill();
  g.restore();
}

export function drawRattlerSegment(g, x, y, r, head, rot, broken) {
  g.save(); g.translate(x, y); g.rotate(rot);
  if (head) {
    poly(g, [-r * 1.2, -r * 0.8, r * 1.6, -r * 0.5, r * 2, 0, r * 1.6, r * 0.5, -r * 1.2, r * 0.8]); ink(g, '#E9DFC6', 2.6);
    g.fillStyle = INK; g.beginPath(); g.ellipse(r * 0.6, -r * 0.35, r * 0.3, r * 0.22, 0, 0, TAU); g.ellipse(r * 0.6, r * 0.35, r * 0.3, r * 0.22, 0, 0, TAU); g.fill();
    g.fillStyle = P.teal; g.shadowColor = P.teal; g.shadowBlur = 12; g.beginPath(); g.arc(r * 0.6, -r * 0.35, r * 0.12, 0, TAU); g.arc(r * 0.6, r * 0.35, r * 0.12, 0, TAU); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = '#E9DFC6'; g.lineWidth = 3; g.beginPath(); g.moveTo(r * 1.9, r * 0.2); g.lineTo(r * 2.2, r * 0.9); g.moveTo(r * 1.9, -r * 0.2); g.lineTo(r * 2.2, -r * 0.9); g.stroke();
  } else if (!broken) {
    g.beginPath(); g.arc(0, 0, r, 0, TAU); ink(g, '#D9CFB6', 2.4);
    g.strokeStyle = '#E9DFC6'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -r * 1.5); g.lineTo(0, r * 1.5); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, r * 0.45, 0, TAU); g.stroke();
  } else {
    g.beginPath(); g.arc(0, 0, r * 0.4, 0, TAU); ink(g, '#8C8476', 2);
  }
  g.restore();
}

export function drawRider(g, x, y, s, o) {
  // Pale Rider. phase 1: on bone horse. phase 2: on foot. phase 3: ghost.
  const t = o.t || 0, ph = o.phase || 1;
  g.save(); g.translate(x, y); g.scale(s * (o.dir || 1), s);
  if (ph === 1) {
    const gal = Math.sin(t * 12);
    // bone horse
    g.strokeStyle = '#E9DFC6'; g.lineWidth = 5;
    [[-30, 0], [-18, 0], [22, 0], [34, 0]].forEach(([lx], i) => { g.beginPath(); g.moveTo(lx, -10); g.lineTo(lx + (i % 2 ? gal : -gal) * 10, 30); g.stroke(); });
    g.beginPath(); g.ellipse(0, -20, 44, 18, 0, 0, TAU); ink(g, '#D9CFB6', 2.6);
    g.strokeStyle = INK; g.lineWidth = 2; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 10, -34); g.lineTo(i * 10, -6); g.stroke(); }
    poly(g, [36, -30, 60, -60, 76, -54, 64, -30, 48, -20]); ink(g, '#E9DFC6', 2.4);
    g.fillStyle = P.teal; g.shadowColor = P.teal; g.shadowBlur = 12; g.beginPath(); g.arc(66, -52, 3, 0, TAU); g.fill(); g.shadowBlur = 0;
    // ghost mane
    g.fillStyle = 'rgba(95,242,208,0.5)'; poly(g, [40, -40, 30 - gal * 6, -70, 54, -58]); g.fill();
    g.translate(0, -34);
  }
  if (ph <= 2) {
    poly(g, [-18, 4, -14, -40, 14, -40, 18, 4]); ink(g, '#D8D4CC', 2.4);
    poly(g, [-22, -40, 22, -40, 30 + Math.sin(t * 5) * 6, 6, -30, 6]); g.fillStyle = 'rgba(216,212,204,0.6)'; g.fill();
    g.beginPath(); g.ellipse(0, -54, 11, 12, 0, 0, TAU); ink(g, '#F4F1EA', 2.2);
    g.fillStyle = INK; g.beginPath(); g.ellipse(-4, -56, 3, 3.5, 0, 0, TAU); g.ellipse(4, -56, 3, 3.5, 0, 0, TAU); g.fill();
    g.fillStyle = P.teal; g.shadowColor = P.teal; g.shadowBlur = 10; g.beginPath(); g.arc(-4, -56, 1.5, 0, TAU); g.arc(4, -56, 1.5, 0, TAU); g.fill(); g.shadowBlur = 0;
    drawHat(g, 0, -64, 1.15, '#E9E4D8');
    // scythe-like rifle
    g.strokeStyle = '#3A3A40'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, -30); g.lineTo(40, -60); g.stroke();
  } else {
    // ghost form: big floating skull wreathed in smoke
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(95,242,208,${0.08 + hash(i) * 0.1})`; g.beginPath();
      g.arc(Math.sin(t * 2 + i) * 30, -40 + Math.cos(t * 1.5 + i) * 20 + i * 4, 26 + hash(i) * 20, 0, TAU); g.fill(); }
    g.beginPath(); g.ellipse(0, -60, 32, 36, 0, 0, TAU); ink(g, '#F4F1EA', 3);
    g.fillStyle = INK; g.beginPath(); g.ellipse(-12, -64, 9, 11, 0, 0, TAU); g.ellipse(12, -64, 9, 11, 0, 0, TAU); g.fill();
    g.fillStyle = P.teal; g.shadowColor = P.teal; g.shadowBlur = 18; g.beginPath(); g.arc(-12, -64, 4, 0, TAU); g.arc(12, -64, 4, 0, TAU); g.fill(); g.shadowBlur = 0;
    g.fillStyle = INK; for (let i = -3; i <= 3; i++) g.fillRect(i * 6 - 2, -36, 4, 8);
    drawHat(g, 0, -92, 1.9, '#E9E4D8', Math.sin(t) * 0.08);
  }
  g.restore();
}

// Small icons for the wanted poster (drawn into a poster canvas).
export function drawPosterIcon(g, type, w, h, sd) {
  g.clearRect(0, 0, w, h);
  g.save(); g.translate(w / 2, h * 0.9);
  const sepia = (fn) => { fn(); };
  switch (type) {
    case 'clean': case 'lantern': case 'lastsix':
      sepia(() => drawOutlaw(g, 0, 0, 1.45, { band: 'red', t: 0.6 })); break;
    case 'wanted':
      sepia(() => drawOutlaw(g, 0, 0, 1.45, { band: sd.color === 'mixed' ? 'black' : sd.color, t: 0.6 }));
      if (sd.color === 'mixed') { g.fillStyle = INK; g.font = '40px Rye, serif'; g.textAlign = 'center'; g.fillText('?', 0, -70); }
      break;
    case 'bottles': [-30, 0, 30].forEach((x, i) => drawBottle(g, x, -6, i + 1, 1.3, i)); break;
    case 'escort': drawFolk(g, -22, 0, 1.2, { t: 0 }); drawFolk(g, 26, 0, 1.2, { lady: true, t: 1 }); break;
    case 'quickdraw': drawOutlaw(g, -26, 0, 1.15, { band: 'black', aim: 0.2 }); drawOutlaw(g, 28, 0, 1.15, { band: 'red', aim: 0.2, seed: 2 }); break;
    case 'trick': drawCan(g, -24, -40, 1.6, -0.4); drawCan(g, 22, -64, 1.6, 0.5); break;
    case 'dynamite': drawDynamite(g, -16, -40, 1.8, -0.5, 0); drawDynamite(g, 20, -50, 1.8, 0.4, 1); break;
    case 'boss': {
      const b = sd.boss;
      if (b === 'deacon') drawDeacon(g, 0, 10, 0.62, { t: 0 });
      else if (b === 'twins') { drawTwin(g, -26, 0, 1.15, { t: 0 }); drawTwin(g, 28, 0, 1.15, { t: 1 }); }
      else if (b === 'sal') drawSal(g, 0, 0, 0.9, { spread: 0.6 });
      else if (b === 'rattler') { for (let i = 5; i >= 0; i--) drawRattlerSegment(g, -60 + i * 22, -40 + Math.sin(i) * 14, 11, i === 5, 0, false); }
      else if (b === 'rider') drawRider(g, 0, 0, 0.85, { phase: 1 });
      break;
    }
  }
  g.restore();
}
