// +1 Aura UI shell: boot, live title, input, render loop, HUD, tower, shop, pause, modals, ads + analytics wiring.
// Design: docs/DESIGN.md (deepthinker plans: upgrades §3.1, intros/title/menus, level & sprite checklist).
import * as G from './game.js';
import { GAME, PRIVACY_URL } from './config.js';
import { getSkin, skinList } from './skins/index.js';
import { createFx } from './fx.js';
import * as R from './runner.js';
import { createEscapeView } from './escape.js';
import { unlockAudio, sfx, setSkinAudio, setSound, setVolumes, suspendAudio, setTapSound } from './audio.js';
import { ALL, HATS, FACES, TRAILS, GOLDEN, REG, unlocked, hint, lookOf } from './skins/render.js';
import { buzz, setVibe } from './haptics.js';
import { initAds, showRewarded, rewardGate, adsInfo, showPrivacyOptions } from './ads.js';
import { initAnalytics, track, analyticsMode, setAnalyticsOptIn, analyticsStatus, onAnalyticsConsent } from './analytics.js';
import { initPortal, gameplayStart, gameplayStop, isPortal } from './portal.js';
import * as SOC from './social.js';
import * as SC from './social-core.js';
import * as D from './daily.js';
import * as PT from './playtest.js';
import { initBilling, billingAvailable, buyRemoveAds, restoreRemoveAds, removeAdsPrice } from './billing.js';

const $ = id => document.getElementById(id);
const VERSION = '0.2.0';
const bootT0 = performance.now();
const bootbar = p => { const b = $('bootbar'); if (b) b.style.width = `${p}%`; };
bootbar(60);
let now = Date.now();

// ---------- load ----------
let saved = null; try { saved = localStorage.getItem(G.SAVE_KEY); } catch {}
let s = G.deserialize(saved || 'null', now);
const firstOpen = !saved;
let skin = getSkin(s.skin || GAME.skin);
const fx = createFx($('stage'));
function applySkin() {
  const st = skin.stages[s.curStage]; const r = document.documentElement.style;
  r.setProperty('--accent', st.accent); r.setProperty('--glow', st.glow); r.setProperty('--text', st.text);
  document.querySelector('meta[name=theme-color]').content = st.bg?.[1] || st.water?.[1] || '#0b0716';
  setSkinAudio(skin, st.root, s.curStage); G.setTuning(s, skin.tuning);
  $('heatLbl').textContent = skin.text.heat || 'HEAT';
  $('cur').textContent = skin.text.currency; $('rateLbl').textContent = skin.text.perSec; $('tapHint').textContent = skin.text.tapHint;
  $('tName').textContent = skin.text.title.toUpperCase(); $('tSub').textContent = skin.text.subtitle.toUpperCase();
  setTapSound(cosLook()?.tapSound);
  buildShop(); buildTower();
}
// ---------- Aurie looks + accessories (classic aura skin only; see docs/SKINS.md) ----------
const GOLD_CHANCE = 1 / 250, GOLD_MULT = 24;   // golden tap pays 24x extra = 25x the tap in total
const cosOn = () => skin.id === 'aura';
const cosLook = () => cosOn() ? lookOf(s) : null;
const cosOk = k => cosOn() && s.cos[k] && REG[k][s.cos[k]] && unlocked(k, s.cos[k], s) ? s.cos[k] : null;
function cosFrame() { if (!cosOn()) return {}; const L = cosLook(); return { look: L ? s.cos.look : null, hat: cosOk('hat'), face: cosOk('face') }; }
function cosTap(x, y, r, st) {
  // returns true when the look handled the burst + number itself
  const tg = fx.target(); let gold = false;
  if (cosOn() && screen === 'play' && Math.random() < GOLD_CHANCE) {
    gold = true; const bonus = Math.max(1, Math.round(r.value * GOLD_MULT)); const ev = G.grant(s, bonus); const first = !s.cos.golden; s.cos.golden++;
    fx.golden(); const o = GOLDEN.onTap({ x: tg.x, y: tg.y, r: tg.r }); fx.push(o.parts, GOLDEN.particle); fx.ring(o.ring, 1.6); fx.flash(o.flash, 1); fx.shake(o.shake);
    const F = GOLDEN.float; fx.float(tg.x, tg.y - tg.r * 1.6, `${F.prefix}+${G.fmt(bonus + r.value)}`, F.color, F.size, { life: F.life, vy: F.vy, stroke: F.stroke });
    sfx('golden'); buzz('heavy'); track('golden_tap', { first }); if (first) banner(`${s.cos.name || 'Aurie'} went GOLDEN! New look unlocked`); handle(ev); save();
  }
  const tr = cosOk('trail'); if (tr) { const T = TRAILS[tr]; fx.push([0, 1, 2].map(() => T.spawn(x, y, Math.random)), T.particle); }
  const L = cosLook(); if (!L || !L.onTap) return gold;
  fx.lookTap(); const o = L.onTap({ x: tg.x, y: tg.y, r: tg.r, combo: r.combo, crit: r.crit, rand: Math.random });
  fx.push(o.parts, L.particle); if (o.ring) fx.ring(o.ring, 0.6); if (o.flash) fx.flash(o.flash, 0.5); if (o.shake) fx.shake(o.shake);
  if (!gold && !r.crit && !r.perfect) { const F = L.float; fx.float(x, y - 20, `${F.prefix ?? '+'}${G.fmt(r.value)}${F.suffix || ''}`, F.color, F.size + Math.min(10, r.mult * 2), { life: F.life, vy: F.vy, jitter: F.jitter }); }
  return true;
}
function applySettings() {
  setSound(s.settings.sound); setVibe(s.settings.vibe); setVolumes(s.settings.sfx, s.settings.music ?? 0.5);
  fx.setReduced(s.settings.reduceMotion);
  document.body.classList.toggle('reduce-motion', !!s.settings.reduceMotion);
  document.body.classList.toggle('big-text', !!s.settings.bigText);
}
applySettings();
const save = () => { try { localStorage.setItem(G.SAVE_KEY, G.serialize(s, Date.now())); } catch {} };

// ---------- analytics: first open + D1/Dn retention ----------
initAnalytics(s.settings.analytics === true);
SOC.setSocialOptIn(s.settings.social === true);
SOC.setGhostUploadOptIn(s.settings.ghostUpload === true && s.settings.ghosts !== false);
function statsAllowed() {
  if (s.settings.statsOptIn !== true) return false;
  const native = !!window.Capacitor?.isNativePlatform?.();
  if (!native) return true;
  return analyticsStatus.consent === 'granted';
}
function syncTelemetry() {
  try { window.TM?.setAllowed?.(statsAllowed()); } catch {}
}
function syncPrivacy() {
  SOC.setSocialOptIn(s.settings.social === true);
  SOC.setGhostUploadOptIn(s.settings.ghostUpload === true && s.settings.ghosts !== false);
  setAnalyticsOptIn(s.settings.analytics === true);
  syncTelemetry();
}
onAnalyticsConsent(() => syncTelemetry());
syncTelemetry();
function chooseSetting(key, on) {
  s.settings[`${key}Chosen`] = true;
  s.settings[key] = on === true;
  syncPrivacy();
  save();
}
if (firstOpen) track('first_launch', { skin: skin.id });
const day = G.dayIndex(s, now);
if (day > 0 && day !== s.lastDayLogged) { track('return_day', { day }); if (day === 1) track('d1_return'); s.lastDayLogged = day; }
track('session_begin', { day, stage: s.stage, floor: s.floor, level: s.level });

// ---------- screens: title / play / pause ----------
// Portals: first-time players skip the title entirely (Poki "easy access", CrazyGames 1-click rule).
let screen = 'title', paused = false;
function showTitle() {
  exitEscape();
  screen = 'title'; refreshEscBest(); document.body.classList.add('on-title'); $('title').hidden = false; gameplayStop();
}
function startPlay(via) {
  if (screen === 'play') return;
  exitEscape();
  screen = 'play'; document.body.classList.remove('on-title'); $('title').hidden = true;
  track('title_play', { via }); unlockAudio(); gameplayStart();
  ptMaybeStart();
}
// ---------- playtest logging: VEX scope-risk gate (core loop proven only by the log) ----------
// A logged session is one full climb: it starts on floor 1 and finishes when the
// player Ascends from the top of the tower (floor 9). Until coreLoopProof() passes
// (3 finished sessions, every one a full 9-floor clear) the second act stays frozen:
// no new modes, floors or skins, and streak decay / overheat warning / floor twists
// change only from this log — never from balance tests alone.
let ptSession = null, ptFloorT0 = Date.now();
function ptRestore() {
  const open = PT.unfinishedSession(PT.loadSessions());
  if (!open) return;
  ptSession = open;
  ptFloorT0 = Date.now();
}
function ptPersist() {
  if (!ptSession) return;
  ptSession.floorStartedAt = ptFloorT0;
  PT.saveSession(ptSession);
}
function ptMaybeStart() {
  if (ptSession || s.floor !== 0) return;
  const arm = PT.armedInfo();
  if (!arm) return;
  ptSession = PT.newSession(arm.device || '');
  ptFloorT0 = Date.now();
  ptPersist();
}
ptRestore();
function ptRecordFloor(clearedFloor1Based) {
  if (!ptSession) return;
  PT.recordFloor(ptSession, clearedFloor1Based, (Date.now() - ptFloorT0) / 1000);
  ptFloorT0 = Date.now();
  ptPersist();
}
function ptFinishOnAscend(wasTop) {
  if (!ptSession) return;
  if (wasTop) {
    PT.recordFloor(ptSession, G.FLOORS, (Date.now() - ptFloorT0) / 1000);
    PT.finishSession(ptSession); PT.saveSession(ptSession);
  }
  ptSession = null; // an Ascend below the top abandons the in-progress climb
}
function pause(why) {
  if (paused || (screen !== 'play' && screen !== 'escape') || !$('modal').hidden) return;
  paused = true; $('pause').hidden = false; gameplayStop(); suspendAudio(true); save(); track('pause', { why });
}
function resume() {
  if (!paused) return; paused = false; $('pause').hidden = true; suspendAudio(false); unlockAudio(); gameplayStart();
}
$('tPlay').addEventListener('click', () => { startPlay('button'); fx.hop(); });
$('btnPause').addEventListener('click', () => pause('button'));
$('escPause').addEventListener('click', () => pause('button'));
$('tEscape').addEventListener('click', () => startEscape('title'));
$('tDailyRun').addEventListener('click', () => startEscape('title', { daily: true }));
$('pEscape').addEventListener('click', () => { $('pause').hidden = true; paused = false; suspendAudio(false); startEscape('pause'); });
$('pResume').addEventListener('click', resume);
$('pHome').addEventListener('click', () => { paused = false; $('pause').hidden = true; suspendAudio(false); showTitle(); });
$('pSettings').addEventListener('click', () => { $('pause').hidden = true; paused = false; openSettings(); });
$('pSkins').addEventListener('click', () => { $('pause').hidden = true; paused = false; openSkins(); });
$('pDaily').addEventListener('click', () => { $('pause').hidden = true; paused = false; openDaily(); });
$('tSettings').addEventListener('click', () => openSettings());
$('tPlaytest').addEventListener('click', () => openPlaytest());
$('tSkins').addEventListener('click', () => openSkins());
$('tDaily').addEventListener('click', () => openDaily());
$('tRanks').addEventListener('click', () => openRanks());
$('pRanks').addEventListener('click', () => { $('pause').hidden = true; paused = false; openRanks(); });
// auto-pause on blur / tab switch (resume is always the player's tap)
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause('hidden'); save(); } else { offline(); } });
window.addEventListener('blur', () => pause('blur'));
window.addEventListener('pagehide', () => { ptPersist(); save(); });

