// Dust & Lead: boot, render loop, input, HUD and all the menu screens.
import { W, H, PALETTE as P, BOUNTIES, TYPES, WEAPONS, UPGRADES, COSMETICS, BANDANAS, goalText, rankFor, comboMult, dailySeed, dailyShowdowns } from './data.js';
import { buildLayers, skyFor, SCENES, drawRansom, drawTumbleweed, drawRevolver, drawCylinder, drawHat, drawPosterIcon, starPath, ink, INK } from './art.js';
import { initAudio, sfx, setVolumes, startMusic, stopMusic, musicSlow } from './audio.js';
import { Showdown, FX } from './game.js';
import * as SV from './save.js';

const TAU = Math.PI * 2;
const cv = document.getElementById('game');
const g = cv.getContext('2d');
const ui = document.getElementById('ui');
const S = () => SV.S;

// ------------------------------------------------------------------ view
// HUD space: 360 units wide, anchored to the real screen edges, never drawn smaller than 1 CSS px per unit
const hv = { s: 1, LW: W, ox: 0, top: 0, bot: H };
const view = { dpr: 1, vw: 0, vh: 0, sc: 1, LW: W, LH: H, ox: 0, oy: 0, safeTop: 0, safeBottom: 0, k: 1 };
let layers = null, layersFor = '', sceneId = 'main';
let vignette = null, backdrop = null, backdropFor = ''; // cached full-screen gradients (built once per size or scene)
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none';
document.body.appendChild(probe);

function resize() {
  view.dpr = Math.min(2.5, window.devicePixelRatio || 1); // 2.5x is sharp on any phone; 3x+ only adds fill cost
  view.vw = window.innerWidth; view.vh = window.innerHeight;
  cv.width = Math.round(view.vw * view.dpr); cv.height = Math.round(view.vh * view.dpr);
  cv.style.width = view.vw + 'px'; cv.style.height = view.vh + 'px';
  view.sc = Math.min(view.vw / W, view.vh / H);
  view.LW = view.vw / view.sc; view.LH = view.vh / view.sc;
  view.ox = (view.LW - W) / 2; view.oy = (view.LH - H) / 2;
  const cs = getComputedStyle(probe);
  view.safeTop = parseFloat(cs.paddingTop) || 0; view.safeBottom = parseFloat(cs.paddingBottom) || 0;
  view.k = view.dpr * view.sc;
  hv.s = Math.max(1, Math.min(1.3, view.vw / W)); hv.LW = view.vw / hv.s; hv.ox = (hv.LW - W) / 2;
  hv.top = view.safeTop / hv.s; hv.bot = (view.vh - view.safeBottom) / hv.s;
  layersFor = ''; vignette = null; backdrop = null;
}
function ensureLayers() {
  const key = sceneId + '@' + view.k.toFixed(3);
  if (layersFor !== key) { layers = buildLayers(sceneId, view.k); layersFor = key; }
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

// screen-anchored HUD edges in core coords
const hudTop = () => -view.oy + view.safeTop / view.sc;
const hudBottom = () => H + view.oy - view.safeBottom / view.sc;
const ZONE = 148; // thumb zone height (HUD units)
const hudToCoreY = y => y * hv.s / view.sc - view.oy;
const hudToCoreX = x => (x + hv.ox) * hv.s / view.sc - view.ox;
const fieldTopCore = () => hudToCoreY(hv.top + 62);   // taps above this land on the top bar
const fieldBottomCore = () => hudToCoreY(hv.bot - ZONE + 26);

// ------------------------------------------------------------------ game services
const fx = new FX();
const cam = { kx: 0, ky: 0, shake: 0, sway: 0 };
let hurtA = 0, slowmoT = 0, flashA = 0;
let sd = null;           // current showdown
let run = null;          // current campaign/daily/range/standoff run
let mode = 'title';      // title | menu | poster | play | paused | payout
let tumbleweeds = [];
let timeScaleSteady = 1;
// HUD juice: the score rolls up to its value, and the score and combo badge pop when they change
const hudFx = { shown: 0, last: 0, pop: 0, mult: 1, pulse: 0, reloads: 0, shots: 0, recoil: 0, turn: 0 };
let introT = 0, introMax = 1; // the READY... DRAW! beat before each showdown; the clock does not run during it

const reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const shakeK = () => (S().settings.shake === undefined ? !reducedMotion.matches : S().settings.shake) ? 1 : 0.15;
const G = {
  fx, sfx, trail: 'none',
  kick() { const k = shakeK(); cam.kx += (Math.random() - 0.5) * 6 * k; cam.ky += (4 + Math.random() * 3) * k; cam.sway += (Math.random() - 0.5) * 4 * k; },
  shake(n) { cam.shake = Math.max(cam.shake, n * shakeK()); },
  hurt(a = 1) { hurtA = Math.max(hurtA, 0.55 * a); G.shake(6 * a); G.haptic([20, 30, 40]); },
  haptic(p) { if (S().settings.haptics && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} },
  hitStop() { if (sd) sd.hitStop = 0.04; },
  setSlow(on) { timeScaleSteady = on ? 0.35 : 1; musicSlow(on); },
  setSlowMo(t) { slowmoT = t; },
  bell() { sfx.bell(); },
  fieldTop() { return fieldTopCore(); },
  hatLost() { flashA = 0.6 * (shakeK() < 1 ? 0.5 : 1); },
};

// ------------------------------------------------------------------ loop
let last = performance.now();
function frame(now) {
  const realDt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; // never negative (resume sets last from a later clock)
  let dt = realDt * timeScaleSteady;
  if (slowmoT > 0) { slowmoT -= realDt; dt *= 0.3; }
  if (introT > 0 && mode === 'play') { const was = introT; introT = Math.max(0, introT - realDt); if (was > 0.42 * introMax && introT <= 0.42 * introMax) { sfx.whistle(); G.haptic(15); } }
  if (mode === 'play' && sd && introT <= 0) sd.update(dt, realDt);
  if (sd) {
    if (sd.score !== hudFx.last) { if (sd.score > hudFx.last) hudFx.pop = 1; hudFx.last = sd.score; }
    hudFx.shown += (sd.score - hudFx.shown) * Math.min(1, realDt * 12); if (Math.abs(sd.score - hudFx.shown) < 1) hudFx.shown = sd.score;
    if (sd.shots !== hudFx.shots) { if (sd.shots > hudFx.shots) { hudFx.recoil = 1; hudFx.turn = 1; } hudFx.shots = sd.shots; }
    const m = comboMult(sd.combo); if (m !== hudFx.mult) { if (m > hudFx.mult) hudFx.pulse = 1; hudFx.mult = m; }
  }
  hudFx.recoil = Math.max(0, hudFx.recoil - realDt * 7); hudFx.turn = Math.max(0, hudFx.turn - realDt * 9);
  hudFx.pop = Math.max(0, hudFx.pop - realDt * 5); hudFx.pulse = Math.max(0, hudFx.pulse - realDt * 2.5);
  if (mode !== 'paused') fx.update(dt);
  cam.kx *= Math.pow(0.0005, realDt); cam.ky *= Math.pow(0.0005, realDt); cam.sway *= Math.pow(0.002, realDt);
  cam.shake = Math.max(0, cam.shake - realDt * 40);
  hurtA = Math.max(0, hurtA - realDt * 1.6); flashA = Math.max(0, flashA - realDt * 1.2);
  updateTumbleweeds(realDt);
  render(now / 1000);
  requestAnimationFrame(frame);
}

function updateTumbleweeds(dt) {
  if ((mode !== 'play' || !sd) && sceneId !== 'mine' && Math.random() < dt * 0.25 && tumbleweeds.length < 2)
    tumbleweeds.push({ x: -40, y: 470 + Math.random() * 90, r: 14 + Math.random() * 8, vx: 70 + Math.random() * 50, rot: 0, bob: Math.random() * 6 });
  for (const t of tumbleweeds) { t.x += t.vx * dt; t.rot += t.vx * dt / t.r; t.bob += dt * 6; }
  tumbleweeds = tumbleweeds.filter(t => t.x < W + view.ox + 60);
}

// ------------------------------------------------------------------ render
function render(t) {
  ensureLayers();
  const { k, ox, oy, LW, LH } = view;
  g.setTransform(1, 0, 0, 1, 0, 0);
  const sky = skyFor(sceneId);
  const shx = (Math.random() - 0.5) * cam.shake, shy = (Math.random() - 0.5) * cam.shake;
  const cx = cam.kx + shx, cy = cam.ky + shy;
  g.setTransform(k, 0, 0, k, (ox + cx) * k, (oy + cy) * k);
  // extended backdrop (fog beyond the 9:19.5 field)
  if (!backdrop || backdropFor !== sceneId) {
    backdrop = g.createLinearGradient(0, -oy, 0, H + oy); backdropFor = sceneId;
    backdrop.addColorStop(0, sky.top); backdrop.addColorStop(Math.min(0.9, (oy + 300) / (H + 2 * oy)), sky.low); backdrop.addColorStop(Math.min(0.95, (oy + 380) / (H + 2 * oy)), sky.ground); backdrop.addColorStop(1, sky.ground2);
  }
  g.fillStyle = backdrop; g.fillRect(-ox - 20, -oy - 20, LW + 40, LH + 40);
  const pad = layers.pad, lw = W + pad * 2;
  const sway = cam.sway;
  g.drawImage(layers.far, -pad + sway * 0.15, 0, lw, H);
  drawAmbient(t);
  g.drawImage(layers.mid, -pad + sway * 0.35, 0, lw, H);
  g.drawImage(layers.front, -pad + sway * 0.6, 0, lw, H);
  if (sd && (mode === 'play' || mode === 'paused')) sd.drawSlotEntities(g, 'back');
  if (sd && (mode === 'play' || mode === 'paused')) sd.drawSlotEntities(g, 'cover');
  g.drawImage(layers.near, -pad + sway, 0, lw, H);
  for (const tw of tumbleweeds) drawTumbleweed(g, tw.x, tw.y - Math.abs(Math.sin(tw.bob)) * 10, tw.r, tw.rot);
  if (mode === 'title' || mode === 'menu') drawTitleHero(t);
  if (sd && (mode === 'play' || mode === 'paused')) { sd.drawFree(g); fx.draw(g); sd.drawDark(g, LW, LH, ox, oy); }
  else fx.draw(g);
  // side fog when the screen is wider than the field
  if (ox > 1) {
    const fogL = g.createLinearGradient(-ox, 0, 18, 0); fogL.addColorStop(0, 'rgba(18,12,10,0.92)'); fogL.addColorStop(1, 'rgba(18,12,10,0)');
    g.fillStyle = fogL; g.fillRect(-ox - 30, -oy - 30, ox + 48, LH + 60);
    const fogR = g.createLinearGradient(W - 18, 0, W + ox, 0); fogR.addColorStop(0, 'rgba(18,12,10,0)'); fogR.addColorStop(1, 'rgba(18,12,10,0.92)');
    g.fillStyle = fogR; g.fillRect(W - 18, -oy - 30, ox + 48, LH + 60);
  }
  // warm vignette
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (!vignette) vignette = makeVignette();
  g.drawImage(vignette, 0, 0, cv.width, cv.height);
  if (timeScaleSteady < 1) { g.fillStyle = 'rgba(30,60,70,0.18)'; g.fillRect(0, 0, cv.width, cv.height); }
  if (hurtA > 0) { const hg = g.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * 0.2, cv.width / 2, cv.height / 2, cv.height * 0.7); hg.addColorStop(0, 'rgba(179,38,30,0)'); hg.addColorStop(1, `rgba(179,38,30,${hurtA})`); g.fillStyle = hg; g.fillRect(0, 0, cv.width, cv.height); }
  if (flashA > 0) { g.fillStyle = `rgba(255,240,210,${flashA * 0.3})`; g.fillRect(0, 0, cv.width, cv.height); }
  if (sd && (mode === 'play' || mode === 'paused')) {
    g.setTransform(k, 0, 0, k, ox * k, oy * k); drawCenterMsg(t);
    g.setTransform(view.dpr * hv.s, 0, 0, view.dpr * hv.s, hv.ox * hv.s * view.dpr, 0); drawHud(t); drawIntro(t);
  }
}

