// All sound is synthesized with Web Audio, so nothing needs downloading.

let ctx = null, master = null, sfxBus = null, musicBus = null, echo = null, noiseBuf = null;
const state = { music: 0.6, sfx: 0.85, muted: false, tempoMul: 1, slow: 1 };
let musicOn = false, musicCfg = null, nextNoteTime = 0, step = 0, schedTimer = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(master);
  sfxBus = ctx.createGain(); sfxBus.connect(comp);
  musicBus = ctx.createGain(); musicBus.connect(comp);
  // canyon echo
  echo = ctx.createDelay(1.0); echo.delayTime.value = 0.23;
  const fb = ctx.createGain(); fb.gain.value = 0.32;
  const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 1500;
  const eo = ctx.createGain(); eo.gain.value = 0.45;
  echo.connect(ef); ef.connect(fb); fb.connect(echo); ef.connect(eo); eo.connect(sfxBus);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
}

export function setVolumes({ music, sfx, muted }) {
  if (music !== undefined) state.music = music;
  if (sfx !== undefined) state.sfx = sfx;
  if (muted !== undefined) state.muted = muted;
  applyVolumes();
}

function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(state.muted ? 0 : 1, t, 0.02);
  sfxBus.gain.setTargetAtTime(state.sfx, t, 0.02);
  musicBus.gain.setTargetAtTime(state.music * 0.55, t, 0.05);
}

function noise(dur, t = ctx.currentTime) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  s.start(t, Math.random() * 0.4, dur + 0.05); return s;
}
function env(g, t, a, peak, dec, end = 0.0001) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(end, t + a + dec);
}
function ok() { return ctx && !state.muted; }