// ---------- input ----------
const canvas = $('stage');
canvas.addEventListener('pointerdown', e => { e.preventDefault(); unlockAudio(); if (screen !== 'escape') doTap(e.clientX, e.clientY); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (paused) resume(); else pause('key'); return; }
  if (screen === 'escape') { const d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code]; if (d) { e.preventDefault(); escMove(d); } return; }
  if ((e.code === 'Space' || e.code === 'Enter') && $('modal').hidden && !paused && (document.activeElement === document.body || screen === 'title')) {
    e.preventDefault(); unlockAudio(); const t = fx.target(); doTap(t.x + (Math.random() - .5) * t.r, t.y - t.r * .5);
  }
});

let hinted = s.taps > 30, wisp = null, nextWispAt = 0;
const pulsePhase = t => (t % G.PULSE_PERIOD) / G.PULSE_PERIOD;       // 0..1, beat at 0/1
const onBeat = (t, win = G.PULSE_WINDOW) => { const ph = (t % G.PULSE_PERIOD); return Math.min(ph, G.PULSE_PERIOD - ph) < win; };
function doTap(x, y) {
  if (!$('modal').hidden || paused) return;
  if (screen === 'title') { startPlay('tap'); fx.hop(); }   // the first tap is the first jump
  now = Date.now();
  if (wisp && Math.hypot(x - wisp.x, y - wisp.y) < 44) return catchWisp();
  const r = G.tap(s, now, Math.random, { perfect: G.hasTwist(s, 'pulse') && onBeat(performance.now() / 1000, G.hasTwist(s, 'glow') ? G.PULSE_WINDOW * G.GLOW_PULSE_WINDOW_MULT : G.PULSE_WINDOW) }); gameplayStart();
  const st = skin.stages[s.curStage];
  if (r.locked) { fx.float(x, y, '🔥', '#ff6a5a', 24); return; }
  if (!hinted && s.taps > 12) { hinted = true; $('tapHint').classList.add('gone'); }
  const onTarget = fx.hitTest(x, y);
  fx.kick(onTarget ? 0.9 : 0.4, 0.6);
  const lookDone = cosTap(x, y, r, st);   // Aurie look / trail / golden tap hooks
  if (!lookDone || r.crit || r.perfect) {
    fx.float(x + (Math.random() - .5) * 24, y - 20, `+${G.fmt(r.value)}`, r.crit || r.perfect ? '#fff' : st.text, r.crit ? 40 : r.perfect ? 34 : 26 + Math.min(10, r.mult * 2));
    fx.burst(x, y, st.colors, r.crit ? 26 : 5 + Math.min(8, r.combo / 6), r.crit ? 420 : 200, r.crit ? 6 : 3.5);
  }
  if (r.combo % 10 === 0) fx.ring(st.accent, 0.6 + r.mult * 0.15);
  sfx('tap', r.combo); buzz('tap');
  if (r.perfect) { fx.float(fx.target().x, fx.target().y - fx.target().r * 1.9, 'PERFECT x3', '#fff', 26, { life: 1 }); fx.ring('#fff', 1.2); }
  if (r.crit) { fx.float(fx.target().x, fx.target().y - fx.target().r * 1.5, skin.text.burst, '#fff', 30, { life: 1.3, vy: -60 }); fx.ring('#fff', 1.6); fx.shake(0.5); fx.flash(st.glow, .8); sfx('burst'); buzz('heavy'); }
  bumpTotal();
  handle(r.events);
  if (r.firstTap) toast('First tap of the day: x2 Aura!');
  if (ptSession && !r.locked) PT.recordTap(ptSession);
}
// floor-3 twist: golden wisps drift across; catching one pays a few seconds of income
function catchWisp() {
  const v = Math.max(10, Math.round((G.hasTwist(s, 'glow') ? G.GLOW_WISP_MULT : 1) * GAME.wispValueSec * (3 * G.basePerTap(s, now) + G.autoPerSec(s, now))));
  const e = G.grant(s, v); fx.float(wisp.x, wisp.y - 20, `WISP +${G.fmt(v)}`, '#ffd23f', 28, { life: 1.2 }); fx.burst(wisp.x, wisp.y, ['#ffd23f', '#fff'], 18, 260, 4);
  sfx('bank'); buzz('success'); track('wisp_catch', { floor: s.floor }); wisp = null; bumpTotal(); handle(e);
}
function tickWisp(dt, t) {
  if (!G.hasTwist(s, 'wisps') || screen !== 'play') { wisp = null; return; }
  if (!wisp && t > nextWispAt) {
    if (nextWispAt) { const { w, h } = fx.size(); const left = Math.random() < .5; wisp = { x: left ? -30 : w + 30, y: h * (0.25 + Math.random() * 0.3), vx: (left ? 1 : -1) * (70 + Math.random() * 40), t0: t }; }
    nextWispAt = t + GAME.wispEverySec[0] + Math.random() * (GAME.wispEverySec[1] - GAME.wispEverySec[0]);
  }
  if (wisp) { wisp.x += wisp.vx * dt; wisp.y += Math.sin((t - wisp.t0) * 3) * 0.6; const { w } = fx.size(); if (wisp.x < -60 || wisp.x > w + 60) wisp = null; }
}

// ---------- events ----------
function handle(events) {
  for (const e of events) {
    const st = skin.stages[s.curStage];
    if (e.type === 'bank') {
      const t = fx.target(); fx.float(t.x, t.y - t.r * 1.4, `${skin.text.streak} +${G.fmt(e.value)}`, st.accent, 28, { life: 1.2, vy: -70 }); fx.burst(t.x, t.y, st.colors, 18, 300, 4); fx.ring(st.accent, 1.2); sfx('bank'); buzz('success'); bumpTotal();
    } else if (e.type === 'overheat') {
      fx.shake(1); fx.flash('#ff2a1a', 1); sfx('overheat'); buzz('error'); track('overheat', { lost: e.lost, stage: s.stage });
      if (ptSession) PT.recordOverheat(ptSession);
      if (e.lost > 0) showOverheat(e.lost); else toast('Overheated! Cool down…');
    } else if (e.type === 'streak_saved') {
      toast('Streak saved! Your once-a-day save kept the streak — heat cooled, pot kept.');
      sfx('bank'); buzz('success'); track('streak_saved', { floor: s.floor });
    } else if (e.type === 'goal_done') {
      banner('DAILY GOAL DONE!'); toast('Daily Aura goal complete — claim the reward in Daily!');
      sfx('unlock'); track('daily_goal_done', { target: e.target }); save();
    } else if (e.type === 'chain') {
      const t = fx.target(); fx.float(t.x, t.y - t.r * 2.4, `${skin.text.chain ? skin.text.chain(e.n) : 'CHAIN!'} +${G.fmt(e.value)}`, st.accent, 24, { life: 1, vy: -50 }); sfx('chain');
    } else if (e.type === 'level_up') {
      sfx('levelUp'); fx.ring('#fff', 1); track('level_up', { level: e.level });
    } else if (e.type === 'floor_up') {
      fx.hop(); fx.ring('#fff', 1.3); sfx('levelUp'); buzz('success'); buildTower();
      ptRecordFloor(e.floor); // e.floor is the new floor index, so it is also the cleared floor (1-based)
      if (themeChange(events)) {} else banner(`FLOOR ${e.floor + 1}`);
      track('floor_up', { floor: e.floor, via: e.via, seconds_played: Math.round((Date.now() - s.installedAt) / 1000) }); save(); syncScores(true);
    } else if (e.type === 'stage_unlock') {
      applySkin(); const nm = skin.stages[e.stage].name; banner(skin.text.stageUnlock(nm)); sfx('unlock'); buzz('success');
      const t = fx.target(); fx.burst(t.x, t.y, skin.stages[e.stage].colors, 60, 520, 6); fx.flash('#fff', 1); fx.shake(.6);
      track('stage_unlock', { stage: e.stage, stage_name: nm, via: e.via, seconds_played: Math.round((Date.now() - s.installedAt) / 1000) }); save();
    } else if (e.type === 'twist') {
      setTimeout(() => toast(e.twist === 'wisps' ? 'NEW: catch the golden wisps!' : e.twist === 'pulse' ? 'NEW: tap as the ring lands for PERFECT x3' : 'NEW: Ascension glow — wisps pay double, PERFECT window doubled!'), 2300);
      if (e.twist === 'wisps') nextWispAt = performance.now() / 1000 + 4;
    }
  }
}
const themeChange = evs => evs.some(x => x.type === 'stage_unlock');

