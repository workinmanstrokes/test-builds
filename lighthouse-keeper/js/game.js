import { Sim } from './sim.js';
import { Renderer } from './render.js';
import { NIGHTS, endlessCfg, demoCfg } from './nights.js';
import { Sound } from './audio.js';
import { store, clamp } from './util.js';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const canvas = $('#game');
const R = new Renderer(canvas);
const A = new Sound();
const N = NIGHTS.length;
const ENDLESS_AFTER = 3; // Endless Watch opens after this many nights are finished

const prog = Object.assign({ stars: [], best: [], endlessBest: 0 }, store.get('progress', {}));
for (let i = 0; i < N; i++) {
  prog.stars[i] = prog.stars[i] || 0;
  prog.best[i] = prog.best[i] || 0;
}
const settings = Object.assign({ sound: true, haptics: true }, store.get('settings', {}));
let seen = store.get('seen', {});
A.on = settings.sound;

let mode = 'title';
let sim = null;
let demo = null;
let nightIdx = 0;
let isEndless = false;
let last = performance.now();
let shownScore = 0;
let pointerId = null;
const keys = { left: false, right: false };

const testMode = new URLSearchParams(location.search).has('night');
const saveProg = () => { if (!testMode) store.set('progress', prog); };
const saveSettings = () => store.set('settings', settings);
const saveSeen = () => store.set('seen', seen);
const unlockedCount = () => {
  let n = 1;
  for (let i = 0; i < N; i++) {
    if (prog.stars[i] > 0) n = i + 2;
    else break;
  }
  return Math.min(n, N);
};
const passedCount = () => prog.stars.filter((s) => s > 0).length;
const endlessOpen = () => passedCount() >= ENDLESS_AFTER;
const totalStars = () => prog.stars.reduce((a, b) => a + b, 0);

function vib(p) {
  if (!settings.haptics || !navigator.vibrate) return;
  try { navigator.vibrate(p); } catch (e) {}
}

// ---------- layout ----------
function fit() {
  const vw = window.innerWidth, vh = window.innerHeight;
  let w = vw;
  if (vw / vh > 0.66) w = Math.round(vh * 0.5); // on a wide screen keep a phone shaped column
  stage.style.width = w + 'px';
  stage.style.height = vh + 'px';
  const dpr = Math.min(window.devicePixelRatio || 1, typeof dprCap === 'number' ? dprCap : 2);
  R.resize(w, vh, dpr);
  if (sim) sim.resize(R.W, R.H);
  if (demo) demo.resize(R.W, R.H);
}
let fitT = 0;
window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fit, 120); });
window.addEventListener('orientationchange', () => setTimeout(fit, 250));

// ---------- screens ----------
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}
function goTitle() {
  mode = 'title';
  sim = null;
  $('#hud').classList.add('hidden');
  hideHint(true);
  A.quiet();
  A.setStorm(0);
  refreshTitle();
  show('title');
}
function goChart() {
  mode = 'menu';
  sim = null;
  $('#hud').classList.add('hidden');
  hideHint(true);
  A.quiet();
  A.setStorm(0);
  buildChart();
  show('chart');
}

function nextNightIndex() {
  const u = unlockedCount();
  for (let i = 0; i < u; i++) if (!prog.stars[i]) return i;
  return -1; // every night done
}

function refreshTitle() {
  const i = nextNightIndex();
  const played = passedCount() > 0;
  if (i >= 0) {
    $('#playLabel').textContent = played ? 'Continue the watch' : 'Begin the watch';
    $('#playSub').textContent = `Night ${i + 1} · ${NIGHTS[i].name}`;
  } else {
    $('#playLabel').textContent = 'Endless Watch';
    $('#playSub').textContent = prog.endlessBest ? `Best ${prog.endlessBest}` : 'Keep the lamp lit as long as you can';
  }
  const ts = totalStars();
  $('#starTotal').innerHTML = ts ? `<b>★ ${ts}</b> of ${N * 3} stars` : '';
  soundIcon();
}

function starStr(n) {
  return [0, 1, 2].map((k) => `<span class="${k < n ? 'on' : ''}">★</span>`).join('');
}