function makeVignette() {
  // painted once at quarter size and stretched: a soft gradient needs no more pixels than that
  const c = document.createElement('canvas'); c.width = Math.max(2, cv.width >> 2); c.height = Math.max(2, cv.height >> 2);
  const v = c.getContext('2d'), w = c.width, h = c.height;
  const vg = v.createRadialGradient(w / 2, h * 0.45, h * 0.25, w / 2, h * 0.5, h * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,5,2,0.55)'); v.fillStyle = vg; v.fillRect(0, 0, w, h);
  return c;
}

function drawAmbient(t) {
  // drifting dust motes / embers / stars twinkle by scene
  g.save();
  const col = sceneId === 'canyon' ? '#F1E3C6' : sceneId === 'mine' ? '#F2C14E' : '#FFE6B0';
  g.fillStyle = col;
  for (let i = 0; i < 22; i++) {
    const depth = 0.5 + (i % 3) * 0.35; // near motes are bigger and faster
    const x = ((i * 53 + t * (6 + (i % 5) * 4) * depth) % (W + 40)) - 20, y = 70 + ((i * 97) % 320) + Math.sin(t * 0.9 + i) * 10;
    g.globalAlpha = (0.18 + (i % 4) * 0.08) * (0.7 + 0.3 * Math.sin(t * 2 + i * 1.7));
    g.beginPath(); g.arc(x, y, 0.9 * depth + 0.5, 0, TAU); g.fill();
  }
  // a low band of drifting street dust where the buildings meet the ground
  if (sceneId !== 'mine') {
    for (let i = 0; i < 3; i++) {
      const x = ((t * (9 + i * 5) + i * 140) % (W + 240)) - 120, y = 384 + i * 10;
      const hz = g.createRadialGradient(x, y, 0, x, y, 110); hz.addColorStop(0, 'rgba(255,220,170,0.10)'); hz.addColorStop(1, 'rgba(255,220,170,0)');
      g.globalAlpha = 1; g.fillStyle = hz; g.fillRect(x - 110, y - 40, 220, 80);
    }
  }
  g.restore();
}

function drawTitleHero(t) {
  if (mode !== 'title') return;
  const out = COSMETICS.outfit.find(o => o.id === S().equip.outfit) || COSMETICS.outfit[0];
  g.save();
  const hy = Math.min(600, hudBottom() - 196);
  g.fillStyle = 'rgba(20,8,4,0.38)'; g.beginPath(); g.ellipse(180, hy, 84, 12, 0, 0, TAU); g.fill();
  drawRansom(g, 180, hy, 0.98, out.coat, t);
  g.restore();
}

