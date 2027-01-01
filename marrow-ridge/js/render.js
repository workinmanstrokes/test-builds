/* Draws the battle: soldiers, effects, weather, light. Reads the Game, never changes it. */
(function (g) {
  'use strict';
  var MR = g.MR, TS = MR.TILE, T = MR.T, CH = 4, CS = 2, PI2 = Math.PI * 2, rr = MR.rr;
  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function R() { return Math.random(); }

  function Renderer(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d', { alpha: false });
    this.sprites = {}; this.light = cv(8, 8); this.lc = this.light.getContext('2d');
    this.glow = this.radial(64, [[0, 'rgba(0,0,0,1)'], [0.35, 'rgba(0,0,0,.75)'], [1, 'rgba(0,0,0,0)']]);
    this.warm = this.radial(64, [[0, 'rgba(255,214,140,.9)'], [0.3, 'rgba(255,150,60,.4)'], [1, 'rgba(255,90,20,0)']]);
    this.fire = this.radial(32, [[0, 'rgba(255,250,215,1)'], [0.3, 'rgba(255,196,84,.95)'], [0.65, 'rgba(214,88,26,.6)'], [1, 'rgba(90,30,10,0)']]);
    this.puffs = [this.cloud([196, 188, 172]), this.cloud([70, 62, 54]), this.cloud([140, 158, 62]), this.cloud([228, 230, 226])];
    this.set = { shake: 1, fx: 1 };
    this.reset(null);
  }
  var P = Renderer.prototype;
  P.radial = function (r, st) {
    var c = cv(r * 2, r * 2), x = c.getContext('2d'), q = x.createRadialGradient(r, r, 0, r, r, r);
    st.forEach(function (s) { q.addColorStop(s[0], s[1]); }); x.fillStyle = q; x.fillRect(0, 0, r * 2, r * 2); return c;
  };
  P.cloud = function (k) {
    var c = cv(96, 96), x = c.getContext('2d');
    for (var i = 0; i < 15; i++) {
      var a = MR.hash(i, k[0], 1) * PI2, d = MR.hash(i, k[1], 2) * 25, r = 13 + MR.hash(i, k[2], 3) * 14, X = 48 + Math.cos(a) * d, Y = 48 + Math.sin(a) * d, v = 0.8 + MR.hash(i, 5, k[0]) * 0.35;
      var q = x.createRadialGradient(X, Y, 0, X, Y, r), s = Math.round(k[0] * v) + ',' + Math.round(k[1] * v) + ',' + Math.round(k[2] * v);
      q.addColorStop(0, 'rgba(' + s + ',.42)'); q.addColorStop(1, 'rgba(' + s + ',0)'); x.fillStyle = q; x.fillRect(0, 0, 96, 96);
    }
    return c;
  };
  P.reset = function (game) {
    this.g = game; this.dropGround(); this.parts = []; this.marks = []; this.rings = []; this.beams = []; this.lights = []; this.trauma = 0; this.hurtT = 0; this.flash = 0; this.bolt = 6; this.roof = {}; this.tick = 0; this.t = 0;
    this.drops = []; this.fog = []; this.from = []; this.ticks = []; this.route = null; this.routeT = 0;
    if (!game) return;
    this.env = game.def.env; this.pal = MR.groundPal(this.env);
    this.cx = game.player.x; this.cy = game.player.y;
    var i, w = this.env.weather;
    if (w === 'mist') for (i = 0; i < 16; i++) this.fog.push({ x: R() * game.W, y: R() * game.H, r: 150 + R() * 170, v: 5 + R() * 9, a: 0.2 + R() * 0.2 });
  };
  P.resize = function (w, h, dpr) {
    this.w = w; this.h = h;
    /* portrait shows 500 yards across (250 each side), so most riflemen and gunners that can hit you are on screen */
    this.z = w < h ? w / 500 : Math.max(h / 620, w / 1240);
    /* sharp on a dense screen, and main.js lowers `cap` if the phone cannot hold the frame rate */
    dpr = Math.min(dpr || 1, this.set.fx ? this.cap || 2 : 1.25); this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.vw = w / this.z; this.vh = h / this.z;
    this.light.width = Math.ceil(this.vw / 5) + 2; this.light.height = Math.ceil(this.vh / 5) + 2;
  };
  P.toWorld = function (sx, sy) { return { x: sx / this.z + this.ox, y: sy / this.z + this.oy }; };

  /* ---------- Soldiers ---------- */
  var LOOK = {
    player: { coat: '#6f6a3f', dark: '#4d4a2b', helm: 'brodie', hc: '#7c774c', pack: '#8a7a50' },
    pal: { coat: '#69653f', dark: '#47452a', helm: 'brodie', hc: '#6d6943', pack: '#7a6c47' },
    medic: { coat: '#6c6842', dark: '#4a472c', helm: 'brodie', hc: '#6d6943', pack: '#c9c3ac', band: 1 },
    r: { coat: '#58656a', dark: '#38424a', helm: 'coal', hc: '#4d585c', pack: '#6b5a41' },
    a: { coat: '#4b5352', dark: '#2f3535', helm: 'coal', hc: '#5f5a45', pack: '#4a3d2c' },
    g: { coat: '#586368', dark: '#384148', helm: 'coal', hc: '#485257', pack: '#7a6844', bags: 1 },
    m: { coat: '#56625f', dark: '#36403d', helm: 'coal', hc: '#454f4c', pack: '#5a4d38' },
    s: { coat: '#5d6040', dark: '#3b3e28', helm: 'hood', hc: '#666a45', pack: '#4a4a30' },
    o: { coat: '#4a5560', dark: '#2c343d', helm: 'cap', hc: '#39434d', pack: '#3b2c1f' },
    lg: { coat: '#6b653c', dark: '#494527', helm: 'brodie', hc: '#7a7044', pack: '#5a4d38', bags: 1 },
    h: { coat: '#4f5a5e', dark: '#30393d', helm: 'coal', hc: '#6a6f6c', pack: '#4a3d2c', plate: 1 },
    f: { coat: '#4a4640', dark: '#2b2824', helm: 'coal', hc: '#6b4a34', pack: '#8a3f24', tank: 1 },
    t: { coat: '#5a6457', dark: '#384036', helm: 'coal', hc: '#4c564a', pack: '#7a6844', tube: 1 },
    x: { coat: '#5e6459', dark: '#3b4039', helm: 'coal', hc: '#5b6150', pack: '#4a3d2c', sticks: 1 },
    p: { coat: '#55605f', dark: '#353e3e', helm: 'cap', hc: '#434d4f', pack: '#5a4d38', glass: 1 }
  };
  MR.LOOK = LOOK;
  var GUN = { rifle: [31, 1], shotgun: [27, 2], smg: [21, 3], lmg: [33, 4], pistol: [15, 5], pal: [31, 1], medic: [15, 5], r: [32, 1], a: [21, 3], g: [27, 1], m: [38, 6], s: [37, 7], o: [16, 5], sharp: [36, 7], lg: [33, 4], h: [16, 5], f: [29, 8], t: [15, 5], x: [21, 3], p: [15, 5] };
  P.sprite = function (k, gun) {
    var key = k + gun;
    if (this.sprites[key]) return this.sprites[key];
    var S = 3, c = cv(96 * S, 56 * S), x = c.getContext('2d'), L = LOOK[k], G = GUN[gun], len = G[0], i;
    x.scale(S, S); x.translate(34, 28); x.lineCap = 'round'; x.lineJoin = 'round';
    /* pack */
    x.fillStyle = '#1a150d'; rr(x, -14, -8, 11, 16, 3); x.fill(); x.fillStyle = L.pack; rr(x, -13, -7, 9, 14, 2.5); x.fill(); x.strokeStyle = 'rgba(30,22,12,.6)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-13, -3); x.lineTo(-4, -3); x.moveTo(-13, 3); x.lineTo(-4, 3); x.stroke();
    /* weapon */
    var gy = 4;
    x.strokeStyle = '#14110c'; x.lineWidth = 5; x.beginPath(); x.moveTo(G[1] === 5 ? 11 : 1, gy); x.lineTo(len, gy); x.stroke();
    if (G[1] !== 5) { x.strokeStyle = '#7b532e'; x.lineWidth = 3.4; x.beginPath(); x.moveTo(1, gy); x.lineTo(len * 0.62, gy); x.stroke(); x.strokeStyle = '#a97a47'; x.lineWidth = 1; x.beginPath(); x.moveTo(3, gy - 1); x.lineTo(len * 0.6, gy - 1); x.stroke(); }
    x.strokeStyle = '#4b4f52'; x.lineWidth = G[1] === 6 ? 5 : 2.2; x.beginPath(); x.moveTo(G[1] === 5 ? 11 : len * 0.55, gy); x.lineTo(len, gy); x.stroke();
    x.strokeStyle = '#8b9194'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(len * 0.6, gy - 0.8); x.lineTo(len, gy - 0.8); x.stroke();
    if (G[1] === 1) { x.strokeStyle = '#c4c9c9'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(len, gy); x.lineTo(len + 8, gy); x.stroke(); }
    if (G[1] === 3) { x.fillStyle = '#22211d'; x.beginPath(); x.arc(15, gy + 4, 3.6, 0, PI2); x.fill(); }
    if (G[1] === 4) { x.fillStyle = '#26282a'; x.beginPath(); x.arc(16, gy, 5.5, 0, PI2); x.fill(); x.fillStyle = '#4a4f51'; x.beginPath(); x.arc(16, gy, 3.5, 0, PI2); x.fill(); }
    if (G[1] === 6) { x.strokeStyle = '#2a2d2e'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(18, gy); x.lineTo(28, gy + 11); x.moveTo(18, gy); x.lineTo(28, gy - 11); x.stroke(); x.fillStyle = '#6a6b56'; rr(x, 12, gy + 3, 8, 7, 1); x.fill(); }
    if (G[1] === 7) { x.fillStyle = '#1c1d1a'; x.fillRect(9, gy - 4, 10, 2.6); }
    if (G[1] === 8) { x.strokeStyle = '#2b2117'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(-8, 7); x.quadraticCurveTo(2, 16, 12, gy); x.stroke(); x.fillStyle = '#ffb347'; x.beginPath(); x.arc(len + 1, gy, 2.2, 0, PI2); x.fill(); }
    if (L.tube) { x.fillStyle = '#1c201d'; rr(x, 14, -8, 18, 10, 4); x.fill(); x.fillStyle = '#5d665b'; rr(x, 15, -7, 15, 8, 3); x.fill(); x.fillStyle = '#101210'; x.beginPath(); x.arc(28, -3, 3.2, 0, PI2); x.fill(); }
    if (L.tank) { x.fillStyle = '#17110c'; rr(x, -19, -9, 14, 18, 5); x.fill(); x.fillStyle = '#8a3f24'; rr(x, -18, -8, 12, 7, 3); x.fill(); rr(x, -18, 1, 12, 7, 3); x.fill(); x.fillStyle = 'rgba(255,210,160,.35)'; x.fillRect(-16, -7, 8, 1.6); x.fillRect(-16, 2, 8, 1.6); }
    /* shoulders and arms */
    x.fillStyle = '#17130c'; x.beginPath(); x.ellipse(-1, 0, 8.6, 12.4, 0, 0, PI2); x.fill();
    x.fillStyle = L.coat; x.beginPath(); x.ellipse(-1, 0, 7.4, 11.2, 0, 0, PI2); x.fill();
    x.fillStyle = L.dark; x.beginPath(); x.ellipse(-3, 2.5, 5, 8.2, 0, 0, PI2); x.fill();
    x.strokeStyle = '#17130c'; x.lineWidth = 6.4; x.beginPath(); x.moveTo(0, 9); x.quadraticCurveTo(9, 11, 12, gy + 1); x.moveTo(1, -9); x.quadraticCurveTo(12, -8, Math.min(19, len * 0.58), gy - 1); x.stroke();
    x.strokeStyle = L.coat; x.lineWidth = 4.4; x.stroke();
    if (L.band) { x.strokeStyle = '#ece8d6'; x.lineWidth = 4.6; x.beginPath(); x.moveTo(5, -9); x.lineTo(8, -7.8); x.stroke(); }
    x.fillStyle = '#c39a75'; x.beginPath(); x.arc(12, gy + 1, 2.3, 0, PI2); x.fill(); x.beginPath(); x.arc(Math.min(19, len * 0.58), gy - 1, 2.3, 0, PI2); x.fill();
    x.strokeStyle = 'rgba(178,154,104,.8)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-5, -9); x.lineTo(5, 6); x.moveTo(-5, 9); x.lineTo(5, -5); x.stroke();
    if (L.sticks) { for (i = -1; i < 2; i += 2) { x.strokeStyle = '#1a140c'; x.lineWidth = 3.2; x.beginPath(); x.moveTo(-4, i * 10); x.lineTo(6, i * 11.5); x.stroke(); x.strokeStyle = '#8a6a3e'; x.lineWidth = 1.8; x.stroke(); x.fillStyle = '#1a140c'; rr(x, 4, i * 11.5 - 3, 7, 6, 2); x.fill(); x.fillStyle = '#5b6150'; rr(x, 5, i * 11.5 - 2, 5, 4, 1.5); x.fill(); } }
    if (L.bags) { x.fillStyle = '#7a6844'; for (i = -1; i < 2; i += 2) { rr(x, -3, i * 11 - 3, 8, 6, 2); x.fill(); } }
    /* headgear */
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(0.5, 1.5, 9, 0, PI2); x.fill();
    if (L.helm === 'brodie') {
      x.fillStyle = '#211e12'; x.beginPath(); x.arc(0, 0, 9.3, 0, PI2); x.fill(); x.fillStyle = L.hc; x.beginPath(); x.arc(0, 0, 8.4, 0, PI2); x.fill();
      x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.arc(0.7, 0.9, 6.1, 0, PI2); x.fill(); x.fillStyle = L.hc; x.beginPath(); x.arc(0, 0, 5.7, 0, PI2); x.fill(); x.fillStyle = 'rgba(255,246,205,.28)'; x.beginPath(); x.arc(-1.6, -2, 3, 0, PI2); x.fill();
    } else if (L.helm === 'coal') {
      x.fillStyle = '#14181a'; x.beginPath(); x.ellipse(-1.2, 0, 9.4, 8.4, 0, 0, PI2); x.fill(); x.fillStyle = L.hc; x.beginPath(); x.ellipse(-1.2, 0, 8.4, 7.4, 0, 0, PI2); x.fill();
      x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(-5.8, 0, 3.4, 6.4, 0, 0, PI2); x.fill(); x.fillStyle = '#23292b'; x.fillRect(-0.6, -8.4, 2.2, 2); x.fillRect(-0.6, 6.4, 2.2, 2); x.fillStyle = 'rgba(225,238,240,.26)'; x.beginPath(); x.ellipse(0.4, -2.2, 3.6, 2.4, 0, 0, PI2); x.fill();
    } else if (L.helm === 'cap') {
      x.fillStyle = '#11151a'; x.beginPath(); x.arc(0, 0, 8.6, 0, PI2); x.fill(); x.fillStyle = '#0f1012'; x.beginPath(); x.arc(2.4, 0, 7.6, -1, 1); x.fill(); x.fillStyle = '#a03325'; x.beginPath(); x.arc(-0.6, 0, 7.4, 0, PI2); x.fill(); x.fillStyle = L.hc; x.beginPath(); x.arc(-1, 0, 6, 0, PI2); x.fill(); x.fillStyle = '#d3b25a'; x.beginPath(); x.arc(4.8, 0, 1.4, 0, PI2); x.fill();
    } else {
      for (i = 0; i < 15; i++) { var a = i / 15 * PI2, d = 4 + MR.hash(i, 3, 3) * 5; x.fillStyle = i % 3 ? L.hc : '#454a2d'; x.beginPath(); x.ellipse(Math.cos(a) * d, Math.sin(a) * d, 3.4, 2, a, 0, PI2); x.fill(); } x.fillStyle = L.hc; x.beginPath(); x.arc(0, 0, 4, 0, PI2); x.fill();
    }
    if (L.glass) { x.fillStyle = '#121413'; rr(x, 6, -5.2, 8, 4.4, 1.6); x.fill(); rr(x, 6, 0.8, 8, 4.4, 1.6); x.fill(); x.fillStyle = '#6d7a80'; x.beginPath(); x.arc(14, -3, 1.5, 0, PI2); x.arc(14, 3, 1.5, 0, PI2); x.fill(); }
    if (L.plate) { x.fillStyle = '#14171a'; rr(x, 13, -16, 7, 32, 3); x.fill(); x.fillStyle = '#7d878a'; rr(x, 14, -15, 5, 30, 2); x.fill(); x.fillStyle = '#b9c2c3'; x.fillRect(17, -14, 1.4, 28); x.fillStyle = '#14171a'; x.fillRect(14, -3, 5, 3); }
    this.sprites[key] = c;
    return c;
  };
  /* A landship from above. The hull faces u.ha, the gun faces u.a. */
  P.tank = function (c, u, dead) {
    var own = !u.side && !dead, i, k, base = dead ? '#2b2824' : own ? '#7d7548' : '#5b6468', hi = dead ? '#3c3731' : own ? '#a0966086' : '#7d888b86', lo = dead ? '#171411' : own ? '#4f4a2b' : '#383f43';
    c.save(); c.rotate(u.ha || 0);
    c.fillStyle = 'rgba(8,5,2,.42)'; rr(c, -44, -27, 96, 66, 12); c.fill();
    for (k = -1; k < 2; k += 2) {
      c.fillStyle = '#15120e'; rr(c, -47, k > 0 ? 17 : -34, 94, 17, 7); c.fill();
      c.fillStyle = dead ? '#24201b' : '#4a443a'; var off = (u.walk || 0) % 7; for (i = 0; i < 13; i++) c.fillRect(-44 + (i * 7 + off) % 88, k > 0 ? 19 : -32, 3.4, 13);
    }
    c.fillStyle = lo; rr(c, -17, -39, 30, 12, 3); c.fill(); rr(c, -17, 27, 30, 12, 3); c.fill();
    c.fillStyle = '#14110d'; c.beginPath(); c.moveTo(-41, -21); c.lineTo(34, -21); c.lineTo(48, -10); c.lineTo(48, 10); c.lineTo(34, 21); c.lineTo(-41, 21); c.fill();
    c.fillStyle = base; c.beginPath(); c.moveTo(-39, -19); c.lineTo(33, -19); c.lineTo(46, -9); c.lineTo(46, 9); c.lineTo(33, 19); c.lineTo(-39, 19); c.fill();
    c.fillStyle = hi; c.fillRect(-39, -19, 72, 4); c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(-39, 13, 72, 6);
    c.strokeStyle = 'rgba(12,10,8,.5)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-20, -19); c.lineTo(-20, 19); c.moveTo(24, -19); c.lineTo(24, 19); c.stroke();
    c.fillStyle = 'rgba(15,12,9,.55)'; for (i = 0; i < 9; i++) { c.fillRect(-36 + i * 8.4, -16, 1.8, 1.8); c.fillRect(-36 + i * 8.4, 14, 1.8, 1.8); }
    c.fillStyle = '#191511'; for (i = 0; i < 4; i++) c.fillRect(-36, -9 + i * 5, 12, 2.6);
    if (!dead) { c.fillStyle = own ? '#e6dcb8' : '#a8321f'; if (own) { c.fillRect(27, -13, 4, 26); } else { c.beginPath(); c.moveTo(40, 0); c.lineTo(28, -12); c.lineTo(28, -6); c.lineTo(34, 0); c.lineTo(28, 6); c.lineTo(28, 12); c.fill(); } }
    c.rotate((dead ? 0.7 : u.a - u.ha)); var kick = u.fl > 0.7 ? -3 : 0;
    c.fillStyle = '#14110d'; c.fillRect(6 + kick, -4.5, 44, 9); c.fillStyle = lo; c.fillRect(8 + kick, -3, 40, 6); c.fillStyle = hi; c.fillRect(8 + kick, -3, 40, 1.6);
    c.fillStyle = '#14110d'; c.beginPath(); c.arc(0, 0, 15.5, 0, PI2); c.fill(); c.fillStyle = base; c.beginPath(); c.arc(0, 0, 14, 0, PI2); c.fill(); c.fillStyle = hi; c.beginPath(); c.arc(-3, -4, 8, 0, PI2); c.fill(); c.fillStyle = lo; c.beginPath(); c.arc(-3, 0, 5, 0, PI2); c.fill();
    c.restore();
  };
  P.drawTank = function (c, u) {
    c.save(); c.translate(u.x, u.y); this.tank(c, u); if (u.hurt > 0) { c.globalAlpha = u.hurt * 2.4; c.fillStyle = '#e8d7b8'; c.beginPath(); c.arc(0, 0, 34, 0, PI2); c.fill(); } c.restore();
    var w = 64, x = u.x - w / 2, y = u.y - 54; c.fillStyle = 'rgba(12,10,8,.75)'; c.fillRect(x - 1, y - 1, w + 2, 7); c.fillStyle = u.side ? '#cf5038' : '#7fb0cf'; c.fillRect(x, y, w * u.hp / u.max, 5);
  };
  /* one figure on a small canvas, for the field guide */
  P.portrait = function (k) {
    var o = cv(144, 144), x = o.getContext('2d'); x.translate(72, 72); if (MR.KINDS[k].r) { x.scale(1.3, 1.3); x.rotate(-0.5); this.tank(x, { side: 1, ha: 0, a: -0.4 }); } else { x.scale(2.5, 2.5); x.rotate(-0.6); x.drawImage(this.sprite(k, k), -38, -29, 96, 56); } return o;
  };
  P.drawUnit = function (c, u, p) {
    if (u.r) return this.drawTank(c, u);
    var me = u.k === 'player', G = this.g, wire = G.map.at(u.x, u.y);
    c.save(); c.translate(u.x, u.y);
    c.fillStyle = 'rgba(8,5,2,.42)'; c.beginPath(); c.ellipse(3, 5, 14, 11, 0, 0, PI2); c.fill();
    c.strokeStyle = me ? 'rgba(240,206,120,.85)' : u.side ? 'rgba(206,64,44,.6)' : 'rgba(110,164,200,.6)'; c.lineWidth = me ? 1.8 : 1.5; c.beginPath(); c.arc(0, 1, me ? 17 : 15.5, 0, PI2); c.stroke();
    c.rotate(u.a);
    /* boots */
    var s = u.mv ? Math.sin(u.walk) : 0, L = LOOK[u.k], k;
    for (k = -1; k < 2; k += 2) { c.fillStyle = '#17110a'; rr(c, -5 + s * k * 8, k * 5 - 3, 12, 6, 2.6); c.fill(); c.fillStyle = L.dark; c.fillRect(-5 + s * k * 4, k * 5 - 2.4, 6, 4.8); }
    if (wire === T.WATER) { c.fillStyle = 'rgba(70,84,78,.75)'; c.beginPath(); c.ellipse(0, 0, 13, 12, 0, 0, PI2); c.fill(); }
    var kick = u.fl > 0.72 ? -2.4 : 0, bob = u.mv ? Math.cos(u.walk * 2) * 0.6 : 0;
    c.drawImage(this.sprite(u.k, me ? u.guns[u.w].id : u.k), -34 + kick, -28 + bob, 96, 56);
    if (u.hurt > 0) { c.globalAlpha = u.hurt * 3; c.fillStyle = '#e8d7b8'; c.beginPath(); c.arc(0, 0, 12, 0, PI2); c.fill(); c.globalAlpha = 1; }
    c.restore();
    if (!me && u.hp < u.max) { c.fillStyle = 'rgba(12,10,8,.7)'; c.fillRect(u.x - 13, u.y - 24, 26, 4); c.fillStyle = u.side ? '#cf5038' : '#7fb0cf'; c.fillRect(u.x - 12, u.y - 23, 24 * u.hp / u.max, 2); }
    if (u.k === 'o' && u.tag) { c.fillStyle = '#d3b25a'; c.beginPath(); c.moveTo(u.x, u.y - 27); c.lineTo(u.x - 5, u.y - 34); c.lineTo(u.x + 5, u.y - 34); c.fill(); }
    if (me && u.rl > 0) { c.strokeStyle = 'rgba(10,8,6,.6)'; c.lineWidth = 4; c.beginPath(); c.arc(u.x, u.y, 23, 0, PI2); c.stroke(); c.strokeStyle = '#f0ce78'; c.lineWidth = 2.6; c.beginPath(); c.arc(u.x, u.y, 23, -1.57, -1.57 + PI2 * (1 - u.rl / u.rlm)); c.stroke(); }
  };

  /* ---------- Effects ---------- */
  P.part = function (o) { if (this.parts.length < (this.set.fx ? 420 : 160)) { o.t = 0; this.parts.push(o); } };
  P.smoke = function (x, y, n, r, k, life) {
    for (var i = 0; i < n; i++) { var a = R() * PI2, v = R() * r * 0.9; this.part({ k: 's', i: k, x: x + Math.cos(a) * r * 0.25, y: y + Math.sin(a) * r * 0.25, vx: Math.cos(a) * v + 6, vy: Math.sin(a) * v - 7, s: r * (0.5 + R() * 0.5), e: r * (1.3 + R()), life: life * (0.6 + R() * 0.7), r: R() * 6, a: 0.75 }); }
  };
  P.dirt = function (x, y, n, v, snow) {
    for (var i = 0; i < n; i++) { var a = R() * PI2, s = v * (0.3 + R()); this.part({ k: 'd', x: x, y: y, z: 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 60 + R() * v * 1.3, s: 1.3 + R() * 3, life: 1.2, c: R() < 0.6 ? this.dark : snow || '#7d6a4c' }); }
  };
  P.on = function (e) {
    var G = this.g, i, a;
    this.dark = this.env.weather === 'snow' ? '#5a4d3f' : '#33281b';
    switch (e.t) {
      case 'shot':
        this.lights.push({ x: e.x, y: e.y, r: 95, t: 0.07, m: 0.07 }); this.part({ k: 'f', x: e.x, y: e.y, a: e.a, life: 0.06, s: e.k === 'shotgun' || e.k === 'lmg' ? 24 : 17 });
        if (this.set.fx) this.part({ k: 's', i: 0, x: e.x, y: e.y, vx: Math.cos(e.a) * 26, vy: Math.sin(e.a) * 26 - 6, s: 5, e: 17, life: 0.6, r: R() * 6, a: 0.42 });
        if (e.side === 0) this.part({ k: 'd', x: e.x - Math.cos(e.a) * 16, y: e.y - Math.sin(e.a) * 16, z: 9, vx: -Math.sin(e.a) * 50, vy: Math.cos(e.a) * 50, vz: 60, s: 2, life: 0.8, c: '#d9ab52' });
        if (e.k === 'shotgun' || e.k === 'lmg') this.trauma = Math.max(this.trauma, 0.16);
        break;
      case 'boom':
        this.lights.push({ x: e.x, y: e.y, r: e.r * 4.2, t: 0.4, m: 0.4 }); this.rings.push({ x: e.x, y: e.y, r: e.r, t: 0 });
        for (i = 0; i < 7; i++) { a = R() * PI2; this.part({ k: 'b', x: e.x + Math.cos(a) * e.r * 0.2, y: e.y + Math.sin(a) * e.r * 0.2, vx: Math.cos(a) * e.r, vy: Math.sin(a) * e.r, s: e.r * (0.4 + R() * 0.35), life: 0.22 + R() * 0.2 }); }
        this.smoke(e.x, e.y, this.set.fx ? 9 : 4, e.r * 0.55, 1, 2.3); this.dirt(e.x, e.y, this.set.fx ? 26 : 10, e.r * 2.1, this.env.weather === 'snow' ? '#dfe4e6' : null);
        this.marks.push({ k: 'scorch', x: e.x, y: e.y, r: e.r * 0.62, a: R() * 6 });
        this.trauma = Math.min(1, this.trauma + Math.max(0, 0.75 - MR.dist(e.x, e.y, G.player.x, G.player.y) / 520)); break;
      case 'flame': for (i = 0; i < (this.set.fx ? 7 : 4); i++) { a = e.a + (R() - 0.5) * 0.5; var fv = e.r * (1.7 + R() * 1.1); this.part({ k: 'b', x: e.x, y: e.y, vx: Math.cos(a) * fv, vy: Math.sin(a) * fv, s: 7 + R() * 9, life: 0.34 + R() * 0.22 }); } if (R() < 0.4) this.smoke(e.x + Math.cos(e.a) * e.r * 0.7, e.y + Math.sin(e.a) * e.r * 0.7, 1, 14, 1, 1); this.lights.push({ x: e.x + Math.cos(e.a) * 50, y: e.y + Math.sin(e.a) * 50, r: 150, t: 0.24, m: 0.24 }); break;
      case 'clang': for (i = 0; i < 4; i++) { a = R() * PI2; this.part({ k: 'p', x: e.x, y: e.y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, life: 0.15, c: '#fff0b8' }); } break;
      case 'spot': this.lights.push({ x: e.x, y: e.y, r: 70, t: 0.3, m: 0.3 }); this.beams.push({ x: e.x, y: e.y, tx: e.tx, ty: e.ty, t: 1.1 }); for (i = 0; i < 4; i++) { a = R() * PI2; this.part({ k: 'p', x: e.x, y: e.y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, life: 0.25, c: '#f4f1e0' }); } break;
      case 'thump': case 'cannon': this.lights.push({ x: e.x, y: e.y, r: 150, t: 0.14, m: 0.14 }); this.smoke(e.x, e.y, 3, 14, 0, 0.9); if (e.t === 'cannon') this.part({ k: 'f', x: e.x, y: e.y, a: e.a, life: 0.09, s: 40 }); break;
      case 'puff': if (e.k === 1) { for (i = 0; i < 3; i++) { a = R() * PI2; this.part({ k: 'p', x: e.x, y: e.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, life: 0.16, c: '#ffe0a0' }); } } this.dirt(e.x, e.y, 4, 42); if (this.set.fx) this.part({ k: 's', i: e.k === 1 ? 0 : 1, x: e.x, y: e.y, vx: 0, vy: -10, s: 4, e: 14, life: 0.4, r: 0, a: 0.5 }); break;
      case 'hit': if (e.p && e.a !== undefined && e.a !== null) { for (i = 0; i < this.from.length; i++) if (Math.cos(this.from[i].a - e.a) > 0.8) break; if (i < this.from.length) this.from[i].t = 1; else this.from.push({ a: e.a, t: 1 }); } if (e.me && !e.p) this.ticks.push({ x: e.x, y: e.y, t: 1, k: 0 }); if (e.src !== 'gas' && !e.arm) for (i = 0; i < 5; i++) { a = R() * PI2; this.part({ k: 'd', x: e.x, y: e.y, z: 8, vx: Math.cos(a) * 45, vy: Math.sin(a) * 45, vz: 40, s: 1.6 + R(), life: 0.55, c: '#6e2a20' }); } if (e.p) { this.hurtT = Math.min(1, this.hurtT + 0.25 + e.d / 60); this.trauma = Math.min(1, this.trauma + 0.14); } break;
      case 'stab': for (i = 0; i < 5; i++) { a = R() * PI2; this.part({ k: 'p', x: e.x, y: e.y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, life: 0.14, c: '#f3ead0' }); } break;
      case 'die': if (e.me) this.ticks.push({ x: e.x, y: e.y, t: 1.4, k: 1 }); if (MR.KINDS[e.k].r) { this.smoke(e.x, e.y, 8, 40, 1, 3); this.trauma = 1; break; } this.marks.push({ k: 'body', u: e.k, x: e.x, y: e.y, a: e.a + (R() - 0.5) * 1.6 + 3.1 }); this.smoke(e.x, e.y, 2, 9, 1, 0.5); break;
      case 'drop': this.smoke(e.x, e.y, 2, 8, 1, 0.45); break;
      case 'flare': this.flash = 0.18; break;
      case 'tile': { var cx = Math.floor(e.x / CH), cy = Math.floor(e.y / CH), self = this; [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { if (d[0] || d[1]) { if (Math.floor((e.x + d[0]) / CH) === cx && Math.floor((e.y + d[1]) / CH) === cy) return; } var q = self.chunks[Math.floor((e.x + d[0]) / CH) + ',' + Math.floor((e.y + d[1]) / CH)]; if (q) q.old = 1; }); break; }
      case 'capture': case 'win': this.flash = 0.12; break;
    }
    if (this.marks.length > 60) this.marks.shift();
  };
  P.update = function (dt) {
    var i, p, G = this.g; this.t += dt; for (i = 0; i < this.beams.length; i++) this.beams[i].t -= dt; this.trauma = Math.max(0, this.trauma - dt * 1.7); this.hurtT = Math.max(0, this.hurtT - dt * 1.3); this.flash = Math.max(0, this.flash - dt * 0.7);
    for (i = this.parts.length - 1; i >= 0; i--) {
      p = this.parts[i]; p.t += dt;
      if (p.t >= p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
      if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; }
      if (p.k === 'd') { p.vz -= 330 * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; p.vx *= 0.3; p.vy *= 0.3; p.vz = 0; } }
      if (p.k === 's' || p.k === 'b') { p.vx *= 1 - 2.2 * dt; p.vy *= 1 - 2.2 * dt; }
    }
    this.rings = this.rings.filter(function (r) { r.t += dt * 3.2; return r.t < 1; });
    this.lights = this.lights.filter(function (l) { l.t -= dt; return l.t > 0; });
    this.from = this.from.filter(function (f) { f.t -= dt * 1.1; return f.t > 0; }); this.ticks = this.ticks.filter(function (f) { f.t -= dt * 3.4; return f.t > 0; });
    /* standing fires, wrecks and engines */
    var self = this; G.props.forEach(function (q) { if ((q.k !== 'fire' && q.k !== 'wreck') || Math.abs(q.y - G.player.y) > 620 || R() > dt * (self.set.fx ? 16 : 7)) return; var a = R() * 6.3, d = R() * (q.k === 'fire' ? 9 : 20); self.part({ k: 'b', x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d, vx: (R() - 0.5) * 8, vy: -26 - R() * 24, s: 5 + R() * 7, life: 0.4 + R() * 0.3 }); if (R() < 0.22) self.part({ k: 's', i: 1, x: q.x, y: q.y - 8, vx: 10, vy: -34, s: 9, e: 34, life: 2.2, r: 0, a: 0.5 }); });
    G.units.forEach(function (u) { if (u.r && u.mv && R() < dt * 9) self.part({ k: 's', i: 1, x: u.x - Math.cos(u.ha) * 42, y: u.y - Math.sin(u.ha) * 42, vx: -Math.cos(u.ha) * 14, vy: -Math.sin(u.ha) * 14 - 10, s: 6, e: 20, life: 1, r: 0, a: 0.5 }); });
    this.fog.forEach(function (f) { f.x += f.v * dt; if (f.x > G.W + f.r) f.x = -f.r; });
    if (this.env.weather === 'storm') { this.bolt -= dt; if (this.bolt < 0) { this.bolt = 7 + R() * 9; this.flash = 0.5; if (this.onThunder) this.onThunder(); } }
    var pl = G.player, lx = pl.x + Math.cos(pl.a) * 34, ly = pl.y + Math.sin(pl.a) * 44, k = 1 - Math.pow(0.0025, dt);
    this.cx += (lx - this.cx) * k; this.cy += (ly - this.cy) * k;
  };
  /* Hand painted ground back at once: phones are slow to reclaim big canvases on their own. */
  P.dropGround = function () { var q = this.chunks || {}; Object.keys(q).forEach(function (k) { q[k].cv.width = q[k].cv.height = 1; }); this.chunks = {}; };
  P.chunk = function (cx, cy) {
    var key = cx + ',' + cy, q = this.chunks[key];
    if (!q || (q.old && this.budget > 0)) {
      if (q) this.budget--;
      if (!q) q = this.chunks[key] = { cv: cv(CH * TS * CS, CH * TS * CS) };
      q.old = 0; var c = q.cv.getContext('2d'); c.setTransform(CS, 0, 0, CS, -cx * CH * TS * CS, -cy * CH * TS * CS);
      MR.paintGround(c, this.g.map, this.env, cx * CH, cy * CH, cx * CH + CH - 1, cy * CH + CH - 1);
    }
    q.used = this.tick; return q.cv;
  };
  P.prune = function () { var k = Object.keys(this.chunks); if (k.length < 84) return; for (var i = 0; i < k.length; i++) if (this.tick - this.chunks[k[i]].used > 90) { this.chunks[k[i]].cv.width = 1; delete this.chunks[k[i]]; } };

  P.prop = function (c, q) {
    var i, t = this.t; c.save(); c.translate(q.x, q.y);
    if (q.k === 'depot') {
      c.fillStyle = 'rgba(8,5,2,.55)'; c.fillRect(-19, -13, 40, 33);
      [[-18, -16, 20, 15], [1, -14, 17, 14], [-15, 1, 17, 14], [3, 2, 15, 13]].forEach(function (b, n) { c.fillStyle = '#2b1f13'; c.fillRect(b[0], b[1], b[2], b[3]); c.fillStyle = n % 2 ? '#8d6e45' : '#7a5e3a'; c.fillRect(b[0] + 1, b[1] + 1, b[2] - 2, b[3] - 2); c.fillStyle = 'rgba(30,20,10,.5)'; c.fillRect(b[0] + 1, b[1] + b[3] / 2 - 0.6, b[2] - 2, 1.3); c.fillStyle = '#d8cba0'; c.fillRect(b[0] + 4, b[1] + 3, b[2] - 10, 2); });
      c.fillStyle = 'rgba(255,200,100,' + (0.75 + Math.sin(t * 9) * 0.1) + ')'; c.beginPath(); c.arc(0, -2, 3, 0, PI2); c.fill();
    } else if (q.k === 'gun') {
      if (q.dead) { c.rotate(0.5); c.fillStyle = '#1d1a15'; c.fillRect(-5, -14, 7, 30); c.strokeStyle = '#2a2219'; c.lineWidth = 4; c.beginPath(); c.arc(-15, 2, 9, 0.4, 5); c.stroke(); }
      else {
        c.fillStyle = 'rgba(8,5,2,.45)'; c.beginPath(); c.ellipse(4, 8, 28, 26, 0, 0, PI2); c.fill();
        c.fillStyle = '#23211a'; c.fillRect(-24, -13, 7, 27); c.fillRect(17, -13, 7, 27); c.fillStyle = '#7b6241'; for (i = 0; i < 5; i++) { c.fillRect(-23, -12 + i * 5.4, 5, 2); c.fillRect(18, -12 + i * 5.4, 5, 2); }
        c.fillStyle = '#3c423a'; c.fillRect(-6, -28, 12, 24); c.fillStyle = '#4e5649'; c.fillRect(-17, 4, 34, 7); c.fillStyle = '#69725f'; c.fillRect(-17, 4, 34, 2);
        c.fillStyle = '#2a2e2a'; c.fillRect(-4.5, -10, 9, 46); c.fillStyle = '#5c645c'; c.fillRect(-3, -10, 2.4, 44); c.fillStyle = '#1b1e1b'; c.fillRect(-6, 32, 12, 6);
      }
    } else if (q.k === 'gas') {
      if (q.dead) { c.fillStyle = '#1b1a14'; c.beginPath(); c.arc(0, 0, 14, 0, PI2); c.fill(); }
      else for (i = 0; i < 4; i++) { c.fillStyle = 'rgba(8,5,2,.5)'; rr(c, -18 + i * 9.4, -14, 9, 32, 4); c.fill(); c.fillStyle = '#5c6b58'; rr(c, -19 + i * 9.4, -17, 8, 32, 4); c.fill(); c.fillStyle = '#93a486'; c.fillRect(-17 + i * 9.4, -13, 2, 25); c.fillStyle = '#c9b13f'; c.fillRect(-19 + i * 9.4, -6, 8, 4); }
    } else if (q.k === 'wreck') { this.tank(c, { ha: q.a, a: q.a, side: 1 }, 1);
    } else if (q.k === 'crate') {
      c.fillStyle = 'rgba(8,5,2,.5)'; c.fillRect(-15, -12, 35, 32); c.fillStyle = '#241a10'; c.fillRect(-18, -17, 35, 33); c.fillStyle = '#7f633d'; c.fillRect(-16.500, -15.500, 32, 30); c.fillStyle = 'rgba(30,20,10,.55)'; for (i = 0; i < 3; i++) c.fillRect(-16.5, -7 + i * 9, 32, 1.4); c.strokeStyle = '#4f3c23'; c.lineWidth = 3; c.beginPath(); c.moveTo(-15, 13); c.lineTo(14, -14); c.stroke();
    } else if (q.k === 'lamp') {
      c.strokeStyle = '#1b150d'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, -16); c.lineTo(0, -8); c.stroke(); c.fillStyle = '#2a2118'; rr(c, -5, -9, 10, 13, 2); c.fill(); c.fillStyle = 'rgba(255,214,120,' + (0.85 + Math.sin(t * 7 + q.x) * 0.12) + ')'; rr(c, -3, -7, 6, 9, 2); c.fill();
    } else if (q.k === 'fire') {
      c.fillStyle = 'rgba(10,6,3,.7)'; c.beginPath(); c.ellipse(0, 3, 17, 11, 0, 0, PI2); c.fill(); c.strokeStyle = '#2b1c10'; c.lineWidth = 5; c.beginPath(); c.moveTo(-13, 6); c.lineTo(12, -3); c.moveTo(-10, -5); c.lineTo(13, 7); c.stroke(); var fs = 28 + Math.sin(t * 11 + q.x) * 4; c.drawImage(this.fire, -fs / 2, -fs / 2 - 4, fs, fs);
    } else if (q.k === 'dump') {
      if (q.dead) { c.fillStyle = '#1b1a14'; c.beginPath(); c.arc(0, 0, 14, 0, PI2); c.fill(); }
      else { c.fillStyle = '#2b1f13'; c.fillRect(-18, -17, 36, 35); c.fillStyle = '#6a5233'; c.fillRect(-17, -16, 34, 33); for (i = 0; i < 9; i++) { c.fillStyle = '#a5813f'; c.beginPath(); c.arc(-10 + (i % 3) * 10, -9 + Math.floor(i / 3) * 10, 4, 0, PI2); c.fill(); c.fillStyle = '#3d4340'; c.beginPath(); c.arc(-10 + (i % 3) * 10, -9 + Math.floor(i / 3) * 10, 2.3, 0, PI2); c.fill(); } }
    }
    c.restore();
  };
  P.pick = function (c, k) {
    var b = Math.sin(this.t * 3 + k.x) * 1.4; c.save(); c.translate(k.x, k.y);
    c.strokeStyle = 'rgba(240,214,140,' + (0.35 + 0.25 * Math.sin(this.t * 4 + k.y)) + ')'; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 0, 15, 0, PI2); c.stroke();
    c.fillStyle = 'rgba(8,5,2,.5)'; c.fillRect(-9, -4, 20, 13); c.translate(0, b - 1);
    function box(col, w, h) { c.fillStyle = '#1d160d'; c.fillRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2); c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = 'rgba(255,240,200,.22)'; c.fillRect(-w / 2, -h / 2, w, 2.4); }
    if (k.k === 'ammo') { box('#5f6a44', 19, 12); c.fillStyle = '#d9ab52'; for (var i = 0; i < 4; i++) c.fillRect(-7 + i * 4, -3, 2.4, 7); }
    else if (k.k === 'aid') { box('#e6e0cb', 17, 13); c.fillStyle = '#3f7a4c'; c.fillRect(-1.8, -4.6, 3.6, 9.2); c.fillRect(-4.6, -1.8, 9.2, 3.6); }
    else if (k.k === 'bombs') { box('#6d5333', 18, 13); c.fillStyle = '#2e3a2d'; for (i = 0; i < 3; i++) { c.beginPath(); c.arc(-5.4 + i * 5.4, 0, 2.7, 0, PI2); c.fill(); } }
    else if (k.k === 'rum') { c.fillStyle = '#1d160d'; c.beginPath(); c.arc(0, 1, 8.6, 0, PI2); c.fill(); c.fillStyle = '#b98a54'; c.beginPath(); c.arc(0, 1, 7.6, 0, PI2); c.fill(); c.fillStyle = '#6b4a29'; c.fillRect(-3, -9, 6, 5); }
    else if (k.k === 'mask') { c.fillStyle = '#1d160d'; c.beginPath(); c.arc(0, 0, 9, 0, PI2); c.fill(); c.fillStyle = '#8a7a50'; c.beginPath(); c.arc(0, 0, 8, 0, PI2); c.fill(); c.fillStyle = '#22302f'; c.beginPath(); c.arc(-3.4, -1, 2.5, 0, PI2); c.arc(3.4, -1, 2.5, 0, PI2); c.fill(); c.fillRect(-2, 3, 4, 5); }
    else if (k.k === 'item') { box('#8b3a26', 17, 12); c.fillStyle = '#e8dcb4'; c.fillRect(-5, -3, 10, 6); }
    else box('#7a6844', 19, 14);
    c.restore();
  };
  P.draw = function (ui) {
    var G = this.g, c = this.c, z = this.z * this.dpr, i, p, self = this, pl = G.player; this.tick++; this.budget = 2;
    var portrait = this.w < this.h, top = 70 / this.z, bot = (portrait ? 215 : 60) / this.z;
    var ox = this.vw >= G.W ? (G.W - this.vw) / 2 : MR.clamp(this.cx - this.vw / 2, 0, G.W - this.vw), oy = MR.clamp(this.cy - this.vh * (portrait ? 0.45 : 0.5), -top, Math.max(-top, G.H - this.vh + bot));
    if (this.set.shake && this.trauma > 0) { var q = this.trauma * this.trauma * 15; ox += Math.sin(this.t * 71) * q; oy += Math.cos(this.t * 83) * q; }
    this.ox = ox; this.oy = oy;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#17130e'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.setTransform(z, 0, 0, z, -ox * z, -oy * z); c.imageSmoothingEnabled = true;
    var S = CH * TS, x0 = Math.max(0, Math.floor(ox / S)), y0 = Math.max(0, Math.floor(oy / S)), x1 = Math.min(Math.ceil(G.map.w / CH) - 1, Math.floor((ox + this.vw) / S)), y1 = Math.min(Math.ceil(G.map.h / CH) - 1, Math.floor((oy + this.vh) / S)), x, y;
    c.save(); c.beginPath(); c.rect(0, 0, G.W, G.H); c.clip();
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) c.drawImage(this.chunk(x, y), x * S, y * S, S + 0.4, S + 0.4);
    c.restore();
    /* paint one chunk every third frame just outside the view, so scrolling never has to wait */
    var mx = Math.ceil(G.map.w / CH) - 1, my = Math.ceil(G.map.h / CH) - 1, todo = 1;
    for (y = Math.max(0, y0 - 1); y <= Math.min(my, y1 + 1) && todo; y++) for (x = Math.max(0, x0 - 1); x <= Math.min(mx, x1 + 1) && todo; x++) {
      if (this.chunks[x + ',' + y]) this.chunks[x + ',' + y].used = this.tick; else { if (this.tick % 3 === 0) this.chunk(x, y); todo = 0; }
    }
    if (this.tick % 60 === 0) this.prune();
    var vis = function (o, m) { return o.x > ox - m && o.y > oy - m && o.x < ox + self.vw + m && o.y < oy + self.vh + m; };
    this.marks.forEach(function (m) {
      if (!vis(m, 60)) return;
      if (m.k === 'scorch') { c.globalAlpha = 0.34; c.fillStyle = '#120d08'; c.beginPath(); c.ellipse(m.x, m.y, m.r, m.r * 0.85, m.a, 0, PI2); c.fill(); c.globalAlpha = 1; }
      else { c.save(); c.translate(m.x, m.y); c.fillStyle = 'rgba(40,14,8,.4)'; c.beginPath(); c.ellipse(0, 3, 15, 10, m.a, 0, PI2); c.fill(); c.rotate(m.a); c.globalAlpha = 0.72; c.fillStyle = LOOK[m.u].dark; rr(c, -24, -6, 14, 5, 2); c.fill(); rr(c, -23, 2, 14, 5, 2); c.fill(); c.drawImage(self.sprite(m.u, m.u === 'player' ? 'rifle' : m.u), -34, -28, 96, 56); c.fillStyle = 'rgba(20,14,8,.35)'; c.beginPath(); c.arc(0, 0, 12, 0, PI2); c.fill(); c.restore(); }
    });
    /* objective ground markings */
    var o = G.objs[G.oi], pu = 0.5 + 0.5 * Math.sin(this.t * 3.2);
    this.path(c, G, o, pl);
    if (o && !G.over) {
      if (o.r) {
        c.setLineDash([12, 9]); c.lineDashOffset = -this.t * 14; c.lineWidth = 2.6; c.strokeStyle = o.con ? 'rgba(222,92,64,.9)' : 'rgba(240,206,120,.75)'; c.beginPath(); c.arc(o.x, o.y, o.r, 0, PI2); c.stroke(); c.setLineDash([]);
        if (o.type === 'capture') { c.fillStyle = 'rgba(240,206,120,.07)'; c.beginPath(); c.arc(o.x, o.y, o.r, 0, PI2); c.fill(); this.flag(c, o.x, o.y, o.prog); }
      }
      if (o.targets) o.targets.forEach(function (t) {
        if (t.done) return;
        if (o.type === 'collect') self.pick(c, { k: 'item', x: t.x, y: t.y });
        if (o.type === 'rescue') { c.save(); c.translate(t.x, t.y); c.rotate(0.6 + t.x); c.globalAlpha = 0.95; c.fillStyle = '#47452a'; rr(c, -25, -6, 15, 5, 2); c.fill(); rr(c, -24, 2, 15, 5, 2); c.fill(); c.drawImage(self.sprite('medic', 'medic'), -34, -28, 96, 56); c.restore(); }
        c.strokeStyle = 'rgba(240,206,120,' + (0.45 + pu * 0.5) + ')'; c.lineWidth = 2; c.beginPath(); c.arc(t.x, t.y, 24 + pu * 5, 0, PI2); c.stroke();
      });
    }
    G.props.forEach(function (q) { if (vis(q, 50)) self.prop(c, q); });
    G.picks.forEach(function (k) { if (vis(k, 20)) self.pick(c, k); });
    G.charges.forEach(function (q) { c.fillStyle = Math.sin(q.t * 22) > 0 ? '#ffd36b' : '#c23c22'; c.beginPath(); c.arc(q.x, q.y - 6, 5, 0, PI2); c.fill(); c.strokeStyle = 'rgba(222,80,50,.8)'; c.lineWidth = 2; c.beginPath(); c.arc(q.x, q.y, q.u ? 90 : 120, 0, PI2); c.stroke(); });
    /* soldiers, surface ones over trench ones */
    var us = G.units.filter(function (u) { return u.hp > 0 && vis(u, 40); }).sort(function (a, b) { return b.lv - a.lv || a.y - b.y; });
    us.forEach(function (u) { self.drawUnit(c, u, pl); });
    /* concrete roofs hide what is inside until you are at the door */
    G.map.bunkers.forEach(function (b, n) {
      var X = b.x * TS, Y = b.y * TS, W = b.w * TS, H = b.h * TS, near = pl.x > X - 26 && pl.x < X + W + 26 && pl.y > Y - 26 && pl.y < Y + H + 26, a = self.roof[n] === undefined ? 1 : self.roof[n];
      a += ((near ? 0 : 1) - a) * 0.12; self.roof[n] = a; if (a < 0.02 || X > ox + self.vw || X + W < ox || Y > oy + self.vh || Y + H < oy) return;
      c.globalAlpha = a; c.fillStyle = '#77756b'; c.fillRect(X + 12, Y + 12, W - 24, H - 30); c.fillStyle = '#8b897e'; c.fillRect(X + 12, Y + 12, W - 24, 4); c.fillRect(X + 12, Y + 12, 4, H - 30); c.fillStyle = 'rgba(30,28,22,.45)'; c.fillRect(X + 12, Y + H - 24, W - 24, 6);
      for (var i = 0; i < b.w * b.h / 2; i++) { var hx = MR.hash(i, n, 1), hy = MR.hash(i, n, 2); c.fillStyle = i % 2 ? 'rgba(70,74,50,.3)' : 'rgba(46,42,34,.22)'; c.beginPath(); c.ellipse(X + 34 + hx * (W - 68), Y + 30 + hy * (H - 70), 8 + hy * 14, 6 + hx * 8, hx * 3, 0, PI2); c.fill(); }
      c.strokeStyle = 'rgba(40,38,32,.5)'; c.lineWidth = 1.2; c.strokeRect(X + 26, Y + 26, W - 52, H - 58); c.fillStyle = '#3c3b35'; c.fillRect(X + W / 2 - 8, Y + H / 2 - 12, 16, 12); c.globalAlpha = 1;
    });
    /* projectiles */
    G.nades.forEach(function (n) {
      var k = Math.min(1, n.t / n.fly), zz = Math.sin(k * Math.PI) * 38;
      { c.strokeStyle = n.side ? 'rgba(226,84,54,.85)' : 'rgba(240,206,120,.5)'; c.lineWidth = 2; c.beginPath(); c.arc(n.tx, n.ty, 82 * (n.side ? 1 : 0.9), 0, PI2); c.stroke(); if (n.side) { c.fillStyle = 'rgba(226,84,54,.12)'; c.fill(); } }
      c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(n.x, n.y + 3, 5, 3, 0, 0, PI2); c.fill(); c.save(); c.translate(n.x, n.y - zz); c.rotate(n.t * 11); c.fillStyle = '#14160f'; rr(c, -4, -5.5, 8, 11, 3); c.fill(); c.fillStyle = '#4e5a3c'; rr(c, -3, -4.5, 6, 9, 2.4); c.fill(); c.restore();
    });
    c.lineCap = 'round';
    G.bullets.forEach(function (b) { var l = 0.021; c.strokeStyle = b.side ? 'rgba(255,170,120,.35)' : 'rgba(255,236,170,.35)'; c.lineWidth = 3.6; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x - b.vx * l, b.y - b.vy * l); c.stroke(); c.strokeStyle = b.side ? '#ffd0ac' : '#fff6d2'; c.lineWidth = 1.4; c.stroke(); });
    this.beams = this.beams.filter(function (q) { return q.t > 0; });
    this.beams.forEach(function (q) { c.strokeStyle = 'rgba(244,241,224,' + Math.min(0.55, q.t * 0.6) + ')'; c.lineWidth = 1.6; c.setLineDash([3, 7]); c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.tx, q.ty); c.stroke(); c.setLineDash([]); });
    G.shells.forEach(function (s) {
      var k = 1 - s.t / s.m, col = s.gas ? '176,190,60' : s.ally ? '240,206,120' : '226,70,44'; if (!vis(s, 90)) return;
      c.fillStyle = 'rgba(' + col + ',' + (0.1 + k * 0.17) + ')'; c.beginPath(); c.arc(s.x, s.y, 84 * k, 0, PI2); c.fill(); c.strokeStyle = 'rgba(' + col + ',.95)'; c.lineWidth = 2.4; c.beginPath(); c.arc(s.x, s.y, 84, 0, PI2); c.stroke();
      if (s.t < 0.25) { c.strokeStyle = 'rgba(20,16,12,.85)'; c.lineWidth = 6; c.beginPath(); c.moveTo(s.x + s.t * 300, s.y - s.t * 900); c.lineTo(s.x + s.t * 300 + 14, s.y - s.t * 900 - 42); c.stroke(); }
    });
    /* sniper glint */
    us.forEach(function (u) { if (u.k !== 's' || !u.tgt || (u.ra <= 0 && u.cd > 1.1)) return; var e = G.byId(u.tgt); if (!e) return; c.strokeStyle = 'rgba(255,120,90,' + (0.25 + 0.4 * pu) + ')'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(u.x, u.y); c.lineTo(e.x, e.y); c.stroke(); c.fillStyle = '#fff4d8'; c.beginPath(); c.arc(u.x + Math.cos(u.a) * 30, u.y + Math.sin(u.a) * 30, 2 + pu * 2.4, 0, PI2); c.fill(); });
    this.particles(c, vis);
    G.gas.forEach(function (q) { if (!vis(q, q.r * 1.4)) return; var f = Math.min(1, q.t, (q.life - q.t) / 3); for (i = 0; i < 7; i++) { var a = i * 0.9 + self.t * (i % 2 ? 0.16 : -0.12), d = i ? q.r * 0.45 : 0, s = q.r * 1.5; c.globalAlpha = 0.55 * f; c.drawImage(self.puffs[2], q.x + Math.cos(a) * d - s / 2, q.y + Math.sin(a) * d - s / 2, s, s); } c.globalAlpha = 1; });
    this.fog.forEach(function (f) { if (!vis(f, f.r)) return; c.globalAlpha = f.a; c.drawImage(self.puffs[3], f.x - f.r, f.y - f.r * 0.7, f.r * 2, f.r * 1.4); }); c.globalAlpha = 1;
    this.lighting(c, z);
    if (this.set.fx || this.env.weather === 'snow') this.weather(c, G);
    this.overlay(c, ui, o, pl);
  };
  /* Faint trail along the walkable way to the objective: trenches rarely run straight at it. */
  P.path = function (c, G, o, pl) {
    if (!this.set.route || !o || G.over) { this.route = null; return; }
    var f = G.focus(), i, x, y, n = 0, d; if (!f || MR.dist(f.x, f.y, pl.x, pl.y) < Math.max(110, (o.r || 0) * 0.8)) { this.route = null; return; }
    if (this.t > this.routeT || !this.route) { this.routeT = this.t + 0.6; this.route = G.map.path(pl.x, pl.y, f.x, f.y); }
    for (i = 0; i < this.route.length && n < 9; i += 2) {
      x = this.route[i]; y = this.route[i + 1]; d = MR.dist(x, y, pl.x, pl.y); if (d < 46) { n = 0; continue; } n++;
      c.globalAlpha = (1 - n / 10) * (0.55 + 0.25 * Math.sin(this.t * 5 - n * 0.9)); c.fillStyle = 'rgba(16,12,8,.75)'; c.beginPath(); c.arc(x, y, 4.6, 0, PI2); c.fill(); c.fillStyle = '#f0ce78'; c.beginPath(); c.arc(x, y, 3, 0, PI2); c.fill();
    }
    c.globalAlpha = 1;
  };
  P.flag = function (c, x, y, k) {
    var h = 46, i, w = Math.sin(this.t * 3); c.strokeStyle = '#1a140c'; c.lineWidth = 4; c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x, y - h); c.stroke(); c.strokeStyle = '#9b7d52'; c.lineWidth = 2; c.stroke();
    var fy = y - 8 - (h - 22) * (k < 0.5 ? 1 - k * 2 : k * 2 - 1), ours = k >= 0.5; c.fillStyle = ours ? '#2f6688' : '#96301f'; c.beginPath(); c.moveTo(x + 1, fy - 14);
    for (i = 0; i <= 6; i++) c.lineTo(x + 1 + i * 4.4, fy - 14 + Math.sin(this.t * 6 + i) * 1.8 * i / 6 + w); for (i = 6; i >= 0; i--) c.lineTo(x + 1 + i * 4.4, fy + 1 + Math.sin(this.t * 6 + i) * 1.8 * i / 6 + w); c.fill();
    c.fillStyle = 'rgba(240,232,205,.85)'; c.fillRect(x + 11, fy - 9 + w, 5, 5);
  };
  P.particles = function (c, vis) {
    var i, p, k, s;
    for (i = 0; i < this.parts.length; i++) {
      p = this.parts[i]; if (!vis(p, 60)) continue; k = p.t / p.life;
      if (p.k === 's') { s = MR.lerp(p.s, p.e, Math.sqrt(k)) * 2; c.globalAlpha = p.a * (1 - k); c.drawImage(this.puffs[p.i], p.x - s / 2, p.y - s / 2, s, s); }
      else if (p.k === 'b') { s = p.s * (1 + k * 0.7) * 2; c.globalAlpha = 1 - k * k; c.drawImage(this.fire, p.x - s / 2, p.y - s / 2, s, s); }
      else if (p.k === 'd') { c.globalAlpha = 1 - k * k; c.fillStyle = p.c; c.fillRect(p.x - p.s / 2, p.y - p.z - p.s / 2, p.s, p.s); }
      else if (p.k === 'p') { c.globalAlpha = 1; c.strokeStyle = p.c; c.lineWidth = 1.5; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); c.stroke(); }
      else if (p.k === 'f') { c.globalAlpha = 1; c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.fillStyle = '#ffcf6e'; c.beginPath(); c.moveTo(-3, -4); c.lineTo(p.s, 0); c.lineTo(-3, 4); c.lineTo(3, 0); c.fill(); c.beginPath(); c.moveTo(0, -p.s * 0.45); c.lineTo(5, 0); c.lineTo(0, p.s * 0.45); c.lineTo(-2, 0); c.fill(); c.fillStyle = '#fff8dc'; c.beginPath(); c.arc(1, 0, 3.6, 0, PI2); c.fill(); c.restore(); }
    }
    c.globalAlpha = 1;
    this.rings.forEach(function (r) { c.strokeStyle = 'rgba(255,238,200,' + (1 - r.t) * 0.6 + ')'; c.lineWidth = 5 * (1 - r.t) + 0.5; c.beginPath(); c.arc(r.x, r.y, r.r * (0.4 + r.t), 0, PI2); c.stroke(); });
  };
  var DARK = { night: ['8,12,26', 0.76], under: ['10,8,8', 0.84], dusk: ['30,20,38', 0.34], dawn: ['62,38,24', 0.16], day: ['0,0,0', 0] };
  var LIT = { depot: 120, lamp: 150, fire: 170, wreck: 150 };
  P.lighting = function (c) {
    var d = DARK[this.env.time], a = d[1] + (this.env.weather === 'storm' ? 0.14 : 0), G = this.g, l = this.lc, ox = this.ox, oy = this.oy, self = this, pl = G.player;
    if (a > 0) {
      a = Math.max(0, a - this.flash * 0.9); l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, this.light.width, this.light.height); l.fillStyle = 'rgba(' + d[0] + ',' + a + ')'; l.fillRect(0, 0, this.light.width, this.light.height); l.globalCompositeOperation = 'destination-out';
      var hole = function (x, y, r, k) { l.globalAlpha = k; l.drawImage(self.glow, (x - ox - r) / 5, (y - oy - r) / 5, r * 2 / 5, r * 2 / 5); };
      hole(pl.x, pl.y, 190, 0.72);
      G.props.forEach(function (q) { var r = LIT[q.k]; if (r) hole(q.x, q.y, r + Math.sin(self.t * 8 + q.x) * 4, 0.85); });
      G.units.forEach(function (u) { if (!u.side && u !== pl) hole(u.x, u.y, 80, 0.4); });
      this.lights.forEach(function (q) { hole(q.x, q.y, q.r, q.t / q.m); }); G.flares.forEach(function (f) { hole(f.x, f.y, 330, Math.min(1, f.t) * 0.95); });
      l.globalAlpha = 1; c.drawImage(this.light, ox, oy, this.light.width * 5, this.light.height * 5);
    }
    c.globalCompositeOperation = 'lighter';
    this.lights.forEach(function (q) { c.globalAlpha = 0.5 * q.t / q.m; c.drawImage(self.warm, q.x - q.r * 0.7, q.y - q.r * 0.7, q.r * 1.4, q.r * 1.4); });
    if (a > 0.25) G.props.forEach(function (q) { var r = LIT[q.k]; if (r) { r *= 0.66; c.globalAlpha = 0.28 + 0.03 * Math.sin(self.t * 9 + q.x); c.drawImage(self.warm, q.x - r, q.y - r, r * 2, r * 2); } });
    G.flares.forEach(function (f) { var k = Math.min(1, f.t); c.globalAlpha = 0.24 * k; c.drawImage(self.warm, f.x - 300, f.y - 300, 600, 600); c.globalAlpha = k; c.drawImage(self.fire, f.x - 13, f.y - 13, 26, 26); });
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  };
  P.weather = function (c) {
    var w = this.env.weather, i, n, ox = this.ox, oy = this.oy, vw = this.vw, vh = this.vh, t = this.t, H = MR.hash;
    function wrap(v, m) { v %= m; return v < 0 ? v + m : v; }
    if (w === 'rain' || w === 'storm') {
      n = w === 'storm' ? 130 : 85; c.strokeStyle = 'rgba(196,212,222,.33)'; c.lineWidth = 1.1; c.beginPath();
      for (i = 0; i < n; i++) { var v = 620 + H(i, 1, 1) * 330, x = wrap(H(i, 2, 1) * vw * 1.3 - t * 150 - ox, vw + 40), y = wrap(H(i, 3, 1) * vh + t * v - oy, vh + 40); c.moveTo(ox + x, oy + y - 20); c.lineTo(ox + x - 5, oy + y); } c.stroke();
      c.strokeStyle = 'rgba(205,220,226,.3)'; c.beginPath(); for (i = 0; i < 26; i++) { var q = (t * 2.2 + H(i, 4, 1)) % 1, f = Math.floor(t * 2.2 + H(i, 4, 1)), sx = ox + H(i, f, 5) * vw, sy = oy + H(i, f, 6) * vh; c.moveTo(sx + 1 + q * 6, sy); c.ellipse(sx, sy, 1 + q * 6, 0.6 + q * 3, 0, 0, PI2); } c.stroke();
    } else if (w === 'snow') {
      c.fillStyle = 'rgba(255,255,255,.85)'; n = this.set.fx ? 110 : 45;
      for (i = 0; i < n; i++) { var s = 0.8 + H(i, 9, 1) * 2; c.fillRect(ox + wrap(H(i, 7, 1) * vw * 1.4 + Math.sin(t + i) * 16 + t * 22 - ox, vw + 8), oy + wrap(H(i, 8, 1) * vh + t * (34 + s * 26) - oy, vh + 8), s, s); }
    } else if (w === 'embers') {
      for (i = 0; i < 46; i++) { var g1 = 0.5 + 0.5 * Math.sin(t * 5 + i * 2); c.fillStyle = 'rgba(255,' + Math.round(120 + g1 * 90) + ',50,' + (0.25 + g1 * 0.55) + ')'; var es = 1.2 + H(i, 9, 2) * 1.6; c.fillRect(ox + wrap(H(i, 7, 2) * vw * 1.4 + t * 26 + Math.sin(t * 1.3 + i) * 14 - ox, vw + 6), oy + wrap(H(i, 8, 2) * vh - t * (20 + es * 12) - oy, vh + 6), es, es); }
    } else if (w === 'overcast' || w === 'mist') {
      c.fillStyle = 'rgba(60,54,48,.5)'; for (i = 0; i < 26; i++) c.fillRect(ox + wrap(H(i, 7, 2) * vw * 1.4 + t * 14 + Math.sin(t * 0.8 + i) * 10 - ox, vw + 6), oy + wrap(H(i, 8, 2) * vh + t * 17 - oy, vh + 6), 1.8, 1.4);
    }
  };
  P.overlay = function (c, ui, o, pl) {
    var G = this.g, e = G.byId(pl.tgt), ox = this.ox, oy = this.oy, z = this.z, i;
    if (e && e.hp > 0 && !G.over) { var r = 19 + Math.sin(this.t * 6) * 1.5; c.strokeStyle = '#fff1c4'; c.lineWidth = 2; for (i = 0; i < 4; i++) { c.beginPath(); c.arc(e.x, e.y, r, i * 1.571 + 0.35, i * 1.571 + 1.22); c.stroke(); } }
    if (ui && ui.aim !== null && ui.aim !== undefined && !G.over) { c.strokeStyle = 'rgba(255,241,196,.4)'; c.lineWidth = 1.5; c.setLineDash([5, 8]); c.beginPath(); c.moveTo(pl.x + Math.cos(pl.a) * 36, pl.y + Math.sin(pl.a) * 36); var rg = Math.min(300, G.weapon().range); c.lineTo(pl.x + Math.cos(pl.a) * rg, pl.y + Math.sin(pl.a) * rg); c.stroke(); c.setLineDash([]); }
    if (ui && ui.bomb) { var bx = pl.x + ui.bomb.x, by = pl.y + ui.bomb.y; c.strokeStyle = '#f0ce78'; c.lineWidth = 2; c.setLineDash([7, 6]); c.beginPath(); c.moveTo(pl.x, pl.y); c.quadraticCurveTo((pl.x + bx) / 2, (pl.y + by) / 2 - 46, bx, by); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(bx, by, 74, 0, PI2); c.stroke(); c.fillStyle = 'rgba(240,206,120,.14)'; c.fill(); }
    var u = G.avail; if (u && !G.over) { c.strokeStyle = 'rgba(12,10,8,.7)'; c.lineWidth = 5; c.beginPath(); c.arc(u.x, u.y, 21, 0, PI2); c.stroke(); c.strokeStyle = '#a9d0b0'; c.lineWidth = 3; c.beginPath(); c.arc(u.x, u.y, 21, -1.57, -1.57 + PI2 * (u.hold && pl.use ? Math.min(1, pl.use / u.hold) : 0.999)); c.stroke(); }
    /* where the last hits came from */
    this.from.forEach(function (f) { c.save(); c.translate(pl.x, pl.y); c.rotate(f.a); c.globalAlpha = Math.min(1, f.t * 1.6); c.strokeStyle = 'rgba(20,6,4,.7)'; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, 54, -0.42, 0.42); c.stroke(); c.strokeStyle = '#ff6a48'; c.lineWidth = 5; c.stroke(); c.restore(); });
    /* your rounds landing */
    this.ticks.forEach(function (f) { var r = f.k ? 13 : 9, q = f.k ? 5 : 4; c.globalAlpha = Math.min(1, f.t); c.strokeStyle = f.k ? '#ff8a62' : '#fff6d8'; c.lineWidth = f.k ? 3.4 : 2.2; c.beginPath(); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (d) { c.moveTo(f.x + d[0] * r, f.y + d[1] * r); c.lineTo(f.x + d[0] * (r - q), f.y + d[1] * (r - q)); }); c.stroke(); }); c.globalAlpha = 1;
    if (G.hint) { var ly = G.hint.y - 30 - Math.abs(Math.sin(this.t * 5)) * 8, la = Math.atan2(G.hint.y - pl.y, G.hint.x - pl.x); c.fillStyle = '#a9d0b0'; c.strokeStyle = 'rgba(12,10,8,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(G.hint.x, ly + 14); c.lineTo(G.hint.x - 11, ly); c.lineTo(G.hint.x + 11, ly); c.closePath(); c.stroke(); c.fill(); if (MR.dist(G.hint.x, G.hint.y, pl.x, pl.y) > 60) { c.save(); c.translate(pl.x + Math.cos(la) * 44, pl.y + Math.sin(la) * 44); c.rotate(la); c.beginPath(); c.moveTo(10, 0); c.lineTo(-6, -8); c.lineTo(-6, 8); c.closePath(); c.stroke(); c.fill(); c.restore(); } }
    /* pointer toward the objective */
    var f = G.over ? null : G.focus();
    if (f) {
      var sx = f.x - ox, sy = f.y - oy, por = this.w < this.h, m = 26, tp = 128 / z, bt = this.vh - (por && this.h > 640 ? 350 : por ? 285 : 90) / z;
      if (sx < m || sy < tp || sx > this.vw - m || sy > bt) {
        var X = ox + MR.clamp(sx, m, this.vw - m), Y = oy + MR.clamp(sy, tp, bt), a = Math.atan2(f.y - Y, f.x - X); if (sx > m && sx < this.vw - m && sy > tp && sy < bt) a = 0;
        c.save(); c.translate(X, Y); c.rotate(a); c.fillStyle = 'rgba(14,12,9,.75)'; c.beginPath(); c.arc(0, 0, 17, 0, PI2); c.fill(); c.fillStyle = '#f0ce78'; c.beginPath(); c.moveTo(11, 0); c.lineTo(-6, -8); c.lineTo(-2, 0); c.lineTo(-6, 8); c.fill(); c.restore();
        c.font = '700 12px "DIN Condensed","Roboto Condensed","Arial Narrow",sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(14,12,9,.75)'; var tx = Math.round(MR.dist(f.x, f.y, pl.x, pl.y) / 20) + ' yd', tw = c.measureText(tx).width; c.fillRect(X - tw / 2 - 4, Y + 18, tw + 8, 15); c.fillStyle = '#f5e6bd'; c.fillText(tx, X, Y + 30);
      } else if (o.type !== 'capture' && !G.avail) { var by2 = f.y - 38 - Math.abs(Math.sin(this.t * 3)) * 7; c.fillStyle = 'rgba(14,12,9,.7)'; c.beginPath(); c.moveTo(f.x, by2 + 12); c.lineTo(f.x - 11, by2 - 4); c.lineTo(f.x + 11, by2 - 4); c.fill(); c.fillStyle = '#f0ce78'; c.beginPath(); c.moveTo(f.x, by2 + 8); c.lineTo(f.x - 7, by2 - 2); c.lineTo(f.x + 7, by2 - 2); c.fill(); }
    }
    /* enemies off screen that have you in their sights: a red chevron on the edge, pointing at them */
    if (!G.over) {
      var por2 = this.w < this.h, em = 20, etp = 128 / z, ebt = this.vh - (por2 && this.h > 640 ? 350 : por2 ? 285 : 90) / z, foes = [];
      for (i = 1; i < G.units.length; i++) { var q = G.units[i]; if (q.side && q.hp > 0 && q.tgt === pl.id) { var qx = q.x - ox, qy = q.y - oy; if (qx < 0 || qy < 70 / z || qx > this.vw || qy > this.vh - (por2 ? 215 : 60) / z) foes.push([MR.dist(q.x, q.y, pl.x, pl.y), q]); } }
      foes.sort(function (A, B) { return A[0] - B[0]; });
      for (i = 0; i < Math.min(4, foes.length); i++) {
        var fq = foes[i][1], EX = ox + MR.clamp(fq.x - ox, em, this.vw - em), EY = oy + MR.clamp(fq.y - oy, etp, ebt), ea = Math.atan2(fq.y - EY, fq.x - EX), aimed = fq.id === pl.tgt, pulse = fq.see ? 0.75 + 0.25 * Math.sin(this.t * 9) : 0.6;
        c.save(); c.translate(EX, EY); c.rotate(ea); c.globalAlpha = pulse; c.fillStyle = 'rgba(14,6,4,.78)'; c.beginPath(); c.arc(0, 0, 13, 0, PI2); c.fill();
        c.fillStyle = aimed ? '#fff1c4' : '#ff6a48'; c.beginPath(); c.moveTo(9, 0); c.lineTo(-5, -7); c.lineTo(-1, 0); c.lineTo(-5, 7); c.closePath(); c.fill(); c.restore();
      }
      c.globalAlpha = 1;
    }
    /* screen-space tints */
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); var w = this.w, h = this.h;
    if (!this.vig || this.vig.w !== w || this.vig.h !== h) { var v = c.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.42, w / 2, h * 0.46, Math.max(w, h) * 0.72), b = c.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.3, w / 2, h * 0.46, Math.max(w, h) * 0.6), s = c.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.25, w / 2, h * 0.46, Math.max(w, h) * 0.6); v.addColorStop(0, 'rgba(10,7,4,0)'); v.addColorStop(1, 'rgba(10,7,4,.46)'); b.addColorStop(0, 'rgba(130,24,10,0)'); b.addColorStop(1, 'rgba(130,24,10,.85)'); s.addColorStop(0, 'rgba(120,130,30,.1)'); s.addColorStop(1, 'rgba(84,96,20,.75)'); this.vig = { w: w, h: h, v: v, b: b, s: s }; }
    c.fillStyle = this.vig.v; c.fillRect(0, 0, w, h);
    if (pl.gas) { c.fillStyle = this.vig.s; c.fillRect(0, 0, w, h); }
    var lo = pl.hp < pl.max * 0.3 ? 0.35 + 0.2 * Math.sin(this.t * 5) : 0, red = Math.max(this.hurtT * 0.8, lo); if (red > 0.02) { c.globalAlpha = Math.min(1, red); c.fillStyle = this.vig.b; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
    if (this.flash > 0.01) { c.fillStyle = 'rgba(255,248,226,' + this.flash * 0.55 + ')'; c.fillRect(0, 0, w, h); }
  };

  /* Trench map used by the pause screen: ours in blue, theirs in red, as on the period sheets. */
  P.sheet = function (canvas) {
    var G = this.g, m = G.map, w = canvas.clientWidth || 300, d = Math.min(2, g.devicePixelRatio || 1), s = w / m.w, h = Math.round(s * m.h), c = canvas.getContext('2d'), x, y, t;
    canvas.width = w * d; canvas.height = h * d; canvas.style.height = h + 'px'; c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = '#cbc7ab'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(70,64,40,.22)'; c.lineWidth = 1; for (x = 0; x <= m.w; x += 5) { c.beginPath(); c.moveTo(x * s, 0); c.lineTo(x * s, h); c.stroke(); } for (y = 0; y <= m.h; y += 5) { c.beginPath(); c.moveTo(0, y * s); c.lineTo(w, y * s); c.stroke(); }
    var ours = G.def.line - 2;
    /* ground first: water, craters, ruins and concrete, drawn soft so the trench lines read on top */
    for (y = 0; y < m.h; y++) for (x = 0; x < m.w; x++) {
      t = m.get(x, y); var cx = (x + 0.5) * s, cy = (y + 0.5) * s;
      if (t === T.WATER) { c.fillStyle = 'rgba(120,150,152,.75)'; c.beginPath(); c.arc(cx, cy, s * 0.62, 0, PI2); c.fill(); }
      else if (t === T.CRATER) { c.fillStyle = 'rgba(96,78,44,.16)'; c.beginPath(); c.arc(cx, cy, s * 0.6, 0, PI2); c.fill(); }
      else if (t === T.BRICK) { c.fillStyle = 'rgba(107,90,69,.85)'; c.fillRect(x * s + s * 0.12, y * s + s * 0.12, s * 0.76, s * 0.76); }
      else if (t === T.TREE) { c.fillStyle = 'rgba(92,110,64,.55)'; c.beginPath(); c.arc(cx, cy, s * 0.36, 0, PI2); c.fill(); }
      else if (t === T.WALL || t === T.SLIT || t === T.FLOOR) { c.fillStyle = t === T.FLOOR ? '#9a9684' : '#3a3a32'; c.fillRect(x * s, y * s, s + 0.4, s + 0.4); }
    }
    /* trenches: each side filled as one shape, so no seams show, then inked along its outer edges */
    var isT = function (a, b) { if (a < 0 || b < 0 || a >= m.w || b >= m.h) return false; var q = m.get(a, b); return q === T.TRENCH || q === T.PROPT || q === T.RAMP; };
    [[0, '#2f5d82', '#17314a'], [1, '#b8402a', '#5e1f13']].forEach(function (side) {
      var mine = function (a, b) { return isT(a, b) && (b <= ours) === !!side[0]; };
      c.fillStyle = side[1]; c.beginPath();
      for (y = 0; y < m.h; y++) for (x = 0; x < m.w; x++) if (mine(x, y)) c.rect(x * s, y * s, s, s);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1; c.beginPath();
      for (y = 0; y < m.h; y++) for (x = 0; x < m.w; x++) if (mine(x, y) && !mine(x, y - 1)) { c.moveTo(x * s, y * s + 1.2); c.lineTo(x * s + s, y * s + 1.2); }
      c.stroke();
      c.strokeStyle = side[2]; c.lineWidth = 1.6; c.lineCap = 'square'; c.beginPath();
      for (y = 0; y < m.h; y++) for (x = 0; x < m.w; x++) {
        if (!mine(x, y)) continue;
        var X0 = x * s, Y0 = y * s, X1 = X0 + s, Y1 = Y0 + s;
        if (!mine(x, y - 1)) { c.moveTo(X0, Y0); c.lineTo(X1, Y0); }
        if (!mine(x, y + 1)) { c.moveTo(X0, Y1); c.lineTo(X1, Y1); }
        if (!mine(x - 1, y)) { c.moveTo(X0, Y0); c.lineTo(X0, Y1); }
        if (!mine(x + 1, y)) { c.moveTo(X1, Y0); c.lineTo(X1, Y1); }
      }
      c.stroke(); c.lineCap = 'butt';
    });
    /* ladders as pale rungs, wire as a barbed line */
    c.strokeStyle = 'rgba(239,233,207,.85)'; c.lineWidth = 1.2; c.beginPath();
    for (y = 0; y < m.h; y++) for (x = 0; x < m.w; x++) if (m.get(x, y) === T.RAMP) { c.moveTo((x + 0.3) * s, (y + 0.5) * s); c.lineTo((x + 0.7) * s, (y + 0.5) * s); }
    c.stroke();
    c.strokeStyle = 'rgba(58,52,36,.85)'; c.lineWidth = 0.9; c.beginPath();
    for (y = 0; y < m.h; y++) for (x = 0; x < m.w; x++) if (m.get(x, y) === T.WIRE) {
      var wx = (x + 0.5) * s, wy = (y + 0.5) * s, k = s * 0.18;
      if (m.get(x + 1, y) === T.WIRE) { c.moveTo(wx, wy); c.lineTo(wx + s, wy); }
      if ((x + y) % 2 === 0) { c.moveTo(wx - k, wy - k); c.lineTo(wx + k, wy + k); c.moveTo(wx + k, wy - k); c.lineTo(wx - k, wy + k); }
    }
    c.stroke();
    /* worn edges of the sheet */
    var vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75); vg.addColorStop(0, 'rgba(90,76,40,0)'); vg.addColorStop(1, 'rgba(90,76,40,.28)'); c.fillStyle = vg; c.fillRect(0, 0, w, h);
    function dot(px, py, r, col) { c.fillStyle = '#efe9cf'; c.beginPath(); c.arc(px / TS * s, py / TS * s, r + 1.5, 0, PI2); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(px / TS * s, py / TS * s, r, 0, PI2); c.fill(); }
    G.props.forEach(function (q) { if (q.k === 'depot') { c.fillStyle = '#efe9cf'; c.fillRect(q.x / TS * s - 5, q.y / TS * s - 5, 10, 10); c.fillStyle = '#1d211c'; c.fillRect(q.x / TS * s - 3.5, q.y / TS * s - 3.5, 7, 7); } });
    c.lineWidth = 1; c.strokeStyle = '#1d211c'; c.fillStyle = '#efe9cf'; G.units.forEach(function (u) { if (!u.side && u.k !== 'player') { c.beginPath(); c.arc(u.x / TS * s, u.y / TS * s, 2.4, 0, PI2); c.fill(); c.stroke(); } });
    var f = G.focus(); if (f) { var X = f.x / TS * s, Y = f.y / TS * s; c.strokeStyle = '#1d211c'; c.lineWidth = 2; c.beginPath(); c.arc(X, Y, 10, 0, PI2); c.moveTo(X - 15, Y); c.lineTo(X + 15, Y); c.moveTo(X, Y - 15); c.lineTo(X, Y + 15); c.stroke(); }
    var PX = G.player.x / TS * s, PY = G.player.y / TS * s; c.strokeStyle = 'rgba(29,33,28,.45)'; c.lineWidth = 1.5; c.beginPath(); c.arc(PX, PY, 10, 0, PI2); c.stroke();
    dot(G.player.x, G.player.y, 5, '#1d211c'); c.font = '700 11px system-ui, sans-serif'; var lft = f ? f.x / TS * s > PX : PX > w - 44; if (PX < 44) lft = false; if (PX > w - 44) lft = true; c.textAlign = lft ? 'right' : 'left'; var LX = PX + (lft ? -13 : 13); c.lineWidth = 3; c.strokeStyle = '#efe9cf'; c.strokeText('YOU', LX, PY + 4); c.fillStyle = '#1d211c'; c.fillText('YOU', LX, PY + 4);
  };
  MR.Renderer = Renderer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