function buildChart() {
  const grid = $('#chartGrid');
  grid.innerHTML = '';
  const u = unlockedCount();
  const next = nextNightIndex();
  NIGHTS.forEach((n, i) => {
    const locked = i >= u;
    const b = document.createElement('button');
    b.className = 'night-card' + (locked ? ' locked' : '') + (i === next ? ' next' : '');
    const tags = [];
    if (n.fog >= 0.5) tags.push('thick fog');
    else if (n.fog >= 0.25) tags.push('fog');
    if (n.storm >= 0.8) tags.push('storm');
    else if (n.storm > 0) tags.push('squall');
    if (!tags.length) tags.push('calm');
    b.innerHTML = `<div class="nc-num">${i + 1}</div><div class="nc-name">${n.name}</div><div class="nc-stars">${starStr(prog.stars[i])}</div><div class="nc-tags">${locked ? 'locked' : tags.join(' · ')}</div>`;
    b.setAttribute('aria-label', `Night ${i + 1}, ${n.name}${locked ? ', locked' : `, ${prog.stars[i]} stars`}`);
    if (!locked) b.addEventListener('click', () => { A.init(); A.ui(); startNight(i); });
    grid.appendChild(b);
  });
  const open = endlessOpen();
  const e = document.createElement('button');
  e.className = 'night-card endless' + (open ? '' : ' locked');
  e.innerHTML = `<div><div class="nc-name">Endless Watch</div><div class="nc-tags">${open ? 'the fog and storms keep coming' : `opens after ${ENDLESS_AFTER} nights`}</div></div><div class="nc-num">${open ? (prog.endlessBest || '∞') : '∞'}</div>`;
  if (open) e.addEventListener('click', () => { A.init(); A.ui(); startNight(0, true); });
  grid.appendChild(e);
  $('#chartStars').textContent = `★ ${totalStars()}/${N * 3}`;
}

// ---------- hints ----------
let hintQ = [];
let hintCur = null;
function hint(key, text, dur = 3.4, hand = false) {
  if (seen[key]) return;
  if (hintQ.some((h) => h.key === key) || (hintCur && hintCur.key === key)) return;
  hintQ.push({ key, text, dur, hand, t: dur });
}
function hintDone(key) {
  if (hintCur && hintCur.key === key) hintCur.t = 0;
  hintQ = hintQ.filter((h) => h.key !== key);
  if (!seen[key]) { seen[key] = 1; saveSeen(); }
}
function hideHint(all) {
  $('#hint').classList.remove('show');
  if (all) { hintQ = []; hintCur = null; }
}
function updateHints(dt) {
  if (!hintCur && hintQ.length && mode === 'play') {
    hintCur = hintQ.shift();
    $('#hintText').textContent = hintCur.text;
    $('#hint').classList.toggle('hand', !!hintCur.hand);
    $('#hint').classList.add('show');
    if (isFinite(hintCur.dur)) { seen[hintCur.key] = 1; saveSeen(); }
  }
  if (hintCur && mode === 'play') {
    hintCur.t -= dt;
    if (hintCur.t <= 0) {
      $('#hint').classList.remove('show');
      hintCur = null;
    }
  }
}

// ---------- playing ----------
let introT = 0;
function showIntro(cfg) {
  $('#introNight').textContent = isEndless ? 'The last watch' : `Night ${nightIdx + 1} of ${N}`;
  $('#introName').textContent = cfg.name;
  $('#introSub').textContent = cfg.sub;
  $('#introGoal').textContent = isEndless ? 'Keep the lamp burning' : `Bring ${cfg.need} of ${cfg.boats} boats home`;
  $('#intro').classList.add('show');
  introT = 3;
}

