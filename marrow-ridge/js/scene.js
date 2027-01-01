/* Title backdrop and the campaign trench map. */
(function (g) {
  'use strict';
  var MR = g.MR, H = MR.hash, PI2 = Math.PI * 2;
  function Scene(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.t = 0; this.flare = { t: 0, x: 0.7 }; this.flash = []; this.next = 1; }
  Scene.prototype.resize = function (w, h, d) { d = Math.min(2, d || 1); this.w = w; this.h = h; this.d = d; this.cv.width = w * d; this.cv.height = h * d; };
  Scene.prototype.draw = function (dt) {
    var c = this.c, w = this.w, h = this.h, hz = h * 0.5, i, x, y, q; if (!w) return; this.t += dt; var t = this.t;
    c.setTransform(this.d, 0, 0, this.d, 0, 0);
    var f = this.flare; f.t += dt; if (f.t > 11) { f.t = 0; f.x = 0.2 + Math.random() * 0.65; } var fl = f.t < 1.4 ? 0 : f.t < 7.5 ? Math.min(1, (f.t - 1.4) * 4) * (0.86 + 0.14 * Math.sin(t * 23)) * Math.min(1, (7.5 - f.t)) : 0;
    q = c.createLinearGradient(0, 0, 0, hz + 20); q.addColorStop(0, '#141d21'); q.addColorStop(0.45, '#2b3a3d'); q.addColorStop(0.8, '#6d6b4f'); q.addColorStop(1, '#a88c51'); c.fillStyle = q; c.fillRect(0, 0, w, h);
    for (i = 0; i < 9; i++) { x = ((H(i, 1, 1) * w * 1.6 + t * (3 + i * 0.7)) % (w * 1.6)) - w * 0.3; y = h * (0.06 + H(i, 2, 1) * 0.4); c.fillStyle = i % 2 ? 'rgba(18,25,28,.32)' : 'rgba(140,128,92,.13)'; c.beginPath(); c.ellipse(x, y, w * (0.24 + H(i, 3, 1) * 0.25), h * (0.015 + H(i, 4, 1) * 0.025), 0, 0, PI2); c.fill(); }
    this.next -= dt; if (this.next < 0) { this.next = 0.5 + Math.random() * 2.4; this.flash.push({ x: Math.random() * w, t: 0 }); }
    this.flash = this.flash.filter(function (a) { a.t += dt; if (a.t > 0.5) return false; var k = 1 - a.t / 0.5, r = c.createRadialGradient(a.x, hz, 0, a.x, hz, w * 0.36); r.addColorStop(0, 'rgba(255,206,120,' + 0.75 * k + ')'); r.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = r; c.fillRect(0, hz - w * 0.36, w, w * 0.36); return true; });
    function ridge(base, amp, col, seed) { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (var x = 0; x <= w; x += 6) c.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x * 0.011 * (400 / w) + seed)) - H(Math.floor(x / 6), seed, 2) * amp * 0.16); c.lineTo(w, h); c.fill(); }
    ridge(hz + 8, h * 0.085, '#4a4c3d', 2.1);
    if (fl > 0 || f.t < 1.4) { var fy = f.t < 1.4 ? MR.lerp(hz, h * 0.4, Math.sin(f.t / 1.4 * 1.57)) : h * 0.4 + (f.t - 1.4) * 9, fx = f.x * w; if (fl > 0) { q = c.createRadialGradient(fx, fy, 0, fx, fy, w * 0.75); q.addColorStop(0, 'rgba(255,246,208,' + 0.72 * fl + ')'); q.addColorStop(0.12, 'rgba(255,228,160,' + 0.34 * fl + ')'); q.addColorStop(1, 'rgba(255,220,150,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h); } c.fillStyle = '#fffbe6'; c.beginPath(); c.arc(fx, fy, fl > 0 ? 3.4 : 1.8, 0, PI2); c.fill(); }
    ridge(hz + 34, h * 0.05, '#2f3229', 4.4);
    for (i = 0; i < 7; i++) { x = w * (0.04 + i * 0.155 + H(i, 9, 1) * 0.05); y = hz + 18 + H(i, 5, 1) * 14; var th = h * (0.05 + H(i, 6, 1) * 0.07); c.strokeStyle = '#1f231d'; c.lineCap = 'round'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(x, y + 14); c.lineTo(x + 3, y - th); c.stroke(); c.lineWidth = 1.7; c.beginPath(); c.moveTo(x + 1, y - th * 0.4); c.lineTo(x - 11, y - th * 0.72); c.moveTo(x + 2, y - th * 0.62); c.lineTo(x + 13, y - th * 0.95); c.stroke(); }
    q = c.createLinearGradient(0, hz, 0, h); q.addColorStop(0, '#24271f'); q.addColorStop(1, '#0f1210'); c.fillStyle = q; c.beginPath(); c.moveTo(0, h); for (x = 0; x <= w + 8; x += 8) c.lineTo(x, hz + 52 + Math.sin(x * 0.03) * 4 + H(x, 1, 7) * 5); c.lineTo(w, h); c.fill();
    c.strokeStyle = '#171a15'; for (var r = 0; r < 2; r++) { y = hz + 50 + r * 21; c.lineWidth = 2.4 + r; for (x = -10; x < w + 40; x += 46 + r * 14) { c.beginPath(); c.moveTo(x, y + 10); c.lineTo(x + 13, y - 19 - r * 5); c.moveTo(x + 13, y + 10); c.lineTo(x, y - 19 - r * 5); c.stroke(); } c.lineWidth = 0.9 + r * 0.3; c.beginPath(); for (i = 0; i < w * 1.1; i += 2.2) { var px = i + Math.cos(i * 0.42) * 8, py = y - 7 - r * 3 + Math.sin(i * 0.42) * (9 + r * 2); if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.stroke(); }
    /* three men on the fire step */
    var ly = h * 0.635; c.fillStyle = '#0b0e0c'; c.fillRect(0, ly + 16, w, h);
    [[0.2, 1, 0], [0.47, 1.1, 1], [0.8, 0.96, 0]].forEach(function (m, n) {
      var s = Math.min(1.5, h / 640) * m[1], b = Math.sin(t * 1.1 + n * 2) * 1.2; c.save(); c.translate(m[0] * w, ly + 20 + b); c.scale(m[2] ? -s : s, s); c.fillStyle = c.strokeStyle = '#0b0e0c';
      c.beginPath(); c.moveTo(-25, 12); c.quadraticCurveTo(-25, -32, -9, -37); c.lineTo(9, -37); c.quadraticCurveTo(25, -31, 25, 12); c.fill(); c.beginPath(); c.arc(1, -47, 10, 0, PI2); c.fill(); c.beginPath(); c.ellipse(1, -52, 21, 4.6, -0.05, 0, PI2); c.fill(); c.beginPath(); c.arc(1, -53, 12, Math.PI, 0); c.fill();
      c.lineWidth = 4.4; c.beginPath(); c.moveTo(18, 5); c.lineTo(33, -80); c.stroke(); c.lineWidth = 1.6; c.beginPath(); c.moveTo(33, -78); c.lineTo(38, -106); c.stroke();
      c.strokeStyle = 'rgba(214,190,120,' + (0.25 + fl * 0.5) + ')'; c.lineWidth = 1.2; c.beginPath(); c.arc(1, -53, 12, 3.6, 5.6); c.stroke(); c.beginPath(); c.moveTo(-20, -53.5); c.lineTo(-10, -56); c.stroke(); c.restore();
    });
    for (x = -14, i = 0; x < w + 20; x += 33, i++) { c.save(); c.translate(x + 16, ly + 20 + H(i, 3, 3) * 5); c.rotate((H(i, 4, 3) - 0.5) * 0.18); c.fillStyle = '#12160f'; MR.rr(c, -18, -9, 36, 18, 8); c.fill(); c.fillStyle = 'rgba(196,172,110,' + (0.08 + fl * 0.17) + ')'; MR.rr(c, -14, -8, 26, 4, 2); c.fill(); c.restore(); }
    /* timber wall of the trench, lit by one lantern */
    var ty = ly + 34, lx = w * 0.64, lf = 0.86 + 0.1 * Math.sin(t * 7) + 0.05 * Math.sin(t * 17), pw = 27;
    for (x = 0, i = 0; x < w; x += pw, i++) { var k0 = Math.max(0, 1 - Math.abs(x + pw / 2 - lx) / (w * 0.52)) * lf, sh = 0.7 + H(i, 8, 3) * 0.5; c.fillStyle = 'rgb(' + Math.round((20 + 92 * k0 * k0) * sh) + ',' + Math.round((19 + 60 * k0 * k0) * sh) + ',' + Math.round((14 + 28 * k0 * k0) * sh) + ')'; c.fillRect(x, ty, pw - 1.6, h - ty); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + 6 + H(i, 9, 3) * 12, ty, 1.2, h - ty); }
    c.fillStyle = 'rgba(6,7,5,.75)'; c.fillRect(0, ty, w, 5); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, ty + h * 0.085, w, 7); c.fillStyle = 'rgba(210,150,80,' + 0.1 * lf + ')'; c.fillRect(0, ty + h * 0.085 - 1.500, w, 1.500);
    q = c.createRadialGradient(lx, ty + 30, 0, lx, ty + 30, w * 0.42); q.addColorStop(0, 'rgba(255,190,96,' + 0.42 * lf + ')'); q.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = q; c.fillRect(0, ly - 30, w, h * 0.36);
    /* the lantern hangs from a post above the parapet, clear of the menu */
    var ny = ty - 58; q = c.createRadialGradient(lx, ny + 27, 0, lx, ny + 27, 74); q.addColorStop(0, 'rgba(255,205,120,' + 0.5 * lf + ')'); q.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = q; c.fillRect(lx - 76, ny - 49, 152, 152);
    c.strokeStyle = '#17130c'; c.lineWidth = 5; c.beginPath(); c.moveTo(lx + 17, ty + 4); c.lineTo(lx + 17, ny - 5); c.stroke(); c.lineWidth = 3; c.beginPath(); c.moveTo(lx + 19, ny - 1); c.lineTo(lx - 3, ny - 1); c.moveTo(lx, ny - 1); c.lineTo(lx, ny + 14); c.stroke();
    c.fillStyle = '#17130c'; MR.rr(c, lx - 9, ny + 13, 18, 27, 3); c.fill(); c.fillStyle = '#ffd98a'; MR.rr(c, lx - 5.5, ny + 18, 11, 16, 2); c.fill(); c.fillStyle = '#fff6da'; c.beginPath(); c.arc(lx, ny + 27, 3.4 * lf, 0, PI2); c.fill();
    q = c.createLinearGradient(0, h * 0.68, 0, h); q.addColorStop(0, 'rgba(11,14,12,0)'); q.addColorStop(0.32, 'rgba(11,14,12,.72)'); q.addColorStop(1, '#0b0e0c'); c.fillStyle = q; c.fillRect(0, h * 0.68, w, h * 0.32);
  };
  MR.Scene = Scene;

  /* Survey-sheet campaign map: lines we have taken turn from red to blue. */
  MR.drawCampaign = function (cv, wins) {
    var w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, g.devicePixelRatio || 1), c = cv.getContext('2d'), i, x, y, k; if (!w || !h) return; cv.width = w * d; cv.height = h * d; c.setTransform(d, 0, 0, d, 0, 0);
    c.fillStyle = '#d5d1b6'; c.fillRect(0, 0, w, h);
    for (i = 0; i < 60; i++) { c.fillStyle = 'rgba(110,104,70,' + H(i, 1, 1) * 0.07 + ')'; c.beginPath(); c.ellipse(H(i, 2, 1) * w, H(i, 3, 1) * h, 14 + H(i, 4, 1) * 46, 9 + H(i, 5, 1) * 26, i, 0, PI2); c.fill(); }
    c.strokeStyle = 'rgba(148,100,54,.55)'; c.lineWidth = 1;
    for (k = 1; k < 12; k++) { c.beginPath(); for (i = 0; i <= 72; i++) { var a = i / 72 * PI2, r = k * 0.068 * (1 + 0.13 * Math.sin(a * 3 + k * 0.12) + 0.06 * Math.sin(a * 5 - k * 0.15)); x = w * 0.58 + Math.cos(a) * r * w * 1.25; y = h * 0.12 + Math.sin(a) * r * h * 0.95; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
    c.strokeStyle = 'rgba(29,33,28,.32)'; c.beginPath(); var gs = w / 6; for (i = 1; i < 6; i++) { c.moveTo(i * gs, 0); c.lineTo(i * gs, h); } for (y = gs; y < h; y += gs) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
    c.strokeStyle = '#6f93a0'; c.lineWidth = 5; c.beginPath(); c.moveTo(-5, h * 0.62); c.bezierCurveTo(w * 0.25, h * 0.52, w * 0.12, h * 0.36, w * 0.02, h * 0.2); c.stroke(); c.strokeStyle = '#c3d2cf'; c.lineWidth = 2.4; c.stroke();
    c.strokeStyle = 'rgba(29,33,28,.65)'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(w * 0.86, h); c.bezierCurveTo(w * 0.7, h * 0.7, w * 0.98, h * 0.42, w * 0.7, h * 0.02); c.stroke(); c.strokeStyle = '#e3dfc8'; c.lineWidth = 1.7; c.stroke();
    for (i = 0; i < 46; i++) { x = w * (0.12 + H(i, 8, 1) * 0.26); y = h * (0.18 + H(i, 9, 1) * 0.12); c.fillStyle = '#7b8a5b'; c.beginPath(); c.arc(x, y, 3.2, 0, PI2); c.fill(); }
    for (i = 0; i < 9; i++) { c.fillStyle = '#1d211c'; c.fillRect(w * (0.73 + H(i, 6, 1) * 0.14), h * (0.56 + H(i, 7, 1) * 0.06), 7, 5); }
    function line(yy, col, seed) { c.strokeStyle = col; c.lineWidth = 2.6; c.lineJoin = 'miter'; c.beginPath(); var n = 0; for (var x = -8; x < w + 12; x += 9, n++) { var b = h * yy + Math.sin(x / w * 5 + seed) * h * 0.02, o = n % 4 < 2 ? 0 : 7; if (!n) c.moveTo(x, b + o); else { c.lineTo(x, b + (((n - 1) % 4) < 2 ? 0 : 7)); c.lineTo(x, b + o); } } c.stroke(); }
    line(0.92, '#234a6b', 0); line(0.955, '#234a6b', 1);
    [[0.77, 2], [0.61, 3], [0.45, 4], [0.315, 5], [0.205, 6], [0.05, 7]].forEach(function (l, n) { line(l[0], wins > [1, 4, 6, 9, 12, 13][n] ? '#234a6b' : '#a8321f', l[1]); });
    c.setLineDash([3, 6]); c.strokeStyle = '#1d211c'; c.lineWidth = 2; c.beginPath(); MR.MISSIONS.forEach(function (m, n) { var X = m.pin[0] / 100 * w, Y = m.pin[1] / 100 * h; if (n) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#1d211c'; c.font = 'italic 700 15px Georgia, serif'; c.textAlign = 'left'; [['Marrow Ridge', 0.05, 0.12], ['Osier Wood', 0.07, 0.175], ['Osier Mill', 0.52, 0.425], ['Quarry Farm', 0.68, 0.535], ['Fenmoor', 0.52, 0.985]].forEach(function (q) { c.lineWidth = 3; c.strokeStyle = '#d5d1b6'; c.strokeText(q[0], q[1] * w, q[2] * h); c.fillText(q[0], q[1] * w, q[2] * h); });
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