// ------------------------------------------------------------------ HUD (core coords, screen-anchored)
function drawHud(t) {
  const top = hv.top, bot = hv.bot;
  // top bar
  const barH = 58;
  const tg = g.createLinearGradient(0, top - view.safeTop / hv.s, 0, top + barH);
  tg.addColorStop(0, 'rgba(18,10,6,0.85)'); tg.addColorStop(1, 'rgba(18,10,6,0.55)');
  g.fillStyle = tg; g.fillRect(-hv.ox - 2, top - view.safeTop / hv.s - 2, hv.LW + 4, barH + view.safeTop / hv.s + 2);
  g.fillStyle = 'rgba(242,193,78,0.5)'; g.fillRect(-hv.ox, top + barH, hv.LW, 1.5);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillStyle = 'rgba(241,227,198,0.82)'; g.font = '14px "Bebas Neue"'; g.fillText(sd.mode === 'standoff' ? 'STANDOFF' : 'SCORE', 12, top + 15);
  // score rolls up and pops gold on every gain; dim leading zeros keep the width steady
  const shown = Math.round(hudFx.shown), digits = String(shown).padStart(5, '0'), lead = digits.length - String(shown).length;
  g.save(); g.translate(12, top + 43); const ps = 1 + hudFx.pop * 0.14; g.scale(ps, ps);
  g.font = '30px "Bebas Neue"';
  const zeros = digits.slice(0, lead), rest = digits.slice(lead);
  g.fillStyle = 'rgba(241,227,198,0.3)'; g.fillText(zeros, 0, 0);
  g.fillStyle = hudFx.pop > 0.05 ? mixCol(P.parchment, P.gold, hudFx.pop) : P.parchment; g.fillText(rest, g.measureText(zeros).width, 0);
  g.restore();
  const acc = sd.shots ? Math.round(sd.hits / sd.shots * 100) : 100;
  g.fillStyle = acc < 75 ? '#FF9A8A' : 'rgba(241,227,198,0.85)'; g.font = '14px "Bebas Neue"'; g.fillText(`AIM ${acc}%`, 12, top + 58);
  // combo badge: dark until a streak starts, then gold with a glow that pulses when the multiplier climbs
  const m = comboMult(sd.combo);
  g.save(); g.translate(100, top + 30);
  if (m > 1) { g.save(); g.globalAlpha = 0.35 + hudFx.pulse * 0.5; const gl = g.createRadialGradient(0, 0, 4, 0, 0, 34 + hudFx.pulse * 10); gl.addColorStop(0, 'rgba(255,210,110,0.9)'); gl.addColorStop(1, 'rgba(255,210,110,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 44, 0, TAU); g.fill(); g.restore(); }
  const bs = 1 + hudFx.pulse * 0.35; g.scale(bs, bs); g.rotate(hudFx.pulse * 0.4);
  starPath(g, 0, 0, 20, 11, 6); ink(g, m > 1 ? P.gold : '#4A3A2E', 2);
  g.fillStyle = m > 1 ? INK : 'rgba(241,227,198,0.75)'; g.font = '18px "Bebas Neue"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('x' + m, 0, 1);
  g.restore();
  g.fillStyle = sd.combo ? P.gold : 'rgba(241,227,198,0.7)'; g.font = '14px "Bebas Neue"'; g.textAlign = 'center'; g.fillText(sd.combo ? `${sd.combo} IN A ROW` : 'COMBO', 100, top + 63);
  // timer (sheriff badge clock)
  g.save(); g.translate(180, top + 30);
  if (sd.timeLimit !== Infinity) {
    const f = sd.time / sd.timeLimit, low = sd.time < 5;
    g.beginPath(); g.arc(0, 0, 24, 0, TAU); ink(g, '#2A1A10', 2);
    g.strokeStyle = low ? '#FF6A5A' : P.gold; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + TAU * f); g.stroke();
    g.fillStyle = low && Math.floor(t * 4) % 2 ? '#FF6A5A' : P.parchment; g.font = '24px "Bebas Neue"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(Math.ceil(sd.time), 0, 1);
  } else {
    g.fillStyle = P.parchment; g.font = '22px "Bebas Neue"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Math.floor(sd.elapsed) + 's', 0, 1);
  }
  g.restore();
  // goal ribbon
  if (sd.sd.type !== 'boss' && sd.mode !== 'standoff') drawGoalRibbon(top + barH + 8);
  if (sd.mode === 'standoff') { g.fillStyle = P.parchment; g.font = '14px Rye'; g.textAlign = 'center'; g.fillText(`BEST ${S().standoffBest}`, 180, top + barH + 20); }
  if (sd.boss) { g.save(); g.translate(0, top - 12); sd.boss.drawHud(g); g.restore(); } // boss bar sits clear of the combo label
  // thumb zone
  const zt = bot - ZONE;
  const bg = g.createLinearGradient(0, zt, 0, bot + view.safeBottom / hv.s);
  bg.addColorStop(0, 'rgba(30,18,10,0)'); bg.addColorStop(0.25, 'rgba(30,18,10,0.78)'); bg.addColorStop(1, 'rgba(18,10,6,0.95)');
  g.fillStyle = bg; g.fillRect(-hv.ox - 2, zt, hv.LW + 4, ZONE + view.safeBottom / hv.s + 4);
  // leather strip with stitching
  g.strokeStyle = 'rgba(242,193,78,0.35)'; g.setLineDash([5, 5]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(-hv.ox, zt + 34); g.lineTo(W + hv.ox, zt + 34); g.stroke(); g.setLineDash([]);
  const cyl = cylHud();
  // revolver art behind the cylinder (barrel heat grows with combo)
  const grip = (COSMETICS.grip.find(x => x.id === S().equip.grip) || COSMETICS.grip[0]).color;
  const rc = hudFx.recoil * hudFx.recoil; // the gun kicks up and back on every shot
  if (sd.weapon === 'revolver' && sd.maxAmmo !== 12) drawRevolver(g, cyl.x + 52 + rc * 5, cyl.y - 6 - rc * 7, 0.62, { grip, rot: -0.62 - rc * 0.32, heat: (m - 1) / 3 });
  // reload spin
  const rl = sd.reloading > 0 ? 1 - sd.reloading / sd.reloadTime : 0;
  const turnK = hudFx.turn * hudFx.turn; // the cylinder swings round one chamber after each shot
  if (sd.maxAmmo === 12) { drawCylinder(g, cyl.x - 26, cyl.y, 30, 6, Math.min(6, sd.ammo), rl * TAU * 2); drawCylinder(g, cyl.x + 26, cyl.y, 30, 6, Math.max(0, sd.ammo - 6), rl * TAU * 2); }
  else if (sd.weapon === 'revolver') drawCylinder(g, cyl.x, cyl.y, 42, sd.maxAmmo, sd.ammo, rl * TAU * 2 - turnK * TAU / sd.maxAmmo);
  else drawAmmoRow(cyl.x, cyl.y, rl);
  if (sd.ammo === 0 && !sd.noReload && sd.reloading === 0) {
    g.fillStyle = Math.floor(t * 3) % 2 ? P.gold : P.parchment; g.font = '17px "Bebas Neue"'; g.textAlign = 'center'; g.fillText('TAP TO RELOAD', cyl.x, cyl.y + 62);
    // a gold ring pulses round the empty cylinder so the reload target is obvious
    g.save(); g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 8); g.strokeStyle = P.gold; g.lineWidth = 3; g.beginPath(); g.arc(cyl.x, cyl.y, 50 + Math.sin(t * 8) * 3, 0, TAU); g.stroke(); g.restore();
  } else if (sd.noReload || hudFx.reloads < 3) { // the how-to line steps aside once the player has reloaded a few times
    g.fillStyle = 'rgba(241,227,198,0.78)'; g.font = '14px "Bebas Neue"'; g.textAlign = 'center'; g.fillText(sd.noReload ? 'NO RELOAD THIS ROUND' : 'TAP OR SWIPE DOWN: RELOAD', cyl.x, cyl.y + 62); }
  // hats (lives)
  const hats = run && run.hats !== undefined ? run.hats : (sd.mode === 'standoff' ? sd.hats : null);
  const maxH = run && run.maxHats ? run.maxHats : 3;
  if (hats !== null) {
    g.fillStyle = 'rgba(241,227,198,0.82)'; g.font = '14px "Bebas Neue"'; g.textAlign = 'left'; g.fillText('HATS', 16, zt + 56);
    for (let i = 0; i < maxH; i++) { g.save(); g.globalAlpha = i < hats ? 1 : 0.28; const hs = maxH > 3 ? 0.74 : 0.84, step = maxH > 3 ? 27 : 34; drawHat(g, 30 + i * step, zt + 86, hs, i < hats ? '#6B4A2E' : '#2A2020'); g.restore(); }
  }
  // steady hand meter
  const sx = 320, sy = zt + 88;
  const avail = !sd.steadyUsed, act = sd.steady > 0;
  g.beginPath(); g.arc(sx, sy, 24, 0, TAU); ink(g, act ? '#0E3A33' : '#2A1A10', 2);
  if (act) { g.strokeStyle = P.teal; g.lineWidth = 4; g.beginPath(); g.arc(sx, sy, 20, -Math.PI / 2, -Math.PI / 2 + TAU * (sd.steady / sd.steadyDur)); g.stroke(); }
  // hourglass icon: Steady Hand slows time
  g.save(); g.translate(sx, sy); const beat = act ? 1 + Math.max(0, Math.sin(t * 9)) * 0.12 : 1; g.scale(beat, beat);
  const hc = avail || act ? P.teal : '#5A4A40';
  g.strokeStyle = hc; g.lineWidth = 2.4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-8, -11); g.lineTo(8, -11); g.moveTo(-8, 11); g.lineTo(8, 11); g.stroke();
  g.beginPath(); g.moveTo(-6, -11); g.lineTo(6, -11); g.lineTo(0, 0); g.lineTo(6, 11); g.lineTo(-6, 11); g.lineTo(0, 0); g.closePath(); g.stroke();
  g.fillStyle = hc; g.beginPath(); const sand = act ? sd.steady / sd.steadyDur : avail ? 1 : 0;
  g.moveTo(-4 * sand, -9 + (1 - sand) * 7); g.lineTo(4 * sand, -9 + (1 - sand) * 7); g.lineTo(0, -1); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-5, 10); g.lineTo(5, 10); g.lineTo(0, 10 - (1 - sand) * 7 - 1); g.closePath(); g.fill();
  g.restore();
  g.fillStyle = avail ? 'rgba(241,227,198,0.82)' : act ? P.teal : 'rgba(241,227,198,0.5)'; g.font = '14px "Bebas Neue"'; g.textAlign = 'center'; g.fillText(act ? 'SLOWING TIME' : 'STEADY HAND', sx, zt + 56);
  if (avail) { g.fillStyle = 'rgba(241,227,198,0.7)'; g.font = '13px "Bebas Neue"'; g.fillText('HOLD THE GUN', sx, sy + 40); } else if (!act) { g.fillStyle = 'rgba(241,227,198,0.5)'; g.font = '13px "Bebas Neue"'; g.fillText('USED', sx, sy + 40); }
  // wanted chip
}

