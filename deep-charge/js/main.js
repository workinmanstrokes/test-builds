// Deep Charge: screens, input, the game loop and rendering.
import { Board, W, H, SWAP_T, FLASH_T, CRACK_T } from './board.js';
import { ORE, MINES, CONTRACTS, UPGRADES, LOOKS, goalText, goalProgress, starsFor, starText, fmtTime, rankFor } from './data.js';
import * as Save from './save.js';
import { S } from './save.js';
import { crateSprite, drawSlab, rockTile, drawHazardStrip, drawGirder, drawBeam, drawLamp, FX, hexA, FONT_HEAD, FONT_UI, clearSpriteCache, orePath } from './art.js';
import * as Audio from './audio.js';
import { think } from './bot.js';

Save.load();
const $ = s => document.querySelector(s);
const cv = $('#game'), g = cv.getContext('2d'), ui = $('#ui');
let vw = 0, vh = 0, dpr = 1, L = {};
const fx = new FX();
let mode = 'title', game = null, attract = null, time = 0, last = performance.now();
let grab = null, tipQueue = [], paused = false;

Audio.setLevels(S.settings);
const haptic = p => { if (S.settings.haptics && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* not supported */ } };

// ---------- layout
function resize() {
  dpr = Math.min(3, window.devicePixelRatio || 1);
  vw = window.innerWidth; vh = window.innerHeight;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  let probe = document.getElementById('sa-probe');
  if (!probe) { probe = document.createElement('div'); probe.id = 'sa-probe'; probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)'; document.body.appendChild(probe); }
  const cps = getComputedStyle(probe), sat = parseFloat(cps.paddingTop) || 0, sab = parseFloat(cps.paddingBottom) || 0;
  const hudH = vh < 680 ? 54 : 66, botH = vh < 680 ? 70 : 86, hazard = 10, preview = 0.42;
  const top = sat + 8 + hudH + hazard + 6;
  const avail = vh - top - botH - sab - 14;
  const cs = Math.floor(Math.min((vw - 34) / W, avail / (H + preview)));
  const wellW = cs * W, wellH = cs * H;
  const wx = Math.round((vw - wellW) / 2);
  const extra = Math.max(0, avail - cs * (H + preview));
  const wy = Math.round(top + extra * 0.35);
  L = { cs, wx, wy, wellW, wellH, preview, hazard, hudH, botH, sat, sab, hudTop: sat + 8, botY: wy + wellH + cs * preview + 10 };
  document.documentElement.style.setProperty('--hud-h', `${hudH}px`);
  document.documentElement.style.setProperty('--bot-h', `${botH}px`);
  document.documentElement.style.setProperty('--well-x', `${wx}px`);
  document.documentElement.style.setProperty('--well-w', `${wellW}px`);
  document.documentElement.style.setProperty('--bot-y', `${L.botY}px`);
  clearSpriteCache();
}
window.addEventListener('resize', resize);

// ---------- game sessions
function upgradesOpts() {
  return { brake: Save.level('brake') * 0.35, chargeMul: 1 + 0.22 * Save.level('charge'), grace: 2.2 + 0.8 * Save.level('grace'), charge: Save.level('spare') ? 100 : 0 };
}
function newGame(kind, m = 0, c = 0) {
  const seed = (Date.now() & 0xffffff) ^ (m * 131 + c * 17);
  let ct = null, opts;
  if (kind === 'contract') { ct = CONTRACTS[m][c]; opts = { ...ct }; }
  else if (kind === 'shift') opts = { speed: 0.1, ramp: 0.1, maxSpeed: 0.9, types: 5 };
  else opts = { speed: 0.13, ramp: 0.06, types: 5, slabEvery: 15, slabW: [3, 5] };
  const board = new Board({ ...opts, ...upgradesOpts(), seed });
  game = { kind, m, c, ct, board, mine: kind === 'contract' ? m : kind === 'clock' ? 2 : 0, done: false, result: null, t: 0, introT: 1.4, banner: null, lastDanger: 0, lastShown: {} };
  grab = null; paused = false;
  tipQueue = [];
  if (ct && ct.tips && !S.seenTips) tipQueue = TIPS.slice();
  if (ct && m === 1 && c === 0) tipQueue.push(SLAB_TIP);
  setMode('play');
}
const TIPS = [
  { h: 'Swap', p: 'Drag a crate left or right. It trades places with its neighbour. Keep dragging to slide it further.' },
  { h: 'Blast', p: 'Line up 3 or more of the same ore in a row or a column and they blow.' },
  { h: 'Chain', p: 'When falling crates make a new line, that is a chain. Chains score big and stop the stack.' },
  { h: 'Hazard line', p: 'If the stack touches the yellow line and stays there, the shaft caves in. Hold DRILL to dig faster. Tap DETONATE when the charge is full to blow the top two rows.' },
];
const SLAB_TIP = { h: 'Cave-in slabs', p: 'Rock slabs drop from above. Blast a line right next to a slab to crack it into fresh crates.' };

function shiftMine(depth) { return depth < 30 ? 0 : depth < 60 ? 1 : depth < 100 ? 2 : 3; }

function goalState() {
  const gm = game, b = gm.board;
  if (gm.kind === 'contract') return goalProgress(gm.ct.goal, b.stats);
  if (gm.kind === 'clock') return [Math.floor(b.stats.time), 120];
  return [b.stats.depth, 0];
}