function startNight(i, endless = false) {
  isEndless = endless;
  nightIdx = i;
  const base = endless ? endlessCfg() : NIGHTS[i];
  const cfg = { ...base, mix: { ...base.mix } };
  cfg.tutorial = !endless && i === 0 && !seen.move;
  sim = new Sim(cfg, R.W, R.H);
  R.fx = [];
  R.texts = [];
  shownScore = 0;
  mode = 'play';
  show(null);
  hideHint(true);
  $('#hud').classList.remove('hidden');
  $('#hudNight').textContent = endless ? 'Endless' : `Night ${i + 1}`;
  $('#hudName').textContent = cfg.name;
  $('#combo').classList.remove('show');
  showIntro(cfg);
  A.init();
  A.setStorm(cfg.storm);
  A.foghorn(0.4);
  if (cfg.tutorial) hint('move', 'Slide your thumb left and right to turn the beam', Infinity, true);
  if (cfg.storm > 0) hint('storm', 'Storms narrow the beam. Lightning shows every boat for a moment.', 4.5);
  if (cfg.fog >= 0.3 && !seen.fogtip) hint('fogtip', 'Boats hide in the fog until the light finds them', 3.6);
  farT = 0;
}

let farT = 0;
let comboT = 0;
function handle(e) {
  const b = e.b;
  switch (e.type) {
    case 'started':
      hintDone('move');
      break;
    case 'spawn':
      if (b.type === 'ferry') hint('ferry', 'Ferries are slow and big. Hold the light on them a little longer.', 4);
      break;
    case 'lock':
      A.lock();
      R.onLock(b);
      vib(12);
      hintDone('hold');
      hint('lock', 'Lit boats find their own way to the harbor', 3);
      break;
    case 'dock':
      A.dock(e.data.combo);
      R.onDock(sim, b, e.data);
      vib([8, 40, 14]);
      if (!seen.dock) $('#oil').classList.add('pulse');
      hint('dock', 'Each boat home tops up your lamp oil', 3.4);
      if (e.data.combo >= 2) {
        $('#combo').textContent = `Combo x${e.data.mult.toFixed(2).replace(/\.?0+$/, '')}`;
        $('#combo').classList.add('show');
        comboT = 1.8;
        if (e.data.combo >= 3) hint('combo', 'Bring boats home close together to build a combo', 3.2);
      }
      break;
    case 'turn':
      hint('turn', 'Missed boats turn back to sea. You can still catch them on the way out.', 4);
      break;
    case 'leave':
      A.leave();
      break;
    case 'lightning':
      R.onLightning(sim);
      break;
    case 'thunder':
      A.thunder();
      vib(20);
      break;
    case 'lampout':
      A.lampOut();
      vib([30, 60, 30]);
      hintQ = [];
      hintCur = null;
      seen.lampout = 0;
      hint('lampout', 'The lamp has run dry. Boats already lit will still come home.', 3.8);
      break;
    case 'level':
      A.soft();
      $('#introNight').textContent = 'The watch goes on';
      $('#introName').textContent = `Watch ${sim.level}`;
      $('#introSub').textContent = sim.stormTarget > 0 ? 'A storm is coming in' : 'More boats, thicker fog';
      $('#introGoal').textContent = '';
      $('#intro').classList.add('show');
      introT = 2.4;
      break;
    case 'end':
      setTimeout(showResults, 900);
      break;
  }
}

function tutorialChecks(dt) {
  if (!sim.started) return;
  // point the player at the first boat that comes into view
  if (!seen.hold && sim.cfg.tutorial !== undefined && sim.boats.some((b) => b.y > 90 && b.state === 'drift')) {
    hint('hold', 'Hold the light on a boat until its ring fills and its lantern glows', Infinity);
  }
  // boats far out in the light but too far to guide
  const far = sim.boats.some((b) => b.inBeam && !b.guided && b.state === 'drift');
  farT = far ? farT + dt : Math.max(0, farT - dt);
  if (farT > 1.4) hint('guide', 'The light can only guide boats inside the dotted line. Wait for them to come closer.', 4.2);
  if (sim.oil < 25 && !sim.lampOut) hint('oil', 'Your lamp oil is running low. Bring boats home to refill it.', 3.6);
}