// ---------- tower (walls show their aura requirement) ----------
function buildTower() {
  const el = $('tower'); if (!el) return;
  el.innerHTML = G.FLOOR_REQ.map((req, i) => `<div class="fl ${i < s.floor ? 'done' : i === s.floor ? 'cur' : ''} ${i === s.floor + 1 ? 'next' : ''} ${i % 3 === 0 ? 'theme' : ''}" title="${i === s.floor + 1 ? `Next wall ${G.fmt(req)}` : `Floor ${i + 1}`}"><span>${i + 1}</span></div>`).reverse().join('');
}

// ---------- shop (hidden until the first upgrade is affordable: no shop popup on first launch) ----------
function buildShop() {
  const ups = G.UP_IDS.map(id => `<button class="up" data-id="${id}"><span class="l"></span><div class="n">${skin.text.upgrades[id][0]}</div><div class="d">${skin.text.upgrades[id][1]}</div><div class="c"></div></button>`).join('');
  $('shop').innerHTML = `<button class="up free" id="btnFree" hidden><span class="tv">AD</span><div class="n">Free upgrade</div><div class="d" id="freeD">Next cheapest upgrade, on us</div><div class="c">▶ Watch</div></button>${ups}<button class="up ascend" id="btnAscend" hidden><div class="n">Ascend ✨</div><div class="d" id="ascD"></div><div class="c" id="ascC"></div></button>`;
  $('shop').querySelectorAll('.up[data-id]').forEach(b => b.addEventListener('click', () => {
    unlockAudio(); const id = b.dataset.id;
    if (G.buy(s, id)) { sfx('buy'); buzz('tap'); squash(b); const r = b.getBoundingClientRect(); fx.burst(r.left + r.width / 2, r.top, skin.stages[s.curStage].colors, 12, 220, 3); fx.ring('#fff', .5); track('upgrade_buy', { id, level: s.up[id] }); save(); }
    else toast(s.up[id] >= G.UPGRADES[id].max ? 'Maxed out' : `Need more ${skin.text.currency}`);
    refreshShop();
  }));
  $('btnFree').addEventListener('click', () => { unlockAudio(); reward('free', () => { const id = G.freeUpgrade(s); if (id) { banner(`FREE ${skin.text.upgrades[id][0].toUpperCase()}!`); sfx('unlock'); track('upgrade_buy', { id, level: s.up[id], free: true }); } refreshShop(); }); });
  $('btnAscend').addEventListener('click', openAscend);
  refreshShop();
}
const squash = el => { el.classList.remove('squash'); void el.offsetWidth; el.classList.add('squash'); };
function refreshShop() {
  if (!s.flags.shop && (s.aura >= G.upgradeCost('tap', 0) || G.UP_IDS.some(id => s.up[id] > 0))) { s.flags.shop = true; document.body.classList.add('shop-new'); setTimeout(() => document.body.classList.remove('shop-new'), 2500); }
  document.body.classList.toggle('no-shop', !s.flags.shop);
  $('shop').querySelectorAll('.up[data-id]').forEach(b => {
    const id = b.dataset.id, lvl = s.up[id], max = lvl >= G.UPGRADES[id].max, cost = G.upgradeCost(id, lvl), ok = !max && s.aura >= cost;
    b.querySelector('.l').textContent = `Lv ${lvl}`; b.querySelector('.c').textContent = max ? 'MAX' : `${ok ? '▲ ' : ''}✦ ${G.fmt(cost)}`;
    b.classList.toggle('ok', ok); b.classList.toggle('no', !max && !ok); b.classList.toggle('max', max);
  });
  const fg = rewardGate(s, 'free', now); $('btnFree').hidden = !fg.ok || !s.flags.shop;
  const ph = G.pendingHalos(s), showAsc = ph >= 1 || s.halos > 0 || s.floor >= G.FLOORS - 1;
  $('btnAscend').hidden = !showAsc;
  if (showAsc) { $('ascD').textContent = ph >= 1 ? `Reset for +${ph} Halo${ph > 1 ? 's' : ''} (+${ph * 10}% all aura forever)` : `First Halo at ${G.fmt(G.HALO_UNIT * Math.pow(G.halosFor(s.ever) + 1, 2))} lifetime`; $('ascC').textContent = ph >= 1 ? `+${ph} 😇` : `${G.fmt(s.ever)}`; $('btnAscend').classList.toggle('ok', ph >= 1); }
}
function openAscend() {
  const ph = G.pendingHalos(s);
  if (ph < 1) { toast('Not enough lifetime aura for a Halo yet'); return; }
  modal(`<h2>Ascend?</h2><p>Reset your ${skin.text.currency}, upgrades and the tower to earn <b>+${ph} Halo${ph > 1 ? 's' : ''}</b>.<br>Each Halo is <b>+10% all ${skin.text.currency}</b>, forever. Skins and settings stay.</p><div class="row"><button class="btn primary" id="mAsc">Ascend (+${ph} 😇)</button><button class="btn" id="mClose">Not yet</button></div>`);
  $('mAsc').onclick = () => { const wasTop = s.floor >= G.FLOORS - 1; const n = G.ascend(s); if (wasTop) ptFinishOnAscend(true); closeModal(); applySkin(); banner(`ASCENDED! +${n} HALO`); fx.flash('#fff', 1); fx.hop(); sfx('unlock'); track('ascend', { halos: s.halos, gained: n }); save(); };
  $('mClose').onclick = closeModal;
}

// ---------- rewarded placements (always the player's choice) ----------
async function reward(placement, apply) {
  const g = rewardGate(s, placement); if (!g.ok) { toast(g.why); return false; }
  const ok = await showRewarded(s, placement);
  if (ok) { apply(); save(); } else toast('No ad available right now, try again soon');
  return ok;
}
$('btnBoost').addEventListener('click', () => { unlockAudio(); reward('boost', () => { G.addBoost(s, Date.now(), GAME.boostMs, GAME.boostCapMs); banner('2x AURA · 2 MIN!'); sfx('unlock'); fx.flash('#7dffb0', .7); }); });
$('btnSkip').addEventListener('click', () => { unlockAudio(); if (!G.canSkip(s, GAME.skipMinProgress)) return; reward('skip', () => handle(G.skipFloor(s))); });

function showOverheat(lost) {
  const until = Date.now() + GAME.reviveWindowMs;
  modal(`<h2>${skin.text.overheat}</h2><p>${skin.text.overheatMsg(G.fmt(lost), skin.text.currency)}</p>
    <div class="countdown" id="cd"></div><div class="row"><button class="btn primary" id="mRevive"><span class="tv">AD</span>${skin.text.reward.revive}</button><button class="btn" id="mClose">Cool down</button></div>`);
  const tick = setInterval(() => { const k = (until - Date.now()) / GAME.reviveWindowMs; const cd = $('cd'); if (!cd) return clearInterval(tick); cd.style.transform = `scaleX(${Math.max(0, k)})`; if (k <= 0) { clearInterval(tick); closeModal(); } }, 50);
  $('mRevive').onclick = async () => { clearInterval(tick); $('mRevive').disabled = true; await reward('revive', () => { const r = G.revive(s, Date.now()); fx.float(fx.target().x, fx.target().y - 120, `+${G.fmt(r.refund)} SAVED!`, '#7dffb0', 30, { life: 1.4 }); sfx('bank'); handle(r.events); }); closeModal(); };
  $('mClose').onclick = () => { clearInterval(tick); closeModal(); };
}

// remove-ads owners see no "AD" badges (same cooldowns and caps; no extra power for money)
function refreshAdButtons() { document.body.classList.toggle('no-ads', !!s.noAds); }
refreshAdButtons();

// ---------- banner / toast ----------
function banner(text) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
let toastT = 0;
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800); }

// ---------- modals ----------
let lastFocus = null;
function modal(html) { lastFocus = document.activeElement; $('modalCard').innerHTML = html; $('modal').hidden = false; gameplayStop(); setTimeout(() => $('modalCard').querySelector('button')?.focus({ preventScroll: true }), 30); }
function closeModal() { $('modal').hidden = true; $('modalCard').innerHTML = ''; if ((screen === 'play' || (screen === 'escape' && run?.alive)) && !paused) gameplayStart(); lastFocus?.focus?.({ preventScroll: true }); }
$('modal').addEventListener('click', e => { if (e.target === $('modal') && !$('mRevive') && !$('escOver')) closeModal(); });

$('stageChip').addEventListener('click', () => {
  const rows = skin.stages.map((st, i) => {
    const locked = i > s.stage, f = i * G.FLOORS_PER_THEME;
    return `<button class="stg ${i === s.curStage ? 'cur' : ''}" data-i="${i}" ${locked ? 'disabled' : ''} style="background:linear-gradient(120deg,${st.bg?.[0] || st.sky?.[0]},${st.glow}55);color:${st.text}">${locked ? '🔒 ' : ''}${st.name}<small>Floors ${f + 1}-${f + 3}${locked ? ` · reach ${G.fmt(G.FLOOR_REQ[f])} lifetime ${skin.text.currency}` : ' · tap to view'}</small></button>`;
  }).join('');
  modal(`<h2>The Tower</h2><p style="margin:0 0 10px">Floor ${s.floor + 1} of ${G.FLOORS}${s.halos ? ` · ${s.halos} Halo${s.halos > 1 ? 's' : ''}` : ''}</p><div class="stages">${rows}</div><button class="btn" id="mClose">Close</button>`);
  $('modalCard').querySelectorAll('.stg:not([disabled])').forEach(b => b.onclick = () => { s.curStage = +b.dataset.i; applySkin(); save(); closeModal(); });
  $('mClose').onclick = closeModal;
});

