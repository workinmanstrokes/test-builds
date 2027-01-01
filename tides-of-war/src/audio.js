// Synthesised sound: every effect is built from noise and oscillators, so there are no audio files.
export function createSfx(prefs) {
  let ctx = null, master = null, bus = null, amb = null, mus = null;
  const noise = (len) => { const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const env = (g, t, peak, dur, attack = 0.005) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
  const vary = () => 1 + (Math.random() * 2 - 1) * 0.08;
  function burst(type, freq, q, peak, dur, dest = bus) {
    const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise(dur + 0.05);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq * vary(); f.Q.value = q;
    const g = ctx.createGain(); env(g, t, peak, dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.05);
  }
  function tone(freq, peak, dur, type = 'sine', at = 0, to = null) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.8);
    env(g, t, peak, dur); o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  function ambient() {
    // Sea bed: low-passed noise that swells on a slow cycle, plus a thin wind hiss.
    const s = ctx.createBufferSource(); s.buffer = noise(4); s.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    const swell = ctx.createGain(); swell.gain.value = 0.06;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.035; lfo.connect(lg); lg.connect(swell.gain); lfo.start();
    s.connect(lp); lp.connect(swell); swell.connect(amb); s.start();
    const w = ctx.createBufferSource(); w.buffer = noise(3); w.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1800; hp.Q.value = 0.4;
    const wg = ctx.createGain(); wg.gain.value = 0.012; w.connect(hp); hp.connect(wg); wg.connect(amb); w.start();
  }
  // Music: a quiet shanty made up as it plays, in D dorian and three-four time. A bass note on the
  // downbeat, the chord on the off-beats, and a fiddle-like tune built from short phrases that repeat.
  const SCALE = [0, 2, 3, 5, 7, 9, 10], ROOT = 146.83;
  const hz = (deg) => ROOT * Math.pow(2, (SCALE[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7)) / 12);
  const MOTIFS = [[0, null, 2, 4, null, 2], [4, 5, 4, 2, 0, null], [7, null, 6, 4, null, null], [2, 4, 2, 0, -1, 0], [4, null, null, 2, null, 0], [0, 2, 4, 7, null, 4], [5, 4, 2, 4, null, null]];
  const CHORDS = [0, -1, 0, -3, 0, -1, -3, 0];
  function pluck(freq, t, dur, vol, type, out) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function startMusic() {
    if (mus || !ctx) return;
    const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(master); out.gain.setTargetAtTime(0.5, ctx.currentTime, 2.5);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.connect(out);
    const beat = 60 / 100; let next = ctx.currentTime + 0.3, bar = 0, phrase = [];
    const pick = () => Array.from({ length: 4 }, () => MOTIFS[Math.floor(Math.random() * MOTIFS.length)]);
    function scheduleBar(t, n) {
      const root = CHORDS[n % CHORDS.length], rest = n % 16 >= 14;
      pluck(hz(root - 7), t, beat * 2.6, 0.09, 'triangle', lp);
      for (const b of [1, 2]) for (const d of [2, 4]) pluck(hz(root + d - 7), t + b * beat, beat * 0.8, 0.025, 'sine', lp);
      if (n % 8 === 0) phrase = pick();
      if (rest) return;
      const motif = phrase[n % 4];
      motif.forEach((d, i) => { if (d === null) return; const f = hz(root + d); const at = t + i * beat / 2; pluck(f, at, beat * 0.55, 0.05, 'triangle', lp); pluck(f * 2, at, beat * 0.4, 0.012, 'sine', lp); });
    }
    const timer = setInterval(() => { if (!ctx || ctx.state !== 'running') return; if (next < ctx.currentTime) next = ctx.currentTime + 0.1; while (next < ctx.currentTime + 0.8) { scheduleBar(next, bar++); next += beat * 3; } }, 200);
    mus = { out, timer };
  }
  function stopMusic() {
    if (!mus) return; const m = mus; mus = null; clearInterval(m.timer);
    m.out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); setTimeout(() => m.out.disconnect(), 2500);
  }
  return {
    music(on) { if (on) startMusic(); else stopMusic(); },
    unlock() {
      if (!ctx) {
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
        master = ctx.createGain(); master.connect(ctx.destination);
        bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(master);
        amb = ctx.createGain(); amb.gain.value = 1; amb.connect(master);
        ambient();
        if (prefs.music) startMusic();
      }
      master.gain.value = prefs.sound ? 1 : 0;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    mute(on) { if (master) master.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.05); },
    duck(on) { if (amb) amb.gain.setTargetAtTime(on ? 0.35 : 1, ctx.currentTime, 0.1); },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    ok() { return !!ctx && prefs.sound; },
    boom(vol = 0.5) {
      if (!ctx) return; burst('lowpass', 480, 0.7, vol, 0.55);
      tone(90 * vary(), vol * 0.8, 0.35, 'sine', 0, 40);
    },
    splash() { if (ctx) burst('bandpass', 900, 0.8, 0.08, 0.3); },
    crunch(vol = 0.3) { if (!ctx) return; burst('lowpass', 1300, 1.2, vol, 0.22); tone(140 * vary(), vol * 0.7, 0.16, 'triangle', 0, 70); },
    blip() { if (ctx) tone(880 * vary(), 0.16, 0.12, 'sine', 0, 1320); },
    click() { if (ctx) burst('highpass', 2500, 0.7, 0.08, 0.03); },
    sting() { if (!ctx) return; [523, 659, 784].forEach((f, i) => tone(f, 0.11, 0.42, 'triangle', i * 0.12)); },
    bell(strikes) {
      if (!ctx) return;
      for (let i = 0; i < strikes; i++) for (const [r, v, len] of [[1, 0.12, 1.8], [2.76, 0.06, 1.1], [5.4, 0.03, 0.5]]) tone(620 * r, v, len, 'sine', i * 0.38);
    },
    coin(n = 1) { if (!ctx) return; for (let i = 0; i < Math.min(n, 5); i++) { tone(1568 * vary(), 0.07, 0.18, 'triangle', i * 0.06); tone(2093 * vary(), 0.05, 0.22, 'sine', i * 0.06 + 0.03); } },
    plop() { if (!ctx) return; tone(420 * vary(), 0.16, 0.16, 'sine', 0, 160); burst('bandpass', 1400, 1.4, 0.06, 0.18); },
    tick() { if (ctx) burst('highpass', 3800, 2, 0.035, 0.02); },
    snap() { if (!ctx) return; burst('highpass', 2200, 1, 0.14, 0.08); tone(300, 0.08, 0.2, 'sawtooth', 0, 90); },
    fanfare() { if (!ctx) return; [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.1, 0.5, 'triangle', i * 0.1)); },
    gull() { if (!ctx) return; const t = vary(); tone(1700 * t, 0.025, 0.28, 'sine', 0, 1100 * t); tone(1600 * t, 0.02, 0.22, 'sine', 0.3, 1050 * t); },
    creak() { if (ctx) tone(95 * vary(), 0.05, 0.6, 'sawtooth', 0, 70); },
  };
}