function hud(dt) {
  shownScore += (sim.score - shownScore) * Math.min(1, dt * 8);
  if (Math.abs(sim.score - shownScore) < 0.5) shownScore = sim.score;
  $('#hudScore').textContent = Math.round(shownScore);
  $('#oilFill').style.transform = `scaleX(${clamp(sim.oil / 100, 0, 1).toFixed(3)})`;
  $('#oil').classList.toggle('low', sim.oil < 25);
  $('#hudHome').textContent = sim.home;
  if (isEndless) {
    $('#hudTotal').textContent = 'home';
    $('#hudNeed').textContent = `watch ${sim.level}`;
    $('#homeChip').classList.remove('met');
  } else {
    $('#hudTotal').textContent = `of ${sim.cfg.boats} home`;
    $('#hudNeed').textContent = sim.home >= sim.cfg.need ? 'night safe' : `need ${sim.cfg.need}`;
    $('#homeChip').classList.toggle('met', sim.home >= sim.cfg.need);
  }
  if (comboT > 0) {
    comboT -= dt;
    if (comboT <= 0) $('#combo').classList.remove('show');
  }
}

function pause() {
  if (mode !== 'play') return;
  mode = 'pause';
  pointerId = null;
  $('#pauseSub').textContent = isEndless ? `Endless Watch · ${sim.home} home` : `Night ${nightIdx + 1} · ${sim.home} of ${sim.cfg.boats} home`;
  $('#pauseSoundBtn').textContent = settings.sound ? 'Sound on' : 'Sound off';
  $('#hint').classList.remove('show');
  A.quiet();
  show('pause');
}
function resume() {
  if (mode !== 'pause') return;
  A.init();
  mode = 'play';
  show(null);
  if (hintCur) $('#hint').classList.add('show');
  last = performance.now();
}

// ---------- results ----------
function showResults() {
  if (!sim || !sim.result) return;
  const r = sim.result;
  mode = 'results';
  hideHint(true);
  A.quiet();
  let note = '';
  let newBest = false;
  if (isEndless) {
    if (r.score > (prog.endlessBest || 0)) { prog.endlessBest = r.score; newBest = true; }
    $('#resKicker').textContent = 'Endless Watch';
    $('#resTitle').textContent = 'The lamp burned out';
    $('#resStars').innerHTML = '';
    $('#resLine').textContent = `${r.home} boats came home over ${Math.floor(r.time / 60)} min ${Math.round(r.time % 60)} s`;
    note = newBest ? 'A new best watch' : `Best ${prog.endlessBest}`;
  } else {
    const i = nightIdx;
    const wasOpen = endlessOpen();
    const firstClear = !prog.stars[i] && r.pass;
    if (r.pass) prog.stars[i] = Math.max(prog.stars[i], r.stars);
    if (r.pass && r.score > prog.best[i]) { if (prog.best[i]) newBest = true; prog.best[i] = r.score; }
    $('#resKicker').textContent = `Night ${i + 1} · ${NIGHTS[i].name}`;
    let title = 'The harbor is still waiting';
    if (r.pass) title = r.home === r.total ? 'Every boat home' : r.stars >= 2 ? 'Safe harbor' : 'Enough to see the dawn';
    $('#resTitle').textContent = title;
    $('#resStars').innerHTML = [0, 1, 2].map((k) => `<span class="${k < r.stars ? 'on' : ''}">★</span>`).join('');
    const spans = [...$('#resStars').children];
    spans.forEach((s, k) => setTimeout(() => s.classList.add('show'), 250 + k * 220));
    $('#resLine').textContent = `${r.home} of ${r.total} boats came home`;
    if (!r.pass) note = r.lampOut ? `The lamp ran dry. Bring ${r.need} home to finish the night.` : `Bring ${r.need} home to finish the night.`;
    else if (firstClear && i === N - 1) note = 'You kept the whole coast safe. The Endless Watch is yours.';
    else if (!wasOpen && endlessOpen()) note = 'The Endless Watch is now open on the chart';
    else if (newBest) note = 'A new best score for this night';
    else if (r.stars < 3) note = r.stars === 2 ? `Bring ${r.total - Math.floor(r.total * 0.05)} home for three stars` : `Bring ${Math.ceil(r.total * 0.8)} home for two stars`;
  }
  saveProg();
  $('#resScore').textContent = r.score;
  $('#resCombo').textContent = 'x' + r.bestCombo;
  $('#resOil').textContent = r.oilBonus ? '+' + r.oilBonus : '0';
  $('#resNote').textContent = note;
  const next = $('#nextBtn'), again = $('#againBtn');
  again.classList.remove('hidden');
  if (isEndless) {
    next.classList.add('hidden');
    again.textContent = 'Keep watch again';
  } else if (r.pass) {
    next.classList.remove('hidden');
    next.textContent = nightIdx < N - 1 ? 'Next night' : 'Endless Watch';
    again.textContent = 'Play again';
  } else {
    next.classList.remove('hidden');
    next.textContent = 'Try again';
    again.classList.add('hidden');
  }
  next.dataset.action = isEndless ? '' : r.pass ? (nightIdx < N - 1 ? 'next' : 'endless') : 'retry';
  again.dataset.action = isEndless ? 'retry' : r.pass ? 'retry' : 'chart';
  if (r.pass) { A.fanfare(r.stars); vib([15, 60, 15, 60, 25]); } else A.soft();
  show('results');
}

