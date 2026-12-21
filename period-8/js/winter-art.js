// Winter Break hallway dressing. Drawn only when the loop state has winter:true.
// The clean winter hallway is the thing you memorize; each holiday anomaly changes one of these props.
// Static pieces go through drawWinter (cached with the panorama). Eyes, twinkle and snowflakes
// that actually move go through drawWinterDynamic.
import { Pen, INK, HAND } from './sketch.js';

const VY = 470;
const proj = (ox, zf) => ({
  X: (u, z) => ox + 500 + (u - 0.5) * 1000 / z,
  Yc: z => VY - 470 / z,
  Yf: z => VY + 530 / z,
  Yh: (h, z) => VY + 530 / z - h * 1000 / z,
});

const PINE = '#1e6b40', PINE2 = '#2f8a52', PINE3 = '#143d28';
const RED = '#c7362c', CREAM = '#fbf6ea', GOLD = '#f2c94c', SNOW = '#f7fbff';

function bow(P, x, y, s = 1) {
  const c = P.c; c.save(); c.translate(x, y); c.scale(s, s);
  P.ellipse(-18, 2, 16, 11, RED, INK, 1.4, -0.6);
  P.ellipse(18, 2, 16, 11, RED, INK, 1.4, 0.6);
  P.circle(0, 2, 6.5, GOLD, INK, 1.2);
  P.poly([[-5, 6], [-1, 26], [4, 8]], RED, INK, 1.2);
  P.poly([[5, 6], [1, 26], [-4, 8]], RED, INK, 1.2);
  c.restore();
}
function star(P, cx, cy, r, fill) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.4 : r;
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  P.poly(pts, fill, INK, 1.6);
}
function wrapDelta(a, b, W = 4000) {
  let d = a - b; while (d > W / 2) d -= W; while (d < -W / 2) d += W; return d;
}

/** Foreground Christmas tree, left of center in the near hallway, so the opening view holds it. */
export function treeGeom(S) {
  const z = 1.16, u = 0.38, { X, Yf } = proj(0, S.zf || 5);
  const cx = X(u, z), base = Yf(z) - 4, h = 560, top = base - h;
  return { cx, base, top, h, w: 300 };
}
function treeBulbSpots(g) {
  return [
    [-70, 150], [55, 170], [-20, 210], [80, 240], [-90, 250],
    [20, 290], [-50, 320], [70, 340], [-30, 390], [40, 420], [0, 110], [-60, 200],
  ].map(([dx, dy], i) => ({ x: g.cx + dx, y: g.top + dy, i, col: ['#c7362c', '#f2c94c', '#7eb6e0', '#f4efe4'][i % 4] }));
}

function garlandRun(P, x0, x1, y) {
  P.line(x0, y, x1, y + 6, 3, PINE3);
  for (let x = x0; x < x1; x += 34) {
    P.ellipse(x + 16, y + 22, 26, 14, (Math.round(x / 34) % 2) ? PINE : PINE2, INK, 1.3);
    if ((Math.round(x / 34) % 3) === 0) P.circle(x + 22, y + 16, 4, RED, null);
  }
  for (let x = x0 + 70; x < x1 - 20; x += 210) bow(P, x, y + 4, 0.85);
}
function bareHooks(P, x0, x1, y) {
  for (let x = x0; x < x1; x += 64) {
    P.circle(x, y, 4.5, '#c9a64a', INK, 1.2);
    P.line(x, y + 4, x, y + 18, 2, '#6b5344');
  }
}
function lightWire(P, x0, x1, y) {
  P.line(x0, y, x1, y + 4, 2, '#2a241c');
}

export function stringBulbs() {
  const out = [];
  const push = (x0, x1, y, face) => {
    for (let x = x0, i = 0; x <= x1; x += 48, i++) out.push({ x, y: y + (i % 2) * 14, i, face });
  };
  push(1040, 1960, 64, 1);
  push(3040, 3960, 58, 3);
  return out;
}

