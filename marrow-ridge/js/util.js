/* Marrow Ridge - shared helpers. No DOM access, so it also runs under Node. */
(function (g) {
  'use strict';
  var MR = g.MR = g.MR || {};
  MR.TILE = 40;
  /* seconds the enemy holds fire when a battle starts or resumes, so you can see where you are */
  MR.CALM = 4;
  /* a tapped grenade skips enemies nearer than this; your own blast reaches about 82 */
  MR.NADE_MIN = 110;
  MR.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  MR.lerp = function (a, b, t) { return a + (b - a) * t; };
  MR.dist = function (a, b, c, d) { var x = a - c, y = b - d; return Math.sqrt(x * x + y * y); };
  MR.angDiff = function (a, b) {
    var d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  MR.lerpA = function (a, b, t) { return a + MR.angDiff(a, b) * t; };
  /* Deterministic generator; state lives in a plain object so it can be saved. */
  MR.rand = function (st) {
    st.s = (st.s + 0x6D2B79F5) | 0;
    var t = Math.imul(st.s ^ (st.s >>> 15), 1 | st.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /* Stable per-coordinate noise for scenery. */
  MR.hash = function (x, y, k) {
    var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k | 0, 2147483647 ^ 0x5bd1e995);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 16), 0x5bd1e995);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  };
  MR.fmtTime = function (s) {
    s = Math.max(0, Math.ceil(s));
    var r = s % 60;
    return Math.floor(s / 60) + ':' + (r < 10 ? '0' : '') + r;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