// ---------- input ----------
function toWorld(e) {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) / R.s, (e.clientY - r.top) / R.s];
}
canvas.addEventListener('pointerdown', (e) => {
  A.init();
  if (mode !== 'play') return;
  pointerId = e.pointerId;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  const [x, y] = toWorld(e);
  sim.aimAt(x, y);
  e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  if (mode !== 'play') return;
  if (pointerId !== null && e.pointerId !== pointerId) return;
  if (pointerId === null && e.pointerType !== 'mouse') return;
  const [x, y] = toWorld(e);
  sim.aimAt(x, y);
});
const endPointer = (e) => { if (e.pointerId === pointerId) pointerId = null; };
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
document.addEventListener('pointerdown', () => A.init(), { passive: true });
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd') keys.right = true;
  if (e.key === 'Escape' || e.key === 'p') mode === 'play' ? pause() : mode === 'pause' && resume();
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
});
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    A.suspend();
  } else A.resume();
});
window.addEventListener('blur', () => pause());

// ---------- buttons ----------
function soundIcon() {
  $('#soundBtn').innerHTML = settings.sound
    ? '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#f3e9d2" stroke-width="2" stroke-linecap="round"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l6 6M22 9l-6 6" fill="none" stroke="#f3e9d2" stroke-width="2" stroke-linecap="round"/></svg>';
}
function setSound(v) {
  settings.sound = v;
  saveSettings();
  A.init();
  A.setOn(v);
  soundIcon();
  $('#setSound').checked = v;
  $('#pauseSoundBtn').textContent = v ? 'Sound on' : 'Sound off';
}
const tap = (id, fn) => $(id).addEventListener('click', () => { A.init(); A.ui(); fn(); });
tap('#playBtn', () => {
  const i = nextNightIndex();
  if (i >= 0) startNight(i);
  else startNight(0, true);
});
tap('#chartBtn', goChart);
tap('#howBtn', () => { mode = 'menu'; show('howto'); });
tap('#settingsBtn', () => {
  mode = 'menu';
  $('#setSound').checked = settings.sound;
  $('#setHaptics').checked = settings.haptics;
  show('settings');
});
$('#soundBtn').addEventListener('click', () => setSound(!settings.sound));
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { A.ui(); goTitle(); }));
$('#setSound').addEventListener('change', (e) => setSound(e.target.checked));
$('#setHaptics').addEventListener('change', (e) => {
  settings.haptics = e.target.checked;
  saveSettings();
  vib(20);
});
tap('#tipsBtn', () => {
  seen = {};
  saveSeen();
  $('#tipsBtn').textContent = 'Tips will show again';
  setTimeout(() => ($('#tipsBtn').textContent = 'Show the tips again'), 2000);
});
tap('#resetBtn', () => show('confirm'));
tap('#confirmNo', () => show('settings'));
tap('#confirmYes', () => {
  for (let i = 0; i < N; i++) { prog.stars[i] = 0; prog.best[i] = 0; }
  prog.endlessBest = 0;
  saveProg();
  seen = {};
  saveSeen();
  goTitle();
});
$('#pauseBtn').addEventListener('click', (e) => { e.stopPropagation(); A.init(); A.ui(); pause(); });
$('#pauseBtn').addEventListener('pointerdown', (e) => e.stopPropagation());
tap('#resumeBtn', resume);
tap('#restartBtn', () => (isEndless ? startNight(0, true) : startNight(nightIdx)));
tap('#pauseSoundBtn', () => setSound(!settings.sound));
tap('#quitBtn', goChart);
tap('#nextBtn', () => {
  const a = $('#nextBtn').dataset.action;
  if (a === 'next') startNight(nightIdx + 1);
  else if (a === 'endless') startNight(0, true);
  else if (a === 'retry') startNight(nightIdx, isEndless);
});
tap('#againBtn', () => {
  const a = $('#againBtn').dataset.action;
  if (a === 'chart') goChart();
  else startNight(nightIdx, isEndless);
});
tap('#resChartBtn', goChart);