function advent(P, S) {
  const x = 1210, y = 168, w = 300, h = 520, wrong = S.advent === 'wrong';
  P.at('advent').rect(x - 8, y - 8, w + 16, h + 16, '#6e1e24', INK, 3);
  P.rect(x, y, w, h, CREAM, INK, 2);
  P.rect(x, y, w, 78, wrong ? '#8e1e1a' : PINE, null);
  P.text(wrong ? 'DAY 25' : 'ADVENT', x + w / 2, y + 42, wrong ? 46 : 36, CREAM, 'center', HAND, 900);
  const nums = wrong ? ['1', '2', '4', '25'] : ['1', '2', '3', '4'];
  const dw = 124, dh = 168;
  nums.forEach((n, i) => {
    const dx = x + 18 + (i % 2) * (dw + 16);
    const dy = y + 96 + Math.floor(i / 2) * (dh + 16);
    const open = (!wrong && n === '1') || (wrong && n === '25');
    if (open && !wrong) {
      P.rect(dx, dy, dw, dh, '#1c2430', INK, 2);
      star(P, dx + dw / 2, dy + dh / 2 + 4, 36, GOLD);
    } else if (open && wrong) {
      P.rect(dx, dy, dw, dh, '#1c2430', INK, 2.4);
      P.text('25', dx + dw / 2, dy + dh / 2 + 6, 72, '#ff5a4f', 'center', 'system-ui, sans-serif', 900);
    } else {
      P.rect(dx, dy, dw, dh, i % 2 ? PINE : RED, INK, 2);
      P.rect(dx + 8, dy + 8, dw - 16, 10, 'rgba(255,255,255,0.35)', null);
      P.text(n, dx + dw / 2, dy + dh / 2 + 8, 64, CREAM, 'center', 'system-ui, sans-serif', 900);
    }
  });
}
function santaPoster(P, S) {
  const x = 1000, y = 148, w = 196, h = 420;
  P.at('santa').rect(x - 10, y - 10, w + 20, h + 20, '#7a1f1a', INK, 3);
  P.rect(x, y, w, h, '#f4efe4', INK, 2);
  // hat
  P.poly([[x + 16, y + 118], [x + w / 2, y + 18], [x + w - 16, y + 118]], RED, INK, 2);
  P.rect(x + 12, y + 108, w - 24, 28, SNOW, INK, 2);
  P.circle(x + w - 28, y + 36, 16, SNOW, INK, 2);
  // face
  P.ellipse(x + w / 2, y + 188, 62, 54, '#f0c7a4', INK, 2);
  // beard
  P.ellipse(x + w / 2, y + 250, 78, 64, SNOW, INK, 2);
  P.ellipse(x + w / 2, y + 300, 46, 36, SNOW, INK, 1.5);
  P.ellipse(x + w / 2 - 28, y + 236, 22, 16, SNOW, null);
  P.ellipse(x + w / 2 + 28, y + 236, 22, 16, SNOW, null);
  if (S.santa !== 'watch') {
    // Pupils sit hard to the side. When they follow you, they swing toward the camera instead.
    for (const s of [-1, 1]) {
      P.ellipse(x + w / 2 + s * 24, y + 176, 13, 11, '#fbf8ef', INK, 1.6);
      P.circle(x + w / 2 + s * 24 - 7, y + 177, 5.8, INK, null);
    }
  }
  P.circle(x + w / 2, y + 198, 7, '#e07a5a', INK, 1.2);
  P.line(x + w / 2 - 16, y + 214, x + w / 2 + 16, y + 214, 2);
  P.rect(x + 16, y + h - 62, w - 32, 44, RED, INK, 2);
  P.text('BE JOLLY', x + w / 2, y + h - 40, 22, CREAM, 'center', HAND, 900);
}
function wreath(P, S) {
  const cx = 1620, cy = 470, r = 74, down = S.wreath === 'down';
  const c = P.c; c.save(); c.translate(cx, cy); if (down) c.rotate(Math.PI);
  P.at('wreath');
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    P.ellipse(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, 24, 13, i % 2 ? PINE : PINE2, INK, 1.2, a);
  }
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.4;
    P.circle(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, 4.5, RED, null);
  }
  bow(P, 0, -r * 0.92, 1.05);
  c.restore();
}
function cane(P, S) {
  if (S.cane === 'melt') {
    P.at('puddle').ellipse(1572, 868, 128, 30, '#f6d2cc', INK, 2);
    P.ellipse(1548, 876, 78, 16, '#e7b2aa', null);
    P.ellipse(1608, 860, 36, 12, SNOW, null);
    // slumped remnant of the hook, lying in the puddle
    const c = P.c; c.save(); c.strokeStyle = RED; c.lineWidth = 16; c.lineCap = 'round';
    c.beginPath(); c.moveTo(1496, 844); c.quadraticCurveTo(1540, 900, 1624, 852); c.stroke();
    c.strokeStyle = SNOW; c.lineWidth = 5; c.setLineDash([10, 12]);
    c.beginPath(); c.moveTo(1504, 840); c.quadraticCurveTo(1544, 888, 1616, 850); c.stroke();
    c.restore();
    return;
  }
  const c = P.c; c.save(); c.translate(1548, 560); c.rotate(-0.18);
  P.at('cane');
  c.strokeStyle = RED; c.lineWidth = 22; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, 250); c.lineTo(0, -40); c.stroke();
  c.beginPath(); c.arc(28, -40, 28, Math.PI, 0); c.stroke();
  c.strokeStyle = SNOW; c.lineWidth = 7; c.setLineDash([14, 14]);
  c.beginPath(); c.moveTo(0, 240); c.lineTo(0, -36); c.stroke();
  c.beginPath(); c.arc(28, -40, 28, Math.PI * 0.95, -0.1); c.stroke();
  c.restore();
}
function xmasTree(P, S) {
  const g = treeGeom(S), lit = S.treeLights !== 'off';
  const { cx, base, top } = g;
  P.at('xtree');
  P.rect(cx - 18, base - 78, 36, 86, '#6b4a2a', INK, 2);
  const tiers = [[0.18, 0.55], [0.4, 0.78], [0.62, 0.98], [0.82, 1.12]];
  tiers.forEach(([t, width], i) => {
    const y = top + g.h * t, hw = g.w * width / 2;
    const leaf = lit ? (i % 2 ? PINE : PINE2) : (i % 2 ? '#0d3320' : '#143d28');
    const hi = lit ? (i % 2 ? '#3d9a62' : '#26784a') : '#0a2416';
    P.poly([[cx, y - 78], [cx + hw, y + 70], [cx - hw, y + 70]], leaf, INK, 2);
    P.poly([[cx, y - 60], [cx + hw * 0.45, y + 10], [cx - hw * 0.2, y + 16]], hi, null);
  });
  star(P, cx, top + 8, lit ? 28 : 22, lit ? GOLD : '#8d8880');
  if (!lit) {
    for (const b of treeBulbSpots(g)) P.circle(b.x, b.y, 7, '#1a1816', INK, 1.4);
    P.ellipse(cx, base - 20, 90, 16, 'rgba(20,16,24,0.35)', null);
  } else {
    for (const b of treeBulbSpots(g)) P.circle(b.x, b.y, 8, b.col, INK, 1.3);
  }
}
function gifts(P, S) {
  const g = treeGeom(S), x = g.cx - 36, y = g.base - 78;
  if (S.gift === 'open') {
    P.at('gift').rect(x, y + 10, 110, 70, '#f4efe4', INK, 2);
    P.poly([[x - 8, y + 10], [x + 118, y + 6], [x + 100, y - 28], [x - 20, y - 18]], '#e7dcc8', INK, 2);
    P.rect(x + 18, y + 28, 70, 36, '#1c2430', null);
    // lid tossed beside the box, tissue spilling
    P.poly([[x + 120, y + 20], [x + 200, y + 8], [x + 188, y + 52], [x + 112, y + 60]], RED, INK, 2);
    P.ellipse(x + 36, y + 18, 22, 12, '#d6453a', null);
    P.ellipse(x + 70, y + 8, 18, 10, CREAM, null);
    P.ellipse(x + 54, y - 8, 16, 9, GOLD, null);
    return;
  }
  P.at('gift').rect(x, y, 108, 78, RED, INK, 2.2);
  P.rect(x + 46, y, 16, 78, GOLD, null);
  P.rect(x, y + 30, 108, 14, GOLD, null);
  bow(P, x + 54, y - 4, 0.9);
  P.rect(x + 120, y + 28, 64, 50, PINE, INK, 2);
  P.rect(x + 146, y + 28, 12, 50, GOLD, null);
}
function snowman(P, S) {
  const wx = 3740, wy = 220, ww = 220, wh = 250, toward = S.snowman === 'toward';
  const c = P.c; c.save(); c.beginPath(); c.rect(wx + 6, wy + 6, ww - 12, wh - 12); c.clip();
  const sky = c.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, '#c5d7e6'); sky.addColorStop(1, '#e7eef4');
  c.fillStyle = sky; c.fillRect(wx, wy, ww, wh);
  P.rect(wx, wy + wh * 0.62, ww, wh * 0.4, SNOW, null);
  P.ellipse(wx + 40, wy + 150, 18, 28, '#d5e2ee', null);
  P.ellipse(wx + 180, wy + 156, 22, 32, '#d5e2ee', null);
  const sx = wx + 112, sy = wy + 168;
  // body, always; the face is the tell
  P.circle(sx, sy, 36, SNOW, INK, 2);
  P.circle(sx, sy - 48, 26, SNOW, INK, 2);
  P.rect(sx - 16, sy - 86, 32, 10, INK, null);
  P.rect(sx - 22, sy - 78, 44, 8, INK, null);
  P.rect(sx - 18, sy - 70, 36, 6, RED, null);
  if (!toward) {
    // Seen from behind: scarf knot, coal buttons, both twigs lowered. No face.
    P.ellipse(sx, sy - 40, 9, 6, RED, INK, 1.2);
    P.circle(sx, sy - 4, 4.5, INK, null);
    P.circle(sx, sy + 12, 4.5, INK, null);
    P.line(sx - 28, sy - 2, sx - 64, sy + 18, 5, '#6b4a2a');
    P.line(sx + 28, sy - 2, sx + 64, sy + 18, 5, '#6b4a2a');
  } else {
    for (const dx of [-11, 11]) {
      P.circle(sx + dx, sy - 54, 6, INK, null);
      P.circle(sx + dx - 1.6, sy - 56, 1.8, SNOW, null);
    }
    P.poly([[sx + 2, sy - 48], [sx + 40, sy - 36], [sx + 4, sy - 34]], '#e07a2c', INK, 1.5);
    for (const dx of [-9, 0, 9]) P.circle(sx + dx, sy - 34, 2.4, INK, null);
    P.line(sx - 30, sy - 2, sx - 66, sy + 20, 5, '#6b4a2a');
    P.line(sx + 26, sy - 14, sx + 64, sy - 52, 5, '#6b4a2a');
    c.save(); c.globalAlpha = 0.55; c.fillStyle = '#ffffff';
    c.beginPath(); c.ellipse(sx + 52, sy - 18, 11, 13, 0.4, 0, 7); c.fill(); c.restore();
  }
  // scarf tail
  P.poly([[sx - 8, sy - 30], [sx + 10, sy - 28], [sx + 4, sy - 4], [sx - 12, sy - 8]], RED, INK, 1.2);
  c.restore();
  // frost in the corners, outside the clip so it frames the pane
  c.save(); c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(wx + 10, wy + 28); c.lineTo(wx + 10, wy + 10); c.lineTo(wx + 28, wy + 10); c.stroke();
  c.beginPath(); c.moveTo(wx + ww - 28, wy + 10); c.lineTo(wx + ww - 10, wy + 10); c.lineTo(wx + ww - 10, wy + 28); c.stroke();
  c.restore();
}
function elf(P, x, y, s) {
  const c = P.c; c.save(); c.translate(x, y); c.scale(s, s);
  P.ellipse(0, 36, 16, 8, 'rgba(0,0,0,0.18)', null);
  P.rect(-12, 8, 10, 22, RED, INK, 1.2); P.rect(2, 8, 10, 22, RED, INK, 1.2);
  P.rect(-14, 28, 12, 6, INK, null); P.rect(2, 28, 12, 6, INK, null);
  P.poly([[-16, 10], [16, 10], [14, -8], [-14, -8]], PINE, INK, 1.4);
  P.rect(-16, 2, 32, 5, INK, null); P.rect(-3, -8, 6, 18, GOLD, null);
  P.circle(0, -16, 12, '#f0c7a4', INK, 1.3);
  P.circle(-4, -17, 1.6, INK, null); P.circle(4, -17, 1.6, INK, null);
  P.line(-4, -10, 4, -10, 1.2);
  P.poly([[-14, -20], [0, -48], [14, -20]], RED, INK, 1.3);
  P.rect(-14, -22, 28, 6, SNOW, INK, 1);
  P.circle(0, -48, 5, SNOW, INK, 1);
  c.restore();
}
function stockings(P, S) {
  const spots = [3068, 3204, 3340, 3476];
  const you = S.stocking === 'you';
  spots.forEach((x, i) => {
    const big = you && i === 2;
    const h = big ? 430 : 150, w = big ? 108 : 62, y = 268;
    const col = big ? SNOW : (i % 2 ? RED : PINE);
    P.at('stk' + i).poly([[x, y], [x + w, y], [x + w - 4, y + h], [x + 8, y + h - 6]], col, INK, 2);
    P.rect(x - 4, y - 16, w + 8, 24, SNOW, INK, 1.6);
    if (big) P.text('YOU', x + w / 2, y + 150, 42, RED, 'center', HAND, 900);
    else P.line(x + 14, y + 40, x + w - 16, y + 36, 2, i % 2 ? GOLD : CREAM);
  });
}
function banner(P, S) {
  const text = S.holidayBanner || 'WINTER BREAK';
  const bad = text !== 'WINTER BREAK';
  const x = 3160, y = 108, w = 460, h = 112;
  P.at('hbanner').poly([[x, y], [x + w, y + 4], [x + w - 16, y + h], [x + 12, y + h - 6]], bad ? '#8e1e1a' : PINE, INK, 3);
  P.rect(x + 10, y + 10, w - 28, 8, GOLD, null);
  P.rect(x + 14, y + h - 22, w - 36, 8, GOLD, null);
  P.text(text, x + w / 2 - 4, y + h / 2 + 2, bad ? 48 : 34, CREAM, 'center', HAND, 900);
}
function flakes(P, S) {
  const hero = S.snowflake === 'face';
  const draw = (cx, cy, r, face) => {
    const c = P.c; c.save(); c.translate(cx, cy); c.strokeStyle = '#f4f7fb'; c.lineWidth = Math.max(2, r / 18); c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); c.stroke();
      c.beginPath(); c.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      c.lineTo(Math.cos(a + 0.5) * r * 0.3, Math.sin(a + 0.5) * r * 0.3); c.stroke();
    }
    c.restore();
    if (face) {
      P.circle(cx - r * 0.22, cy - r * 0.05, r * 0.12, INK, null);
      P.circle(cx + r * 0.22, cy - r * 0.05, r * 0.12, INK, null);
      c.save(); c.strokeStyle = INK; c.lineWidth = 3; c.beginPath();
      c.arc(cx, cy + r * 0.12, r * 0.28, 0.2, Math.PI - 0.2); c.stroke(); c.restore();
    }
  };
  P.at('flakes');
  draw(220, 70, 26, false); draw(860, 54, 20, false); draw(1688, 86, 24, false); draw(2880, 70, 22, false);
  // The faced flake is drawn every frame so it can turn. The plain one is part of the still hallway.
  if (!hero) draw(620, 48, 78, false);
}
function coatFigure(P, S) {
  if (!S.coat) return;
  const z = 2.15, u = 0.8, { X, Yf } = proj(0, S.zf || 5);
  const fx = X(u, z), fy = Yf(z), h = 0.78 * 1000 / z, w = 0.24 * 1000 / z;
  P.ellipse(fx, fy - 2, w * 0.85, w * 0.2, 'rgba(20,16,24,0.28)', null);
  P.poly([
    [fx - w * 0.32, fy],
    [fx - w * 0.5, fy - h * 0.5],
    [fx - w * 0.95, fy - h * 0.38],
    [fx - w * 0.72, fy - h * 0.68],
    [fx, fy - h * 0.76],
    [fx + w * 0.72, fy - h * 0.68],
    [fx + w * 0.95, fy - h * 0.38],
    [fx + w * 0.5, fy - h * 0.5],
    [fx + w * 0.32, fy],
  ], RED, INK, 2);
  P.line(fx - w * 0.3, fy - 4, fx + w * 0.3, fy - 4, 4, SNOW);
  P.line(fx, fy - h * 0.7, fx, fy - h * 0.12, 3, SNOW);
  P.ellipse(fx, fy - h * 0.9, w * 0.36, w * 0.44, RED, INK, 2);
  P.ellipse(fx, fy - h * 0.88, w * 0.2, w * 0.26, '#141018', null);
  P.ellipse(fx, fy - h * 0.7, w * 0.4, w * 0.12, SNOW, INK, 1.4);
}
function indoorSnow(P) {
  P.at('drifts');
  P.ellipse(260, 900, 150, 34, SNOW, '#d5e1ec', 1.6);
  P.ellipse(520, 940, 190, 38, '#ffffff', '#d0dce8', 1.6);
  P.ellipse(180, 860, 80, 18, '#e7f0f7', null);
  const { X, Yf } = proj(0, 5);
  for (let i = 0; i < 5; i++) {
    const z = 1.35 + i * 0.45, u = i % 2 ? 0.22 : 0.7;
    P.ellipse(X(u, z), Yf(z) - 2, 80 / z, 16 / z, SNOW, '#d5e1ec', 1);
  }
}
function corridorTrim(P, S) {
  const { X, Yh } = proj(0, S.zf || 5);
  for (const side of [0, 1]) {
    for (let z = 1.2; z < 3.4; z += 0.55) {
      const x = X(side ? 0.06 : 0.94, z), y = Yh(0.62, z), sc = 16 / z;
      P.ellipse(x, y, sc * 2.1, sc, z * 10 % 2 > 1 ? PINE : PINE2, INK, 1);
    }
  }
}

