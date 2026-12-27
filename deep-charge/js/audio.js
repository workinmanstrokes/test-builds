// Synthesized sound for Deep Charge: no audio files. Industrial clanks, booms and a driving low beat.
let ctx = null, master = null, sfxBus = null, musBus = null, noiseBuf = null;
const st = { sfx: 0.85, music: 0.55, muted: false };
let musicOn = false, nextBeat = 0, beat = 0, tempo = 104, intensity = 0, timer = null;

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(master);
  sfxBus = ctx.createGain(); sfxBus.connect(comp);
  musBus = ctx.createGain(); musBus.connect(comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  apply();
  return ctx;
}
function apply() { if (!ctx) return; master.gain.value = st.muted ? 0 : 1; sfxBus.gain.value = st.sfx; musBus.gain.value = st.music * 0.55; }
export function setLevels({ sfx, music, muted }) { if (sfx !== undefined) st.sfx = sfx; if (music !== undefined) st.music = music; if (muted !== undefined) st.muted = muted; apply(); }
export function unlock() { const c = init(); if (c && c.state === 'suspended') c.resume(); }

function tone(f, dur, { type = 'sine', vol = 0.3, at = 0, slide = 0, bus = sfxBus, attack = 0.004 } = {}) {
  if (!ctx) return; const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), gn = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + attack); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, { vol = 0.3, at = 0, freq = 1200, q = 1, type = 'bandpass', bus = sfxBus, slide = 0 } = {}) {
  if (!ctx) return; const t = ctx.currentTime + at;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
  const gn = ctx.createGain(); gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(gn); gn.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
const note = (base, i) => base * Math.pow(2, SCALE[Math.min(SCALE.length - 1, i)] / 12);

export const sfx = {
  ui() { tone(520, 0.06, { type: 'square', vol: 0.06 }); tone(780, 0.05, { type: 'square', vol: 0.04, at: 0.03 }); },
  swap() { noise(0.05, { vol: 0.12, freq: 3200, q: 4 }); tone(340, 0.05, { type: 'triangle', vol: 0.08, slide: 1.3 }); },
  land() { noise(0.08, { vol: 0.12, freq: 500, q: 1.5 }); tone(110, 0.08, { type: 'sine', vol: 0.12, slide: 0.6 }); },
  match(chain) { const b = 220 * (1 + (chain - 1) * 0.12); tone(b, 0.25, { type: 'triangle', vol: 0.12 }); tone(b * 1.5, 0.25, { type: 'triangle', vol: 0.08, at: 0.02 }); noise(0.12, { vol: 0.1, freq: 5000, q: 6 }); },
  pop(k, chain) { const f = note(330, Math.min(10, k + (chain - 1) * 2)); tone(f, 0.12, { type: 'square', vol: 0.05 }); noise(0.18, { vol: 0.22, freq: 900, q: 0.8, slide: 0.3 }); tone(90, 0.18, { type: 'sine', vol: 0.22, slide: 0.5 }); },
  chain(n) { for (let i = 0; i < Math.min(n, 6); i++) tone(note(220, i * 2), 0.16, { type: 'sawtooth', vol: 0.05, at: i * 0.05 }); tone(55, 0.5, { type: 'sine', vol: 0.3, slide: 0.5 }); },
  detonate() { noise(1.3, { vol: 0.7, freq: 1800, q: 0.5, type: 'lowpass', slide: 0.08 }); tone(70, 1.1, { type: 'sine', vol: 0.6, slide: 0.35 }); tone(140, 0.4, { type: 'sawtooth', vol: 0.15, slide: 0.3 }); },
  slabDrop() { noise(0.35, { vol: 0.35, freq: 300, q: 0.7, type: 'lowpass' }); tone(60, 0.3, { type: 'sine', vol: 0.35, slide: 0.6 }); },
  crack() { for (let i = 0; i < 4; i++) noise(0.06, { vol: 0.18, freq: 2600 + i * 400, q: 3, at: i * 0.06 }); },
  open() { noise(0.4, { vol: 0.3, freq: 700, q: 0.7, slide: 0.4 }); },
  shift() { noise(0.04, { vol: 0.05, freq: 1800, q: 5 }); },
  drill() { noise(0.12, { vol: 0.08, freq: 160, q: 2 }); tone(48, 0.12, { type: 'sawtooth', vol: 0.06 }); },
  danger() { tone(880, 0.12, { type: 'square', vol: 0.07 }); tone(660, 0.12, { type: 'square', vol: 0.07, at: 0.14 }); },
  win() { [0, 4, 7, 12].forEach((s, i) => tone(196 * Math.pow(2, s / 12), 0.5, { type: 'sawtooth', vol: 0.07, at: i * 0.11 })); tone(98, 0.9, { type: 'sine', vol: 0.3, at: 0.1 }); },
  lose() { noise(1.6, { vol: 0.6, freq: 600, q: 0.6, type: 'lowpass', slide: 0.1 }); tone(80, 1.4, { type: 'sawtooth', vol: 0.12, slide: 0.4 }); },
  star(i) { tone(660 * Math.pow(2, i * 4 / 12), 0.22, { type: 'triangle', vol: 0.12 }); },
  buy() { tone(440, 0.08, { type: 'square', vol: 0.06 }); tone(660, 0.12, { type: 'square', vol: 0.06, at: 0.07 }); noise(0.1, { vol: 0.08, freq: 4000, q: 5, at: 0.07 }); },
};

// ---- music: a heavy, minimal loop. Kick, bass ostinato, metal hats; speeds up and adds layers with intensity.
const BASS = [0, 0, 12, 0, 3, 0, 10, 7];
function schedule() {
  if (!ctx || !musicOn) return;
  const spb = 60 / (tempo + intensity * 26) / 2; // eighth notes
  while (nextBeat < ctx.currentTime + 0.15) {
    const at = nextBeat - ctx.currentTime, i = beat % 16;
    if (i % 4 === 0) { tone(58, 0.22, { type: 'sine', vol: 0.5, at, slide: 0.45, bus: musBus }); noise(0.04, { vol: 0.1, freq: 120, at, bus: musBus }); }
    if (i % 8 === 4) noise(0.16, { vol: 0.22 + intensity * 0.1, freq: 1800, q: 0.9, at, bus: musBus });
    if (i % 2 === 1) noise(0.03, { vol: 0.06 + intensity * 0.04, freq: 7200, q: 8, at, bus: musBus });
    const bn = BASS[(beat >> 1) % 8];
    if (i % 2 === 0) tone(41.2 * Math.pow(2, bn / 12), spb * 1.8, { type: 'sawtooth', vol: 0.09, at, bus: musBus, attack: 0.01 });
    if (intensity > 0.5 && i % 2 === 0) tone(82.4 * Math.pow(2, bn / 12) * 2, spb * 0.8, { type: 'square', vol: 0.025, at, bus: musBus });
    if (beat % 64 === 60) noise(0.4, { vol: 0.08, freq: 3000, q: 12, at, bus: musBus, slide: 0.5 });
    nextBeat += spb; beat++;
  }
}
export function startMusic() { if (!init()) return; if (musicOn) return; musicOn = true; nextBeat = ctx.currentTime + 0.1; beat = 0; timer = setInterval(schedule, 50); }
export function stopMusic() { musicOn = false; if (timer) clearInterval(timer); timer = null; }
export function setIntensity(v) { intensity = Math.max(0, Math.min(1, v)); }
