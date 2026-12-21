/* Arcade Loop Kit v1 — original shared snippet for Mike's Arcade.
   Daily seed from local date, play streak, personal best, true-gap
   near-miss text, one-tap retry helper. localStorage only, namespaced
   per game: loopkit.<slug>.v1 — never touches a game's own save keys.
   Embed inline in single-file games; this file is the canonical copy. */
(function (global) {
  'use strict';

  function dateKey(d) {
    var t = d ? new Date(d) : new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') +
      '-' + String(t.getDate()).padStart(2, '0');
  }
  function shiftKey(key, days) {
    var p = key.split('-');
    var t = new Date(+p[0], +p[1] - 1, +p[2] + days);
    return dateKey(t);
  }
  /* FNV-1a hash of slug + date -> stable 32-bit daily seed. */
  function hashSeed(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }
  function mulberry32(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(slug, opts) {
    opts = opts || {};
    var unit = opts.unit || 'points';
    var key = 'loopkit.' + slug + '.v1';
    var store = opts.storage || null;
    if (!store) { try { store = global.localStorage; } catch (e) { store = null; } }
    var mem = null;

    function load() {
      if (mem) return mem;
      var s = null;
      try { var raw = store && store.getItem(key); if (raw) s = JSON.parse(raw); } catch (e) {}
      if (!s || typeof s !== 'object') {
        s = { best: 0, streak: 0, bestStreak: 0, lastDay: '', plays: 0, dailyBest: {} };
        /* one-time migration seed from the game's existing save */
        if (opts.migrate) {
          try {
            var m = opts.migrate() || {};
            if (m.best > 0) s.best = m.best;
            if (m.streak > 0) { s.streak = m.streak; s.bestStreak = m.streak; }
            if (m.lastDay) s.lastDay = m.lastDay;
          } catch (e) {}
        }
      }
      if (!s.dailyBest) s.dailyBest = {};
      mem = s;
      return s;
    }
    function save() {
      try { if (store) store.setItem(key, JSON.stringify(mem)); } catch (e) {}
    }
    function today() { return dateKey(opts.now ? opts.now() : null); }
    /* Streak shown before playing today: yesterday's streak still counts
       as alive; anything older has lapsed to 0. */
    function liveStreak(s) {
      var t = today();
      if (s.lastDay === t || s.lastDay === shiftKey(t, -1)) return s.streak;
      return 0;
    }

    var api = {
      slug: slug,
      dateKey: dateKey,
      today: today,
      dailySeed: function (d) { return hashSeed(slug + ':' + (d ? dateKey(d) : today())); },
      dailyRng: function (d) { return mulberry32(api.dailySeed(d)); },
      rng: mulberry32,
      getState: function () {
        var s = load();
        return { best: s.best, streak: liveStreak(s), bestStreak: s.bestStreak,
          lastDay: s.lastDay, plays: s.plays, playedToday: s.lastDay === today(),
          dailyBest: s.dailyBest[today()] || 0 };
      },
      /* Record a finished run. Returns true-gap facts for the results UI. */
      recordResult: function (score, ropts) {
        ropts = ropts || {};
        score = Math.max(0, Math.floor(+score || 0));
        var s = load(), t = today(), prevBest = s.best;
        var firstToday = s.lastDay !== t;
        if (firstToday) {
          s.streak = (s.lastDay === shiftKey(t, -1)) ? s.streak + 1 : 1;
          s.lastDay = t;
          if (s.streak > s.bestStreak) s.bestStreak = s.streak;
        }
        s.plays++;
        var isBest = score > prevBest;
        if (isBest) s.best = score;
        if (ropts.daily && score > (s.dailyBest[t] || 0)) s.dailyBest[t] = score;
        /* keep only the last 14 daily entries */
        var days = Object.keys(s.dailyBest).sort();
        while (days.length > 14) delete s.dailyBest[days.shift()];
        save();
        return { score: score, prevBest: prevBest, best: s.best, isBest: isBest,
          gap: prevBest - score, streak: s.streak, firstToday: firstToday,
          nearMiss: api.nearMissText(score, prevBest) };
      },
      nearMissText: function (score, prevBest) {
        score = Math.floor(+score || 0); prevBest = Math.floor(+prevBest || 0);
        if (prevBest <= 0) return score > 0
          ? 'First score on the board: ' + score + ' ' + unit + '.'
          : 'No score yet — the board is wide open.';
        if (score > prevBest) return 'New personal best — beat your old ' +
          prevBest + ' by ' + (score - prevBest) + ' ' + unit + '!';
        if (score === prevBest) return 'Dead even with your best of ' + prevBest + ' ' + unit + '.';
        return (prevBest - score) + ' ' + unit + ' short of your best (' + prevBest + ').';
      },
      /* Visible one-line status for title/results screens. */
      statusText: function () {
        var st = api.getState();
        return '📅 Daily ' + today().slice(5) + ' · 🔥 ' + st.streak +
          '-day streak · Best: ' + st.best + ' ' + unit +
          (st.playedToday ? ' · daily played ✓' : '');
      },
      mountBar: function (el, extra) {
        if (!el || typeof document === 'undefined') return null;
        var bar = document.createElement('div');
        bar.className = 'loopkit-bar';
        bar.setAttribute('role', 'status');
        bar.style.cssText = 'box-sizing:border-box;max-width:100%;margin:8px auto;' +
          'padding:10px 12px;min-height:44px;display:flex;align-items:center;' +
          'justify-content:center;text-align:center;font:700 14px/1.35 system-ui,sans-serif;' +
          'color:#ffe9a8;background:rgba(20,16,8,.72);border:1px solid rgba(255,201,60,.55);' +
          'border-radius:12px;overflow-wrap:anywhere';
        bar.textContent = api.statusText() + (extra ? ' · ' + extra : '');
        el.appendChild(bar);
        return bar;
      },
      refreshBar: function (bar, extra) {
        if (bar) bar.textContent = api.statusText() + (extra ? ' · ' + extra : '');
      }
    };
    return api;
  }

  global.LoopKit = { create: create, dateKey: dateKey, hashSeed: hashSeed, mulberry32: mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.LoopKit;
})(typeof window !== 'undefined' ? window : globalThis);