export function drawWinter(P, S) {
  if (!S.winter) return;
  corridorTrim(P, S);
  // lights and garland on the two flat walls
  lightWire(P, 1040, 1960, 62);
  lightWire(P, 3040, 3960, 56);
  if (!S.bulbEyes) {
    const cols = [RED, GOLD, '#7eb6e0', PINE];
    stringBulbs().forEach((b, i) => P.circle(b.x, b.y, 7, cols[i % 4], INK, 1.2));
  }
  garlandRun(P, 1040, 1960, 96);
  if (S.garland === 'gap') {
    bareHooks(P, 3060, 3600, 214);
    P.at('pile').ellipse(3340, 860, 210, 46, PINE3, INK, 2);
    P.ellipse(3220, 844, 90, 28, PINE, null);
    P.ellipse(3480, 850, 70, 24, PINE2, null);
    bow(P, 3388, 830, 1);
    P.circle(3260, 870, 6, RED, null); P.circle(3460, 866, 5, GOLD, null);
  } else garlandRun(P, 3040, 3960, 214);
  santaPoster(P, S);
  advent(P, S);
  wreath(P, S);
  cane(P, S);
  xmasTree(P, S);
  gifts(P, S);
  snowman(P, S);
  if (S.elf === 'clock') {
    P.at('dust').ellipse(3610, 292, 40, 12, 'rgba(255,255,255,0.45)', null);
    P.ellipse(3610, 292, 22, 6, 'rgba(80,70,60,0.25)', null);
    elf(P, 1620, 78, 1.85);
  } else elf(P, 3610, 248, 1.05);
  stockings(P, S);
  banner(P, S);
  flakes(P, S);
  coatFigure(P, S);
  if (S.indoorSnow) indoorSnow(P);
  // a little holly on the founder's frame, so the old hallway is dressed rather than replaced
  P.circle(1824, 270, 7, PINE, INK, 1); P.circle(1838, 278, 7, PINE2, INK, 1); P.circle(1830, 286, 3.5, RED, null);
  if (S.student !== 'gone') {
    P.poly([[3804, 592], [3864, 590], [3860, 612], [3808, 614]], RED, INK, 1.4);
    P.rect(3824, 600, 16, 22, RED, null);
  }
}

