// All sound is made in code with the Web Audio API: sea, rain, foghorn, bells and thunder.
const SCALE = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880];

export class Sound {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.lockN = 0;
    this.padT = 2;
    this.padI = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch (e) {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.on ? 0.9 : 0;
    this.master.connect(c.destination);
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -18;
    this.comp.ratio.value = 3;
    this.comp.connect(this.master);
    this.out = this.comp;
    this.verb = c.createConvolver();
    this.verb.buffer = this.impulse(3);
    this.verbGain = c.createGain();
    this.verbGain.gain.value = 0.4;
    this.verb.connect(this.verbGain);
    this.verbGain.connect(this.out);
    this.white = this.noise(2, false);
    this.brown = this.noise(4, true);
    this.startSea();
    this.startRain();
    this.startSweep();
  }

  setOn(v) {
    this.on = v;
    if (this.master) this.master.gain.setTargetAtTime(v ? 0.9 : 0, this.ctx.currentTime, 0.05);
  }
  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  get ok() {
    return !!this.ctx && this.on;
  }

  noise(sec, brown) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }
  impulse(sec) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }
  loop(buf) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start();
    return s;
  }

  startSea() {
    const c = this.ctx;
    const src = this.loop(this.brown);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    this.seaGain = c.createGain();
    this.seaGain.gain.value = 0.2;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoG = c.createGain();
    lfoG.gain.value = 0.09;
    lfo.connect(lfoG);
    lfoG.connect(this.seaGain.gain);
    lfo.start();
    src.connect(lp);
    lp.connect(this.seaGain);
    this.seaGain.connect(this.out);
  }
  startRain() {
    const c = this.ctx;
    const src = this.loop(this.white);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1500;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7000;
    this.rainGain = c.createGain();
    this.rainGain.gain.value = 0;
    src.connect(hp);
    hp.connect(lp);
    lp.connect(this.rainGain);
    this.rainGain.connect(this.out);
  }
  startSweep() {
    const c = this.ctx;
    const src = this.loop(this.white);
    this.sweepBp = c.createBiquadFilter();
    this.sweepBp.type = 'bandpass';
    this.sweepBp.frequency.value = 700;
    this.sweepBp.Q.value = 0.9;
    this.sweepGain = c.createGain();
    this.sweepGain.gain.value = 0;
    src.connect(this.sweepBp);
    this.sweepBp.connect(this.sweepGain);
    this.sweepGain.connect(this.out);
  }

  setStorm(v) {
    if (!this.ctx) return;
    this.rainGain.gain.setTargetAtTime(0.16 * v, this.ctx.currentTime, 0.8);
    this.seaGain.gain.setTargetAtTime(0.2 + 0.12 * v, this.ctx.currentTime, 0.8);
  }
  setSweep(vel) {
    if (!this.ctx) return;
    const a = Math.min(0.09, Math.abs(vel) * 0.022);
    this.sweepGain.gain.setTargetAtTime(a, this.ctx.currentTime, 0.06);
    this.sweepBp.frequency.setTargetAtTime(600 + Math.min(900, Math.abs(vel) * 260), this.ctx.currentTime, 0.08);
  }
  quiet() {
    if (!this.ctx) return;
    this.sweepGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
  }

  // slow soft chords under the sea, one every few seconds
  tick(dt, active) {
    if (!this.ok || !active) return;
    this.padT -= dt;
    if (this.padT <= 0) {
      this.padT = 7 + Math.random() * 3;
      const chords = [[146.83, 220, 277.18, 329.63], [130.81, 196, 246.94, 293.66], [110, 164.81, 220, 261.63], [123.47, 185, 246.94, 293.66]];
      const ch = chords[this.padI++ % chords.length];
      const c = this.ctx, t = c.currentTime;
      for (const f of ch) {
        const o = c.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.detune.value = (Math.random() - 0.5) * 8;
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        const g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.018, t + 2.5);
        g.gain.linearRampToValueAtTime(0, t + 8);
        o.connect(lp);
        lp.connect(g);
        g.connect(this.out);
        g.connect(this.verb);
        o.start(t);
        o.stop(t + 8.2);
      }
    }
  }

  bell(f, vol = 0.2, dur = 1.6, delay = 0) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + delay;
    const parts = [[1, 1], [2.0, 0.35], [2.76, 0.3], [5.4, 0.12]];
    const bus = c.createGain();
    bus.gain.value = vol;
    bus.connect(this.out);
    bus.connect(this.verb);
    for (const [r, a] of parts) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * r;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(a, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (r * 0.6 + 0.4));
      o.connect(g);
      g.connect(bus);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
  }
  pluck(f, vol, delay = 0, type = 'triangle') {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g);
    g.connect(this.out);
    g.connect(this.verb);
    o.start(t);
    o.stop(t + 1);
  }

  lock() {
    this.bell(SCALE[this.lockN++ % 5 + 2], 0.12, 1.3);
  }
  dock(combo) {
    const i = Math.min(combo - 1, 5);
    const f = SCALE[i + 2];
    this.pluck(f, 0.12);
    this.pluck(f * 1.5, 0.09, 0.09);
    if (combo >= 3) this.bell(f * 2, 0.05, 1.2, 0.18);
  }
  leave() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(247, t);
    o.frequency.exponentialRampToValueAtTime(165, t + 0.7);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(g);
    g.connect(this.out);
    g.connect(this.verb);
    o.start(t);
    o.stop(t + 0.9);
  }
  foghorn(delay = 0) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + delay;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 2.5;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.35);
    g.gain.setValueAtTime(0.16, t + 1.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    lp.connect(g);
    g.connect(this.out);
    const send = c.createGain();
    send.gain.value = 1.4;
    g.connect(send);
    send.connect(this.verb);
    for (const f of [82.4, 123.5]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.3);
      o.connect(lp);
      o.start(t);
      o.stop(t + 3.1);
    }
  }
  thunder() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.brown;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, t);
    lp.frequency.exponentialRampToValueAtTime(70, t + 3);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.6);
    g.gain.linearRampToValueAtTime(0.4, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    s.connect(lp);
    lp.connect(g);
    g.connect(this.out);
    g.connect(this.verb);
    s.start(t, Math.random() * 0.5);
    s.stop(t + 3.4);
  }
  lampOut() {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    for (let i = 0; i < 5; i++) {
      const s = c.createBufferSource();
      s.buffer = this.white;
      const g = c.createGain();
      const tt = t + i * 0.09 + Math.random() * 0.04;
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.exponentialRampToValueAtTime(0.08, tt + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.05);
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2500;
      s.connect(hp);
      hp.connect(g);
      g.connect(this.out);
      s.start(tt, Math.random());
      s.stop(tt + 0.08);
    }
    this.bell(196, 0.08, 2.5, 0.4);
  }
  ui() {
    this.pluck(880, 0.05, 0, 'sine');
  }
  fanfare(stars) {
    const notes = [587.33, 739.99, 880, 1174.66];
    for (let i = 0; i < Math.max(2, stars + 1); i++) this.bell(notes[i], 0.13, 1.8, i * 0.16);
  }
  soft() {
    this.bell(392, 0.08, 1.8);
    this.bell(293.66, 0.06, 1.8, 0.2);
  }
}