function finish(win) {
  const gm = game, b = gm.board; if (gm.done) return;
  gm.done = true; grab = null; b.drilling = false;
  let res = { win, score: b.stats.score, st: { ...b.stats }, stars: 0, gained: 0, first: false, best: false };
  if (gm.kind === 'contract') {
    if (win) { res.stars = starsFor(gm.ct, b.stats); const r = Save.record(gm.m, gm.c, res.stars, b.stats.score); res.gained = r.gained; res.first = r.firstClear; }
  } else if (gm.kind === 'shift') {
    if (b.stats.depth > S.shiftDepth) { S.shiftDepth = b.stats.depth; res.best = true; }
    if (b.stats.score > S.shiftBest) S.shiftBest = b.stats.score; Save.save();
  } else {
    if (b.stats.score > S.clockBest) { S.clockBest = b.stats.score; res.best = true; } Save.save();
  }
  gm.result = res;
  if (win || gm.kind !== 'contract') Audio.sfx.win(); else Audio.sfx.lose();
  haptic(win ? [30, 40, 30] : [120, 60, 200]);
  setTimeout(() => { if (game === gm) setMode('result'); }, win ? 900 : 1500);
}

// ---------- events from the board
function handleEvents(b, visual) {
  const cs = L.cs;
  for (const e of b.events) {
    const cx = L.wx + (e.c + 0.5) * cs, cy = L.wy + ((e.r || 0) - b.rise + 0.5) * cs;
    if (!visual) continue;
    switch (e.type) {
      case 'swap': if (game && b === game.board) Audio.sfx.swap(); break;
      case 'land': break;
      case 'match':
        if (game && b === game.board) {
          Audio.sfx.match(e.chain);
          if (e.isChain && e.chain >= 2) { fx.popup(cx, cy, `CHAIN x${e.chain}`, e.chain >= 4 ? '#FF5A3D' : '#FFD54A', cs * (0.62 + Math.min(0.4, e.chain * 0.07)), 1.4); Audio.sfx.chain(e.chain); haptic(30 + e.chain * 10); fx.shake = Math.max(fx.shake, 4 + e.chain * 2); }
          if (e.n >= 4) { fx.popup(cx, cy + (e.isChain ? cs * 0.8 : 0), `${e.n} COMBO`, '#7FE3FF', cs * 0.5, 1.2); haptic(20); }
          fx.popup(cx, cy - cs * 0.6, `+${e.pts}`, '#FFF4DA', cs * 0.34, 0.9);
        }
        break;
      case 'pop': {
        const px = L.wx + (e.c + 0.5) * cs, py = L.wy + (e.r - b.rise + 0.5) * cs;
        fx.burst(px, py, cs, e.t, e.boom ? 14 : 9, e.boom ? 1.4 : 1);
        fx.shake = Math.max(fx.shake, e.boom ? 9 : 2.5);
        if (game && b === game.board) { Audio.sfx.pop(e.k, e.chain); if (e.k === 0) haptic(12); }
        break;
      }
      case 'detonate': fx.flash = 1; fx.flashColor = '#FFE3B0'; fx.shake = 16; Audio.sfx.detonate(); haptic([80, 40, 120]); fx.popup(vw / 2, L.wy + cs * 2.2, 'FIRE IN THE HOLE', '#FF7A2A', Math.min(cs * 0.6, vw * 0.065), 1.5); break;
      case 'slabDrop': if (game && b === game.board) Audio.sfx.slabDrop(); break;
      case 'slabLand': fx.dust(L.wx + e.c * cs, L.wy + (e.r - b.rise + 1) * cs, e.w * cs, cs); fx.shake = Math.max(fx.shake, 5); if (game && b === game.board) { Audio.sfx.land(); haptic(25); } break;
      case 'slabOpen': fx.rubble(L.wx + e.c * cs, L.wy + (e.r - b.rise) * cs, e.w, cs); if (game && b === game.board) Audio.sfx.open(); break;
      case 'shift': if (game && b === game.board) { if (e.drill) Audio.sfx.drill(); else Audio.sfx.shift(); if (grab) grab.r--; } break;
      case 'danger': if (game && b === game.board) Audio.sfx.danger(); break;
      case 'chainEnd': break;
    }
  }
  b.events.length = 0;
}

// ---------- input on the board
function cellAt(x, y) {
  const b = game.board, cs = L.cs;
  const c = Math.floor((x - L.wx) / cs), r = Math.floor((y - L.wy) / cs + b.rise);
  return { r, c };
}
cv.addEventListener('pointerdown', e => {
  Audio.unlock();
  if (mode !== 'play' || paused || !game || game.done || tipQueue.length || game.introT > 0) return;
  const { r, c } = cellAt(e.clientX, e.clientY);
  const x = game.board.at(r, c);
  if (x && x.t >= 0 && game.board.canHold(x)) { grab = { id: x.id, r, c, target: c, pid: e.pointerId }; cv.setPointerCapture(e.pointerId); }
  else if (x && x.t >= 0 && x.s === 'swap') { grab = { id: x.id, r, c, target: c, pid: e.pointerId }; cv.setPointerCapture(e.pointerId); }
});
cv.addEventListener('pointermove', e => {
  if (!grab || grab.pid !== e.pointerId) return;
  grab.target = Math.max(0, Math.min(W - 1, Math.floor((e.clientX - L.wx) / L.cs)));
});
const release = e => { if (grab && grab.pid === e.pointerId) grab = null; };
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);

function driveGrab() {
  if (!grab || !game) return;
  const b = game.board;
  // find the grabbed crate by id near its last known spot (it may have dropped)
  let x = b.at(grab.r, grab.c);
  if (!x || x.id !== grab.id) {
    let found = false;
    for (let r = 0; r < H && !found; r++) { const y = b.at(r, grab.c); if (y && y.id === grab.id) { grab.r = r; x = y; found = true; } }
    if (!found) { grab = null; return; }
  }
  if (grab.target === grab.c || x.s === 'swap') return;
  if (!b.canHold(x)) return;
  const dir = grab.target > grab.c ? 1 : -1;
  if (b.swap(grab.r, dir > 0 ? grab.c : grab.c - 1)) grab.c += dir;
  else grab.target = grab.c;
}