export function drawWinterDynamic(ctx, S, t, camX, reduceFlash) {
  if (!S.winter) return;
  const P = new Pen(ctx);
  if (S.treeLights !== 'off') {
    const g = treeGeom(S);
    for (const b of treeBulbSpots(g)) {
      const on = reduceFlash ? 0.85 : 0.45 + Math.max(0, Math.sin(t * 3 + b.i)) * 0.55;
      ctx.save(); ctx.globalAlpha = on; ctx.fillStyle = b.col;
      ctx.beginPath(); ctx.arc(b.x, b.y, 5.5, 0, 7); ctx.fill();
      ctx.globalAlpha = on * 0.35; ctx.beginPath(); ctx.arc(b.x, b.y, 14, 0, 7); ctx.fill(); ctx.restore();
    }
    ctx.save(); ctx.globalAlpha = reduceFlash ? 0.35 : 0.25 + Math.sin(t * 2) * 0.1;
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(g.cx, g.top + 8, 18, 0, 7); ctx.fill(); ctx.restore();
  }
  if (S.bulbEyes) {
    const lx = Math.max(-1, Math.min(1, wrapDelta(camX, 1500) / 500));
    for (const b of stringBulbs()) {
      P.at('be' + b.x).ellipse(b.x, b.y, 11, 9, '#fbf8ef', INK, 1.4);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(b.x + lx * 4, b.y, 4.2, 0, 7); ctx.fill();
    }
  } else if (!reduceFlash) {
    const cols = [RED, GOLD, '#7eb6e0', PINE];
    stringBulbs().forEach((b, i) => {
      const on = Math.sin(t * 2.4 + i * 0.7) > -0.15;
      if (!on) return;
      ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = cols[i % 4];
      ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, 7); ctx.fill(); ctx.restore();
    });
  }
  if (S.santa === 'watch') {
    const x = 1000, y = 148, w = 196, cy = y + 176;
    const lx = Math.max(-1, Math.min(1, wrapDelta(camX, x + w / 2) / 380));
    for (const s of [-1, 1]) {
      P.at('se' + s).ellipse(x + w / 2 + s * 24, cy, 13, 11, '#fbf8ef', INK, 1.8);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x + w / 2 + s * 24 + lx * 6.5, cy + 1, 5.6, 0, 7); ctx.fill();
    }
  }
  if (S.snowflake === 'face') {
    ctx.save(); ctx.translate(620, 150); ctx.rotate(Math.sin(t * 0.8) * 0.18);
    ctx.strokeStyle = '#f4f7fb'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 96, Math.sin(a) * 96); ctx.stroke();
    }
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-20, -4, 8, 0, 7); ctx.arc(20, -4, 8, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 16, 18, 0.25, Math.PI - 0.25); ctx.stroke();
    ctx.restore();
  }
  // snow stays outside, in the courtyard window, on every winter loop
  ctx.save(); ctx.beginPath(); ctx.rect(3746, 226, 208, 238); ctx.clip(); ctx.fillStyle = '#fff';
  for (let i = 0; i < 16; i++) {
    const x = 3746 + ((i * 53 + t * 28) % 208);
    const y = 226 + ((i * 91 + t * 46) % 238);
    ctx.globalAlpha = 0.75; ctx.fillRect(x, y, 2.2, 2.2);
  }
  ctx.restore();
  if (S.indoorSnow) {
    ctx.save(); ctx.fillStyle = '#fff';
    for (let i = 0; i < 28; i++) {
      const x = (i * 137 + t * 36) % 1000;
      const y = 200 + ((i * 97 + t * 50) % 760);
      ctx.globalAlpha = 0.7; ctx.fillRect(x, y, 2.4, 2.4);
    }
    ctx.restore();
  }
}

