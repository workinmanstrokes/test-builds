/* Touch, mouse and keyboard, merged into the plain input object the simulation reads. */
(function (g) {
  'use strict';
  var MR = g.MR;
  function Input(el) {
    this.el = el; this.stick = null; this.fire = null; this.bomb = null; this.useId = null; this.keys = {}; this.mouse = null; this.once = {}; this.active = false; this.touch = false;
    this.bind();
  }
  var P = Input.prototype;
  P.clear = function () {
    this.stick = this.fire = this.bomb = this.useId = null; this.keys = {}; this.once = {}; if (this.mouse) this.mouse.down = false;
    var e = this.el; e.knob.style.transform = ''; e.base.classList.remove('on'); e.base.style.left = e.base.style.top = '';
    [e.fire, e.bomb, e.use].forEach(function (b) { b.classList.remove('on'); });
  };
  /* pointer position in the game's own pixels; main.js sets MR.scale when a browser lays the page out wider than the phone */
  MR.scale = 1;
  function px(ev) { return ev.clientX / MR.scale; }
  function py(ev) { return ev.clientY / MR.scale; }
  P.bind = function () {
    var self = this, e = this.el;
    function hold(b, down, move, up) {
      b.addEventListener('pointerdown', function (ev) { ev.preventDefault(); if (!self.active) return; self.touch = ev.pointerType !== 'mouse' || self.touch; try { b.setPointerCapture(ev.pointerId); } catch (x) { /* synthetic pointer */ } b.classList.add('on'); down(ev); });
      if (move) b.addEventListener('pointermove', move);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { b.addEventListener(n, function (ev) { up(ev, n !== 'pointerup'); }); });
    }
    /* floating stick: appears where the thumb lands */
    e.pad.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); if (!self.active || self.stick || ev.pointerType === 'mouse') return; self.touch = true;
      try { e.pad.setPointerCapture(ev.pointerId); } catch (x) { /* synthetic pointer */ }
      var r = e.pad.getBoundingClientRect(); self.stick = { id: ev.pointerId, x0: px(ev), y0: py(ev), x: 0, y: 0 };
      e.base.style.left = px(ev) - r.left / MR.scale + 'px'; e.base.style.top = py(ev) - r.top / MR.scale + 'px'; e.base.classList.add('on');
    });
    e.pad.addEventListener('pointermove', function (ev) {
      var s = self.stick; if (!s || s.id !== ev.pointerId) return;
      var dx = px(ev) - s.x0, dy = py(ev) - s.y0, d = Math.sqrt(dx * dx + dy * dy), m = 46, dead = 6;
      /* the base trails the thumb, so reversing direction never means dragging all the way back */
      if (d > m) { s.x0 += dx * (d - m) / d; s.y0 += dy * (d - m) / d; dx *= m / d; dy *= m / d; d = m; var r = e.pad.getBoundingClientRect(); e.base.style.left = s.x0 - r.left / MR.scale + 'px'; e.base.style.top = s.y0 - r.top / MR.scale + 'px'; }
      /* full speed at two thirds of the travel, no jump at the edge of the dead zone */
      var k = d <= dead ? 0 : Math.min(1, 0.25 + 0.75 * (d - dead) / (m * 0.66 - dead)) / d;
      s.x = dx * k; s.y = dy * k; e.knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { e.pad.addEventListener(n, function (ev) { if (self.stick && self.stick.id === ev.pointerId) { self.stick = null; e.knob.style.transform = ''; e.base.classList.remove('on'); e.base.style.left = e.base.style.top = ''; } }); });
    hold(e.fire, function (ev) { self.fire = { id: ev.pointerId, x0: px(ev), y0: py(ev), a: null }; self.once.tap = true; }, function (ev) {
      var f = self.fire; if (!f || f.id !== ev.pointerId) return;
      var dx = px(ev) - f.x0, dy = py(ev) - f.y0, d = Math.sqrt(dx * dx + dy * dy), m = 52;
      if (d > m) { f.x0 += dx * (d - m) / d; f.y0 += dy * (d - m) / d; }
      if (d > 18) { var a = Math.atan2(dy, dx); f.a = f.a === null ? a : f.a + MR.angDiff(f.a, a) * 0.6; } else if (d < 9) f.a = null;
    }, function (ev) { if (self.fire && self.fire.id === ev.pointerId) { self.fire = null; e.fire.classList.remove('on'); } });
    hold(e.bomb, function (ev) { self.bomb = { id: ev.pointerId, x0: px(ev), y0: py(ev), v: null }; }, function (ev) {
      var b = self.bomb; if (!b || b.id !== ev.pointerId) return; var dx = px(ev) - b.x0, dy = py(ev) - b.y0, d = Math.sqrt(dx * dx + dy * dy); b.v = d > 16 ? { x: dx / d * Math.min(240, d * 2.4), y: dy / d * Math.min(240, d * 2.4) } : null; if (b.v) b.out = 1;
      e.bomb.classList.toggle('cancel', !!b.out && !b.v);
    }, function (ev, cancel) { var b = self.bomb; if (!b || b.id !== ev.pointerId) return; e.bomb.classList.remove('cancel'); if (!cancel && (b.v || !b.out)) self.once.nade = b.v || true; /* dragged back onto the button: keep the pin in */ self.bomb = null; e.bomb.classList.remove('on'); });
    hold(e.use, function (ev) { self.useId = ev.pointerId; }, null, function (ev) { if (self.useId === ev.pointerId) { self.useId = null; e.use.classList.remove('on'); } });
    [[e.reload, 'reload'], [e.swap, 'swap'], [e.order, 'order']].forEach(function (p) { hold(p[0], function () { self.once[p[1]] = true; }, null, function () { p[0].classList.remove('on'); }); });
    /* desktop */
    g.addEventListener('keydown', function (ev) {
      var k = ev.code; if (!self.active) return; if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyR', 'KeyE', 'KeyG', 'KeyQ', 'KeyF'].indexOf(k) < 0) return;
      ev.preventDefault(); if (!ev.repeat) { if (k === 'KeyR') self.once.reload = true; if (k === 'KeyQ') self.once.swap = true; if (k === 'KeyF') self.once.order = true; if (k === 'KeyG') self.once.nade = true; if (k === 'Space') self.once.tap = true; } self.keys[k] = true;
    });
    g.addEventListener('keyup', function (ev) { self.keys[ev.code] = false; });
    g.addEventListener('blur', function () { self.clear(); });
    var cv = e.canvasArea;
    cv.addEventListener('pointermove', function (ev) { if (ev.pointerType === 'mouse') { self.mouse = self.mouse || {}; self.mouse.x = px(ev); self.mouse.y = py(ev); self.mouse.live = true; } });
    cv.addEventListener('pointerdown', function (ev) { if (ev.pointerType === 'mouse' && self.active && !(ev.target.closest && ev.target.closest('button'))) { ev.preventDefault(); self.touch = false; self.mouse = { x: px(ev), y: py(ev), down: ev.button === 0, live: true }; if (ev.button === 0) self.once.tap = true; if (ev.button === 2) self.once.nade = 'mouse'; } });
    g.addEventListener('pointerup', function (ev) { if (ev.pointerType === 'mouse' && self.mouse) self.mouse.down = false; });
  };
  P.read = function (ren, player, assist) {
    var k = this.keys, o = { mx: 0, my: 0, fire: false, aim: null, noAssist: !assist, use: this.useId !== null || !!k.KeyE };
    if (this.stick) { o.mx = this.stick.x; o.my = this.stick.y; }
    else { o.mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0); o.my = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0); }
    if (this.fire) { o.fire = true; o.aim = this.fire.a; }
    if (k.Space) o.fire = true;
    if (this.mouse && this.mouse.live && !this.touch && !this.fire) {
      var w = ren.toWorld(this.mouse.x, this.mouse.y); o.aim = Math.atan2(w.y - player.y, w.x - player.x); if (this.mouse.down) o.fire = true;
      if (this.once.nade) { this.once.nade = { x: w.x - player.x, y: w.y - player.y }; }
    }
    if (this.once.nade === 'mouse') this.once.nade = true;
    for (var q in this.once) o[q] = this.once[q];
    this.once = {}; this.view = { aim: this.fire && this.fire.a !== null ? this.fire.a : null, bomb: this.bomb && this.bomb.v ? this.bomb.v : null };
    return o;
  };
  MR.Input = Input;
})(typeof globalThis !== 'undefined' ? globalThis : this);
