/* Progress, settings and the suspended battle, kept in localStorage. */
(function (g) {
  'use strict';
  var MR = g.MR, KEY = 'marrowridge.v1', BKEY = 'marrowridge.battle.v1';
  function fresh() {
    return { v: 2, done: {}, up: {}, weapon: 'rifle', epilogue: 0, stand: { w: 0, k: 0 }, life: { kills: 0, battles: 0, wins: 0, time: 0, blade: 0, tanks: 0 }, hon: {}, met: {}, keep: 0,
      set: { sfx: 0.8, music: 0.5, diff: 1, assist: 1, shake: 1, fx: 1, lefty: 0, buzz: 1, auto: 0, route: 1 } };
  }
  function Store(ls) {
    this.ls = ls; this.d = fresh(); this.ok = true;
    try {
      var s = JSON.parse(ls.getItem(KEY) || 'null');
      if (s && typeof s === 'object') {
        if (s.v !== 2 && s.done) { /* progress used to be stored by mission number */
          var nd = {}, n = 0; for (var i in s.done) if (MR.OLD_IDS[i]) { nd[MR.OLD_IDS[i]] = s.done[i]; n++; }
          s.done = nd; s.keep = n; s.v = 2;
        }
        for (var k in this.d) if (k !== 'set' && s[k] !== undefined && s[k] !== null) this.d[k] = s[k];
        for (var q in this.d.set) if (s.set && typeof s.set[q] === 'number') this.d.set[q] = s.set[q];
      }
    } catch (e) { this.d = fresh(); }
  }
  var P = Store.prototype;
  P.flush = function () { try { this.ls.setItem(KEY, JSON.stringify(this.d)); return true; } catch (e) { this.ok = false; return false; } };
  P.result = function (i) { return i === 'stand' ? null : this.d.done[MR.MISSIONS[i].id]; };
  P.wins = function () { var n = 0; for (var i = 0; i < MR.MISSIONS.length; i++) if (this.result(i)) n++; else break; return n; };
  P.total = function () { return Object.keys(this.d.done).length; };
  P.unlocked = function (i) { return i === 'stand' ? this.total() > 0 : i <= this.wins() || !!this.result(i); };
  P.level = function (id) { return this.d.up[id] || 0; };
  P.points = function () {
    var n = 0, k, j;
    for (k in this.d.done) { n += 2; for (j = 0; j < 3; j++) if (this.d.done[k].m[j]) n++; }
    MR.UPGRADES.forEach(function (u) { for (j = 0; j < this.level(u.id); j++) n -= MR.upgradeCost(j); }, this);
    return n;
  };
  P.record = function (i, medals, time, kills) {
    i = MR.MISSIONS[i].id; var o = this.d.done[i] || { m: [false, false, false], t: 0, k: 0 };
    o.m = o.m.map(function (v, j) { return v || !!medals[j]; });
    o.t = o.t ? Math.min(o.t, time) : time; o.k = Math.max(o.k, kills);
    this.d.done[i] = o; this.flush();
  };
  P.upgrade = function (id) {
    var u = MR.UPGRADES.filter(function (x) { return x.id === id; })[0], l = this.level(id);
    if (!u || l >= u.max || this.points() < MR.upgradeCost(l)) return false;
    this.d.up[id] = l + 1; this.flush(); return true;
  };
  P.weaponOpen = function (id) { return MR.WEAPONS[id].unlock <= this.total() || (id === 'lmg' && this.d.keep >= 6); };
  /* Lifetime record and honours. Returns the honours earned by this battle. */
  P.service = function (g) {
    var L = this.d.life, s = g.stats, win = g.over === 'win', got = [], self = this;
    L.kills += s.kills; L.battles++; L.wins += win ? 1 : 0; L.time += g.time; L.blade += s.blade; L.tanks += s.tanks;
    if (g.def.endless) { this.d.stand.w = Math.max(this.d.stand.w, g.waveN); this.d.stand.k = Math.max(this.d.stand.k, s.kills); }
    MR.HONOURS.forEach(function (h) { if (!self.d.hon[h.id] && h.test(g, self, win)) { self.d.hon[h.id] = 1; got.push(h); } });
    this.flush(); return got;
  };
  P.saveBattle = function (cur, cp) { try { this.ls.setItem(BKEY, JSON.stringify({ cur: cur, cp: cp })); return true; } catch (e) { return false; } };
  P.battle = function () { try { var b = JSON.parse(this.ls.getItem(BKEY) || 'null'); return b && b.cur ? b : null; } catch (e) { return null; } };
  P.clearBattle = function () { try { this.ls.removeItem(BKEY); } catch (e) { /* storage blocked */ } };
  P.reset = function () { var s = this.d.set; this.d = fresh(); this.d.set = s; this.clearBattle(); this.flush(); };
  MR.Store = Store;
})(typeof globalThis !== 'undefined' ? globalThis : this);
