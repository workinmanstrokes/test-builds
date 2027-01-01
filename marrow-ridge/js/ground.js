/* Paints the static battlefield (mud, trenches, wire, concrete) into cached chunks. */
(function (g) {
  'use strict';
  var MR = g.MR, TS = MR.TILE, T = MR.T, L = MR.LEVEL, H = MR.hash, PI2 = Math.PI * 2;
  function rgb(a, k, o) { return 'rgba(' + Math.round(a[0] * k) + ',' + Math.round(a[1] * k) + ',' + Math.round(a[2] * k) + ',' + (o === undefined ? 1 : o) + ')'; }
  var PAL = {
    mud: { base: [101, 86, 64], dark: [60, 49, 36], lite: [139, 121, 91], floor: [66, 52, 38], bag: [158, 141, 103], water: [62, 72, 66] },
    snow: { base: [182, 187, 189], dark: [128, 131, 131], lite: [222, 227, 230], floor: [80, 69, 58], bag: [176, 168, 146], water: [96, 116, 126] },
    wet: { base: [84, 75, 60], dark: [45, 40, 32], lite: [122, 111, 89], floor: [54, 45, 36], bag: [138, 126, 97], water: [66, 80, 80] },
    clay: { base: [84, 68, 52], dark: [52, 40, 31], lite: [116, 96, 74], floor: [74, 58, 43], bag: [150, 134, 100], water: [58, 62, 58] },
    olive: { base: [94, 91, 64], dark: [52, 52, 36], lite: [134, 132, 92], floor: [62, 52, 38], bag: [150, 139, 101], water: [68, 84, 62] }
  };
  function pal(env) { return env.time === 'under' ? PAL.clay : env.weather === 'snow' ? PAL.snow : env.weather === 'rain' || env.weather === 'storm' ? PAL.wet : env.time === 'dusk' ? PAL.olive : PAL.mud; }
  MR.groundPal = pal;
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  MR.rr = rr;
  function bag(c, p, x, y, w, h, rot, k) {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.fillStyle = 'rgba(20,14,8,.45)'; rr(c, -w / 2 + 1, -h / 2 + 2, w, h, h * 0.42); c.fill();
    c.fillStyle = rgb(p.bag, k); rr(c, -w / 2, -h / 2, w, h, h * 0.42); c.fill();
    c.fillStyle = rgb(p.bag, k * 1.2, 0.75); rr(c, -w / 2 + 2, -h / 2 + 1, w - 5, h * 0.36, h * 0.18); c.fill();
    c.strokeStyle = rgb(p.bag, k * 0.55, 0.8); c.lineWidth = 1; c.beginPath(); c.moveTo(w / 2 - 3, -h / 2 + 1); c.lineTo(w / 2 - 3, h / 2 - 1); c.stroke();
    c.restore();
  }
  MR.drawBag = bag;
  function blob(c, x, y, r, sq, rot, seed) {
    c.beginPath();
    for (var i = 0; i <= 10; i++) {
      var a = i / 10 * PI2, q = r * (0.82 + 0.3 * H(seed, i % 10, 9)), px = Math.cos(a) * q, py = Math.sin(a) * q * sq;
      var X = x + px * Math.cos(rot) - py * Math.sin(rot), Y = y + px * Math.sin(rot) + py * Math.cos(rot);
      if (i) c.lineTo(X, Y); else c.moveTo(X, Y);
    }
    c.closePath();
  }
  function low(t) { return L[t] === 1; }
  function open(t) { return L[t] >= 1; }

  function mudTile(c, p, x, y) {
    var X = x * TS, Y = y * TS, i;
    for (i = 0; i < 4; i++) {
      var a = H(x, y, i), b = H(x, y, i + 10), d = H(x, y, i + 20);
      c.fillStyle = d < 0.5 ? rgb(p.dark, 1, 0.13 + d * 0.16) : rgb(p.lite, 1, (d - 0.5) * 0.3 + 0.04);
      blob(c, X + a * TS, Y + b * TS, 8 + d * 19, 0.6, a * 3, x * 31 + y * 7 + i); c.fill();
    }
    for (i = 0; i < 7; i++) {
      var e = H(x, y, i + 40), f = H(x, y, i + 50), s = 0.6 + H(x, y, i + 60) * 1.8;
      c.fillStyle = e < 0.5 ? rgb(p.dark, 0.7, 0.55) : rgb(p.lite, 1.1, 0.4); c.fillRect(X + f * TS, Y + e * TS, s, s);
    }
    var z = H(x, y, 77);
    if (z < 0.07) { /* dead grass */
      c.strokeStyle = 'rgba(150,140,90,.5)'; c.lineWidth = 1;
      for (i = 0; i < 6; i++) { c.beginPath(); c.moveTo(X + 20 + i * 1.5, Y + 24); c.lineTo(X + 12 + i * 4, Y + 12 + H(x, y, i) * 5); c.stroke(); }
    } else if (z < 0.1) { /* lost helmet */
      c.fillStyle = 'rgba(20,14,8,.4)'; c.beginPath(); c.ellipse(X + 21, Y + 22, 7, 5, 0, 0, PI2); c.fill();
      c.fillStyle = '#5b5a44'; c.beginPath(); c.arc(X + 20, Y + 20, 6, 0, PI2); c.fill(); c.fillStyle = '#77765a'; c.beginPath(); c.arc(X + 19, Y + 19, 3, 0, PI2); c.fill();
    } else if (z < 0.15) { /* splintered boards */
      c.save(); c.translate(X + 20, Y + 20); c.rotate(z * 90); c.fillStyle = '#4a3a28'; c.fillRect(-12, -2, 24, 4); c.fillStyle = '#6a553b'; c.fillRect(-12, -2, 24, 1.5); c.restore();
    }
  }
  function crater(c, p, x, y, wet) {
    var X = (x + 0.5) * TS + (H(x, y, 3) - 0.5) * 7, Y = (y + 0.5) * TS + (H(x, y, 4) - 0.5) * 7, r = 24 + H(x, y, 5) * 6, s = x * 13 + y * 57;
    c.fillStyle = rgb(p.lite, 1, 0.42); blob(c, X - 1, Y - 1, r + 4, 0.93, 0, s); c.fill();
    c.fillStyle = rgb(p.dark, 1, 0.9); blob(c, X, Y, r - 1, 0.92, 0, s); c.fill();
    var q = c.createRadialGradient(X + 5, Y + 7, 2, X, Y, r); q.addColorStop(0, rgb(p.dark, 1.25, 1)); q.addColorStop(0.55, rgb(p.dark, 0.75, 1)); q.addColorStop(1, rgb(p.dark, 0.45, 0.25));
    c.fillStyle = q; blob(c, X, Y, r - 3, 0.9, 0, s); c.fill();
    if (wet) {
      c.fillStyle = rgb(p.water, 0.7); blob(c, X, Y + 1, r - 5, 0.85, 0, s + 1); c.fill();
      c.fillStyle = rgb(p.water, 1.12, 0.75); blob(c, X - 1, Y - 1, r - 9, 0.8, 0.3, s + 2); c.fill();
      c.strokeStyle = 'rgba(215,225,215,.38)'; c.lineWidth = 1.4; c.beginPath(); c.ellipse(X - 3, Y - 4, r * 0.36, r * 0.16, -0.3, 3.4, 5.8); c.stroke();
    }
  }
  function trenchFloor(c, p, m, x, y, t) {
    var X = x * TS, Y = y * TS, i;
    if (t === T.FLOOR) {
      c.fillStyle = '#4c4a44'; c.fillRect(X, Y, TS, TS); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(X, Y + 19, TS, 1.5); c.fillRect(X + (y % 2 ? 9 : 27), Y, 1.5, 19); c.fillRect(X + (y % 2 ? 27 : 9), Y + 20, 1.5, 20);
      c.fillStyle = 'rgba(120,110,90,' + H(x, y, 1) * 0.16 + ')'; c.fillRect(X, Y, TS, TS); return;
    }
    c.fillStyle = rgb(p.floor, 0.86 + H(x, y, 2) * 0.2); c.fillRect(X, Y, TS + 0.5, TS + 0.5);
    for (i = 0; i < 4; i++) { c.fillStyle = rgb(p.floor, i % 2 ? 0.7 : 1.25, 0.4); blob(c, X + H(x, y, i) * TS, Y + H(x, y, i + 5) * TS, 5 + H(x, y, i + 8) * 9, 0.6, i, x + y * 9 + i); c.fill(); }
    if (H(x, y, 14) < 0.12) { c.fillStyle = rgb(p.water, 0.8, 0.8); blob(c, X + 20, Y + 20, 13, 0.6, 0.4, x * 3 + y); c.fill(); }
    /* duckboards run along the trench */
    var hor = (open(m.get(x - 1, y)) ? 1 : 0) + (open(m.get(x + 1, y)) ? 1 : 0), ver = (low(m.get(x, y - 2)) && low(m.get(x, y - 1)) ? 1 : 0) + (low(m.get(x, y + 2)) && low(m.get(x, y + 1)) ? 1 : 0);
    var h = hor >= 1 && ver < 1;
    for (i = 0; i < 5; i++) {
      if (H(x, y, 30 + i) < 0.1) continue;
      var k = 0.85 + H(x, y, 20 + i) * 0.45, j = (H(x, y, 25 + i) - 0.5) * 2.5, o = i * 8 + 1.2;
      c.fillStyle = 'rgba(10,6,3,.5)'; if (h) c.fillRect(X + o + 1, Y + 6 + j, 6, 30); else c.fillRect(X + 5 + j, Y + o + 1, 30, 6);
      c.fillStyle = 'rgb(' + Math.round(96 * k) + ',' + Math.round(76 * k) + ',' + Math.round(52 * k) + ')'; if (h) c.fillRect(X + o, Y + 5 + j, 6, 30); else c.fillRect(X + 5 + j, Y + o, 30, 6);
      c.fillStyle = 'rgba(255,230,180,.1)'; if (h) c.fillRect(X + o, Y + 5 + j, 1.5, 30); else c.fillRect(X + 5 + j, Y + o, 30, 1.5);
    }
  }
  function trenchWalls(c, p, m, x, y) {
    var X = x * TS, Y = y * TS, i, q;
    var n = open(m.get(x, y - 1)), s = open(m.get(x, y + 1)), w = open(m.get(x - 1, y)), e = open(m.get(x + 1, y));
    if (!n) { /* rear face, seen in full: timber revetment */
      q = c.createLinearGradient(0, Y + 12, 0, Y + 26); q.addColorStop(0, 'rgba(8,5,2,.62)'); q.addColorStop(1, 'rgba(8,5,2,0)'); c.fillStyle = q; c.fillRect(X, Y + 12, TS, 14);
      c.fillStyle = '#2c2117'; c.fillRect(X, Y - 2, TS, 16);
      for (i = 0; i < 5; i++) { var k = 0.75 + H(x, y, 80 + i) * 0.5; c.fillStyle = 'rgb(' + Math.round(104 * k) + ',' + Math.round(80 * k) + ',' + Math.round(54 * k) + ')'; c.fillRect(X + i * 8 + 0.6, Y - 1 + H(x, y, 85 + i) * 2, 7, 14); }
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(X, Y + 5, TS, 1.6);
      if (x % 2 === 0) { c.fillStyle = '#3a2b1d'; c.fillRect(X + 17, Y - 3, 5, 18); c.fillStyle = '#7d6345'; c.fillRect(X + 17, Y - 3, 1.6, 18); }
    }
    if (!w) { q = c.createLinearGradient(X, 0, X + 14, 0); q.addColorStop(0, 'rgba(8,5,2,.72)'); q.addColorStop(1, 'rgba(8,5,2,0)'); c.fillStyle = q; c.fillRect(X, Y, 14, TS); c.fillStyle = '#33271a'; c.fillRect(X - 1, Y, 4, TS); }
    if (!e) { c.fillStyle = '#7a6144'; c.fillRect(X + TS - 4, Y, 4, TS); c.fillStyle = '#382a1c'; for (i = 0; i < 4; i++) c.fillRect(X + TS - 4, Y + i * 10 + 8, 4, 1.4); }
    if (!s) { c.fillStyle = 'rgba(8,5,2,.4)'; c.fillRect(X, Y + TS - 6, TS, 6); c.fillStyle = '#4b3826'; c.fillRect(X, Y + TS - 2.5, TS, 3); }
  }
  /* loose sandbags lining the lip, painted on the surface side */
  function lip(c, p, m, x, y) {
    var X = x * TS, Y = y * TS, i;
    if (low(m.get(x, y + 1))) { c.fillStyle = rgb(p.dark, 0.9, 0.4); c.fillRect(X, Y + 22, TS, 18); for (i = 0; i < 2; i++) if (H(x, y, 60 + i) > 0.1) bag(c, p, X + 10 + i * 20, Y + 32, 20, 11, (H(x, y, 62 + i) - 0.5) * 0.25, 0.8 + H(x, y, 64 + i) * 0.3); }
    if (low(m.get(x, y - 1))) { c.fillStyle = rgb(p.dark, 0.9, 0.35); c.fillRect(X, Y, TS, 14); for (i = 0; i < 2; i++) if (H(x, y, 66 + i) > 0.2) bag(c, p, X + 10 + i * 20, Y + 7, 19, 10, (H(x, y, 68 + i) - 0.5) * 0.3, 0.72 + H(x, y, 70 + i) * 0.3); }
    if (low(m.get(x + 1, y))) for (i = 0; i < 2; i++) if (H(x, y, 72 + i) > 0.25) bag(c, p, X + 33, Y + 10 + i * 20, 19, 10, 1.57 + (H(x, y, 74 + i) - 0.5) * 0.3, 0.75 + H(x, y, 76 + i) * 0.3);
    if (low(m.get(x - 1, y))) for (i = 0; i < 2; i++) if (H(x, y, 78 + i) > 0.25) bag(c, p, X + 7, Y + 10 + i * 20, 19, 10, 1.57 + (H(x, y, 80 + i) - 0.5) * 0.3, 0.8 + H(x, y, 82 + i) * 0.3);
  }
  function ramp(c, p, m, x, y) {
    var X = x * TS, Y = y * TS, down = low(m.get(x, y + 1)), up = low(m.get(x, y - 1)), i;
    c.save();
    if (!down && !up) { c.translate(X + 20, Y + 20); c.rotate(low(m.get(x + 1, y)) || m.get(x + 1, y) === T.RAMP ? -1.57 : 1.57); c.translate(-X - 20, -Y - 20); down = true; }
    var q = c.createLinearGradient(0, down ? Y : Y + TS, 0, down ? Y + TS : Y); q.addColorStop(0, rgb(p.base, 0.95)); q.addColorStop(1, rgb(p.floor, 0.75)); c.fillStyle = q; c.fillRect(X, Y, TS, TS);
    c.fillStyle = 'rgba(8,5,2,.45)'; c.fillRect(X + 8, Y, 28, TS);
    c.fillStyle = '#3c2c1c'; c.fillRect(X + 7, Y - 3, 4, TS + 6); c.fillRect(X + 29, Y - 3, 4, TS + 6);
    for (i = 0; i < 4; i++) { c.fillStyle = '#251a10'; c.fillRect(X + 6, Y + 5 + i * 10, 28, 4); c.fillStyle = '#a5845a'; c.fillRect(X + 6, Y + 3 + i * 10, 28, 4); }
    c.restore();
  }
  function wire(c, x, y) {
    var X = x * TS, Y = y * TS, i, a;
    c.fillStyle = 'rgba(15,10,6,.28)'; c.fillRect(X, Y + 12, TS, 20);
    if (H(x, y, 5) < 0.75) { c.strokeStyle = '#33271b'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(X + 12, Y + 32); c.lineTo(X + 27, Y + 7); c.moveTo(X + 27, Y + 32); c.lineTo(X + 13, Y + 8); c.stroke(); c.strokeStyle = '#6b5439'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(X + 11, Y + 31); c.lineTo(X + 26, Y + 6); c.stroke(); }
    for (var k = 0; k < 2; k++) {
      c.strokeStyle = k ? 'rgba(196,192,180,.85)' : 'rgba(30,26,22,.7)'; c.lineWidth = k ? 1 : 1.8; c.beginPath();
      for (i = 0; i <= 44; i++) { a = i / 44 * PI2 * 4; var px = X + i / 44 * TS + Math.cos(a) * 7, py = Y + 20 + Math.sin(a) * 9 + (k ? 0 : 2); if (i) c.lineTo(px, py); else c.moveTo(px, py); }
      c.stroke();
    }
    c.strokeStyle = 'rgba(222,216,200,.8)'; c.lineWidth = 1; c.beginPath();
    for (i = 0; i < 6; i++) { var bx = X + 4 + i * 6.4, by = Y + 12 + H(x, y, i) * 16; c.moveTo(bx - 2, by - 2); c.lineTo(bx + 2, by + 2); c.moveTo(bx + 2, by - 2); c.lineTo(bx - 2, by + 2); }
    c.stroke();
  }
  function bags(c, p, x, y, broken) {
    var X = x * TS, Y = y * TS, i;
    if (broken) { for (i = 0; i < 5; i++) bag(c, p, X + 6 + H(x, y, i) * 28, Y + 8 + H(x, y, i + 9) * 26, 15, 8, H(x, y, i + 3) * 6, 0.6 + H(x, y, i) * 0.25); return; }
    c.fillStyle = 'rgba(12,8,4,.5)'; rr(c, X - 1, Y + 9, TS + 5, 31, 6); c.fill();
    for (i = 0; i < 2; i++) bag(c, p, X + 10 + i * 20, Y + 30, 21, 13, (H(x, y, i) - 0.5) * 0.14, 0.78);
    for (i = 0; i < 2; i++) bag(c, p, X + 10 + i * 20, Y + 10, 21, 13, (H(x, y, i + 4) - 0.5) * 0.14, 0.88);
    for (i = 0; i < 3; i++) bag(c, p, X + i * 20, Y + 20, 21, 13, (H(x + (i === 2 ? 1 : 0), y, i === 0 || i === 2 ? 8 : 9) - 0.5) * 0.12, 1.06);
  }
  function tree(c, x, y) {
    var X = x * TS + 20, Y = y * TS + 20, i, a = H(x, y, 1) * 6;
    c.save(); c.translate(X, Y);
    c.strokeStyle = 'rgba(10,7,4,.35)'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(30, 24); c.stroke(); c.lineWidth = 2.5; c.beginPath(); c.moveTo(16, 13); c.lineTo(20, 27); c.moveTo(20, 16); c.lineTo(33, 14); c.stroke();
    c.strokeStyle = '#2e241a'; for (i = 0; i < 5; i++) { var b = a + i * 1.26; c.lineWidth = 4 - i * 0.4; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(b) * (15 + H(x, y, i) * 9), Math.sin(b) * (15 + H(x, y, i) * 9)); c.stroke(); }
    c.fillStyle = '#2a2018'; blob(c, 0, 0, 11.5, 1, 0, x * 5 + y); c.fill(); c.fillStyle = '#8a6f4e'; blob(c, -1, -1, 7.5, 1, 0, x * 5 + y); c.fill();
    c.strokeStyle = 'rgba(50,34,20,.7)'; c.lineWidth = 1; c.beginPath(); c.arc(-1, -1, 4.5, 0, PI2); c.moveTo(1, -1); c.arc(-1, -1, 2, 0, PI2); c.stroke(); c.restore();
  }
  function concrete(c, m, x, y, t) {
    var X = x * TS, Y = y * TS, wall = function (v) { return v === T.WALL || v === T.SLIT; };
    if (!wall(m.get(x, y + 1)) && !open(m.get(x, y + 1))) { c.fillStyle = 'rgba(10,8,6,.5)'; c.fillRect(X, Y + TS, TS, 9); }
    var k = 0.93 + H(x, y, 1) * 0.12; c.fillStyle = 'rgb(' + Math.round(130 * k) + ',' + Math.round(128 * k) + ',' + Math.round(118 * k) + ')'; c.fillRect(X, Y, TS, TS);
    for (var i = 0; i < 5; i++) { c.fillStyle = H(x, y, i) < 0.5 ? 'rgba(60,54,44,.17)' : 'rgba(200,196,180,.13)'; blob(c, X + H(x, y, i + 3) * TS, Y + H(x, y, i + 6) * TS, 4 + H(x, y, i + 9) * 9, 0.7, i, x + y + i); c.fill(); }
    c.fillStyle = 'rgba(225,222,205,.35)'; if (!wall(m.get(x, y - 1))) c.fillRect(X, Y, TS, 3); if (!wall(m.get(x - 1, y))) c.fillRect(X, Y, 3, TS);
    c.fillStyle = 'rgba(20,18,14,.4)'; if (!wall(m.get(x, y + 1))) c.fillRect(X, Y + TS - 5, TS, 5); if (!wall(m.get(x + 1, y))) c.fillRect(X + TS - 4, Y, 4, TS);
    if (t === T.SLIT) { c.fillStyle = '#14130f'; c.fillRect(X, Y + 12, TS, 15); c.fillStyle = 'rgba(210,205,185,.4)'; c.fillRect(X, Y + 27, TS, 2); }
  }
  function brick(c, x, y) {
    var X = x * TS, Y = y * TS, j, i; c.fillStyle = 'rgba(10,7,4,.45)'; c.fillRect(X + 4, Y + 6, TS + 3, TS + 2); c.fillStyle = '#54433a'; c.fillRect(X, Y, TS, TS);
    for (j = 0; j < 5; j++) for (i = -1; i < 3; i++) { if (H(x * 4 + i, y * 5 + j, 2) < 0.12) continue; var k = 0.75 + H(x * 4 + i, y * 5 + j, 1) * 0.5, bx = Math.max(X, X + i * 16 + (j % 2) * 8), ex = Math.min(X + TS, X + i * 16 + (j % 2) * 8 + 15); if (ex > bx) { c.fillStyle = 'rgb(' + Math.round(134 * k) + ',' + Math.round(82 * k) + ',' + Math.round(62 * k) + ')'; c.fillRect(bx, Y + j * 8 + 0.7, ex - bx, 6.8); } }
    c.fillStyle = 'rgba(255,225,190,.13)'; c.fillRect(X, Y, TS, 3);
  }
  function rock(c, p, x, y) {
    var X = x * TS, Y = y * TS, i; c.fillStyle = rgb(p.dark, 0.72); c.fillRect(X, Y, TS, TS);
    for (i = 0; i < 6; i++) { c.fillStyle = rgb(p.dark, 0.6 + H(x, y, i) * 0.8, 0.7); blob(c, X + H(x, y, i + 4) * TS, Y + H(x, y, i + 8) * TS, 7 + H(x, y, i + 12) * 11, 0.7, i, x * 7 + y + i); c.fill(); }
  }
  MR.paintGround = function (c, m, env, x0, y0, x1, y1) {
    var p = pal(env), x, y, t;
    function each(fn) { for (y = y0 - 1; y <= y1 + 1; y++) for (x = x0 - 1; x <= x1 + 1; x++) { t = m.get(x, y); fn(); } }
    c.fillStyle = rgb(p.base, 1); c.fillRect(x0 * TS, y0 * TS, (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS);
    each(function () { if (t !== T.ROCK) mudTile(c, p, x, y); });
    each(function () { if (t === T.CRATER || t === T.WATER) crater(c, p, x, y, t === T.WATER); });
    each(function () { if (t === T.ROCK) rock(c, p, x, y); });
    each(function () { if (low(t)) trenchFloor(c, p, m, x, y, t); });
    each(function () { if (t === T.RAMP) ramp(c, p, m, x, y); });
    each(function () { if (low(t)) trenchWalls(c, p, m, x, y); });
    each(function () { if (L[t] === 0 && t !== T.WALL && t !== T.SLIT && t !== T.BRICK && t !== T.ROCK) lip(c, p, m, x, y); });
    each(function () { if (t === T.BRICK) brick(c, x, y); else if (t === T.WALL || t === T.SLIT) concrete(c, m, x, y, t); });
    each(function () { if (t === T.WIRE) wire(c, x, y); else if (t === T.BAG) bags(c, p, x, y); else if (t === T.RUBBLE) bags(c, p, x, y, 1); else if (t === T.TREE) tree(c, x, y); });
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