function mixCol(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map(sh => Math.round(((pa >> sh) & 255) + ((((pb >> sh) & 255) - ((pa >> sh) & 255)) * t)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function drawIntro(t) {
  if (introT <= 0 || mode !== 'play') return;
  const p = 1 - introT / introMax, draw = introT <= 0.42 * introMax; // READY for the first part, then DRAW!
  const cx = 180, cy = (hv.top + hv.bot) / 2 - 40;
  g.save();
  g.globalAlpha = Math.min(1, introT / (0.12 * introMax)) * 0.35; g.fillStyle = '#120A06'; g.fillRect(-hv.ox - 2, hv.top + 62, hv.LW + 4, hv.bot - ZONE - hv.top - 36);
  g.globalAlpha = Math.min(1, introT / (0.1 * introMax));
  const local = draw ? 1 - introT / (0.42 * introMax) : p / 0.58;
  const sc = local < 0.18 ? 1.8 - local / 0.18 * 0.8 : 1; // stamps down from 180%
  g.translate(cx, cy); g.rotate(draw ? -0.06 : 0); g.scale(sc, sc);
  const txt = draw ? 'DRAW!' : 'READY...';
  g.font = `${draw ? 76 : 44}px Rye, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = 10; g.strokeStyle = INK; g.strokeText(txt, 0, 0);
  g.fillStyle = draw ? P.gold : P.parchment; g.fillText(txt, 0, 0);
  if (draw) { g.lineWidth = 3; g.strokeStyle = 'rgba(140,47,27,0.9)'; g.strokeText(txt, 3, 3); g.fillStyle = P.gold; g.fillText(txt, 0, 0); }
  else if (sd) { const ty = TYPES[sd.sd.type]; if (ty) { g.font = '20px "Bebas Neue"'; g.lineWidth = 5; const sub = sd.mode === 'standoff' ? 'STANDOFF' : ty.title.toUpperCase(); g.strokeText(sub, 0, 46); g.fillStyle = P.gold; g.fillText(sub, 0, 46); } }
  g.restore();
}

function drawCenterMsg() {
  if (sd.msg) {
    const a = Math.min(1, sd.msg.t / sd.msg.max * 3), sc = 1 + (1 - Math.min(1, (sd.msg.max - sd.msg.t) * 8)) * 0.4;
    g.save(); g.globalAlpha = a; g.translate(180, 330); g.scale(sc, sc);
    g.font = '44px "Bebas Neue"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 7; g.strokeStyle = INK; g.strokeText(sd.msg.text, 0, 0); g.fillStyle = sd.msg.color; g.fillText(sd.msg.text, 0, 0);
    g.restore();
  }
}

function drawGoalRibbon(y) {
  const t = sd.sd.type; let txt = '';
  if (t === 'clean' || t === 'wanted' || t === 'lantern') txt = `${sd.progress} / ${sd.goal} ${t === 'wanted' ? 'WANTED' : 'OUTLAWS'}`;
  else if (t === 'bottles') txt = `NEXT BOTTLE: ${Math.min(10, sd.nextBottle)}`;
  else if (t === 'escort') txt = `SAFE ${sd.saved} / ${sd.goal}   LOST ${sd.lost}`;
  else if (t === 'quickdraw') txt = `WON ${sd.duel.wins} / ${sd.goal}   DUEL ${sd.duel.n} OF ${sd.sd.duels}`;
  else if (t === 'lastsix') txt = `DROPPED ${sd.progress} / 6`;
  else if (t === 'trick') txt = `HITS ${sd.progress} / ${sd.goal}`;
  else if (t === 'dynamite') txt = `SHOT ${sd.progress} / ${sd.goal}   LANDED ${sd.landed}`;
  g.save(); g.font = '17px "Bebas Neue"'; const w = g.measureText(txt).width + (t === 'wanted' ? 48 : 30);
  g.translate(180, y + 12);
  g.beginPath(); g.moveTo(-w / 2 - 8, -11); g.lineTo(w / 2 + 8, -11); g.lineTo(w / 2, 0); g.lineTo(w / 2 + 8, 11); g.lineTo(-w / 2 - 8, 11); g.lineTo(-w / 2, 0); g.closePath();
  ink(g, P.parchment, 2);
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, t === 'wanted' ? 9 : 0, 1);
  if (t === 'wanted') { const col = BANDANAS[sd.wantedColor]; g.save(); g.translate(-w / 2 + 14, -1); g.beginPath(); g.moveTo(-9, -6); g.lineTo(9, -6); g.lineTo(0, 7); g.closePath(); ink(g, col.hex, 1.8); g.restore(); }
  // progress fill bar under the ribbon
  const frac = t === 'bottles' ? (sd.nextBottle - 1) / 10 : t === 'escort' ? sd.saved / sd.goal : t === 'quickdraw' ? sd.duel.wins / sd.goal : sd.goal ? sd.progress / sd.goal : 0;
  g.fillStyle = 'rgba(26,15,10,0.6)'; g.fillRect(-w / 2, 13, w, 4); g.fillStyle = P.gold; g.fillRect(-w / 2, 13, w * Math.min(1, frac), 4);
  g.restore();
}

function drawAmmoRow(x, y, rl) {
  const n = sd.maxAmmo, rifle = sd.weapon === 'rifle';
  const w = rifle ? 13 : 28, gap = rifle ? 4 : 10, total = n * w + (n - 1) * gap;
  g.save(); g.translate(x - total / 2, y);
  g.beginPath(); g.roundRect(-10, -30, total + 20, 60, 10); ink(g, 'rgba(26,15,10,0.85)', 2);
  for (let i = 0; i < n; i++) {
    const loaded = i < sd.ammo, px = i * (w + gap);
    g.save(); g.globalAlpha = loaded ? 1 : 0.25;
    if (rifle) { g.beginPath(); g.roundRect(px, -20, w, 34, 3); ink(g, '#C9A23A', 1.6); g.beginPath(); g.roundRect(px + 2, -26, w - 4, 8, 4); ink(g, '#8A6A3A', 1.4); }
    else { g.beginPath(); g.roundRect(px, -18, w, 34, 3); ink(g, '#B3261E', 2); g.beginPath(); g.roundRect(px, 8, w, 9, 2); ink(g, '#C9A23A', 1.6); }
    g.restore();
  }
  if (rl > 0) { g.fillStyle = P.gold; g.fillRect(0, 24, total * rl, 3); }
  g.restore();
}

function cylHud() { return { x: 180, y: hv.bot - ZONE + 80 }; }
function cylinderPos() { const c = cylHud(); return { x: hudToCoreX(c.x), y: hudToCoreY(c.y) }; } // core coords, for input and the shot's origin

// ------------------------------------------------------------------ input
const pointers = new Map();
function toCore(e) { return { x: e.clientX / view.sc - view.ox, y: e.clientY / view.sc - view.oy }; }
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); initAudio();
  if (mode !== 'play' || !sd) return;
  const p = toCore(e), cyl = cylinderPos();
  const onGun = Math.hypot(p.x - cyl.x, p.y - cyl.y) < 56 * hv.s / view.sc;
  const rec = { x0: p.x, y0: p.y, t0: performance.now(), onGun, swiped: false, held: false };
  pointers.set(e.pointerId, rec);
  if (onGun) { rec.holdTimer = setTimeout(() => { rec.held = true; if (sd && introT <= 0 && sd.startSteady()) G.haptic(30); }, 350); return; }
  if (p.y < fieldTopCore() || p.y > fieldBottomCore()) return; // top bar / thumb zone are not the field
  if (introT > 0) return; // no shots before the draw
  sd.tap(p.x, p.y, { x: cyl.x + 60, y: cyl.y - 50 });
}, { passive: false });
cv.addEventListener('pointermove', e => {
  const r = pointers.get(e.pointerId); if (!r || r.swiped || !sd) return;
  const p = toCore(e);
  if (p.y - r.y0 > 55 && Math.abs(p.x - r.x0) < 70 && performance.now() - r.t0 < 450) { r.swiped = true; if (r.holdTimer) clearTimeout(r.holdTimer); if (sd.reload()) hudFx.reloads++; }
});
function endPointer(e) {
  const r = pointers.get(e.pointerId); if (!r) return; pointers.delete(e.pointerId);
  if (r.holdTimer) clearTimeout(r.holdTimer);
  if (r.onGun && !r.held && !r.swiped && sd && mode === 'play' && sd.reload()) hudFx.reloads++;
}
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pauseGame(); });

// ------------------------------------------------------------------ screens
const STAR = (on, size = 54) => `<svg viewBox="-30 -30 60 60" class="${on ? 'on' : ''}" width="${size}" height="${size}"><path d="${starD(26, 11)}" fill="${on ? '#F2C14E' : '#5A4A3A'}" stroke="#1A0F0A" stroke-width="4" stroke-linejoin="round"/></svg>`;
function starD(r, inner) { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? inner : r; d += (i ? 'L' : 'M') + (Math.cos(a) * rr).toFixed(1) + ' ' + (Math.sin(a) * rr).toFixed(1); } return d + 'Z'; }
const starTxt = n => '★'.repeat(n) + '☆'.repeat(3 - n);

function show(html, cls = '') {
  ui.innerHTML = `<section class="screen ${cls}">${html}</section>`;
  ui.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { sfx.ui(); initAudio(); ACTIONS[b.dataset.go](b.dataset); }));
  return ui.firstElementChild;
}
const ICON = {
  on: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#F1E3C6"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="#F1E3C6" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  off: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#F1E3C6" opacity=".6"/><path d="M16 9l6 6M22 9l-6 6" stroke="#FF8A7A" stroke-width="2.2" stroke-linecap="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="5" y="4" width="5" height="16" rx="1.5" fill="#F1E3C6"/><rect x="14" y="4" width="5" height="16" rx="1.5" fill="#F1E3C6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="#C9A878" stroke="#1A0F0A" stroke-width="1.6"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="#C9A878" stroke-width="2.4"/><circle cx="12" cy="15.5" r="1.6" fill="#1A0F0A"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M15 5l-7 7 7 7" stroke="#F1E3C6" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  hat: (on) => `<svg viewBox="-20 -16 40 22" width="34" height="19"><ellipse cx="0" cy="1" rx="18" ry="4" fill="${on ? '#6B4A2E' : '#3A2E28'}" stroke="#1A0F0A" stroke-width="2"/><path d="M-10 0 L-9 -11 -3 -13 0 -11 3 -13 9 -11 10 0Z" fill="${on ? '#6B4A2E' : '#3A2E28'}" stroke="#1A0F0A" stroke-width="2" stroke-linejoin="round"/><rect x="-10" y="-3.5" width="20" height="3" fill="${on ? '#8C2F1B' : '#2A2020'}"/></svg>`,
};
const muteIcon = () => S().settings.muted ? ICON.off : ICON.on;
function toggleMute() { S().settings.muted = !S().settings.muted; setVolumes({ muted: S().settings.muted }); SV.save(); document.querySelectorAll('.mute').forEach(b => b.innerHTML = muteIcon()); }

function setScene(id) { if (sceneId !== id) { sceneId = id; layersFor = ''; tumbleweeds = []; } }

const ACTIONS = {
  title: () => showTitle(),
  board: () => showBoard(),
  bounty: d => showBounty(+d.b),
  ride: d => startCampaign(+d.b),
  range: d => startRange(+d.b, +d.s),
  smith: () => showSmith('up'),
  smithLooks: () => showSmith('looks'),
  settings: () => showSettings(),
  standoff: () => startStandoff(),
  daily: () => showDaily(),
  dailyGo: () => startDaily(),
  draw: () => beginShowdown(),
  resume: () => resumeGame(),
  restart: () => { if (run) { stopShowdown(); showPoster(); } },
  quit: () => { stopShowdown(); endRunToMenu(); },
  next: () => nextAfterPayout(),
  retry: () => showPoster(),
  mute: () => toggleMute(),
  pause: () => pauseGame(),
};

function showTitle() {
  mode = 'title'; setScene('main'); stopShowdown(); run = null;
  startMusic(BOUNTIES[0].music);
  const m = SV.modesUnlocked();
  show(`
    <div class="topbar"><span class="stars-chip">★ ${SV.wallet()}</span><button class="iconbtn mute" data-go="mute" aria-label="Mute">${muteIcon()}</button></div>
    <div class="logo"><h1>DUST<span class="amp">&amp;</span>LEAD</h1><p>Six bullets. One long night.<br>Every outlaw in Perdition Gulch already died once.</p></div>
    <div class="spacer"></div>
    <div class="title-actions">
      <button class="btn primary" data-go="board">Ride Out</button>
      <div class="row">
        ${modeBtn('standoff', 'Standoff', m.standoff, 'Clear bounty 2')}
        ${modeBtn('daily', 'Daily', m.daily, 'Clear bounty 3')}
      </div>
      <div class="row">
        <button class="btn small dark" data-go="smith">Gunsmith</button>
        <button class="btn small dark" data-go="settings">Settings</button>
      </div>
    </div>`, 'clear');
}

function modeBtn(go, name, open, need) {
  return open ? `<button class="btn small" data-go="${go}">${name}</button>`
    : `<button class="btn small locked" disabled aria-label="${name}, locked. ${need}.">${ICON.lock}<span class="lk"><span>${name}</span><small>${need}</small></span></button>`;
}

function showBoard() {
  mode = 'menu'; setScene('main');
  const cards = BOUNTIES.map((b, i) => {
    const un = SV.bountyUnlocked(i), st = SV.bountyStars(i), rk = rankFor(st).name;
    return `<button class="bcard ${un ? '' : 'locked'} ${S().cleared[i] ? 'done' : ''}" ${un ? `data-go="bounty" data-b="${i}"` : 'disabled'}>
      <span class="num">${un ? i + 1 : ICON.lock}</span>
      <span><div class="nm">${b.name}</div><div class="meta">${b.time} · ${un ? 'Boss: ' + b.boss : 'Clear bounty ' + i + ' to ride here'}</div></span>
      <span><div class="st">★ ${st}<small style="opacity:.6">/24</small></div><div class="rank">${un && st ? rk.toUpperCase() : ''}</div></span></button>`;
  }).join('');
  show(`<div class="topbar"><button class="iconbtn" data-go="title" aria-label="Back">${ICON.back}</button><h2>Wanted Board</h2><button class="iconbtn mute" data-go="mute" aria-label="Mute">${muteIcon()}</button></div>
    <div class="board">${cards}</div>
    <div class="row" style="margin-top:8px"><button class="btn small dark" data-go="smith">Gunsmith · ★ ${SV.wallet()}</button></div>`, 'dim');
}

function showBounty(b) {
  mode = 'menu'; const B = BOUNTIES[b]; setScene(B.id); startMusic(B.music);
  const prog = S().progress[b];
  const nodes = B.showdowns.map((s, i) => {
    const st = S().stars[SV.key(b, i)] || 0, done = st > 0 || i < prog, next = i === prog && !S().cleared[b];
    const can = done || next;
    return `<button class="node ${s.type === 'boss' ? 'boss' : ''} ${next ? 'next' : ''} ${can ? '' : 'locked'}" ${done ? `data-go="range" data-b="${b}" data-s="${i}"` : next ? `data-go="ride" data-b="${b}"` : 'disabled'}>
      <span class="n">${s.type === 'boss' ? 'BOSS' : i + 1}</span><span class="ty">${TYPES[s.type].title}</span><span class="sr">${done ? starTxt(st) : next ? 'NEXT' : '· · ·'}</span></button>`;
  }).join('');
  const label = S().cleared[b] ? 'Ride the whole bounty again' : prog ? `Ride on from showdown ${prog + 1}` : 'Ride';
  show(`<div class="topbar"><button class="iconbtn" data-go="board" aria-label="Back">${ICON.back}</button><h2>${B.name}</h2><button class="iconbtn mute" data-go="mute" aria-label="Mute">${muteIcon()}</button></div>
    <div class="bhead"><div class="sub">BOUNTY ${b + 1} · ${B.time.toUpperCase()} · ${B.sub.toUpperCase()}</div><div class="boss">Boss: ${B.boss}</div><div class="bossline">${B.bossLine}</div></div>
    <div class="nodes">${nodes}</div>
    <div class="hint">${S().cleared[b] ? 'Tap any showdown to replay it on the shooting range.' : 'Cleared showdowns can be replayed for more stars.'}</div>
    <div class="spacer"></div>
    <div class="col"><button class="btn primary" data-go="ride" data-b="${b}">${label}</button></div>`, 'dim');
}

// ------------------------------------------------------------------ runs
function maxHats() { return SV.upgradeLevel('duster') ? 4 : 3; }

function startCampaign(b) {
  const B = BOUNTIES[b];
  const start = S().cleared[b] ? 0 : S().progress[b];
  run = { kind: 'campaign', b, si: start, hats: maxHats(), maxHats: maxHats(), score: 0 };
  setScene(B.id); showPoster();
}
function startRange(b, s) { run = { kind: 'range', b, si: s }; setScene(BOUNTIES[b].id); showPoster(); }
function startDaily() {
  const seed = dailySeed(); run = { kind: 'daily', list: dailyShowdowns(seed), idx: 0, total: 0, cleared: 0, seed };
  const it = run.list[0]; run.b = it.bi; run.si = it.si; setScene(BOUNTIES[it.bi].id); showPoster();
}
function startStandoff() {
  run = { kind: 'standoff', b: 0 }; const scenes = ['main', 'rail', 'canyon', 'hill'];
  const sc = scenes[Math.floor(Math.random() * scenes.length)]; setScene(sc);
  run.sceneId = sc; run.b = ['main', 'rail', 'canyon', 'mine', 'hill'].indexOf(sc);
  showPoster();
}

function currentSd() {
  if (run.kind === 'standoff') return { type: 'clean', goal: 0, spawn: 1, stay: 2.2, folk: 0.15, fly: run.sceneId === 'canyon' ? 0.25 : 0.05, peek: run.sceneId === 'rail' ? 0.3 : 0 };
  return BOUNTIES[run.b].showdowns[run.si];
}

function showPoster() {
  mode = 'poster'; const sdef = currentSd(); const B = BOUNTIES[run.b];
  startMusic(B.music);
  const isStand = run.kind === 'standoff';
  const weapons = SV.weaponsUnlocked();
  if (!weapons.includes(S().weapon)) S().weapon = 'revolver';
  const chips = weapons.length > 1 && sdef.type !== 'lastsix' ? `<div class="wchips">${weapons.map(w => `<button class="wchip ${S().weapon === w ? 'on' : ''}" data-w="${w}">${WEAPONS[w].name}<small>${WEAPONS[w].desc}</small></button>`).join('')}</div>` : '';
  const where = run.kind === 'daily' ? `DAILY BOUNTY · ${run.idx + 1} OF 5` : run.kind === 'range' ? `SHOOTING RANGE · ${B.name.toUpperCase()}` : isStand ? 'ENDLESS' : `${B.name.toUpperCase()} · SHOWDOWN ${run.si + 1} OF 8`;
  const title = isStand ? 'Standoff' : sdef.type === 'boss' ? B.boss : TYPES[sdef.type].title;
  const goal = isStand ? 'Outlaws keep coming, faster and faster. Every shot they land costs a hat.' : goalText(sdef);
  const tip = isStand ? 'Three hats. No timer. How long can you last?' : sdef.type === 'boss' ? B.bossLine : (sdef.tip || '');
  const hats = run.kind === 'campaign' ? `<div class="hatsline">HATS ${Array.from({ length: run.maxHats }, (_, i) => ICON.hat(i < run.hats)).join('')}</div>` : '';
  const el = show(`
    <div class="spacer" style="flex:.4"></div>
    <div class="poster">
      <div class="w">WANTED</div>
      <div class="loc">${where}</div>
      <div class="kind">${title.toUpperCase()}</div>
      <canvas width="600" height="300"></canvas>
      <div class="goal">${goal}</div>
      ${tip ? `<div class="tip">${tip}</div>` : ''}
      ${isStand ? `<div class="reward">BEST: ${S().standoffBest}</div>` : '<div class="reward">REWARD: ★ CLEAR · ★★ 75% AIM · ★★★ 90% AIM, NO TOWNSFOLK HIT</div>'}
      ${chips}
    </div>
    ${hats}
    <div class="spacer"></div>
    <div class="col"><button class="btn primary" data-go="draw">Draw!</button>
    <button class="btn small dark" data-go="quit">${run.kind === 'campaign' || run.kind === 'range' ? 'Back to the bounty' : 'Back'}</button></div>`, 'dim');
  sfx.thunk();
  const pc = el.querySelector('.poster canvas'), pg = pc.getContext('2d');
  pg.setTransform(2, 0, 0, 2, 0, 0); drawPosterIcon(pg, isStand ? 'clean' : sdef.type, 300, 150, sdef);
  el.querySelectorAll('.wchip').forEach(c => c.addEventListener('click', () => { S().weapon = c.dataset.w; SV.save(); sfx.ui(); el.querySelectorAll('.wchip').forEach(x => x.classList.toggle('on', x === c)); }));
}

function beginShowdown() {
  const sdef = currentSd();
  const upg = { ...S().upgrades };
  G.trail = S().equip.trail;
  const B = BOUNTIES[run.b];
  sd = new Showdown({
    bi: run.b, sd: sdef, mode: run.kind, weapon: sdef.type === 'lastsix' ? 'revolver' : S().weapon, upg, outlaw: S().outlawMode,
    hats: run.kind === 'standoff' ? 3 : 0, G, sceneId: run.kind === 'standoff' ? run.sceneId : B.id,
    onEnd: res => onShowdownEnd(res),
  });
  if (sdef.type === 'lastsix') { sd.maxAmmo = 6; sd.ammo = 6; }
  timeScaleSteady = 1; slowmoT = 0; fx.p = []; fx.texts = [];
  hudFx.shown = 0; hudFx.last = 0; hudFx.pop = 0; hudFx.mult = 1; hudFx.pulse = 0; hudFx.shots = 0; hudFx.recoil = 0; hudFx.turn = 0;
  introMax = introT = shakeK() < 1 ? 0.9 : 1.3; sfx.thunk();
  mode = 'play';
  show(`<div class="hudbtns"><button class="iconbtn mute" data-go="mute" aria-label="Mute">${muteIcon()}</button><button class="iconbtn" data-go="pause" aria-label="Pause">${ICON.pause}</button></div>`, 'clear');
  if (sdef.type === 'boss') sfx.bell();
}

function stopShowdown() { sd = null; G.setSlow(false); slowmoT = 0; pointers.clear(); }

function pauseGame() {
  if (mode !== 'play') return; mode = 'paused';
  show(`<div class="spacer"></div><div class="card"><h3>Paused</h3><div class="sub">Take a breath, partner.</div>
    <div class="col" style="margin-top:16px"><button class="btn primary" data-go="resume">Resume</button>
    ${run.kind !== 'standoff' ? '<button class="btn small" data-go="restart">Restart showdown</button>' : ''}
    <button class="btn small dark" data-go="quit">Quit to menu</button></div></div><div class="spacer"></div>`, 'dim');
}
function resumeGame() { mode = 'play'; last = performance.now(); show(`<div class="hudbtns"><button class="iconbtn mute" data-go="mute" aria-label="Mute">${muteIcon()}</button><button class="iconbtn" data-go="pause" aria-label="Pause">${ICON.pause}</button></div>`, 'clear'); }

function endRunToMenu() {
  const r = run; run = null;
  if (!r) return showTitle();
  if (r.kind === 'campaign' || r.kind === 'range') return showBounty(r.b);
  return showTitle();
}

// ------------------------------------------------------------------ results
let lastRes = null;
function onShowdownEnd(res) {
  lastRes = res; mode = 'payout';
  const sdef = currentSd(); const B = BOUNTIES[run.b];
  const accPct = Math.round(res.acc * 100);
  if (res.bestCombo >= 20) { S().flags.combo4 = 1; SV.save(); }
  if (run.kind === 'standoff') {
    const best = res.score > S().standoffBest; if (best) { S().standoffBest = res.score; SV.save(); }
    sd = null; sfx.lose();
    const se = show(`<div class="spacer"></div><div class="card"><h3>${best ? 'New Best!' : 'Standoff Over'}</h3><div class="sub">Lasted ${Math.floor(res.elapsed)} seconds</div>
      <div class="bigscore">${res.score}</div>
      <div class="lines"><div><span>Accuracy</span><b>${accPct}%</b></div><div><span>Best combo</span><b>${res.bestCombo}</b></div><div><span>Best ever</span><b>${S().standoffBest}</b></div></div>
      <div class="col"><button class="btn primary" data-go="standoff">Again</button><button class="btn small dark" data-go="title">Menu</button></div></div><div class="spacer"></div>`, 'dim');
    countUp(se.querySelector('.bigscore'), res.score); return se;
  }
  let extra = '', gained = 0;
  if (run.kind === 'campaign' || run.kind === 'range') {
    if (res.success) gained = SV.recordShowdown(run.b, run.si, res.stars, res.score);
    if (run.kind === 'campaign') { run.score += res.score; if (!res.success) run.hats--; }
  }
  if (run.kind === 'daily') { run.total += res.score; if (res.success) run.cleared++; }
  sd = null;
  res.success ? sfx.win() : sfx.lose();
  if (run.kind === 'campaign' && !res.success && run.hats <= 0) {
    return show(`<div class="spacer"></div><div class="card"><h3 class="bad">Out of Hats</h3><div class="sub">${B.name} will be waiting at sundown.</div>
      <div class="lines"><div><span>Bounty score</span><b>${run.score}</b></div><div><span>Reached</span><b>Showdown ${run.si + 1} of 8</b></div></div>
      <div class="hint">Stars you earned are kept. Spend them at the Gunsmith.</div>
      <div class="col" style="margin-top:12px"><button class="btn primary" data-go="ride" data-b="${run.b}">Ride again</button><button class="btn small dark" data-go="smith">Gunsmith</button></div></div><div class="spacer"></div>`, 'dim');
  }
  const bossWin = res.success && sdef.type === 'boss' && run.kind === 'campaign';
  if (gained) extra += `<div class="unlock">+${gained} ★ for the Gunsmith</div>`;
  const nextLabel = run.kind === 'daily' ? (run.idx < 4 ? 'Next poster' : 'See the payout') : run.kind === 'range' ? 'Back to the bounty' : res.success ? (bossWin ? 'Collect the bounty' : 'Next poster') : 'Try again';
  const el = show(`<div class="spacer"></div><div class="card"><h3 class="${res.success ? '' : 'bad'}">${res.success ? (sdef.type === 'boss' ? 'Bounty Collected' : 'Showdown Won') : 'Showdown Lost'}</h3>
    <div class="sub">${run.kind === 'campaign' && !res.success ? `You lost a hat. ${run.hats} left.` : sdef.type === 'boss' ? B.boss : TYPES[sdef.type].title}</div>
    <div class="stars">${[0, 1, 2].map(() => STAR(false)).join('')}</div>
    <div class="bigscore">${res.score}</div>
    <div class="lines"><div><span>Accuracy</span><b>${accPct}%</b></div><div><span>Best combo</span><b>${res.bestCombo}</b></div>
      <div><span>Time bonus</span><b>+${res.timeBonus}</b></div>${res.townsHit ? `<div><span>Townsfolk hit</span><b style="color:#FF8A7A">${res.townsHit}</b></div>` : ''}</div>
    ${extra}
    <div class="col"><button class="btn primary" data-go="next">${nextLabel}</button>
    ${run.kind !== 'daily' ? `<button class="btn small dark" data-go="${res.success && run.kind === 'campaign' ? 'quit' : 'retry'}">${res.success && run.kind === 'campaign' ? 'Back to the bounty' : 'Replay this showdown'}</button>` : ''}</div></div><div class="spacer"></div>`, 'dim');
  countUp(el.querySelector('.bigscore'), res.score);
  const svgs = el.querySelectorAll('.stars svg');
  for (let i = 0; i < res.stars; i++) setTimeout(() => { svgs[i].classList.add('on'); svgs[i].querySelector('path').setAttribute('fill', '#F2C14E'); sfx.coin(); G.haptic(10); }, 350 + i * 300);
}

function countUp(node, to, ms = 700) {
  if (!node || !to) return;
  const t0 = performance.now(); node.textContent = '0';
  const step = now => { const f = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - f, 3); node.textContent = Math.round(to * e);
    if (f < 1) requestAnimationFrame(step); else node.classList.add('land'); };
  requestAnimationFrame(step);
}

function nextAfterPayout() {
  const res = lastRes;
  if (run.kind === 'range') return showBounty(run.b);
  if (run.kind === 'daily') {
    if (run.idx < 4) { run.idx++; const it = run.list[run.idx]; run.b = it.bi; run.si = it.si; setScene(BOUNTIES[it.bi].id); return showPoster(); }
    return finishDaily();
  }
  if (run.kind === 'campaign') {
    if (!res.success) return showPoster();
    if (BOUNTIES[run.b].showdowns[run.si].type === 'boss') return finishBounty();
    run.si++; return showPoster();
  }
  showTitle();
}

function finishBounty() {
  const b = run.b, B = BOUNTIES[b];
  const first = SV.clearBounty(b);
  const st = SV.bountyStars(b), rk = rankFor(st);
  const unlocks = first ? SV.newlyUnlockedAfter(b) : [];
  sfx.win(); setTimeout(() => sfx.bell(), 400);
  const last = b === BOUNTIES.length - 1;
  show(`<div class="spacer"></div><div class="card"><h3>${B.boss}</h3><div class="sub">${last ? 'The sun is up over Perdition Gulch. The night is over.' : 'Bounty collected. The night rolls on.'}</div>
    <div class="rankbadge">${rk.name.toUpperCase()}</div>
    <div class="lines"><div><span>Bounty score</span><b>${run.score}</b></div><div><span>Stars</span><b>${st} / 24</b></div>${first ? '<div><span>Bounty bonus</span><b>+5 ★</b></div>' : ''}</div>
    ${unlocks.length ? `<div class="unlock">Unlocked: ${unlocks.join(' · ')}</div>` : ''}
    <div class="col" style="margin-top:14px">${!last ? `<button class="btn primary" data-go="bounty" data-b="${b + 1}">Ride to ${BOUNTIES[b + 1].name}</button>` : '<button class="btn primary" data-go="board">Wanted board</button>'}
    <button class="btn small dark" data-go="smith">Gunsmith · ★ ${SV.wallet()}</button></div></div><div class="spacer"></div>`, 'dim');
  run = null;
}

function showDaily() {
  mode = 'menu'; const seed = dailySeed(); const list = dailyShowdowns(seed);
  const d = S().daily; const best = d.seed === seed ? d.best : 0;
  show(`<div class="topbar"><button class="iconbtn" data-go="title" aria-label="Back">${ICON.back}</button><h2>Daily Bounty</h2><button class="iconbtn mute" data-go="mute" aria-label="Mute">${muteIcon()}</button></div>
    <div class="bhead"><div class="sub">TODAY'S FIVE SHOWDOWNS</div>${list.map((it, i) => { const s = BOUNTIES[it.bi].showdowns[it.si]; return `<div class="bossline">${i + 1}. ${TYPES[s.type].title} · ${BOUNTIES[it.bi].name}</div>`; }).join('')}
    <div class="boss" style="margin-top:10px">Today's best: ${best}</div><div class="bossline">Clear showdowns to earn up to 5 stars once a day.</div></div>
    <div class="spacer"></div><div class="col"><button class="btn primary" data-go="dailyGo">Ride</button></div>`, 'dim');
}
function finishDaily() {
  const d = S().daily, seed = run.seed;
  if (d.seed !== seed) { d.seed = seed; d.best = 0; d.awarded = 0; }
  const best = run.total > d.best; if (best) d.best = run.total;
  const award = Math.max(0, run.cleared - d.awarded); d.awarded = Math.max(d.awarded, run.cleared); S().bonus += award; SV.save();
  const de = show(`<div class="spacer"></div><div class="card"><h3>Daily Payout</h3><div class="sub">${run.cleared} of 5 showdowns cleared</div>
    <div class="bigscore">${run.total}</div><div class="lines"><div><span>Today's best</span><b>${d.best}</b></div><div><span>Stars earned</span><b>+${award} ★</b></div></div>
    <div class="col"><button class="btn primary" data-go="title">Menu</button></div></div><div class="spacer"></div>`, 'dim');
  countUp(de.querySelector('.bigscore'), run.total);
  run = null;
}

// ------------------------------------------------------------------ gunsmith
function showSmith(tab) {
  mode = 'menu'; setScene('main');
  const ups = UPGRADES.map(u => {
    const lv = SV.upgradeLevel(u.id), cost = SV.nextCost(u.id), can = cost !== null && SV.wallet() >= cost;
    return `<div class="item"><div><div class="nm">${u.name}</div><div class="ds">${u.desc}</div><div class="pips">${u.costs.map((_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div>
      <button class="buy" data-buy="${u.id}" ${can ? '' : 'disabled'}>${cost === null ? 'MAXED' : '★ ' + cost}</button></div>`;
  }).join('');
  const guns = Object.entries(WEAPONS).map(([id, w]) => { const un = SV.weaponsUnlocked().includes(id);
    return `<div class="item"><div><div class="nm">${w.name}</div><div class="ds">${w.desc}${un ? '' : ` · unlocks after ${id === 'rifle' ? 'Bounty 2' : 'Bounty 3'}`}</div></div><span class="lock">${un ? 'OWNED' : 'LOCKED'}</span></div>`; }).join('');
  const looks = Object.entries(COSMETICS).map(([cat, items]) => `<div class="sect">${cat === 'grip' ? 'REVOLVER GRIPS' : cat === 'trail' ? 'BULLET TRAILS' : 'OUTFITS FOR RANSOM'}</div><div class="chips">${items.map(it => {
    const un = SV.cosmeticUnlocked(it), on = S().equip[cat] === it.id;
    return `<button class="chip ${on ? 'on' : ''} ${un ? '' : 'locked'}" ${un ? `data-eq="${cat}:${it.id}"` : 'disabled'}>${it.color || it.coat ? `<span class="sw" style="background:${it.color || it.coat}"></span>` : ''}<span>${it.name}${un ? '' : `<small>${it.hint}</small>`}</span></button>`; }).join('')}</div>`).join('');
  const el = show(`<div class="topbar"><button class="iconbtn" data-go="title" aria-label="Back">${ICON.back}</button><h2>Gunsmith</h2><span class="stars-chip">★ ${SV.wallet()}</span></div>
    <div class="tabs"><button class="tab ${tab === 'up' ? 'on' : ''}" data-go="smith">Upgrades</button><button class="tab ${tab === 'looks' ? 'on' : ''}" data-go="smithLooks">Looks</button></div>
    <div class="shop">${tab === 'up' ? ups + '<div class="sect">GUNS</div>' + guns : looks}</div>
    <div class="fine">Stars come from showdowns, bounty clears and the Daily Bounty. Upgrades help, but a sharp eye beats them all.</div>`, 'dim');
  el.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => { if (SV.buy(b.dataset.buy)) { sfx.coin(); G.haptic(20); showSmith('up'); } }));
  el.querySelectorAll('[data-eq]').forEach(b => b.addEventListener('click', () => { const [c, id] = b.dataset.eq.split(':'); S().equip[c] = id; SV.save(); sfx.ui(); showSmith('looks'); }));
}

// ------------------------------------------------------------------ settings
function showSettings() {
  mode = 'menu'; const st = S().settings, m = SV.modesUnlocked();
  const el = show(`<div class="topbar"><button class="iconbtn" data-go="title" aria-label="Back">${ICON.back}</button><h2>Settings</h2><button class="iconbtn mute" data-go="mute" aria-label="Mute">${muteIcon()}</button></div>
    <div class="set">
      <label>Music <input type="range" min="0" max="1" step="0.05" value="${st.music}" data-set="music"></label>
      <label>Sound <input type="range" min="0" max="1" step="0.05" value="${st.sfx}" data-set="sfx"></label>
      <label>Haptics <span class="toggle ${st.haptics ? 'on' : ''}" data-tog="haptics" role="switch" aria-checked="${st.haptics}"></span></label>
      <label>Screen shake <span class="toggle ${shakeK() === 1 ? 'on' : ''}" data-tog="shake" role="switch" aria-checked="${shakeK() === 1}"></span></label>
      <label>Outlaw difficulty ${m.outlaw ? `<span class="toggle ${S().outlawMode ? 'on' : ''}" data-tog="outlaw" role="switch"></span>` : '<span class="lock">BEAT THE PALE RIDER</span>'}</label>
      <button class="btn small dark" id="reset">Reset all progress</button>
    </div>
    <div class="spacer"></div>
    <div class="fine">Dust &amp; Lead · an original game. Fonts: Rye, Bebas Neue and Alfa Slab One (SIL Open Font License). All art and sound are made in code.</div>`, 'dim');
  el.querySelectorAll('[data-set]').forEach(r => r.addEventListener('input', () => { st[r.dataset.set] = +r.value; setVolumes({ [r.dataset.set]: +r.value }); SV.save(); }));
  el.querySelectorAll('[data-tog]').forEach(t => t.addEventListener('click', () => { const k = t.dataset.tog; if (k === 'outlaw') { S().outlawMode = !S().outlawMode; t.classList.toggle('on', S().outlawMode); } else if (k === 'shake') { st.shake = shakeK() !== 1; t.classList.toggle('on', st.shake); t.setAttribute('aria-checked', st.shake); if (st.shake) G.shake(8); }
    else { st[k] = !st[k]; t.classList.toggle('on', st[k]); t.setAttribute('aria-checked', st[k]); if (k === 'haptics' && st[k]) G.haptic(20); } SV.save(); sfx.ui(); }));
  const rb = el.querySelector('#reset'); let armed = false;
  rb.addEventListener('click', () => { if (!armed) { armed = true; rb.textContent = 'Tap again to erase everything'; return; } SV.resetAll(); showTitle(); });
}

// ------------------------------------------------------------------ boot
async function boot() {
  SV.load();
  setVolumes({ music: S().settings.music, sfx: S().settings.sfx, muted: S().settings.muted });
  resize();
  try { await Promise.race([Promise.all([document.fonts.load('20px Rye'), document.fonts.load('20px "Bebas Neue"')]), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  layersFor = '';
  showTitle();
  document.getElementById('boot').classList.add('gone');
  requestAnimationFrame(frame);
  // the first touch anywhere unlocks audio on phones
  const unlock = () => { initAudio(); setVolumes({}); startMusic(BOUNTIES[sceneId === 'main' ? 0 : 0].music); window.removeEventListener('pointerdown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true);
}
boot();

// test hooks for the automated phone checks
window.__dl = { get sd() { return sd; }, get mode() { return mode; }, get run() { return run; }, view, toCore, S, SV, ACTIONS, cylinderPos };