// ---------- update
function step(dt) {
  time += dt;
  if (attract) {
    const b = attract.board;
    attract.think -= dt;
    if (attract.think <= 0) { attract.think = 0.32; const mv = think(b); if (mv && mv.det) b.detonate(); else if (mv) attract.plan = { r: mv.r, c: mv.c, dir: mv.dir, left: mv.steps, id: b.cells[mv.r][mv.c].id }; b.drilling = !mv && b.height() < 5; }
    const p = attract.plan;
    if (p) { const cell = b.at(p.r, p.c); if (!cell || cell.id !== p.id) attract.plan = null; else if (cell.s === 'idle' || cell.s === 'land') { if (b.swap(p.r, p.dir > 0 ? p.c : p.c - 1)) { p.c += p.dir; if (!--p.left) attract.plan = null; } else attract.plan = null; } }
    const before = b.stats.depth;
    b.update(dt);
    if (attract.plan && b.stats.depth > before) attract.plan.r--;
    handleEvents(b, mode === 'title');
    if (b.over || b.height() >= 11) attract = makeAttract();
  }
  if (game && mode === 'play' && !paused && !tipQueue.length) {
    const b = game.board;
    if (game.introT > 0) { game.introT -= dt; }
    else if (!game.done) {
      driveGrab();
      b.update(dt);
      if (game.kind === 'shift') { const nm = shiftMine(b.stats.depth); if (nm !== game.mine) { game.mine = nm; b.slabEvery = nm >= 1 ? [0, 14, 11, 9][nm] : 0; if (nm === 3) b.types = 6; game.banner = { text: MINES[nm].name.toUpperCase(), t: 2.2 }; if (b.slabEvery && !b.slabTimer) b.slabTimer = 6; } }
      handleEvents(b, true);
      if (b.danger !== null && Math.ceil(b.danger) !== game.lastDanger) { game.lastDanger = Math.ceil(b.danger); Audio.sfx.danger(); haptic(25); }
      if (b.danger === null) game.lastDanger = 0;
      const [a, n] = goalState();
      if (game.kind === 'contract' && a >= n) finish(true);
      else if (game.kind === 'clock' && b.stats.time >= 120) finish(true);
      else if (b.over) finish(false);
      Audio.setIntensity(Math.max(0, (b.height() - 6) / 6) + (b.danger !== null ? 0.4 : 0));
    } else { b.update(dt * 0.25); handleEvents(b, true); }
    if (game.banner) { game.banner.t -= dt; if (game.banner.t <= 0) game.banner = null; }
    updateHud();
  }
  fx.update(dt);
}

function makeAttract() {
  const b = new Board({ speed: 0.25, types: 5, seed: (Math.random() * 1e9) | 0, height: 5 });
  return { board: b, think: 1, plan: null };
}

// ---------- render
function render() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const shake = fx.shake ? [(Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake] : [0, 0];
  const showGame = game && (mode === 'play' || mode === 'result');
  const b = showGame ? game.board : attract ? attract.board : null;
  const mine = MINES[showGame ? game.mine : 0];
  drawBackdrop(mine, b);
  if (b) {
    g.save(); g.translate(shake[0], shake[1]);
    drawWell(b, mine, showGame);
    fx.draw(g);
    g.restore();
  }
  if (fx.flash > 0) { g.fillStyle = hexA(fx.flashColor, fx.flash * 0.6); g.fillRect(0, 0, vw, vh); }
  if (!showGame) { g.fillStyle = mode === 'title' ? 'rgba(8,6,5,.7)' : 'rgba(8,6,5,.78)'; g.fillRect(0, 0, vw, vh); }
  if (showGame && game.introT > 0 && !tipQueue.length) drawIntro();
  if (showGame && game.banner) drawBanner(game.banner);
}

const motes = Array.from({ length: 40 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 1.8, v: 0.2 + Math.random() * 0.8, p: Math.random() * 6 }));
function drawBackdrop(mine, b) {
  const tile = rockTile(mine, Math.ceil(vw), 512);
  const depth = b ? b.stats.depth + b.rise : time * 0.1;
  const off = ((depth * L.cs * 0.35) % 512 + 512) % 512;
  for (let y = -off; y < vh; y += 512) g.drawImage(tile, 0, y, vw, 512);
  // vignette
  const vg = g.createRadialGradient(vw / 2, vh * 0.45, vw * 0.2, vw / 2, vh * 0.5, Math.max(vw, vh) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.7)'); g.fillStyle = vg; g.fillRect(0, 0, vw, vh);
  // ambient particles per mine
  for (const m of motes) {
    let x, y, col;
    if (mine.fx === 'embers') { y = (m.y - time * 0.05 * m.v) % 1; y = (y + 1) % 1; x = m.x + Math.sin(time + m.p) * 0.01; col = `rgba(255,${120 + m.s * 40 | 0},60,${0.5 + 0.3 * Math.sin(time * 3 + m.p)})`; }
    else if (mine.fx === 'snow') { y = (m.y + time * 0.04 * m.v) % 1; x = m.x + Math.sin(time * 0.7 + m.p) * 0.02; col = 'rgba(220,240,255,.55)'; }
    else if (mine.fx === 'spores') { y = (m.y + Math.sin(time * 0.3 + m.p) * 0.03 + 1) % 1; x = m.x + Math.cos(time * 0.2 + m.p) * 0.03; col = `rgba(200,140,255,${0.35 + 0.35 * Math.sin(time * 2 + m.p)})`; }
    else { y = (m.y + time * 0.01 * m.v) % 1; x = m.x + Math.sin(time * 0.4 + m.p) * 0.01; col = 'rgba(255,220,170,.25)'; }
    g.fillStyle = col; g.beginPath(); g.arc(x * vw, y * vh, m.s, 0, Math.PI * 2); g.fill();
  }
}

