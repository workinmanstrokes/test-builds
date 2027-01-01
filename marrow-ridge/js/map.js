/* Tile map: trench levels, line of sight, pathfinding, and the layout builder. */
(function (g) {
  'use strict';
  var MR = g.MR, TS = MR.TILE;
  var T = MR.T = { MUD: 0, TRENCH: 1, WALL: 2, BAG: 3, WIRE: 4, WATER: 5, CRATER: 6, RAMP: 7, FLOOR: 8,
    RUBBLE: 9, TREE: 10, ROCK: 11, BRICK: 12, SLIT: 13, PROP: 14, PROPT: 15 };
  /*                    mud tr wal bag wir wat cra ram flo rub tre roc bri sli pro prt */
  var SOLID = MR.SOLID = [0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1];
  /* 0 = surface, 1 = below ground, 2 = ladder joining both */
  var LEVEL = MR.LEVEL = [0, 1, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0, 0, 0, 0, 1];
  var OPAQUE = MR.OPAQUE = [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0];
  MR.SPEED = [0.92, 1, 1, 1, 0.34, 0.55, 0.8, 0.8, 1, 0.75, 1, 1, 1, 1, 1, 1];
  var COST = [1.2, 1, 9, 9, 7, 3, 1.5, 1.2, 1, 1.6, 9, 9, 9, 9, 9, 9];
  MR.LIP = 100; /* a shooter this close to sandbags fires over them */

  function Map(w, h) {
    this.w = w; this.h = h;
    this.t = new Uint8Array(w * h);
    this.bunkers = [];
  }
  Map.prototype.get = function (x, y) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? T.ROCK : this.t[y * this.w + x];
  };
  Map.prototype.set = function (x, y, v) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.t[y * this.w + x] = v;
  };
  Map.prototype.at = function (px, py) { return this.get(Math.floor(px / TS), Math.floor(py / TS)); };
  Map.prototype.encode = function () {
    var s = '';
    for (var i = 0; i < this.t.length; i++) s += this.t[i].toString(16);
    return s;
  };
  Map.prototype.decode = function (s) {
    for (var i = 0; i < this.t.length; i++) this.t[i] = parseInt(s[i], 16);
  };
  /* Walk every tile crossed by a segment; stop when fn returns true. */
  Map.prototype.ray = function (x0, y0, x1, y1, fn) {
    var tx = Math.floor(x0 / TS), ty = Math.floor(y0 / TS);
    var ex = Math.floor(x1 / TS), ey = Math.floor(y1 / TS);
    var dx = x1 - x0, dy = y1 - y0;
    var sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    var ix = dx ? Math.abs(TS / dx) : Infinity, iy = dy ? Math.abs(TS / dy) : Infinity;
    var nx = dx ? ((dx > 0 ? (tx + 1) * TS - x0 : x0 - tx * TS) / Math.abs(dx)) : Infinity;
    var ny = dy ? ((dy > 0 ? (ty + 1) * TS - y0 : y0 - ty * TS) / Math.abs(dy)) : Infinity;
    for (var n = 0; n < 200; n++) {
      if (fn(tx, ty, this.get(tx, ty))) return true;
      if (tx === ex && ty === ey) return false;
      if (nx < ny) { nx += ix; tx += sx; } else { ny += iy; ty += sy; }
    }
    return false;
  };
  Map.prototype.los = function (x0, y0, x1, y1) {
    return !this.ray(x0, y0, x1, y1, function (x, y, t) { return OPAQUE[t] === 1; });
  };
  Map.prototype.clearShot = function (x0, y0, x1, y1) {
    return !this.ray(x0, y0, x1, y1, function (x, y, t) {
      if (OPAQUE[t] || t === T.TREE) return true;
      return t === T.BAG && MR.dist((x + 0.5) * TS, (y + 0.5) * TS, x0, y0) > MR.LIP;
    });
  };
  /* You may drop into a trench anywhere, but only climb out by a ladder. */
  Map.prototype.canStep = function (a, b) {
    return !SOLID[b] && !(LEVEL[a] === 1 && LEVEL[b] === 0);
  };
  Map.prototype.nearestOpen = function (tx, ty) {
    if (!SOLID[this.get(tx, ty)]) return [tx, ty];
    /* prefer the same level, then a side rather than a corner */
    var lv = LEVEL[this.get(tx, ty)], best = [tx, ty], bs = 1e9;
    for (var r = 1; r < 8 && bs > 1e8; r++) for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) {
      var t = this.get(tx + x, ty + y);
      if (Math.max(Math.abs(x), Math.abs(y)) !== r || SOLID[t]) continue;
      var s = Math.abs(x) + Math.abs(y) + (LEVEL[t] === lv ? 0 : 20);
      if (s < bs) { bs = s; best = [tx + x, ty + y]; }
    }
    return best;
  };
  var DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
  /* A* over directed trench edges. Returns flat pixel waypoints; .ok is false if only a nearest approach exists. */
  Map.prototype.path = function (px, py, qx, qy) {
    var w = this.w, n = w * this.h, self = this;
    var sx = MR.clamp(Math.floor(px / TS), 0, w - 1), sy = MR.clamp(Math.floor(py / TS), 0, this.h - 1);
    var e = this.nearestOpen(MR.clamp(Math.floor(qx / TS), 0, w - 1), MR.clamp(Math.floor(qy / TS), 0, this.h - 1));
    var ex = e[0], ey = e[1], start = sy * w + sx, goal = ey * w + ex;
    if (!this._g || this._g.length !== n) {
      this._g = new Float32Array(n); this._c = new Int32Array(n); this._d = new Uint8Array(n);
    }
    var G = this._g.fill(1e9), C = this._c.fill(-1), D = this._d.fill(0);
    var heap = [], keys = [];
    function push(i, k) {
      var c = heap.length; heap.push(i); keys.push(k);
      while (c > 0) {
        var p = (c - 1) >> 1;
        if (keys[p] <= k) break;
        heap[c] = heap[p]; keys[c] = keys[p]; c = p;
      }
      heap[c] = i; keys[c] = k;
    }
    function pop() {
      var top = heap[0], i = heap.pop(), k = keys.pop(), len = heap.length;
      if (len) {
        var c = 0;
        for (;;) {
          var m = c * 2 + 1;
          if (m >= len) break;
          if (m + 1 < len && keys[m + 1] < keys[m]) m++;
          if (keys[m] >= k) break;
          heap[c] = heap[m]; keys[c] = keys[m]; c = m;
        }
        heap[c] = i; keys[c] = k;
      }
      return top;
    }
    function hh(x, y) { var a = Math.abs(x - ex), b = Math.abs(y - ey); return Math.max(a, b) + 0.414 * Math.min(a, b); }
    G[start] = 0; push(start, hh(sx, sy));
    var best = start, bestH = hh(sx, sy);
    while (heap.length) {
      var cur = pop();
      if (D[cur]) continue;
      D[cur] = 1;
      if (cur === goal) { best = cur; break; }
      var cx = cur % w, cy = (cur - cx) / w, ct = this.t[cur], h0 = hh(cx, cy);
      if (h0 < bestH) { bestH = h0; best = cur; }
      for (var k = 0; k < 8; k++) {
        var nx = cx + DX[k], ny = cy + DY[k];
        if (nx < 0 || ny < 0 || nx >= w || ny >= this.h) continue;
        var ni = ny * w + nx, nt = this.t[ni];
        if (D[ni] || !self.canStep(ct, nt)) continue;
        if (k > 3) {
          var o1 = this.get(nx, cy), o2 = this.get(cx, ny);
          if (!self.canStep(ct, o1) || !self.canStep(ct, o2) || !self.canStep(o1, nt) || !self.canStep(o2, nt)) continue;
        }
        var c2 = G[cur] + COST[nt] * (k > 3 ? 1.414 : 1);
        if (c2 < G[ni]) { G[ni] = c2; C[ni] = cur; push(ni, c2 + hh(nx, ny)); }
      }
    }
    var out = [], p = best;
    while (p !== start && p >= 0) { out.push(p); p = C[p]; }
    out.reverse();
    var res = [];
    for (var i = 0; i < out.length; i++) { var ox = out[i] % w; res.push((ox + 0.5) * TS, ((out[i] - ox) / w + 0.5) * TS); }
    res.ok = best === goal;
    return res;
  };
  MR.Map = Map;

  /* ---------- Layout builder used by the mission files ---------- */
  function Builder(w, h, seed) {
    this.m = new Map(w, h);
    this.rs = { s: seed };
    this.foes = []; this.pals = []; this.picks = []; this.props = []; this.objs = []; this.start = [2, 2];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      this.m.set(x, y, edge ? T.ROCK : T.MUD);
    }
  }
  var B = Builder.prototype;
  B.r = function () { return MR.rand(this.rs); };
  B.dig = function (x, y) {
    if (x > 0 && y > 0 && x < this.m.w - 1 && y < this.m.h - 1) this.m.set(x, y, T.TRENCH);
  };
  /* Zig-zag fire trench, two tiles wide, with fire bays and traverses. */
  B.line = function (y, x0, x1, o) {
    o = o || {};
    var bay = o.bay || 5, trav = o.trav || 3, depth = o.depth === undefined ? 2 : o.depth, ph = o.phase || 0;
    var L = { y: y, x0: x0, x1: x1, ys: {} }, prev = null;
    for (var x = x0; x <= x1; x++) {
      var yy = y + ((x + ph) % (bay + trav) < bay ? 0 : depth);
      L.ys[x] = yy;
      var a = prev === null ? yy : Math.min(prev, yy), b = prev === null ? yy : Math.max(prev, yy);
      for (var k = a; k <= b + 1; k++) this.dig(x, k);
      prev = yy;
    }
    return L;
  };
  /* Zig-zag communication trench running north-south. */
  B.comm = function (x, y0, y1) {
    var prev = x, mid = [];
    for (var y = y0; y <= y1; y++) {
      var xx = x + (Math.floor((y - y0) / 4) % 2 ? 2 : 0);
      for (var k = Math.min(prev, xx); k <= Math.max(prev, xx) + 1; k++) this.dig(k, y);
      prev = xx; mid.push([xx, y]);
    }
    return mid;
  };
  B.room = function (x, y, w, h) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.dig(x + i, y + j); };
  B.edge = function (L, x, side) {
    var y = L.ys[x];
    while (this.m.get(x, y) === T.TRENCH) y += side;
    return y;
  };
  B.ramps = function (L, xs, side) {
    for (var i = 0; i < xs.length; i++) for (var d = 0; d < 2; d++) {
      var y = this.edge(L, xs[i] + d, side);
      if (this.m.get(xs[i] + d, y) !== T.ROCK) this.m.set(xs[i] + d, y, T.RAMP);
      if (LEVEL[this.m.get(xs[i] + d, y + side)] === 0 && this.m.get(xs[i] + d, y + side) !== T.ROCK) this.m.set(xs[i] + d, y + side, T.MUD);
    }
  };
  B.parapet = function (L, side, density) {
    for (var x = L.x0; x <= L.x1; x++) {
      if (x % 5 < 3 && this.r() < (density || 0.8)) {
        var y = this.edge(L, x, side);
        if (this.m.get(x, y) === T.MUD && this.m.get(x - 1, y) !== T.RAMP && this.m.get(x + 1, y) !== T.RAMP) this.m.set(x, y, T.BAG);
      }
    }
  };
  B.wire = function (y, x0, x1, gaps) {
    for (var x = x0; x <= x1; x++) {
      if (gaps && (gaps.indexOf(x) >= 0 || gaps.indexOf(x - 1) >= 0)) continue;
      if (this.m.get(x, y) === T.MUD) this.m.set(x, y, T.WIRE);
    }
  };
  B.bags = function (x0, y, x1) { for (var x = x0; x <= x1; x++) if (this.m.get(x, y) === T.MUD) this.m.set(x, y, T.BAG); };
  B.waste = function (y0, y1, o) {
    var self = this, w = this.m.w;
    function put(n, t) {
      for (var i = 0; i < n; i++) {
        var x = 2 + Math.floor(self.r() * (w - 4)), y = y0 + Math.floor(self.r() * (y1 - y0 + 1));
        if (self.m.get(x, y) === T.MUD) self.m.set(x, y, t);
        if (t === T.CRATER && self.r() < 0.55 && self.m.get(x + 1, y) === T.MUD) self.m.set(x + 1, y, t);
        if (t === T.WATER && self.r() < 0.6 && self.m.get(x + 1, y) === T.MUD) self.m.set(x + 1, y, t);
        if (t === T.WATER && self.r() < 0.6 && self.m.get(x, y + 1) === T.MUD) self.m.set(x, y + 1, t);
      }
    }
    put(o.water || 0, T.WATER); put(o.craters || 0, T.CRATER); put(o.trees || 0, T.TREE); put(o.bags || 0, T.BAG);
  };
  B.ruin = function (x, y, w, h) {
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
      var side = i === 0 || j === 0 || i === w - 1 || j === h - 1;
      if (side && this.r() < 0.62 && this.m.get(x + i, y + j) === T.MUD) this.m.set(x + i, y + j, T.BRICK);
    }
  };
  /* Concrete bunker: doors join both levels, slits let fire through. */
  B.bunker = function (x, y, w, h, doors, slits) {
    var i, j;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      this.m.set(x + i, y + j, i === 0 || j === 0 || i === w - 1 || j === h - 1 ? T.WALL : T.FLOOR);
    }
    for (i = 0; i < doors.length; i++) this.m.set(doors[i][0], doors[i][1], T.RAMP);
    for (i = 0; slits && i < slits.length; i++) this.m.set(slits[i][0], slits[i][1], T.SLIT);
    this.m.bunkers.push({ x: x, y: y, w: w, h: h });
  };
  B.on = function (L, x) { return [x, L.ys[x]]; };
  B.foe = function (k, x, y, tag) { this.foes.push({ k: k, x: x, y: y, tag: tag || '' }); };
  B.garrison = function (L, kinds, x0, x1) {
    for (var i = 0; i < kinds.length; i++) {
      var x = Math.round(MR.lerp(x0, x1, kinds.length > 1 ? i / (kinds.length - 1) : 0.5));
      this.foe(kinds[i], x, L.ys[x]);
    }
  };
  B.fill = function (t) { for (var y = 1; y < this.m.h - 1; y++) for (var x = 1; x < this.m.w - 1; x++) this.m.set(x, y, t); };
  B.pal = function (k, x, y, tag) { this.pals.push({ k: k, x: x, y: y, tag: tag || '' }); };
  /* scenery: 'lamp' and 'fire' leave the tile alone, 'crate' blocks it */
  B.decor = function (k, x, y) { if (k === 'crate') this.m.set(x, y, LEVEL[this.m.get(x, y)] === 1 ? T.PROPT : T.PROP); this.props.push({ k: k, x: x, y: y }); };
  B.depotAt = function (x, y) { this.m.set(x, y, T.PROPT); this.props.push({ k: 'depot', x: x, y: y }); return [x, y - 1]; };
  B.pick = function (k, x, y) { this.picks.push({ k: k, x: x, y: y }); };
  /* Supply depot cut into the rear wall of a trench so it never blocks the way. */
  B.depot = function (L, x) {
    for (var d = 0; d < 6; d++) for (var s = -1; s <= 1; s += 2) {
      var xx = x + d * s;
      if (L.ys[xx] === undefined) continue;
      var y = this.edge(L, xx, 1);
      if (this.m.get(xx, y) === T.MUD) {
        this.m.set(xx, y, T.PROPT);
        this.props.push({ k: 'depot', x: xx, y: y });
        return [xx, y - 1];
      }
    }
    throw new Error('no room for depot');
  };
  B.target = function (k, x, y) {
    var lv = LEVEL[this.m.get(x, y)];
    this.m.set(x, y, lv === 1 ? T.PROPT : T.PROP);
    this.props.push({ k: k, x: x, y: y, hot: 1 });
    return { x: x, y: y };
  };
  B.obj = function (o) { this.objs.push(o); };
  MR.Builder = Builder;
})(typeof globalThis !== 'undefined' ? globalThis : this);