/** Seasonal launcher mark: a Room 8 plaque in a wreath, with a hat. Reads at small sizes. */
export function drawSeasonIcon(ctx, size) {
  const s = size / 1024;
  const P = new Pen(ctx);
  ctx.fillStyle = '#142028'; ctx.fillRect(0, 0, size, size);
  ctx.save(); ctx.scale(s, s);
  const g = ctx.createRadialGradient(512, 420, 40, 512, 512, 620);
  g.addColorStop(0, '#243848'); g.addColorStop(1, '#101820');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    P.ellipse(512 + Math.cos(a) * 250, 500 + Math.sin(a) * 250, 70, 36, i % 2 ? PINE : PINE2, null, 0, a);
  }
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    P.circle(512 + Math.cos(a) * 250, 500 + Math.sin(a) * 250, 12, RED, null);
  }
  bow(P, 512, 300, 2.1);
  P.rect(362, 340, 300, 360, '#2e3a5a', INK, 10);
  P.text('ROOM', 512, 400, 42, '#e9e2c8', 'center', 'system-ui, sans-serif', 800);
  P.text('8', 512, 530, 210, GOLD, 'center', HAND, 900);
  // hat on the plaque
  P.poly([[430, 360], [512, 250], [600, 360]], RED, INK, 4);
  P.rect(410, 348, 210, 36, SNOW, INK, 3);
  P.circle(600, 268, 22, SNOW, INK, 3);
  ctx.restore();
}