function drawWell(b, mine, live) {
  const { cs, wx, wy, wellW, wellH, preview } = L;
  const lamp = Save.currentLook('lamp').color, frame = Save.currentLook('crate').frame;
  const bottom = wy + wellH + cs * preview;
  // girders
  const gw = Math.max(8, Math.round(cs * 0.24));
  drawGirder(g, wx - gw - 3, wy - L.hazard - 4, gw, bottom - wy + L.hazard + 10);
  drawGirder(g, wx + wellW + 3, wy - L.hazard - 4, gw, bottom - wy + L.hazard + 10);
  // well backing
  const bg = g.createLinearGradient(0, wy, 0, bottom); bg.addColorStop(0, 'rgba(10,8,7,.86)'); bg.addColorStop(1, 'rgba(18,14,12,.93)');
  g.fillStyle = bg; g.fillRect(wx, wy, wellW, bottom - wy);
  g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 1;
  for (let c = 1; c < W; c++) { g.beginPath(); g.moveTo(wx + c * cs + 0.5, wy); g.lineTo(wx + c * cs + 0.5, bottom); g.stroke(); }
  // lamp glow from the sides
  drawLamp(g, wx - gw / 2 - 3, wy + wellH * 0.18, cs * 0.22, lamp, time);
  drawLamp(g, wx + wellW + gw / 2 + 3, wy + wellH * 0.62, cs * 0.22, lamp, time + 2);
  // height danger glow
  const hgt = b.height();
  if (hgt >= 9) { const a = (hgt - 8) / 4 * (0.5 + 0.5 * Math.sin(time * 8)); const dg = g.createLinearGradient(0, wy, 0, wy + cs * 4); dg.addColorStop(0, `rgba(255,40,20,${0.35 * a})`); dg.addColorStop(1, 'rgba(255,40,20,0)'); g.fillStyle = dg; g.fillRect(wx, wy, wellW, cs * 4); }
  g.save(); g.beginPath(); g.rect(wx, wy - 1, wellW, bottom - wy + 1); g.clip();
  const rise = b.rise;
  // preview row
  for (let c = 0; c < W; c++) { const t = b.next[c]; const s = crateSprite(t, cs, frame, 'dim'); g.drawImage(s.cv, wx + c * cs - s.pad, wy + (H - rise) * cs - s.pad); }
  // crates
  const colH = []; for (let c = 0; c < W; c++) { let h = 0; for (let r = 0; r < H; r++) if (b.cells[r][c]) { h = H - r; break; } colH.push(h); }
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const x = b.cells[r][c]; if (!x || x.t < 0) continue;
    let px = wx + c * cs, py = wy + (r - rise) * cs, variant = 'n', scale = 1;
    if (x.s === 'swap') px += x.dx * (x.tm / SWAP_T) * cs;
    if (x.s === 'clear') {
      if (x.popped) continue;
      const el = x.tm - x.pop; // time until it pops
      const total = FLASH_T;
      variant = (x.tm > x.pop + 0.05 && Math.floor(time * 18) % 2 === 0 && el > 0 && (x.tm - x.pop) > 0) ? 'flash' : 'primed';
      if (el < 0.08) scale = 0.9 + el;
      void total;
    }
    if (live && colH[c] >= 10 && x.s === 'idle') py += Math.sin(time * 14 + c) * cs * 0.03;
    if (x.fresh) scale = 1 - x.fresh * 0.6;
    const s = crateSprite(x.t, cs, frame, variant);
    if (scale !== 1) { g.save(); g.translate(px + cs / 2, py + cs / 2); g.scale(scale, scale); g.drawImage(s.cv, -cs / 2 - s.pad, -cs / 2 - s.pad); g.restore(); }
    else g.drawImage(s.cv, px - s.pad, py - s.pad);
    if (grab && live && x.id === grab.id) { g.strokeStyle = '#FFF2C0'; g.lineWidth = Math.max(2, cs * 0.06); g.shadowColor = lamp; g.shadowBlur = 12; g.beginPath(); g.roundRect(px + 1, py + 1, cs - 2, cs - 2, cs * 0.16); g.stroke(); g.shadowBlur = 0; }
  }
  // slabs
  for (const sl of b.slabs.values()) {
    const crack = sl.s === 'crack' ? Math.min(1, 1 - sl.tm / (CRACK_T + 0.6)) + 0.2 : 0;
    drawSlab(g, wx + sl.c * cs, wy + (sl.r - rise) * cs, sl.w, cs, time, Math.min(1, crack), mine.accent);
  }
  // preview grate
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(wx, wy + wellH, wellW, cs * preview);
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(wx, wy + wellH + 0.5); g.lineTo(wx + wellW, wy + wellH + 0.5); g.stroke();
  g.restore();
  // hazard line
  drawHazardStrip(g, wx - 3, wy - L.hazard - 1, wellW + 6, L.hazard, time, b.danger !== null);
  if (live && b.danger !== null && !game.done) {
    const k = Math.max(0, b.danger);
    g.save(); g.font = `${cs * 0.9}px ${FONT_HEAD}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#FF4B3A'; g.strokeStyle = '#120D0A'; g.lineWidth = cs * 0.14; g.lineJoin = 'round';
    const y = wy + cs * 2.6, txt = `CAVE-IN ${k.toFixed(1)}`;
    g.globalAlpha = 0.85 + 0.15 * Math.sin(time * 16); g.strokeText(txt, vw / 2, y); g.fillText(txt, vw / 2, y); g.restore();
  }
  // floor beam
  drawBeam(g, wx - gw - 3, bottom + 1, wellW + gw * 2 + 6, Math.max(6, Math.round(cs * 0.14)));
}

function drawIntro() {
  const k = game.introT;
  const txt = k > 0.5 ? 'READY' : 'BLAST!';
  g.save(); g.font = `${L.cs * 1.1}px ${FONT_HEAD}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.globalAlpha = Math.min(1, k * 3); g.lineWidth = L.cs * 0.16; g.strokeStyle = '#120D0A'; g.lineJoin = 'round';
  g.strokeText(txt, vw / 2, L.wy + L.wellH * 0.42); g.fillStyle = k > 0.5 ? '#FFF2D0' : '#FFB347'; g.fillText(txt, vw / 2, L.wy + L.wellH * 0.42); g.restore();
}
function drawBanner(bn) {
  g.save(); g.globalAlpha = Math.min(1, bn.t * 2, (2.2 - bn.t) * 4);
  g.fillStyle = 'rgba(10,8,7,.8)'; g.fillRect(0, L.wy + L.wellH * 0.3, vw, L.cs * 1.4);
  g.font = `${L.cs * 0.62}px ${FONT_HEAD}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = MINES[game.mine].accent;
  g.fillText(bn.text, vw / 2, L.wy + L.wellH * 0.3 + L.cs * 0.7); g.restore();
}

// ---------- loop
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  let left = dt; while (left > 0) { const d = Math.min(1 / 60, left); step(d); left -= d; }
  render();
  requestAnimationFrame(frame);
}

// ---------- UI screens
const icons = {};
function oreIcon(t, size = 28) {
  const k = `${t}|${size}`; if (icons[k]) return icons[k];
  const s = crateSprite(t, size * 2, Save.currentLook('crate').frame);
  return (icons[k] = s.cv.toDataURL());
}
const starRow = (n, of = 3) => `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(of - n)}</span></span>`;
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

function setMode(m) {
  mode = m;
  if (m !== 'play' && m !== 'result') { if (!attract) attract = makeAttract(); }
  if (m === 'play') Audio.startMusic();
  render_ui();
}

let uiState = { mine: 0, rigTab: 'up', confirmReset: false };
function render_ui() {
  ui.className = '';
  const total = Save.totalStars();
  switch (mode) {
    case 'title': {
      ui.innerHTML = `<div class="screen title">
        <div class="topbar"><button class="iconbtn" data-go="howto" aria-label="How to play">?</button><span class="chip">★ ${total} · ${esc(rankFor(total))}</span><button class="iconbtn" data-go="settings" aria-label="Settings">⚙</button></div>
        <div class="logo"><div class="hz"></div><h1>DEEP<br><span>CHARGE</span></h1><p>Swap. Blast. Dig deeper.</p><div class="hz"></div></div>
        <div class="spacer"></div>
        <div class="col">
          <button class="btn primary" data-go="mines">Contracts<span class="sub">${CONTRACTS.flat().length} jobs · 4 mines</span></button>
          <div class="row"><button class="btn" data-go="shift">Deep Shift<span class="sub">Best ${S.shiftDepth} m</span></button>
          <button class="btn" data-go="clock">Blast Clock<span class="sub">Best ${S.clockBest.toLocaleString('en-US')}</span></button></div>
          <button class="btn dark" data-go="rig">The Rig<span class="sub">Upgrades and looks</span></button>
        </div></div>`;
      break;
    }
    case 'mines': {
      ui.innerHTML = `<div class="screen">
        <div class="topbar"><button class="iconbtn" data-go="title" aria-label="Back">‹</button><h2>Contracts</h2><span class="chip">★ ${total}</span></div>
        <div class="list">${MINES.map((mn, i) => { const open = Save.mineUnlocked(i), ms = Save.mineStars(i), prog = S.progress[i];
          return `<button class="mcard ${open ? '' : 'locked'}" data-go="mine" data-m="${i}" style="--acc:${mn.accent}" ${open ? '' : 'disabled'}>
            <span class="mnum">${i + 1}</span><span class="mtxt"><b>${esc(mn.name)}</b><small>${open ? esc(mn.tag) : 'Finish ' + esc(MINES[i - 1].name) + ' to open'}</small></span>
            <span class="mright">${open ? `<span class="chip sm">★ ${ms}/18</span><small>${Math.min(prog, 6)}/6 done</small>` : '<span class="lockic">🔒</span>'}</span></button>`; }).join('')}</div></div>`;
      break;
    }
    case 'mine': {
      const m = uiState.mine, mn = MINES[m];
      ui.innerHTML = `<div class="screen" style="--acc:${mn.accent}">
        <div class="topbar"><button class="iconbtn" data-go="mines" aria-label="Back">‹</button><h2>${esc(mn.name)}</h2><span class="chip">★ ${Save.mineStars(m)}/18</span></div>
        <div class="list">${CONTRACTS[m].map((ct, c) => { const open = Save.contractUnlocked(m, c), st = S.stars[Save.key(m, c)] || 0;
          return `<button class="ccard ${open ? '' : 'locked'} ${ct.finale ? 'finale' : ''}" data-go="brief" data-m="${m}" data-c="${c}" ${open ? '' : 'disabled'}>
            <span class="cnum">${m + 1}-${c + 1}</span><span class="mtxt"><b>${esc(ct.name)}</b><small>${esc(goalText(ct.goal))}</small></span>
            <span class="mright">${open ? starRow(st) : '<span class="lockic">🔒</span>'}</span></button>`; }).join('')}</div></div>`;
      break;
    }
    case 'brief': {
      const { m, c } = uiState, ct = CONTRACTS[m][c], mn = MINES[m], st = S.stars[Save.key(m, c)] || 0, txt = starText(ct);
      const feats = [`${ct.types} ores`, ct.slabEvery ? 'Cave-in slabs' : 'No slabs', ct.ramp ? 'Speeds up' : `Speed ${Math.round(ct.speed * 60)}`];
      ui.innerHTML = `<div class="screen dim" style="--acc:${mn.accent}">
        <div class="topbar"><button class="iconbtn" data-go="mine" aria-label="Back">‹</button><h2>${m + 1}-${c + 1}</h2><span class="chip">${starRow(st)}</span></div>
        <div class="spacer"></div>
        <div class="card brief">
          <div class="tag">${ct.finale ? 'Final job · ' : ''}${esc(mn.name)}</div>
          <h3>${esc(ct.name)}</h3>
          <p class="goal">${esc(goalText(ct.goal))}</p>
          <div class="feats">${feats.map(f => `<span>${esc(f)}</span>`).join('')}</div>
          <div class="ores">${Array.from({ length: ct.types }, (_, i) => `<img src="${oreIcon(i)}" alt="${ORE[i].name}">`).join('')}</div>
          <ol class="startgt">${txt.map((t, i) => `<li>${starRow(i + 1)}<span>${esc(t)}</span></li>`).join('')}</ol>
          ${S.best[Save.key(m, c)] ? `<p class="best">Best ${S.best[Save.key(m, c)].toLocaleString('en-US')} pts</p>` : ''}
        </div>
        <div class="spacer"></div>
        <button class="btn primary" data-go="start">Start the job</button></div>`;
      break;
    }
    case 'play': {
      ui.className = 'playing';
      ui.innerHTML = `<div class="hud" id="hud">
          <button class="iconbtn" data-go="pause" aria-label="Pause">❚❚</button>
          <div class="hudmid"><div class="hgoal" id="hgoal"></div><div class="hbar"><i id="hbarf"></i></div></div>
          <div class="hudscore"><b id="hscore">0</b><small id="hsub"></small></div>
        </div>
        <div class="bot" id="botbar">
          <button class="ctl drill" id="drill" aria-label="Hold to drill"><span class="lever"></span><span>DRILL</span><small>hold</small></button>
          <button class="ctl det" id="det" aria-label="Detonate"><i id="detf"></i><span>DETONATE</span><small id="detp">0%</small></button>
        </div>
        <div id="tip"></div>
        <div id="pausepanel"></div>`;
      const drill = $('#drill');
      const on = e => { e.preventDefault(); Audio.unlock(); if (game && !game.done && !paused && !tipQueue.length) game.board.drilling = true; drill.classList.add('on'); };
      const off = () => { if (game) game.board.drilling = false; drill.classList.remove('on'); };
      drill.addEventListener('pointerdown', on); drill.addEventListener('pointerup', off); drill.addEventListener('pointerleave', off); drill.addEventListener('pointercancel', off);
      $('#det').addEventListener('click', () => { if (game && !paused && !tipQueue.length && game.board.detonate()) {} });
      game.lastShown = {};
      showTip(); updateHud();
      break;
    }
    case 'result': {
      const gm = game, r = gm.result, st = r.st;
      let head, sub, actions;
      if (gm.kind === 'contract') {
        const ct = gm.ct, hasNext = gm.c < 5 ? Save.contractUnlocked(gm.m, gm.c + 1) : gm.m < 3 && Save.mineUnlocked(gm.m + 1);
        head = r.win ? 'JOB DONE' : 'CAVE-IN'; sub = r.win ? esc(ct.name) : `${esc(ct.name)} · ${esc(goalText(ct.goal))}`;
        actions = r.win ? `<div class="row"><button class="btn" data-go="retry">Again</button>${hasNext ? '<button class="btn primary" data-go="next">Next job</button>' : '<button class="btn primary" data-go="mine">Mine</button>'}</div>`
          : `<div class="row"><button class="btn" data-go="mine">Mine</button><button class="btn primary" data-go="retry">Retry</button></div>`;
      } else {
        head = gm.kind === 'shift' ? 'SHIFT OVER' : (r.win ? "TIME'S UP" : 'CAVE-IN');
        sub = gm.kind === 'shift' ? `${st.depth} m deep${r.best ? ' · new best' : ''}` : `${r.score.toLocaleString('en-US')} pts${r.best ? ' · new best' : ''}`;
        actions = `<div class="row"><button class="btn" data-go="title">Menu</button><button class="btn primary" data-go="retry">Go again</button></div>`;
      }
      const prog = gm.kind === 'contract' && !r.win ? (() => { const [a, n] = goalProgress(gm.ct.goal, st); return `<p class="near">Got ${Math.min(a, n).toLocaleString('en-US')} of ${n.toLocaleString('en-US')}</p>`; })() : '';
      ui.innerHTML = `<div class="screen dim result ${r.win ? 'win' : 'lose'}">
        <div class="spacer"></div>
        <div class="card">
          <h3 class="rhead">${head}</h3><p class="rsub">${sub}</p>
          ${gm.kind === 'contract' && r.win ? `<div class="bigstars">${[1, 2, 3].map(i => `<span class="${i <= r.stars ? 'on' : ''}" style="animation-delay:${0.2 + i * 0.25}s">★</span>`).join('')}</div>${r.gained ? `<p class="gain">+${r.gained} star${r.gained > 1 ? 's' : ''} for the rig</p>` : ''}${r.first ? `<p class="gain">${gm.m < 3 ? esc(MINES[gm.m + 1].name) + ' is open' : 'Every mine cleared. You hit the bottom.'}</p>` : ''}` : ''}
          ${prog}
          <div class="stats">
            <div><b>${r.score.toLocaleString('en-US')}</b><small>Score</small></div>
            <div><b>${st.ore}</b><small>Ore blasted</small></div>
            <div><b>x${st.maxChain}</b><small>Best chain</small></div>
            <div><b>${gm.kind === 'shift' ? st.depth + ' m' : fmtTime(st.time)}</b><small>${gm.kind === 'shift' ? 'Depth' : 'Time'}</small></div>
          </div>
        </div>
        <div class="spacer"></div>
        ${actions}</div>`;
      if (gm.kind === 'contract' && r.win) for (let i = 1; i <= r.stars; i++) setTimeout(() => Audio.sfx.star(i), 200 + i * 250);
      break;
    }
    case 'rig': {
      const w = Save.wallet();
      const tab = uiState.rigTab;
      const ups = UPGRADES.map(u => { const l = Save.level(u.id), c = Save.nextCost(u.id);
        return `<div class="ucard"><div class="mtxt"><b>${esc(u.name)}</b><small>${esc(u.desc)}</small><span class="pips">${u.costs.map((_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span></div>
          ${c === null ? '<span class="chip sm">Maxed</span>' : `<button class="btn small" data-go="buy" data-id="${u.id}" ${w < c ? 'disabled' : ''}>★ ${c}</button>`}</div>`; }).join('');
      const looks = Object.entries(LOOKS).map(([cat, items]) => `<h4>${cat === 'lamp' ? 'Work lamps' : 'Crate finish'}</h4><div class="looks">${items.map(it => { const open = Save.lookUnlocked(it), sel = S.looks[cat] === it.id;
        const sw = cat === 'lamp' ? `<i class="sw" style="background:${it.color};box-shadow:0 0 14px ${it.color}"></i>` : `<i class="sw" style="background:linear-gradient(${it.frame[0]},${it.frame[1]})"></i>`;
        return `<button class="look ${sel ? 'sel' : ''}" data-go="look" data-cat="${cat}" data-id="${it.id}" ${open ? '' : 'disabled'}>${sw}<span>${esc(it.name)}</span><small>${open ? (sel ? 'In use' : 'Tap to use') : esc(Save.lookReq(it))}</small></button>`; }).join('')}</div>`).join('');
      ui.innerHTML = `<div class="screen">
        <div class="topbar"><button class="iconbtn" data-go="title" aria-label="Back">‹</button><h2>The Rig</h2><span class="chip">★ ${w} to spend</span></div>
        <div class="tabs"><button class="${tab === 'up' ? 'on' : ''}" data-go="rigtab" data-t="up">Upgrades</button><button class="${tab === 'looks' ? 'on' : ''}" data-go="rigtab" data-t="looks">Looks</button></div>
        <div class="list">${tab === 'up' ? ups : looks}</div></div>`;
      break;
    }
    case 'settings': {
      const st = S.settings;
      ui.innerHTML = `<div class="screen">
        <div class="topbar"><button class="iconbtn" data-go="title" aria-label="Back">‹</button><h2>Settings</h2><span style="width:48px"></span></div>
        <div class="list card settings">
          <label>Music<input type="range" min="0" max="1" step="0.05" value="${st.music}" data-set="music"></label>
          <label>Sound effects<input type="range" min="0" max="1" step="0.05" value="${st.sfx}" data-set="sfx"></label>
          <label class="tog">Mute everything<input type="checkbox" ${st.muted ? 'checked' : ''} data-set="muted"></label>
          <label class="tog">Vibration<input type="checkbox" ${st.haptics ? 'checked' : ''} data-set="haptics"></label>
          <button class="btn dark small" data-go="tips">Show the tips again</button>
          <button class="btn dark small" data-go="reset">${uiState.confirmReset ? 'Tap again to wipe all progress' : 'Reset progress'}</button>
          <p class="fine">Deep Charge. Everything is drawn and synthesized in code. Fonts: Bebas Neue and Alfa Slab One (SIL Open Font License).</p>
        </div></div>`;
      ui.querySelectorAll('[data-set]').forEach(el => el.addEventListener('input', () => {
        const k = el.dataset.set; S.settings[k] = el.type === 'checkbox' ? el.checked : +el.value; Audio.setLevels(S.settings); Save.save();
        if (k === 'sfx') Audio.sfx.swap();
      }));
      break;
    }
    case 'howto': {
      ui.innerHTML = `<div class="screen">
        <div class="topbar"><button class="iconbtn" data-go="title" aria-label="Back">‹</button><h2>How to play</h2><span style="width:48px"></span></div>
        <div class="list">${[...TIPS, SLAB_TIP].map((t, i) => `<div class="ucard tipcard"><span class="cnum">${i + 1}</span><div class="mtxt"><b>${esc(t.h)}</b><small>${esc(t.p)}</small></div></div>`).join('')}
        <div class="ucard tipcard"><div class="mtxt"><b>The ores</b><div class="ores">${ORE.map((o, i) => `<span class="orelab"><img src="${oreIcon(i)}" alt="">${o.name}</span>`).join('')}</div></div></div></div></div>`;
      break;
    }
  }
}

function showTip() {
  const el = $('#tip'); if (!el) return;
  if (!tipQueue.length) { el.innerHTML = ''; el.className = ''; return; }
  const t = tipQueue[0];
  el.className = 'show';
  el.innerHTML = `<div class="card tipbox"><div class="tag">Tip ${TIPS.includes(t) ? TIPS.indexOf(t) + 1 + ' of ' + TIPS.length : ''}</div><h3>${esc(t.h)}</h3><p>${esc(t.p)}</p><button class="btn primary small" data-go="tipnext">${tipQueue.length > 1 ? 'Next' : 'Got it'}</button></div>`;
}

function pausePanel(show) {
  const el = $('#pausepanel'); if (!el) return;
  paused = show; if (game) game.board.drilling = false; grab = null;
  if (!show) { el.innerHTML = ''; el.className = ''; return; }
  const goal = game.kind === 'contract' ? goalText(game.ct.goal) : game.kind === 'shift' ? 'Dig as deep as you can' : 'Score as much as you can in 2:00';
  el.className = 'show';
  el.innerHTML = `<div class="card"><h3>Paused</h3><p class="goal">${esc(goal)}</p>
    <div class="col"><button class="btn primary" data-go="resume">Resume</button><button class="btn" data-go="retry">Restart</button><button class="btn dark" data-go="quit">Quit the job</button>
    <label class="tog">Sound<input type="checkbox" ${S.settings.muted ? '' : 'checked'} id="pmute"></label></div></div>`;
  $('#pmute').addEventListener('change', e => { S.settings.muted = !e.target.checked; Audio.setLevels(S.settings); Save.save(); });
}

function updateHud() {
  if (mode !== 'play' || !game) return;
  const b = game.board, ls = game.lastShown;
  const set = (id, v, prop = 'textContent') => { if (ls[id] !== v) { ls[id] = v; const el = document.getElementById(id); if (el) el[prop] = v; } };
  set('hscore', b.stats.score.toLocaleString('en-US'));
  let gtxt, frac, sub;
  if (game.kind === 'contract') {
    const [a, n] = goalState();
    const g0 = game.ct.goal;
    gtxt = g0.k === 'survive' ? `Hold on · ${fmtTime(Math.max(0, n - a))} left`
      : g0.k === 'chain' ? `x${g0.n} chains ${Math.min(a, n)}/${n}`
      : `${shortGoal(g0)} ${Math.min(a, n).toLocaleString('en-US')}/${n.toLocaleString('en-US')}`;
    frac = Math.min(1, a / n); sub = fmtTime(b.stats.time);
  } else if (game.kind === 'clock') { const left = Math.max(0, 120 - b.stats.time); gtxt = `Blast Clock · ${fmtTime(left)}`; frac = 1 - left / 120; sub = `x${b.stats.maxChain} best`; }
  else { gtxt = `${MINES[game.mine].name} · ${b.stats.depth} m`; frac = (b.stats.depth % 10) / 10; sub = `Best ${S.shiftDepth} m`; }
  set('hgoal', gtxt); set('hsub', sub);
  const f = Math.round(frac * 1000) / 10; if (ls.frac !== f) { ls.frac = f; const el = $('#hbarf'); if (el) el.style.width = f + '%'; }
  const ch = Math.floor(b.charge); if (ls.ch !== ch) { ls.ch = ch; const el = $('#detf'); if (el) el.style.height = ch + '%'; set('detp', ch >= 100 ? 'READY' : ch + '%'); const d = $('#det'); if (d) d.classList.toggle('ready', ch >= 100); }
}
function shortGoal(g0) { return { ore: 'Ore', combo: '4+ blasts', depth: 'Depth', slabs: 'Slabs', score: 'Score' }[g0.k] || ''; }

ui.addEventListener('click', e => {
  const el = e.target.closest('[data-go]'); if (!el || el.disabled) return;
  Audio.unlock();
  const go = el.dataset.go;
  if (go !== 'pause' && go !== 'tipnext') Audio.sfx.ui();
  switch (go) {
    case 'title': game = null; Audio.stopMusic(); uiState.confirmReset = false; setMode('title'); break;
    case 'mines': setMode('mines'); break;
    case 'mine': if (el.dataset.m !== undefined) uiState.mine = +el.dataset.m; else if (game && game.kind === 'contract') uiState.mine = game.m; game = null; Audio.stopMusic(); setMode('mine'); break;
    case 'brief': uiState.m = +el.dataset.m; uiState.c = +el.dataset.c; setMode('brief'); break;
    case 'start': newGame('contract', uiState.m, uiState.c); break;
    case 'shift': newGame('shift'); break;
    case 'clock': newGame('clock'); break;
    case 'rig': setMode('rig'); break;
    case 'rigtab': uiState.rigTab = el.dataset.t; render_ui(); break;
    case 'buy': if (Save.buy(el.dataset.id)) { Audio.sfx.buy(); haptic(15); } render_ui(); break;
    case 'look': S.looks[el.dataset.cat] = el.dataset.id; Save.save(); Object.keys(icons).forEach(k => delete icons[k]); clearSpriteCache(); render_ui(); break;
    case 'settings': setMode('settings'); break;
    case 'howto': setMode('howto'); break;
    case 'tips': S.seenTips = false; Save.save(); el.textContent = 'Tips will show on First Shift'; break;
    case 'reset': if (uiState.confirmReset) { Save.resetAll(); uiState.confirmReset = false; Audio.setLevels(S.settings); setMode('title'); } else { uiState.confirmReset = true; render_ui(); } break;
    case 'pause': Audio.sfx.ui(); pausePanel(true); break;
    case 'resume': pausePanel(false); break;
    case 'retry': { const gm = game; if (gm) newGame(gm.kind, gm.m, gm.c); break; }
    case 'next': { const gm = game; if (gm.c < 5) newGame('contract', gm.m, gm.c + 1); else { uiState.mine = gm.m + 1; game = null; Audio.stopMusic(); setMode('mine'); } break; }
    case 'quit': { const gm = game; game = null; Audio.stopMusic(); if (gm && gm.kind === 'contract') { uiState.mine = gm.m; setMode('mine'); } else setMode('title'); break; }
    case 'tipnext': tipQueue.shift(); if (!tipQueue.length && game && game.ct && game.ct.tips) { S.seenTips = true; Save.save(); } Audio.sfx.ui(); showTip(); break;
  }
});

document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && game && !game.done && !paused) pausePanel(true); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && mode === 'play' && game && !game.done) pausePanel(!paused); });

// Test hook for the automated phone checks.
window.__dc = { get mode() { return mode; }, get game() { return game; }, get L() { return L; }, S: () => S, newGame, think, finish: w => finish(w) };

// ---------- boot
function orient() { const land = window.innerWidth > window.innerHeight * 1.05 && window.innerWidth < 1100 && matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('landscape', land); }
window.addEventListener('resize', orient);
async function boot() {
  try { await Promise.race([document.fonts.load(`40px ${FONT_HEAD}`), new Promise(r => setTimeout(r, 1500))]); await document.fonts.load(`20px ${FONT_UI}`); } catch (e) { /* fonts optional */ }
  resize(); orient();
  attract = makeAttract();
  setMode('title');
  requestAnimationFrame(t => { last = t; frame(t); });
  setTimeout(() => $('#boot').classList.add('gone'), 150);
}
boot();
void orePath;