// ---------- loop ----------
// If the phone can't keep up, draw at a lower resolution instead of stuttering.
let perfT = 0, perfN = 0, perfSlow = 0, dprCap = 2;
const fpsEl = new URLSearchParams(location.search).get('fps') === '1' ? document.body.appendChild(Object.assign(document.createElement('div'), { style: 'position:fixed;left:6px;bottom:6px;z-index:9;font:12px monospace;color:#ffd98a;background:#0008;padding:2px 6px;border-radius:6px;pointer-events:none' })) : null;
function perf(rawDt) {
  perfT += rawDt;
  perfN++;
  if (perfT >= 1) {
    const fps = perfN / perfT;
    if (fpsEl) fpsEl.textContent = `${fps.toFixed(0)} fps · ${Math.min(window.devicePixelRatio || 1, dprCap).toFixed(2)}x${R.lowFx ? ' · low' : ''}`;
    if (fps < 45 && document.visibilityState === 'visible') perfSlow++;
    else perfSlow = 0;
    if (perfSlow >= 3 && dprCap > 1) {
      dprCap = dprCap > 1.5 ? 1.5 : 1;
      perfSlow = 0;
      fit();
    } else if (perfSlow >= 3 && !R.lowFx) {
      R.lowFx = true; // simpler fog, beam and wakes
      perfSlow = 0;
    }
    perfT = 0;
    perfN = 0;
  }
}

function frame(now) {
  const raw = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.05, raw);
  last = now;
  if (raw < 0.5) perf(raw);
  if (introT > 0) {
    introT -= dt;
    if (introT <= 0) $('#intro').classList.remove('show');
  }
  if (mode === 'play' && sim) {
    if (keys.left) sim.nudge(-2.4 * dt);
    if (keys.right) sim.nudge(2.4 * dt);
    sim.update(dt, autoPlay);
    for (const e of sim.events) handle(e);
    sim.events.length = 0;
    tutorialChecks(dt);
    A.setSweep(sim.beamVel);
    A.tick(dt, true);
    R.draw(sim, dt);
    hud(dt);
  } else if ((mode === 'pause' || mode === 'results') && sim) {
    if (mode === 'results') {
      sim.t += dt;
      sim.flash = Math.max(0, sim.flash - dt * 2);
    }
    R.draw(sim, mode === 'pause' ? 0 : dt);
  } else {
    if (!demo) demo = new Sim(demoCfg(), R.W, R.H, { seed: 11 });
    demo.update(dt);
    for (const e of demo.events) {
      if (e.type === 'lock') R.onLock(e.b);
      if (e.type === 'dock') R.onDock(demo, e.b, e.data);
    }
    demo.events.length = 0;
    if (demo.home > 6) demo.home = 0;
    A.tick(dt, true);
    R.draw(demo, dt);
  }
  updateHints(dt);
  requestAnimationFrame(frame);
}

fit();
refreshTitle();
// testing shortcuts: ?night=5 starts that night, ?night=endless the Endless Watch, &auto=1 lets a bot aim
const qs = new URLSearchParams(location.search);
const autoPlay = qs.get('auto') === '1';
if (qs.get('night')) {
  const q = qs.get('night');
  if (q === 'endless') startNight(0, true);
  else startNight(clamp((parseInt(q, 10) || 1) - 1, 0, N - 1));
}
requestAnimationFrame((t) => { last = t; frame(t); });

// ---------- offline install ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const reg = () => navigator.serviceWorker.register('./sw.js').catch(() => {});
  if (document.readyState === 'complete') reg();
  else window.addEventListener('load', reg);
}
// test hook
window.__lk = { get sim() { return sim; }, get mode() { return mode; }, startNight, showResults, R };