export const sfx = {
  shot(kind = 'revolver') {
    if (!ok()) return; const t = ctx.currentTime;
    const n = noise(0.5, t), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = 'lowpass'; bp.frequency.setValueAtTime(kind === 'scatter' ? 5000 : 7000, t);
    bp.frequency.exponentialRampToValueAtTime(300, t + 0.25);
    env(g, t, 0.002, kind === 'scatter' ? 1.1 : 0.9, kind === 'rifle' ? 0.35 : 0.22);
    n.connect(bp); bp.connect(g); g.connect(sfxBus); g.connect(echo);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(kind === 'rifle' ? 120 : 150, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
    env(og, t, 0.002, 0.9, 0.2); o.connect(og); og.connect(sfxBus); o.start(t); o.stop(t + 0.3);
  },
  click() {
    if (!ok()) return; const t = ctx.currentTime;
    const n = noise(0.03, t), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass'; f.frequency.value = 3000; env(g, t, 0.001, 0.5, 0.03);
    n.connect(f); f.connect(g); g.connect(sfxBus);
  },
  reload(dur = 0.4) {
    if (!ok()) return; const t = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const tt = t + (i / 6) * dur * 0.85;
      const n = noise(0.025, tt), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 2600 + i * 180; f.Q.value = 6;
      env(g, tt, 0.001, 0.35, 0.025); n.connect(f); f.connect(g); g.connect(sfxBus);
    }
    const tt = t + dur; const n = noise(0.06, tt), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 3; env(g, tt, 0.001, 0.7, 0.06);
    n.connect(f); f.connect(g); g.connect(sfxBus);
  },
  ricochet() {
    if (!ok()) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(2400 + Math.random() * 600, t);
    o.frequency.exponentialRampToValueAtTime(700, t + 0.45);
    lfo.frequency.value = 38; lg.gain.value = 60; lfo.connect(lg); lg.connect(o.frequency);
    env(g, t, 0.005, 0.16, 0.45); o.connect(g); g.connect(sfxBus); g.connect(echo);
    o.start(t); lfo.start(t); o.stop(t + 0.55); lfo.stop(t + 0.55);
  },
  hit() {
    if (!ok()) return; const t = ctx.currentTime;
    const n = noise(0.3, t), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.3);
    env(g, t, 0.003, 0.55, 0.3); n.connect(f); f.connect(g); g.connect(sfxBus);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.15);
    env(og, t, 0.002, 0.4, 0.15); o.connect(og); og.connect(sfxBus); o.start(t); o.stop(t + 0.2);
  },
  hat() {
    if (!ok()) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(1600, t + 0.08);
    env(g, t, 0.002, 0.12, 0.1); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.15);
  },
  glass() {
    if (!ok()) return; const t = ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(); const tt = t + Math.random() * 0.06;
      o.type = 'sine'; o.frequency.value = 2200 + Math.random() * 3000;
      env(g, tt, 0.001, 0.09, 0.25 + Math.random() * 0.2); o.connect(g); g.connect(sfxBus); o.start(tt); o.stop(tt + 0.5);
    }
    const n = noise(0.15, t), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass'; f.frequency.value = 4000; env(g, t, 0.001, 0.3, 0.15); n.connect(f); f.connect(g); g.connect(sfxBus);
  },
  tink() {
    if (!ok()) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = 1800 + Math.random() * 400;
    env(g, t, 0.001, 0.25, 0.22); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.3);
  },
  bad() {
    if (!ok()) return; const t = ctx.currentTime;
    [180, 190].forEach(fq => { const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = fq; env(g, t, 0.01, 0.22, 0.5); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.6); });
  },
  boom() {
    if (!ok()) return; const t = ctx.currentTime;
    const n = noise(1.2, t), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(80, t + 1.1);
    env(g, t, 0.004, 1.2, 1.1); n.connect(f); f.connect(g); g.connect(sfxBus); g.connect(echo);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.6);
    env(og, t, 0.004, 1, 0.6); o.connect(og); og.connect(sfxBus); o.start(t); o.stop(t + 0.7);
  },
  pop() { // small midair dynamite pop
    if (!ok()) return; const t = ctx.currentTime;
    const n = noise(0.4, t), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(4000, t); f.frequency.exponentialRampToValueAtTime(150, t + 0.35);
    env(g, t, 0.002, 0.8, 0.35); n.connect(f); f.connect(g); g.connect(sfxBus); g.connect(echo);
  },
  enemyShot() {
    if (!ok()) return; const t = ctx.currentTime;
    const n = noise(0.3, t), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.2);
    env(g, t, 0.003, 0.4, 0.22); n.connect(f); f.connect(g); g.connect(sfxBus); g.connect(echo);
  },
  bell() {
    if (!ok()) return; const t = ctx.currentTime;
    [[220, 1], [440, 0.5], [528, 0.35], [660, 0.3], [880, 0.2], [1170, 0.12]].forEach(([fq, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = fq;
      env(g, t, 0.005, 0.3 * a, 3.2); o.connect(g); g.connect(sfxBus); g.connect(echo); o.start(t); o.stop(t + 3.4);
    });
  },
  whistle() { // DRAW cue
    if (!ok()) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.linearRampToValueAtTime(2100, t + 0.12);
    env(g, t, 0.01, 0.3, 0.25); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.3);
  },
  heartbeat() {
    if (!ok()) return; const t = ctx.currentTime;
    [0, 0.22].forEach(d => { const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(70, t + d); o.frequency.exponentialRampToValueAtTime(40, t + d + 0.12);
      env(g, t + d, 0.005, d ? 0.5 : 0.8, 0.14); o.connect(g); g.connect(sfxBus); o.start(t + d); o.stop(t + d + 0.2); });
  },
  crow() {
    if (!ok()) return; const t = ctx.currentTime;
    for (let i = 0; i < 2; i++) { const tt = t + i * 0.22;
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(700, tt); o.frequency.exponentialRampToValueAtTime(420, tt + 0.16);
      f.type = 'bandpass'; f.frequency.value = 1200; f.Q.value = 2;
      env(g, tt, 0.01, 0.12, 0.16); o.connect(f); f.connect(g); g.connect(sfxBus); o.start(tt); o.stop(tt + 0.2); }
  },
  coin() {
    if (!ok()) return; const t = ctx.currentTime;
    [988, 1319].forEach((fq, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); const tt = t + i * 0.08;
      o.type = 'square'; o.frequency.value = fq; env(g, tt, 0.002, 0.1, 0.18); o.connect(g); g.connect(sfxBus); o.start(tt); o.stop(tt + 0.22); });
  },
  ui() {
    if (!ok()) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 660;
    env(g, t, 0.002, 0.12, 0.08); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.1);
  },
  thunk() { // poster nail
    if (!ok()) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.1);
    env(g, t, 0.002, 0.6, 0.12); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.15);
    const n = noise(0.04, t), f = ctx.createBiquadFilter(), ng = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 2000; env(ng, t, 0.001, 0.4, 0.04); n.connect(f); f.connect(ng); ng.connect(sfxBus);
  },
  lose() {
    if (!ok()) return; const t = ctx.currentTime;
    [392, 370, 311, 233].forEach((fq, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); const tt = t + i * 0.18;
      o.type = 'triangle'; o.frequency.value = fq; env(g, tt, 0.01, 0.2, 0.3); o.connect(g); g.connect(sfxBus); o.start(tt); o.stop(tt + 0.35); });
  },
  win() {
    if (!ok()) return; const t = ctx.currentTime;
    [523, 659, 784, 1047].forEach((fq, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); const tt = t + i * 0.1;
      o.type = 'triangle'; o.frequency.value = fq; env(g, tt, 0.01, 0.2, 0.4); o.connect(g); g.connect(sfxBus); o.start(tt); o.stop(tt + 0.45); });
  },
};

