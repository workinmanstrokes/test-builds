/* All sound is synthesised at run time: no audio files. */
(function (g) {
  'use strict';
  var MR = g.MR;
  function Sound() { this.ctx = null; this.sfx = 0.8; this.music = 0.5; this.last = {}; this.scene = ''; }
  var P = Sound.prototype;
  P.unlock = function () {
    if (!this.ctx) {
      var AC = g.AudioContext || g.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { return; }
      var c = this.ctx, n = c.sampleRate * 2, d;
      this.noise = c.createBuffer(1, n, c.sampleRate); d = this.noise.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.out = c.createGain(); this.mus = c.createGain(); this.amb = c.createGain();
      var lim = c.createDynamicsCompressor();
      this.out.connect(lim); this.mus.connect(lim); this.amb.connect(this.out); lim.connect(c.destination);
      this.volumes(this.sfx, this.music);
      this.setScene(this.scene, this.weather);
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  };
  P.suspend = function () { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); };
  P.volumes = function (s, m) { this.sfx = s; this.music = m; if (this.ctx) { this.out.gain.value = s; this.mus.gain.value = m * 0.5; } };
  P.burst = function (dur, type, f0, f1, vol, q, delay) {
    var c = this.ctx, t = c.currentTime + (delay || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain();
    s.buffer = this.noise; f.type = type; f.Q.value = q || 0.7;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(a); a.connect(this.out); s.start(t, Math.random() * 1.5, dur + 0.05);
  };
  P.tone = function (type, f0, f1, dur, vol, delay, bus) {
    var c = this.ctx, t = c.currentTime + (delay || 0), o = c.createOscillator(), a = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(vol, t + 0.008); a.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    o.connect(a); a.connect(bus || this.out); o.start(t); o.stop(t + dur + 0.03);
  };
  /* v: 0..1 loudness from distance */
  P.play = function (k, v) {
    if (!this.ctx || this.ctx.state !== 'running' || this.sfx <= 0) return;
    v = v === undefined ? 1 : v;
    if (v < 0.04) return;
    var now = this.ctx.currentTime, gap = { clang: 0.06, flame: 0.15, engine: 0.2, tick: 0.05, shot: 0.03, boom: 0.06, puff: 0.07, hit: 0.05, step: 0.1 }[k] || 0.02;
    if (this.last[k] && now - this.last[k] < gap) return;
    this.last[k] = now;
    switch (k) {
      case 'rifle': this.burst(0.05, 'highpass', 2600, 900, 0.5 * v); this.burst(0.28, 'lowpass', 1900, 160, 0.75 * v); this.tone('triangle', 170, 45, 0.12, 0.5 * v); break;
      case 'pistol': this.burst(0.15, 'lowpass', 2600, 300, 0.55 * v); this.tone('triangle', 230, 70, 0.08, 0.35 * v); break;
      case 'shotgun': this.burst(0.4, 'lowpass', 1500, 110, 1.0 * v); this.tone('sine', 120, 38, 0.2, 0.7 * v); this.burst(0.05, 'bandpass', 1800, 1400, 0.3 * v, 3, 0.36); break;
      case 'smg': this.burst(0.09, 'lowpass', 2300, 380, 0.45 * v); this.tone('triangle', 200, 80, 0.05, 0.25 * v); break;
      case 'lmg': this.burst(0.13, 'lowpass', 1700, 220, 0.6 * v); this.tone('triangle', 140, 55, 0.08, 0.4 * v); break;
      case 'boom': this.burst(1.1, 'lowpass', 900, 45, 1.25 * v); this.tone('sine', 95, 26, 0.7, 1.0 * v); this.burst(0.5, 'highpass', 1400, 3000, 0.12 * v, 0.7, 0.12); break;
      case 'incoming': this.tone('sine', 1500, 420, 1.7, 0.13 * v); break;
      case 'whistle': this.tone('square', 2350, 2300, 0.5, 0.06 * v); this.tone('square', 2480, 2440, 0.5, 0.05 * v); break;
      case 'flare': this.burst(0.7, 'bandpass', 700, 2600, 0.25 * v, 2); break;
      case 'reload': this.burst(0.04, 'bandpass', 2400, 1800, 0.4 * v, 4); this.burst(0.05, 'bandpass', 1500, 1100, 0.4 * v, 4, 0.18); break;
      case 'loaded': this.burst(0.04, 'bandpass', 3000, 2100, 0.45 * v, 5); this.burst(0.05, 'bandpass', 1700, 1500, 0.45 * v, 5, 0.09); break;
      case 'empty': this.burst(0.03, 'bandpass', 3300, 3000, 0.9 * v, 6); this.tone('square', 420, 380, 0.03, 0.03 * v); break;
      case 'puff': this.burst(0.09, 'lowpass', 900, 220, 0.18 * v); break;
      case 'hit': this.burst(0.1, 'lowpass', 700, 180, 0.4 * v); break;
      case 'hurt': this.tone('sine', 130, 55, 0.18, 0.7 * v); this.burst(0.12, 'lowpass', 1000, 200, 0.4 * v); break;
      case 'stab': this.burst(0.12, 'bandpass', 900, 300, 0.6 * v, 1.5); break;
      case 'step': this.burst(0.07, 'lowpass', 420, 160, 0.22 * v); break;
      case 'pick': this.tone('triangle', 520, 520, 0.09, 0.2 * v); this.tone('triangle', 780, 780, 0.14, 0.2 * v, 0.08); break;
      case 'done': this.tone('triangle', 392, 392, 0.22, 0.22 * v); this.tone('triangle', 494, 494, 0.22, 0.22 * v, 0.14); this.tone('triangle', 587, 587, 0.5, 0.24 * v, 0.28); break;
      case 'win': [294, 392, 494, 587, 784].forEach(function (f, i) { this.tone('triangle', f, f, 0.7, 0.2, i * 0.17); }, this); break;
      case 'lose': [330, 294, 247, 196].forEach(function (f, i) { this.tone('triangle', f, f * 0.99, 0.9, 0.2, i * 0.3); }, this); break;
      case 'clang': this.tone('square', 2100, 1500, 0.12, 0.1 * v); this.tone('triangle', 3300, 2900, 0.2, 0.12 * v); break;
      case 'flame': this.burst(0.34, 'bandpass', 500, 1100, 0.5 * v, 0.6); this.burst(0.3, 'lowpass', 300, 120, 0.4 * v); break;
      case 'spot': this.tone('square', 1180, 1180, 0.05, 0.08 * v); this.tone('square', 1180, 1180, 0.05, 0.08 * v, 0.09); this.burst(0.12, 'bandpass', 2400, 1800, 0.12 * v, 0.2); break;
      case 'thump': this.tone('sine', 150, 48, 0.22, 0.7 * v); this.burst(0.16, 'lowpass', 600, 120, 0.5 * v); break;
      case 'cannon': this.burst(0.6, 'lowpass', 1300, 60, 1.1 * v); this.tone('sine', 110, 30, 0.4, 0.9 * v); break;
      case 'engine': this.tone('sawtooth', 46, 41, 0.3, 0.13 * v); this.burst(0.2, 'lowpass', 220, 90, 0.22 * v); break;
      case 'tick': this.burst(0.025, 'bandpass', 2600, 2200, 0.5 * v, 5); this.tone('triangle', 1900, 1500, 0.045, 0.1 * v); break;
      case 'kill': this.burst(0.05, 'bandpass', 1500, 900, 0.6 * v, 4); this.tone('triangle', 660, 520, 0.11, 0.2 * v); this.tone('sine', 190, 80, 0.14, 0.28 * v); break;
      case 'medal': this.tone('triangle', 784, 784, 0.5, 0.2 * v); this.tone('sine', 1568, 1568, 0.7, 0.08 * v, 0.02); this.burst(0.05, 'bandpass', 2200, 1600, 0.35 * v, 4); break;
      case 'tap': this.burst(0.03, 'bandpass', 1500, 1200, 0.4 * v, 3); this.tone('triangle', 880, 660, 0.035, 0.07 * v); break;
      case 'thunder': this.burst(2.2, 'lowpass', 300, 40, 0.8 * v); break;
      case 'wire': this.burst(0.06, 'bandpass', 4200, 3500, 0.12 * v, 9); break;
    }
  };
  P.setScene = function (scene, weather) {
    this.scene = scene; this.weather = weather;
    if (!this.ctx) return;
    if (this.loop) { try { this.loop.stop(); } catch (e) { /* already stopped */ } this.loop = null; }
    clearInterval(this.timer);
    var c = this.ctx, self = this;
    if (scene === 'battle') {
      var s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true;
      var wet = weather === 'rain' || weather === 'storm';
      f.type = wet ? 'highpass' : 'lowpass'; if (weather === 'none') { this.amb.gain.value = 0.05; } f.frequency.value = wet ? 2400 : 190; this.amb.gain.value = wet ? (weather === 'storm' ? 0.07 : 0.045) : 0.1;
      s.connect(f); f.connect(this.amb); s.start(); this.loop = s;
      this.timer = setInterval(function () { if (c.state === 'running' && Math.random() < 0.5) { self.burst(1.6, 'lowpass', 170, 35, 0.22 + Math.random() * 0.2); } }, 2600);
    } else if (scene === 'menu') {
      var step = 0, bass = [146.8, 110, 130.8, 98], tune = [293.7, 0, 349.2, 440, 0, 392, 349.2, 0, 293.7, 0, 261.6, 293.7, 0, 0, 220, 0];
      var tick = function () {
        if (c.state !== 'running' || self.music <= 0) return;
        if (step % 4 === 0) { var b = bass[(step / 4) % 4]; self.tone('sine', b, b, 3.4, 0.32, 0, self.mus); self.tone('triangle', b * 1.5, b * 1.5, 3.2, 0.09, 0, self.mus); }
        var n = tune[step % 16];
        if (n && (step % 32 < 16 || Math.random() < 0.7)) { self.tone('triangle', n, n, 1.5, 0.2, 0, self.mus); self.tone('sine', n * 2, n * 2, 0.9, 0.05, 0.01, self.mus); }
        step++;
      };
      this.timer = setInterval(tick, 780);
    }
  };
  MR.Sound = Sound;
})(typeof globalThis !== 'undefined' ? globalThis : this);