function openSkins() {
  const rows = skinList().map(k => { const st = k.stages[0]; return `<button class="stg ${k.id === skin.id ? 'cur' : ''}" data-id="${k.id}" style="background:linear-gradient(120deg,${st.bg?.[0] || st.sky?.[0]},${st.glow}66);color:${st.text}">${k.name}<small>${k.blurb} · ${k.stages.map(x => x.name).join(' → ')}</small></button>`; }).join('');
  modal(`<h2>Skins</h2><p style="margin-top:0">Your progress carries over. Each skin plays a little differently.</p><div class="stages">${rows}</div>${skin.id === 'aura' ? '<button class="btn primary" id="mLooks">✨ Aurie looks &amp; hats</button>' : ''}<button class="btn" id="mClose">Close</button>`);
  $('mLooks')?.addEventListener('click', () => openLooks());
  $('modalCard').querySelectorAll('.stg').forEach(b => b.onclick = () => { if (b.dataset.id !== skin.id) { skin = getSkin(b.dataset.id); s.skin = skin.id; applySkin(); track('skin_select', { skin: skin.id }); banner(skin.name); sfx('unlock'); save(); } closeModal(); });
  $('mClose').onclick = closeModal;
}

// Aurie gallery: name, looks, hats, faces, trails. Everything unlocks by playing (no purchases, no timers).
let looksTab = 'look';
function openLooks() {
  const kinds = { look: 'Looks', hat: 'Hats', face: 'Faces', trail: 'Trails' };
  const ids = Object.keys(REG[looksTab]);
  const cards = ids.map(id => { const ok = unlocked(looksTab, id, s), cur = looksTab === 'look' ? (s.cos.look || 'aurie') === id : s.cos[looksTab] === id;
    return `<button class="lk ${cur ? 'cur' : ''}" data-id="${id}" ${ok ? '' : 'disabled'} aria-pressed="${cur}"><canvas width="96" height="80"></canvas><b>${ok ? '' : '🔒 '}${REG[looksTab][id].name}</b>${ok ? '' : `<small>${hint(looksTab, id)}</small>`}</button>`; }).join('');
  modal(`<h2>Aurie</h2><label class="lkname">✏️ <input id="lkName" maxlength="14" placeholder="Name your Aurie" value="${(s.cos.name || '').replace(/[<>&"]/g, '')}"></label>
    <div class="lktabs">${Object.entries(kinds).map(([k, n]) => `<button class="${k === looksTab ? 'on' : ''}" data-k="${k}">${n}</button>`).join('')}</div>
    <div class="lkgrid">${cards}</div><button class="btn" id="mClose">Done</button>`);
  const card = $('modalCard');
  card.querySelectorAll('.lk').forEach((b, i) => { const id = ids[i], ok = unlocked(looksTab, id, s); const c = b.querySelector('canvas').getContext('2d');
    const o = { look: s.cos.look && unlocked('look', s.cos.look, s) ? s.cos.look : 'aurie', hat: cosOk('hat'), face: cosOk('face'), silhouette: !ok };
    if (looksTab === 'look') o.look = id; else if (looksTab !== 'trail') o[looksTab] = id;
    skin.drawCard(c, 48, 44, 22, 0.7, o);
    if (looksTab === 'trail' && ok) { const T = TRAILS[id]; for (let n = 0; n < 4; n++) { const p = T.spawn(48 + (n - 1.5) * 14, 22, Math.random); c.save(); c.fillStyle = p.color; c.translate(p.x, p.y - n * 3); c.rotate(p.rot); T.particle(c, { ...p, size: p.size * 0.7 }); c.restore(); } }
    b.onclick = () => { if (!ok) return; if (looksTab === 'look') s.cos.look = id === 'aurie' ? null : id; else s.cos[looksTab] = s.cos[looksTab] === id ? null : id;
      setTapSound(cosLook()?.tapSound); track('look_select', { kind: looksTab, id }); sfx('buy'); save(); openLooks(); }; });
  card.querySelectorAll('.lktabs button').forEach(b => b.onclick = () => { looksTab = b.dataset.k; openLooks(); });
  $('lkName').addEventListener('change', e => { s.cos.name = e.target.value.replace(/[<>&"]/g, '').trim().slice(0, 14); save(); });
  $('mClose').onclick = closeModal;
}

function openDaily() {
  // Daily goal (return hook) + daily gift share one screen: the goal is always
  // visible, the gift only while unclaimed. Exact trigger rules are in the README.
  const g = G.goalProgress(s, Date.now());
  const giftReady = G.canClaimDaily(s, Date.now());
  const v = G.dailyValue(s, Date.now());
  const goalHtml = g.claimed
    ? `<p>🎯 Daily goal done — <b>${G.fmt(g.earned)} / ${G.fmt(g.target)}</b> ${skin.text.currency} · reward claimed ✅</p>`
    : g.done
      ? `<p>🎯 Daily goal complete! <b>${G.fmt(g.earned)} / ${G.fmt(g.target)}</b> ${skin.text.currency} — claim <b>+${G.fmt(g.target)}</b> below.</p>`
      : `<p>🎯 Daily goal: earn <b>${G.fmt(g.target)}</b> ${skin.text.currency} today — <b>${G.fmt(g.earned)} / ${G.fmt(g.target)}</b><br><small>First tap after midnight UTC pays x2${g.firstTapUsed ? ' (used)' : ''} · one overheat streak-save per day${g.saveUsed ? ' (used)' : ''}</small></p>`;
  const giftHtml = giftReady
    ? `<p>🎁 Daily gift: a minute of your ${skin.text.currency} — <b>+${G.fmt(v)}</b></p><div class="row"><button class="btn primary" id="mDDouble"><span class="tv">AD</span>Double it (+${G.fmt(v * 2)})</button><button class="btn" id="mDClaim">Claim gift</button></div>`
    : `<p>🎁 Daily gift already claimed today. Come back tomorrow!</p>`;
  const claimHtml = (g.done && !g.claimed) ? `<div class="row"><button class="btn primary" id="mDGoal">Claim goal +${G.fmt(g.target)}</button></div>` : '';
  modal(`<h2>Daily 🎯🎁</h2>${goalHtml}${claimHtml}${giftHtml}<div class="row"><button class="btn" id="mClose">Close</button></div>`);
  $('mClose').onclick = closeModal;
  if (g.done && !g.claimed) $('mDGoal').onclick = () => { const r = G.claimGoal(s, Date.now()); if (r) { handle(r.events); bumpTotal(); sfx('bank'); fx.burst(innerWidth / 2, innerHeight * .3, skin.stages[s.curStage].colors, 30, 300, 4); track('daily_goal_claim', { value: r.value }); save(); } closeModal(); };
  if (giftReady) {
    const done = m => { const r = G.claimDaily(s, Date.now(), m); if (r) { handle(r.events); bumpTotal(); sfx('bank'); fx.burst(innerWidth / 2, innerHeight * .3, skin.stages[s.curStage].colors, 30, 300, 4); track('daily_claim', { value: r.value, doubled: m > 1 }); save(); } closeModal(); };
    $('mDClaim').onclick = () => done(1);
    $('mDDouble').onclick = async () => { $('mDDouble').disabled = true; const gg = rewardGate(s, 'daily'); const ok = gg.ok && await showRewarded(s, 'daily'); done(ok ? 2 : 1); };
  }
}

async function exportPlaytest() {
  const text = PT.exportLog();
  const cap = window.Capacitor;
  const native = !!cap?.isNativePlatform?.();
  if (native && cap.Plugins?.Share) {
    try {
      const FS = cap.Plugins.Filesystem;
      if (FS?.writeFile) {
        await FS.writeFile({ path: 'aura-playtest-log.json', data: text, directory: 'CACHE', encoding: 'utf8' });
        const got = await FS.getUri({ path: 'aura-playtest-log.json', directory: 'CACHE' });
        await cap.Plugins.Share.share({ title: '+1 Aura playtest log', text: '3-session playtest log for +1 Aura.', url: got.uri, dialogTitle: 'Send the playtest log' });
      } else {
        await cap.Plugins.Share.share({ title: '+1 Aura playtest log', text, dialogTitle: 'Send the playtest log' });
      }
      toast('Share sheet open. Send aura-playtest-log.json back.');
      return;
    } catch (e) { console.warn('playtest share', e); }
  }
  try { await navigator.clipboard.writeText(text); toast('Playtest log copied. Also downloading aura-playtest-log.json.'); }
  catch { toast('Downloading aura-playtest-log.json'); }
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'aura-playtest-log.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function openPlaytest() {
  const sessions = PT.loadSessions();
  const proof = PT.coreLoopProof(sessions);
  const arm = PT.armedInfo();
  const device = (ptSession && ptSession.device) || arm?.device || '';
  const live = ptSession ? `<p>Logging this climb: floor ${s.floor + 1} of ${G.FLOORS}, ${ptSession.floors.length} floor(s) saved, ${ptSession.overheats} overheat(s), ${ptSession.taps} taps.</p>` : (arm ? '<p>Armed. The next Floor 1 climb starts the log. Play, then Ascend from floor 9.</p>' : '<p>Not logging yet. Start a session, then play from Floor 1 through Ascend on Floor 9.</p>');
  modal(`<h2>Playtest log</h2>
    <p style="text-align:left">${PT.proofStatusLine(sessions)}</p>
    ${live}
    <p style="text-align:left"><small>Three separate sessions on your phone. Each one must clear all 9 floors and end with Ascend. Export the JSON and send it back. This screen does not invent a log.</small></p>
    <label class="lkname">Device <input id="ptDevice" maxlength="80" placeholder="Galaxy S25 Ultra" value="${String(device).replace(/[<>&"]/g, '')}" aria-label="Playtest device"></label>
    <div class="row">
      ${ptSession ? '' : '<button class="btn primary" id="mPtStart">Start playtest session</button>'}
      ${ptSession ? '<button class="btn" id="mPtBoring">This climb feels boring</button>' : ''}
      <button class="btn primary" id="mPtExport">Export log</button>
      ${ptSession || arm ? '<button class="btn" id="mPtAbandon">Abandon this climb</button>' : ''}
      <button class="btn" id="mClose">Close</button>
    </div>`);
  $('mPtStart') && ($('mPtStart').onclick = () => {
    const label = $('ptDevice').value.replace(/[<>&"]/g, '').trim().slice(0, 80);
    PT.setArmed(true, label);
    if (screen === 'play' && s.floor === 0) ptMaybeStart();
    if (ptSession) toast('Session started. Climb all 9 floors, then Ascend.');
    else if (s.floor !== 0) toast('Armed. Come back to Floor 1 (Ascend resets the tower), then play the full climb.');
    else toast('Armed. Tap Play and climb from Floor 1 through Ascend.');
    openPlaytest();
  });
  $('mPtBoring') && ($('mPtBoring').onclick = () => {
    if (!ptSession) return;
    const minute = Math.round(((Date.now() - Date.parse(ptSession.startedAt)) / 60000) * 10) / 10;
    PT.recordBoredom(ptSession, s.floor + 1, minute);
    ptPersist();
    toast('Boredom point marked on this climb.');
  });
  $('mPtExport') && ($('mPtExport').onclick = () => exportPlaytest());
  $('mPtAbandon') && ($('mPtAbandon').onclick = () => {
    if (ptSession) PT.dropSession(ptSession.id);
    ptSession = null;
    PT.setArmed(false);
    toast('This climb was discarded. Finished sessions stay in the log.');
    openPlaytest();
  });
  $('mClose').onclick = closeModal;
}
function openSettings() {
  const tg = (id, on) => `<button class="tog ${on ? 'on' : ''}" id="${id}" aria-pressed="${on}" aria-label="${id.slice(1)}"></button>`;
  const sl = (id, v) => `<input type="range" id="${id}" min="0" max="100" step="5" value="${Math.round(v * 100)}" aria-label="${id.slice(1)} volume">`;
  const proof = PT.coreLoopProof(PT.loadSessions());
  modal(`<h2>Settings</h2>
    <div class="set"><span><b>Playtest log</b><br><small style="opacity:.7;font-weight:600">${proof.sessionsCompleted}/${proof.sessionsRequired} finished sessions${ptSession ? ` · logging floor ${s.floor + 1}` : ''}. Three full 9-floor climbs, then export.</small></span> <button class="btn" id="mPtOpen">Open</button></div>
    <div class="set">Sound ${tg('tSound', s.settings.sound)}</div>
    <div class="set">Music ${sl('rMusic', s.settings.music ?? 0.5)}</div>
    <div class="set">Sound effects ${sl('rSfx', s.settings.sfx ?? 0.8)}</div>
    <div class="set">Vibration ${tg('tVibe', s.settings.vibe)}</div>
    <div class="set">Reduce motion &amp; flashes ${tg('tMotion', s.settings.reduceMotion)}</div>
    <div class="set">Large text ${tg('tBig', s.settings.bigText)}</div>
    <div class="set"><span>Online ranks and friends<br><small style="opacity:.7;font-weight:600">Off until you turn this on. Creates an anonymous id and publishes your name, emoji, friend code and scores, including daily scores.</small></span> ${tg('tSocial', s.settings.social === true)}</div>
    <div class="set"><span>Share ghost replays<br><small style="opacity:.7;font-weight:600">Off until you turn this on. Also requires Online ranks. A replay is stored for a player you added who has also added you.</small></span> ${tg('tGhostUp', s.settings.ghostUpload === true)}</div>
    <div class="set"><span>Share anonymous gameplay stats<br><small style="opacity:.7;font-weight:600">Off until you turn this on. Crash reports (Sentry) and play counts (PostHog, labeled plus-one-aura). No session recording, no name or email.${analyticsStatus.consent === 'denied' ? ' Ad consent is off, so this stays off on Android.' : ' On Android, ad consent must allow it too.'}</small></span> ${tg('tStats', s.settings.statsOptIn === true)}</div>
    ${analyticsMode() !== 'off' ? `<div class="set"><span>Share anonymous analytics<br><small style="opacity:.7;font-weight:600">Off until you turn this on. Firebase Analytics only.${analyticsStatus.consent === 'denied' ? ' Ad consent is off, so stats stay off.' : ' On Android, ad consent must allow it too.'} Turning it off stops new stats.</small></span> ${tg('tAnalytics', s.settings.analytics === true)}</div>` : ''}
    ${adsInfo().privacyRequired ? '<div class="set">Privacy options <button class="btn" id="mPriv">Manage</button></div>' : ''}
    ${billingAvailable() ? (s.noAds ? '<div class="set">Ads removed ✓ <span style="font-size:12px;opacity:.7">bonuses skip the video</span></div>' : `<div class="set">Remove ads <button class="btn primary" id="mBuy">${removeAdsPrice()}</button></div><div class="set">Already bought? <button class="btn" id="mRestore">Restore</button></div>`) : ''}
    ${isPortal ? '' : `<div class="set">Privacy policy <a href="${PRIVACY_URL}" target="_blank" rel="noopener">Open</a></div>`}
    ${isPortal ? '' : `<div class="set"><span>Delete online data<br><small style="opacity:.7;font-weight:600">Removes social rows it can find from 1 Oct 2026 through today, plus any score row the server lists for your id. Keeps the anonymous sign-in. Does not delete analytics.</small></span> <button class="btn" id="mDel">Delete</button></div><p class="soc-note" id="mDelWhy" style="white-space:pre-wrap;text-align:left"></p>`}
    <div class="set" style="font-size:12px;opacity:.85;font-weight:600">${PT.proofStatusLine(PT.loadSessions())} Second act stays frozen until that proof passes.</div>
    <div class="set" style="font-size:12px;opacity:.7">Language: English · Total taps ${G.fmt(s.taps)} · Best streak ${s.best.combo} · Halos ${s.halos} · v${VERSION} · analytics ${analyticsMode()}</div>
    <div class="row" style="margin-top:12px"><button class="btn" id="mClose">Close</button></div>`);
  const flip = (id, key, after) => { $(id).onclick = e => { s.settings[key] = !s.settings[key]; e.target.classList.toggle('on', s.settings[key]); e.target.setAttribute('aria-pressed', s.settings[key]); applySettings(); after?.(); save(); }; };
  flip('tSound', 'sound'); flip('tVibe', 'vibe'); flip('tMotion', 'reduceMotion'); flip('tBig', 'bigText');
  $('rMusic').oninput = e => { s.settings.music = e.target.value / 100; applySettings(); save(); };
  $('rSfx').oninput = e => { s.settings.sfx = e.target.value / 100; applySettings(); save(); };
  $('rSfx').onchange = () => { unlockAudio(); sfx('buy'); };
  $('tStats') && ($('tStats').onclick = e => { chooseSetting('statsOptIn', s.settings.statsOptIn !== true); e.target.classList.toggle('on', s.settings.statsOptIn === true); e.target.setAttribute('aria-pressed', s.settings.statsOptIn === true); toast(s.settings.statsOptIn ? 'Gameplay stats on' : 'Gameplay stats off'); });
  $('tAnalytics') && ($('tAnalytics').onclick = e => { chooseSetting('analytics', s.settings.analytics !== true); e.target.classList.toggle('on', s.settings.analytics === true); e.target.setAttribute('aria-pressed', s.settings.analytics === true); });
  $('mPtOpen') && ($('mPtOpen').onclick = () => openPlaytest());
  $('tSocial') && ($('tSocial').onclick = e => { chooseSetting('social', s.settings.social !== true); e.target.classList.toggle('on', s.settings.social === true); e.target.setAttribute('aria-pressed', s.settings.social === true); });
  $('tGhostUp') && ($('tGhostUp').onclick = e => { chooseSetting('ghostUpload', s.settings.ghostUpload !== true); e.target.classList.toggle('on', s.settings.ghostUpload === true); e.target.setAttribute('aria-pressed', s.settings.ghostUpload === true); });
  $('mDel') && ($('mDel').onclick = async () => {
    if ($('mDel').dataset.arm !== '1') { $('mDel').dataset.arm = '1'; $('mDel').textContent = 'Confirm delete'; $('mDelWhy').textContent = 'This removes social rows it can find and keeps the anonymous sign-in. Analytics is separate. If you are offline or the server refuses, those rows stay.'; return; }
    $('mDel').disabled = true;
    const r = await SOC.deleteServerData(isPortal);
    $('mDelWhy').textContent = `${r.message || ''}${r.manualRequest ? `\n\n${r.manualRequest}` : ''}`;
    $('mDel').disabled = false; $('mDel').dataset.arm = ''; $('mDel').textContent = 'Delete';
  });
  $('mPriv') && ($('mPriv').onclick = async () => { await showPrivacyOptions(); toast('Privacy choices updated'); });
  if ($('mBuy')) track('remove_ads_shown');
  $('mBuy') && ($('mBuy').onclick = async () => { $('mBuy').disabled = true; if (await buyRemoveAds(s)) { save(); banner('ADS REMOVED!'); sfx('unlock'); closeModal(); refreshAdButtons(); } else { toast('Purchase not completed'); $('mBuy').disabled = false; } });
  $('mRestore') && ($('mRestore').onclick = async () => { const ok = await restoreRemoveAds(s); save(); toast(ok ? 'Purchase restored' : 'No purchase found'); if (ok) { closeModal(); refreshAdButtons(); } });
  $('mClose').onclick = closeModal;
}
$('btnSettings').addEventListener('click', openSettings);

// ---------- offline progress ----------
function offline() {
  const g = G.offlineGain(s, Date.now(), GAME.offlineCapHours, GAME.offlineEfficiency);
  if (g.secs < 60 || g.value <= 0) return;
  const mins = Math.round(g.secs / 60), t = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
  s.lastSeen = Date.now(); // don't double count if the modal is reopened
  if (paused) { paused = false; $('pause').hidden = true; suspendAudio(false); }
  modal(`<h2>Welcome back!</h2><p>Your aura farm gathered <b>+${G.fmt(g.value)}</b> ${skin.text.currency} in ${t}.</p><div class="row"><button class="btn primary" id="mDouble"><span class="tv">AD</span>${skin.text.reward.offline} (+${G.fmt(g.value * 2)})</button><button class="btn" id="mClose">Collect</button></div>`);
  const collect = n => { handle(G.grant(s, n)); bumpTotal(); fx.burst(innerWidth / 2, innerHeight * .2, skin.stages[s.curStage].colors, 30, 300, 4); sfx('bank'); save(); closeModal(); };
  $('mClose').onclick = () => collect(g.value);
  $('mDouble').onclick = async () => { $('mDouble').disabled = true; const ok = await showRewarded(s, 'offline'); collect(ok ? g.value * 2 : g.value); };
}

// ---------- +1 Speed Escape (60-second BONUS minigame, not a second game; logic in runner.js, art in escape.js) ----------
// Scope freeze (Playtest Retune Update): the runner is a bonus launched from the tap game — every run ends at 60 s
// ('timeup') and the Aura paid back is capped (RUN.bonusAuraCap x one tap). Cosmetic tie-ins only: current skin + stage,
// aura ring tier and halos are drawn on the runner. Aura earned is paid into the main game (scaled by the value of one
// tap). Nothing bought or upgraded changes speed, hitboxes or revives.
const escView = createEscapeView(canvas, fx);
let run = null, escHud = { d: -1, spd: -1, w: -1, tm: -1 };
escView.bindInput(() => (screen === 'escape' && run?.alive && !paused && $('modal').hidden ? run : null), d => escMove(d));
function escMove(d) { if (!run?.alive || paused || !$('modal').hidden) return; if (R.move(run, d)) { run.moves.push([run.t, run.lane]); sfx('buy'); buzz('tap'); if (!$('escHint').classList.contains('gone') && run.t > 1.5) $('escHint').classList.add('gone'); } }
function refreshEscBest() { $('tEscBest').textContent = s.escape.best > 0 ? `BEST ${s.escape.best} m · TOP SPEED ${s.escape.bestSpeed}` : '60 s bonus · speed +1 every second · dodge the walls'; }
// extras (daily challenge best, own ghost, login streak) live in their own key so the main save format is unchanged
const XKEY = 'plusoneaura.extra.v1';
let X = (() => { try { return JSON.parse(localStorage.getItem(XKEY)) || {}; } catch { return {}; } })();
const saveX = () => { try { localStorage.setItem(XKEY, JSON.stringify(X)); } catch {} };
let raceGhost = null;   // { g (decoded), name, avatar, own } chosen in the Ghosts picker; default = your own best
const ownGhost = () => { const g = X.ghost && D.decodeGhost(X.ghost); return g ? { g, name: 'Your best', avatar: '👻', own: true } : null; };
function startEscape(via, opts = {}) {
  if (!$('modal').hidden) closeModal();
  if (screen === 'play') gameplayStop();
  screen = 'escape'; document.body.classList.remove('on-title'); document.body.classList.add('on-escape');
  $('title').hidden = true; $('esc').hidden = false; $('escHint').classList.remove('gone');
  const day = D.dayId();
  run = opts.daily ? R.newRun(D.daySeed(day)) : R.newRun(); run.moves = []; run.daily = opts.daily ? day : null;
  run.ghost = s.settings.ghosts === false ? null : (raceGhost || ownGhost());
  $('esc').classList.toggle('daily', !!opts.daily); $('escDaily').hidden = !opts.daily;
  escHud = { d: -1, spd: -1, w: -1, tm: -1 }; $('escBest').textContent = `${s.escape.best} m`;
  track('escape_start', { via, daily: !!opts.daily, ghost: run.ghost ? (run.ghost.own ? 'own' : 'friend') : 'none', best: s.escape.best, runs: s.escape.runs }); track('da_level_start', { level: s.floor }); unlockAudio(); gameplayStart(); save();
}
function exitEscape() {
  if (screen !== 'escape') return;
  run = null; document.body.classList.remove('on-escape'); $('esc').hidden = true; gameplayStop();
}
function escEvents(evs) {
  const st = skin.stages[s.curStage], g = escView.geom(), px = g.laneCx(R.laneX(run));
  for (const e of evs) {
    if (e.type === 'speed') {
      const p = $('escPlus'); p.classList.remove('pop'); void p.offsetWidth; p.classList.add('pop');
      sfx('tap', Math.min(38, e.speed - R.RUN.startSpeed));
      if (e.speed % 10 === 0) { banner(`SPEED ${e.speed}!`); fx.flash(st.glow, .5); buzz('success'); }
    } else if (e.type === 'wisp') {
      fx.burst(px, g.py, st.colors, 12, 220, 3.5); fx.float(px, g.py - 50, '+1 ✦', st.accent, 24); sfx('levelUp'); buzz('tap');
    } else if (e.type === 'dead') {
      fx.shake(1); fx.flash('#ff2a1a', 1); fx.burst(px, g.py, ['#ff6a5a', '#fff', st.accent], 30, 360, 5); sfx('overheat'); buzz('error');
      track('escape_crash', { dist: Math.floor(e.dist), speed: e.speed, revived: run.revived });
      setTimeout(() => { if (screen === 'escape' && run && !run.alive) escOver(); }, 450);
    } else if (e.type === 'timeup') {
      fx.shake(0.4); fx.flash('#ffe27a', .7); banner('TIME! BONUS OVER'); sfx('levelUp'); buzz('success');
      track('escape_timeup', { dist: Math.floor(e.dist), speed: e.speed, wisps: run.wisps });
      setTimeout(() => { if (screen === 'escape' && run && !run.alive) escResults(); }, 450);
    }
  }
}
function escOver() {
  const d = Math.floor(run.dist), canRev = R.canRevive(run) && rewardGate(s, 'escape_revive').ok;
  if (!canRev) return escResults();
  const until = Date.now() + GAME.reviveWindowMs;
  modal(`<div id="escOver"></div><h2>CAUGHT!</h2><p class="esc-res"><b>${d} m</b>speed ${run.speed}${d > s.escape.best ? ' · <span class="esc-new">NEW BEST!</span>' : ` · best ${s.escape.best} m`}</p>
    <div class="countdown" id="cd"></div><div class="row"><button class="btn primary" id="mERevive"><span class="tv">AD</span>Revive &amp; keep speed</button><button class="btn" id="mENo">No thanks</button></div>`);
  track('ad_reward_offer', { placement: 'escape_revive' });
  const tick = setInterval(() => { const k = (until - Date.now()) / GAME.reviveWindowMs; const cd = $('cd'); if (!cd) return clearInterval(tick); cd.style.transform = `scaleX(${Math.max(0, k)})`; if (k <= 0) { clearInterval(tick); track('ad_reward_declined', { placement: 'escape_revive' }); escResults(); } }, 50);
  $('mERevive').onclick = async () => {
    clearInterval(tick); $('mERevive').disabled = true;
    const ok = await reward('escape_revive', () => { R.revive(run); track('escape_revive', { dist: d, speed: run.speed }); });
    if (ok && run?.alive) { closeModal(); banner('REVIVED! GO GO GO'); sfx('unlock'); fx.flash('#7dffb0', .7); } else escResults();
  };
  $('mENo').onclick = () => { clearInterval(tick); track('ad_reward_declined', { placement: 'escape_revive' }); escResults(); };
}
function escResults() {
  if (!run || run.alive || run.paid) return; run.paid = true;
  const d = Math.floor(run.dist), { newBest } = R.recordRun(s.escape, run), tapValue = G.basePerTap(s, Date.now()), v = R.runAura(run, tapValue);
  const capped = v >= R.RUN.bonusAuraCap * Math.max(1, tapValue);
  // ghost: keep the timeline of your best distance (local), upload it for friends to race
  const og = X.ghost && D.decodeGhost(X.ghost);
  if (d > 0 && (!og || d > og.dist)) { X.ghost = D.encodeGhost(run.moves, run.t); saveX(); if (!isPortal) SOC.uploadGhost(X.ghost, D.distAt(run.t), isPortal).catch(() => {}); }
  const beatGhost = run.ghost && d > run.ghost.g.dist;
  let dailyNew = false;
  if (run.daily) { const r = D.recordDaily(X.daily, run.daily, d); X.daily = r.d; dailyNew = r.newBest; saveX(); if (!isPortal) SOC.submitDaily(run.daily, X.daily.best, isPortal).catch(() => {}); }
  const evs = G.grant(s, v); bumpTotal();
  track('escape_end', { dist: d, speed: run.speed, wisps: run.wisps, revived: run.revived, aura: v, new_best: newBest });
  track(newBest ? 'da_level_complete' : 'da_level_fail', { level: s.floor, deaths: 1 + (run.revived ? 1 : 0) });
  modal(`<div id="escOver"></div><h2>${run.timedOut ? 'BONUS DONE! ⏱' : newBest ? 'NEW BEST! 🏆' : 'RUN OVER'}</h2><p class="esc-res"><b>${d} m</b>top speed ${run.speed} · ✦ ${run.wisps} wisps<br>Best ${s.escape.best} m</p>
    <p class="esc-bonus">60-second bonus · reward capped at ${R.RUN.bonusAuraCap}× one tap${capped ? ' — cap reached' : ''}</p>
    ${run.daily ? `<p class="esc-daily">📅 Daily ${run.daily} · today's best <b>${X.daily.best} m</b>${dailyNew ? ' · NEW!' : ''}</p>` : ''}${run.ghost ? `<p class="esc-ghost">👻 ${beatGhost ? 'You beat' : 'You lost to'} ${esc(run.ghost.name)} (${run.ghost.g.dist} m)</p>` : ''}
    <p>+${G.fmt(v)} ${skin.text.currency}</p><div class="row"><button class="btn primary" id="mEAgain">⚡ Run again</button><button class="btn" id="mETap">Tap mode</button><button class="btn" id="mEHome">Home</button></div><div class="row"><button class="btn" id="mEShare">📤 Share · Beat my score</button><button class="btn" id="mEGhost">👻 Ghosts</button>${run.daily ? '<button class="btn" id="mEDRank">📅 Daily ranks</button>' : ''}</div>`);
  if (newBest) { sfx('unlock'); fx.flash('#ffe27a', .6); } else sfx('bank');
  handle(evs); save();
  const wasDaily = !!run.daily;
  $('mEAgain').onclick = () => { closeModal(); run = null; screen = 'title'; startEscape('again', { daily: wasDaily }); };
  $('mEGhost').onclick = () => openGhosts();
  $('mEDRank') && ($('mEDRank').onclick = () => openRanks('daily', 'all'));
  $('mETap').onclick = () => { closeModal(); startPlay('escape'); };
  $('mEHome').onclick = () => { closeModal(); showTitle(); };
  $('mEShare').onclick = () => shareScore('escape', d);
  syncScores(true);
}
function escHudTick() {
  const d = Math.floor(run.dist); if (d !== escHud.d) { escHud.d = d; $('escDist').textContent = `${d} m`; }
  if (run.speed !== escHud.spd) { escHud.spd = run.speed; $('escSpd').textContent = run.speed; }
  if (run.wisps !== escHud.w) { escHud.w = run.wisps; $('escWisps').textContent = `✦ ${run.wisps}`; }
  if (d > s.escape.best && s.escape.best > 0) $('escBest').textContent = `${d} m`;
  const tm = Math.max(0, Math.ceil(R.RUN.bonusDurationSec - run.t)); if (tm !== escHud.tm) { escHud.tm = tm; $('escTime').textContent = tm; }
}

// ---------- HUD ----------
let shownAura = s.aura;
function bumpTotal() { const el = $('aura'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function hud() {
  shownAura += (s.aura - shownAura) * 0.35; if (Math.abs(s.aura - shownAura) < 1) shownAura = s.aura;
  $('aura').textContent = G.fmt(shownAura);
  $('rate').textContent = G.fmt(G.autoPerSec(s, now));
  $('lvl').textContent = `LV ${s.level}`;
  const a = s.level > 1 ? G.levelNeed(s.level - 1) : 0, b = G.levelNeed(s.level);
  $('lvlbar').style.width = `${Math.min(100, (s.ever - a) / (b - a) * 100)}%`;
  $('stageName').textContent = `Floor ${s.floor + 1} · ${skin.stages[s.curStage].name}`;
  const wall = G.nextWall(s);
  $('stagebar').style.width = `${G.nextFloorProgress(s) * 100}%`;
  $('stageNext').textContent = wall == null ? (G.canAscend(s) ? 'Top of the tower! Ascend for Halos ✨' : 'Top of the tower!') : `🧱 Next wall: ${G.fmt(wall)} ${skin.text.currency} (${G.fmt(Math.max(0, wall - s.lifetime))} to go)`;
  const rt = s.rt; $('heatbar').style.width = `${rt.heat}%`; $('heatbar').parentElement.parentElement.classList.toggle('hot', rt.heat > 75 || now < rt.lockUntil);
  $('streak').innerHTML = now < rt.lockUntil ? `🔥 ${skin.text.overheat} ${Math.ceil((rt.lockUntil - now) / 1000)}s` : rt.combo >= 10 ? `${G.comboMult(s) > 1 ? `x${G.comboMult(s)} ` : ''}${skin.text.streak} ${rt.combo}${rt.pot ? `<small>+${G.fmt(rt.pot)}</small>` : ''}` : '';
  const boostLeft = s.boostUntil - now, bb = $('btnBoost');
  bb.classList.toggle('active', boostLeft > 0);
  const gate = rewardGate(s, 'boost', now);
  bb.classList.toggle('off', boostLeft <= 0 && !gate.ok);
  $('boostLbl').textContent = boostLeft > 0 ? `${Math.floor(boostLeft / 60000)}:${String(Math.floor(boostLeft / 1000) % 60).padStart(2, '0')}` : gate.ok ? 'Boost' : (gate.why || '').replace('Ready in ', '');
  $('btnSkip').hidden = s.floor < GAME.skipFromFloor || !G.canSkip(s, GAME.skipMinProgress);
}

// ---------- loop ----------
let last = performance.now(), acc = 0, saveT = 0;
function loop(tms) {
  const dt = Math.min(0.1, (tms - last) / 1000); last = tms; now = Date.now(); const t = tms / 1000;
  if (!paused) { handle(G.update(s, dt, now)); s.lastSeen = now; tickWisp(dt, t); }
  if (screen === 'escape' && run) {
    if (!paused && $('modal').hidden && run.alive) escEvents(R.step(run, dt));
    escView.frame(run, skin, s.curStage, t, paused ? 0 : dt, { tier: G.auraTier(s), halos: s.halos, best: s.escape.best, reduced: s.settings.reduceMotion, ghost: run.ghost ? { ...D.ghostAt(run.ghost.g, run.t), name: run.ghost.name, avatar: run.ghost.avatar } : null });
    escHudTick(); saveT += dt; if (saveT > 5) { saveT = 0; ptPersist(); save(); }
    return requestAnimationFrame(loop);
  }
  fx.frame(skin, s.curStage, t, paused ? 0 : dt, { heat: s.rt.heat, locked: now < s.rt.lockUntil, tier: G.auraTier(s), halos: s.halos, wisp, ...cosFrame(), pulse: G.hasTwist(s, 'pulse') && screen === 'play' ? pulsePhase(t) : null });
  acc += dt; if (acc > 0.1) { acc = 0; hud(); refreshShop(); }
  saveT += dt; if (saveT > 5) { saveT = 0; ptPersist(); save(); }
  requestAnimationFrame(loop);
}

// ---------- social: leaderboards, profile, friends, share card, challenge links (docs/SOCIAL.md) ----------
const syncScores = (force) => { if (isPortal) return; SOC.submitScores(s, isPortal, !!force).catch(() => {}); };
setInterval(() => syncScores(false), 120e3);
let rk = { mode: 'aura', scope: 'all' };
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function openRanks(mode = rk.mode, scope = rk.scope) {
  rk = { mode, scope }; const p = SOC.profile();
  const tabs = (list, cur, key) => `<div class="tabs">${list.map(([id, lbl]) => `<button data-${key}="${id}" class="${id === cur ? 'on' : ''}">${lbl}</button>`).join('')}</div>`;
  modal(`<h2>🏆 Ranks</h2>${tabs([...SC.MODE_IDS.map(m => [m, SC.MODES[m].icon + ' ' + SC.MODES[m].label]), ['daily', '📅 Daily']], mode, 'm')}${tabs(mode === 'daily' ? [['all', 'Today'], ['friends', 'Friends']] : [['all', 'Global'], ['week', 'This week'], ['friends', 'Friends']], scope, 's')}
    <ul class="lb" id="lb"><li><span></span><span></span><span>Loading…</span><span></span></li></ul><p class="soc-note" id="lbNote"></p>
    <div class="row"><button class="btn" id="mProf">${p.avatar} ${esc(p.name)}</button><button class="btn" id="mFriends">👥 Friends</button><button class="btn primary" id="mShare">📤 Share</button></div><div class="row"><button class="btn" id="mClose">Close</button></div>`);
  $('modalCard').querySelectorAll('[data-m]').forEach(b => b.onclick = () => openRanks(b.dataset.m, rk.scope));
  $('modalCard').querySelectorAll('[data-s]').forEach(b => b.onclick = () => openRanks(rk.mode, b.dataset.s));
  $('mProf').onclick = openProfile; $('mFriends').onclick = openFriends; $('mClose').onclick = closeModal;
  const day = D.dayId(), dBest = X.daily?.id === day ? X.daily.best : 0;
  $('mShare').onclick = () => mode === 'daily' ? shareScore('escape', dBest) : shareScore(mode, SC.scoresFrom(s)[mode]);
  if (mode === 'daily') { $('mShare').textContent = '📅 Play today'; $('mShare').onclick = () => startEscape('ranks', { daily: true }); }
  syncScores(true);
  const r = mode === 'daily' ? await SOC.fetchDaily(day, dBest, scope === 'week' ? 'all' : scope, isPortal) : await SOC.fetchBoard(mode, scope, s, isPortal);
  const fm = mode === 'daily' ? 'escape' : mode;
  if (!$('lb') || rk.mode !== mode || rk.scope !== scope) return;
  $('lb').innerHTML = r.rows.length ? r.rows.map((x, i) => `<li class="${x.me ? 'me' : ''}"><span class="rk">${x.rank || i + 1}</span><span>${esc(x.avatar || '😇')}</span><span>${esc(x.name)}</span><span class="sc">${SC.fmtScore(fm, x.score)}</span></li>`).join('') : '<li><span></span><span></span><span>No scores yet. Be the first!</span><span></span></li>';
  const offNote = 'Online ranks are off. Offline: your best stays on this device until you turn on Online ranks in Settings.';
  $('lbNote').textContent = s.settings.social !== true ? offNote : mode === 'daily' ? (r.online ? `Daily Challenge ${day} (UTC): same track for everyone. New track at midnight UTC.` : `Could not reach today's board. Your best today stays on this device.`) : r.online ? (scope === 'week' ? `Resets every Monday (UTC) · ${SC.weekId()}` : scope === 'friends' ? 'You and the friends you added by code' : 'Top 50 players') : 'Could not reach the board. Showing your best on this device.';
}
function openProfile() {
  const p = SOC.profile(); let av = p.avatar;
  modal(`<h2>Your profile</h2><input id="pName" class="soc-in" maxlength="16" value="${esc(p.name)}" aria-label="Player name"><div class="avs">${SC.AVATARS.map(a => `<button data-a="${a}" class="${a === av ? 'on' : ''}">${a}</button>`).join('')}</div>
    <p class="soc-note" id="pWhy">Published only if Online ranks is on. Names are checked on this device. There is no way to report or block another player.</p><div class="row"><button class="btn primary" id="pSave">Save</button><button class="btn" id="pBack">Back</button></div>`);
  $('modalCard').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { av = b.dataset.a; $('modalCard').querySelectorAll('[data-a]').forEach(x => x.classList.toggle('on', x === b)); });
  $('pSave').onclick = async () => { const r = await SOC.setProfile($('pName').value, av); if (!r.ok) { $('pWhy').textContent = r.why; return; } toast('Profile saved'); track('profile_set'); syncScores(true); openRanks(); };
  $('pBack').onclick = () => openRanks();
}
function openFriends() {
  const p = SOC.profile();
  modal(`<h2>👥 Friends</h2><p>Your friend code</p><div class="soc-code" id="fMine">${p.code}</div>
    <div class="row"><button class="btn" id="fShareCode">📤 Send my code</button></div>
    <input id="fCode" class="soc-in" maxlength="7" placeholder="Enter a friend's code" aria-label="Friend code" autocapitalize="characters"><p class="soc-note" id="fWhy">${p.friends.length} friend${p.friends.length === 1 ? '' : 's'}${SOC.isOnline() ? '' : ' · friends need the online leaderboard'}</p>
    <div class="row"><button class="btn primary" id="fAdd">Add friend</button><button class="btn" id="fBack">Back</button></div>`);
  $('fShareCode').onclick = () => SOC.share({ text: `Add me on +1 Aura! My friend code: ${p.code}`, url: SC.challengeUrl({ code: p.code, name: p.name, mode: 'aura', score: SC.scoresFrom(s).aura }) }).then(r => r === 'copied' && toast('Copied!'));
  $('fAdd').onclick = async () => { $('fAdd').disabled = true; const r = await SOC.addFriend($('fCode').value); $('fAdd').disabled = false; $('fWhy').textContent = r.ok ? `Added ${r.name}!` : r.why; if (r.ok) { track('friend_add'); sfx('unlock'); } };
  $('fBack').onclick = () => openRanks(rk.mode, 'friends');
}
async function shareScore(mode, score) {
  const p = SOC.profile(); const st = skin.stages[s.curStage];
  const c = { code: p.code, name: p.name, mode, score }, url = SC.challengeUrl(c);
  const canvas = SOC.drawCard(null, { mode, score, name: p.name, avatar: p.avatar, accent: st.accent?.startsWith('#') && st.accent.length === 7 ? st.accent : '#ffb347' });
  window.__aura_card = canvas;
  const r = await SOC.share({ text: SC.challengeText(c, url), url, canvas }); track('share_score', { mode, how: r });
  if (r === 'copied') toast('Challenge link copied!'); else if (r === 'failed') toast('Sharing not available');
}
// incoming "beat my score" link
const challenge = SC.parseChallenge(location.search);
if (challenge && !isPortal) {
  const mine = SC.scoresFrom(s)[challenge.mode];
  const el = document.createElement('button'); el.className = 'challenge'; el.id = 'challenge';
  el.textContent = `${challenge.name} challenges you: beat ${SC.fmtScore(challenge.mode, challenge.score)} in ${SC.MODES[challenge.mode].label}!${mine > challenge.score ? ' (you already did ✓)' : ''}`;
  el.onclick = () => { el.remove(); if (challenge.mode === 'escape') startEscape('challenge'); else startPlay('challenge'); };
  document.body.appendChild(el); setTimeout(() => el.remove(), 12000);
  track('challenge_open', { mode: challenge.mode });
  if (challenge.code && s.settings.social === true) SOC.connect(isPortal).then(ok => ok && SOC.addFriend(challenge.code)).catch(() => {});
}

// ---------- ghost races: pick your own best or a friend's best run ----------
async function openGhosts() {
  const own = ownGhost();
  modal(`<h2>👻 Ghost race</h2><p>Race a replay saved on this device, or a friend's replay after you both turn on sharing and add each other. Uploading is off until Settings says so.</p><ul class="lb" id="gl"><li><span></span><span></span><span>Loading friends…</span><span></span></li></ul>
    <div class="row"><button class="btn" id="gOff">${s.settings.ghosts === false ? 'Ghosts: OFF' : 'Ghosts: ON'}</button><button class="btn" id="gClose">Close</button></div>`);
  $('gOff').onclick = () => { s.settings.ghosts = s.settings.ghosts === false; syncPrivacy(); save(); $('gOff').textContent = s.settings.ghosts === false ? 'Ghosts: OFF' : 'Ghosts: ON'; };
  $('gClose').onclick = closeModal;
  const fr = (await SOC.fetchFriendGhosts(isPortal)).map(x => ({ g: D.decodeGhost(x.g), name: x.name, avatar: x.avatar })).filter(x => x.g);
  const list = [...(own ? [own] : []), ...fr]; if (!$('gl')) return;
  $('gl').innerHTML = list.length ? list.map((x, i) => `<li data-i="${i}" class="${x.own ? 'me' : ''}"><span class="rk">${i + 1}</span><span>${esc(x.avatar || '👻')}</span><span>${esc(x.name)}</span><span class="sc"><button class="btn mini" data-i="${i}">Race ${x.g.dist} m</button></span></li>`).join('')
    : `<li><span></span><span></span><span>No ghosts yet. Finish a Speed Escape run${SOC.isOnline() ? ' or add friends' : ''}!</span><span></span></li>`;
  $('gl').querySelectorAll('button[data-i]').forEach(b => b.onclick = () => { raceGhost = list[+b.dataset.i]; s.settings.ghosts = true; save(); track('ghost_pick', { own: !!raceGhost.own }); startEscape('ghost'); });
}

// ---------- login streak: stacking daily reward, gentle rewarded-ad streak saver ----------
function streakModal(r) {
  const base = G.dailyValue(s, Date.now()) / 2;
  const give = (st) => { X.streak = st; saveX(); const v = D.streakReward(st.streak, base); handle(G.grant(s, v)); bumpTotal(); sfx('bank'); fx.burst(innerWidth / 2, innerHeight * .3, skin.stages[s.curStage].colors, 26, 280, 4); track('streak_claim', { streak: st.streak, value: v }); save(); return v; };
  const dots = n => Array.from({ length: D.STREAK_CAP }, (_, i) => `<i class="${i < n ? 'on' : ''}">${i + 1}</i>`).join('');
  if (r.status === 'savable') {
    modal(`<h2>🔥 Save your streak?</h2><p>You missed a day, so your <b>${r.lost}-day</b> streak is about to reset.</p><div class="streak">${dots(Math.min(D.STREAK_CAP, r.lost))}</div>
      <div class="row"><button class="btn primary" id="kSave"><span class="tv">AD</span>Keep my streak</button><button class="btn" id="kLet">Start over</button></div><p class="soc-note">Streak saver: once a week.</p>`);
    const fin = ok => { const st = D.streakResolve(r.st, D.localDay(), ok); const v = give(st); closeModal(); banner(ok ? `STREAK SAVED · DAY ${st.streak} · +${G.fmt(v)}` : `DAY 1 · +${G.fmt(v)}`); };
    $('kSave').onclick = async () => { $('kSave').disabled = true; const g = rewardGate(s, 'streak'); const ok = g.ok && await showRewarded(s, 'streak'); if (!ok) toast(g.ok ? 'No ad available right now' : g.why); fin(ok); };
    $('kLet').onclick = () => fin(false);
    return;
  }
  const st = r.st, v = D.streakReward(st.streak, base);
  modal(`<h2>🔥 Day ${st.streak} streak!</h2><p>Come back every day: the reward stacks up to day ${D.STREAK_CAP}.</p><div class="streak">${dots(Math.min(D.STREAK_CAP, st.streak))}</div><p><b>+${G.fmt(v)}</b> ${skin.text.currency}</p><div class="row"><button class="btn primary" id="kClaim">Claim</button></div>`);
  $('kClaim').onclick = () => { give(st); closeModal(); };
}
function checkStreak() {
  const r = D.streakCheck(X.streak, D.localDay()); if (r.status === 'same') return;
  const first = !X.streak;
  if (r.status !== 'savable') { X.streak = r.st; saveX(); }
  if (first) return;   // day 1 of a brand-new player: no popup on first launch   // counted now; the reward is claimed from the modal
  const show = () => { if ($('modal').hidden && screen !== 'escape') streakModal(r); else setTimeout(show, 1500); };
  setTimeout(show, 600);
}
function refreshDailyBtn() { const day = D.dayId(), b = X.daily?.id === day ? X.daily.best : 0; $('tDailyBest').textContent = b ? `Daily ${b} m` : 'Challenge'; $('tStreak').textContent = X.streak?.streak > 1 ? `🔥${X.streak.streak}` : ''; }
setInterval(refreshDailyBtn, 3000);

applySkin(); hud();
if (isPortal && firstOpen) { screen = 'play'; document.body.classList.remove('on-title'); } else showTitle();
offline();
if (!isPortal) checkStreak();
refreshDailyBtn();
requestAnimationFrame(loop);
// boot done: drop the loading bar as soon as the first frame can take input (target < 3 s)
bootbar(100);
requestAnimationFrame(() => { const b = $('boot'); if (b) { b.classList.add('done'); setTimeout(() => b.remove(), 250); } window.__aura_ready_ms = Math.round(performance.now()); track('boot_ready', { ms: Math.round(performance.now() - bootT0), total_ms: Math.round(performance.now()) }); });
initAds();
initPortal();
initBilling(s, () => { save(); refreshAdButtons(); });
// test hook (harmless in production): lets the Playwright smoke test inspect state
window.__aura = { get state() { return s; }, G, save, get screen() { return screen; }, get paused() { return paused; }, pause, resume, R, get run() { return run; }, startEscape, openRanks, shareScore, SOC, D, PT, get X() { return X; }, saveX, openGhosts, checkStreak };