// ---------- Music: a whistle-and-twangy-guitar loop per bounty ----------
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function pluck(freq, t, dur, vol = 0.22) {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = freq; o2.frequency.value = freq * 1.003;
  f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(freq * 7, t); f.frequency.exponentialRampToValueAtTime(freq * 1.2, t + dur);
  const g2 = ctx.createGain(); g2.gain.value = 0.35; o2.connect(g2); g2.connect(f);
  env(g, t, 0.004, vol, dur); o.connect(f); f.connect(g); g.connect(musicBus);
  o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}
function whistleNote(freq, t, dur) {
  const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq * 0.97, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.06);
  l.frequency.value = 5.5; lg.gain.value = freq * 0.012; l.connect(lg); lg.connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + 0.05);
  g.gain.setValueAtTime(0.11, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(musicBus); g.connect(echo);
  o.start(t); l.start(t); o.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
}
function kick(t) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  env(g, t, 0.002, 0.35, 0.14); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.2);
}
function shaker(t) {
  const n = noise(0.05, t), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'highpass'; f.frequency.value = 6000; env(g, t, 0.003, 0.05, 0.05); n.connect(f); f.connect(g); g.connect(musicBus);
}

// 32-step pattern: bass gallops root/fifth, guitar strums, whistle sings a phrase.
const MELODY = [7, -1, 9, 10, 9, -1, 7, -1, 5, -1, -1, 3, 5, -1, -1, -1, 7, -1, 10, 12, 10, -1, 9, 7, 5, -1, 3, -1, 0, -1, -1, -1];
function scaleNote(cfg, deg) {
  const s = cfg.scale; const oct = Math.floor(deg / 7); const d = ((deg % 7) + 7) % 7;
  return cfg.root + s[d] + oct * 12;
}

function schedule() {
  if (!musicOn || !ctx) return;
  const cfg = musicCfg;
  const spb = 60 / (cfg.tempo * state.tempoMul * state.slow) / 2; // eighth notes
  while (nextNoteTime < ctx.currentTime + 0.15) {
    const t = nextNoteTime, s = step % 32;
    const bar = Math.floor(step / 8) % 4;
    const roots = [0, 0, 3, 4][bar];
    // gallop bass
    if (s % 2 === 0) pluck(mtof(scaleNote(cfg, roots) - 12), t, 0.25, 0.2);
    if (s % 4 === 3) pluck(mtof(scaleNote(cfg, roots + 4) - 12), t, 0.18, 0.13);
    // twang strum on off-beats
    if (s % 4 === 2) { [0, 2, 4].forEach((d, i) => pluck(mtof(scaleNote(cfg, roots + d)), t + i * 0.012, 0.3, 0.07)); }
    if (s % 8 === 0) kick(t);
    shaker(t);
    // whistle melody (every other loop gets the second half variation)
    const m = MELODY[s];
    if (m >= 0 && (Math.floor(step / 32) % 2 === 0 || s >= 16)) {
      let len = 1; while (s + len < 32 && MELODY[s + len] === -1 && len < 4) len++;
      whistleNote(mtof(scaleNote(cfg, m) + 12), t, len * spb * 0.95);
    }
    nextNoteTime += spb; step++;
  }
}

export function startMusic(cfg) {
  if (!ctx) return;
  musicCfg = cfg; state.tempoMul = 1;
  if (!musicOn) { musicOn = true; nextNoteTime = ctx.currentTime + 0.1; step = 0; schedTimer = setInterval(schedule, 40); }
}
export function stopMusic() {
  musicOn = false; if (schedTimer) clearInterval(schedTimer); schedTimer = null;
}
export function musicTempo(mul) { state.tempoMul = mul; }
export function musicSlow(on) {
  state.slow = on ? 0.5 : 1;
  if (!ctx) return;
  musicBus.gain.setTargetAtTime(on ? state.music * 0.15 : state.music * 0.55, ctx.currentTime, 0.08);
}
export function isMusicOn() { return musicOn; }
