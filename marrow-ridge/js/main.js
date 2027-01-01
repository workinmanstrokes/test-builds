/* Menus, HUD and the frame loop. */
(function (g) {
  'use strict';
  var MR = g.MR, STEP = 1 / 60;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
  var ls; try { ls = g.localStorage; ls.getItem('x'); } catch (e) { ls = null; }
  if (!ls) ls = { getItem: function () { return null; }, setItem: function () { throw new Error('no storage'); }, removeItem: function () {} };

  var store = new MR.Store(ls), S = store.d.set, snd = new MR.Sound(), scene = new MR.Scene($('scene')), ren = new MR.Renderer($('cv'));
  var game = null, state = 'title', prev = 'title', sel = 0, cp = null, last = 0, acc = 0, overT = 0, toasts = [], hud = {}, stepT = 0, saveT = 0, bannerT = 0, engT = 0, shownAt = 0, downAt = 0;
  var input = new MR.Input({ canvasArea: $('battle'), pad: $('pad'), base: $('base'), knob: $('knob'), fire: $('b-fire'), bomb: $('b-bomb'), use: $('b-use'), reload: $('b-reload'), swap: $('b-swap'), order: $('b-order') });

  function applySettings() {
    snd.volumes(S.sfx, S.music); ren.set.shake = S.shake; ren.set.fx = S.fx; ren.set.route = S.route; $('battle').classList.toggle('lefty', !!S.lefty); store.flush(); resize();
  }
  /* Chrome's "Desktop site" setting lays every page out about 980 pixels wide and shrinks it, which makes a phone game tiny.
     Spot that, lay the game out at the phone's real width, and scale it to fill the page. */
  function fitPage() {
    var W = g.innerWidth, H = g.innerHeight, s = g.screen || {}, lo = Math.min(s.width, s.height), hi = Math.max(s.width, s.height), k = 1, a = $('app').style, r = document.documentElement;
    if (navigator.maxTouchPoints > 0 && lo > 0 && lo <= 600) { var real = W > H ? hi : lo; if (g.outerWidth > 0) real = Math.min(real, g.outerWidth); if (W > real * 1.2) k = W / real; }
    MR.scale = k; a.transformOrigin = '0 0'; a.transform = k > 1 ? 'scale(' + k + ')' : ''; a.right = a.bottom = k > 1 ? 'auto' : ''; a.width = k > 1 ? W / k + 'px' : ''; a.height = k > 1 ? H / k + 'px' : '';
    r.style.setProperty('--vw', W / k / 100 + 'px'); r.style.setProperty('--vh', H / k / 100 + 'px'); r.classList.toggle('short', H > W && H / k <= 640);
  }
  function resize() {
    fitPage(); var w = $('app').clientWidth, h = $('app').clientHeight, d = g.devicePixelRatio || 1;
    fitTitle(w, h); ren.resize(w, h, d); scene.resize(w, h, d); if (state === 'campaign') MR.drawCampaign($('mapcv'), store.wins());
    if (game && state !== 'play' && !$('battle').hidden) ren.draw(null);
  }
  /* System fonts differ in width, so size the title to what this phone actually has. */
  function fitTitle(w, h) {
    var t = document.querySelector('h1'), box = Math.min(420, w - 36) * (w > h ? 0.8 : 1); t.style.fontSize = '100px';
    var tw = Math.max(t.children[0].offsetWidth, t.children[1].offsetWidth + 30); if (tw > 30) t.style.fontSize = Math.floor(Math.min(100 * box / tw, h * 0.2)) + 'px';
  }

  /* ---------- Screens ---------- */
  var OVERLAY = { pause: 1, depot: 1, result: 1 };
  function show(name) {
    shownAt = g.performance.now();
    if (name === 'back') name = prev;
    if (['settings', 'how', 'armoury', 'record'].indexOf(name) >= 0 && state !== name) prev = state;
    state = name;
    var all = document.querySelectorAll('.screen'); for (var i = 0; i < all.length; i++) all[i].classList.toggle('on', all[i].id === 's-' + name);
    var inBattle = name === 'play' || OVERLAY[name] || (name === 'settings' && prev === 'pause'); $('battle').hidden = !inBattle; $('scene').style.display = inBattle ? 'none' : '';
    $('hud').style.visibility = name === 'play' ? '' : 'hidden';
    input.active = name === 'play'; if (name !== 'play') input.clear();
    if (name === 'title') { fitTitle($('app').clientWidth, $('app').clientHeight); var b = store.battle(), sq = b && MR.Game.restore(b.cur); $('t-continue').hidden = !sq; if (sq) $('t-continue').textContent = 'Resume ' + sq.def.name; $('t-play').classList.toggle('main', !sq); $('t-stand').disabled = !store.unlocked('stand'); $('t-standnote').textContent = !store.unlocked('stand') ? 'After mission 1' : store.d.stand.w ? 'Best: wave ' + store.d.stand.w : 'Endless waves'; }
    wake(name === 'play');
    if (build[name]) build[name]();
    if (name !== 'title') guard();
    if (!inBattle && snd.scene !== 'menu') snd.setScene('menu');
  }
  function medalRow(m) { var d = el('div', 'medals'); m.forEach(function (x) { d.appendChild(el('i', x ? 'got' : '')); }); return d; }
  function gunButtons(box, note) {
    box.textContent = ''; if (!store.weaponOpen(store.d.weapon)) store.d.weapon = 'rifle';
    ['rifle', 'shotgun', 'smg', 'sharp', 'lmg'].forEach(function (id) {
      var w = MR.WEAPONS[id], open = store.weaponOpen(id), b = el('button', store.d.weapon === id ? 'on' : '', w.name);
      b.appendChild(el('small', '', open ? w.mag + ' rounds' : 'After mission ' + w.unlock)); b.disabled = !open; b.setAttribute('aria-pressed', store.d.weapon === id);
      b.onclick = function () { store.d.weapon = id; store.flush(); snd.play('reload'); gunButtons(box, note); }; box.appendChild(b);
    });
    note.textContent = MR.WEAPONS[store.d.weapon].note;
  }
  function diffButtons() {
    var box = $('br-diff'); box.textContent = '';
    MR.DIFF.forEach(function (d, i) { var b = el('button', S.diff === i ? 'on' : '', d.name); b.setAttribute('aria-pressed', S.diff === i); b.onclick = function () { S.diff = i; store.flush(); snd.play('tap'); diffButtons(); }; box.appendChild(b); });
    $('br-diffnote').textContent = MR.DIFF[S.diff].note;
  }
  var build = {
    campaign: function () {
      var wins = store.wins(), pins = $('pins'); pins.textContent = ''; $('c-pts').textContent = store.points() + ' to spend';
      MR.drawCampaign($('mapcv'), wins);
      MR.MISSIONS.forEach(function (m, i) {
        var open = store.unlocked(i), b = el('button', 'pin ' + (store.result(i) ? 'done' : open ? 'next' : 'lock') + (i === sel ? ' sel' : '')); b.appendChild(el('b', '', i + 1));
        b.style.left = m.pin[0] + '%'; b.style.top = m.pin[1] + '%'; b.setAttribute('aria-label', m.name + (open ? '' : ', locked')); b.onclick = function () { sel = i; snd.play('tap'); build.campaign(); }; pins.appendChild(b);
      });
      var m = MR.MISSIONS[sel], c = $('c-card'), d = store.result(sel); c.textContent = ''; c.appendChild(el('h3', '', (sel + 1) + '. ' + m.name));
      c.appendChild(el('p', 'note', m.date + (d ? '. Best time ' + MR.fmtTime(d.t) : store.unlocked(sel) ? '. Not yet attempted' : '. Win mission ' + sel + ' to open')));
      if (d) c.appendChild(medalRow(d.m));
      var go = el('button', 'btn ink', store.unlocked(sel) ? 'Read orders' : 'Locked'); go.disabled = !store.unlocked(sel); go.onclick = function () { snd.play('tap'); show('brief'); }; c.appendChild(go);
      if (wins === MR.MISSIONS.length) { var e = el('button', 'btn line', 'Read the epilogue'); e.onclick = function () { show('epilogue'); }; c.appendChild(e); }
    },
    brief: function () {
      var m = MR.def(sel), ol = $('br-objs'); $('br-back').setAttribute('data-go', m.endless ? 'title' : 'campaign'); $('br-go').textContent = m.endless ? 'Man the trench' : 'Go over the top'; $('br-name').textContent = m.name; $('br-date').textContent = m.date; $('br-text').textContent = m.brief; $('br-hint').textContent = m.hint; ol.textContent = '';
      new MR.Game(sel, {}).objs.forEach(function (o) { ol.appendChild(el('li', '', o.text)); });
      gunButtons($('br-guns'), $('br-gunnote')); diffButtons(); document.querySelector('#s-brief .scroll').scrollTop = 0;
    },
    armoury: function () {
      var box = $('a-list'), pts = store.points(); box.textContent = ''; $('a-pts').textContent = pts + ' to spend';
      MR.UPGRADES.forEach(function (u) {
        var l = store.level(u.id), r = el('div', 'item'), t = el('div'), n = el('b', '', u.name), p = el('span', 'pips'), i; for (i = 0; i < u.max; i++) p.appendChild(el('i', i < l ? 'got' : '')); t.appendChild(n); t.appendChild(p); t.appendChild(el('small', '', u.note)); r.appendChild(t);
        var cost = MR.upgradeCost(l), b = el('button', '', l >= u.max ? 'Full' : 'Buy: ' + cost); b.disabled = l >= u.max || pts < cost; b.setAttribute('aria-label', u.name + ', ' + b.textContent); b.onclick = function () { if (store.upgrade(u.id)) { snd.play('pick'); build.armoury(); } }; r.appendChild(b); box.appendChild(r);
      });
      box = $('a-guns'); box.textContent = '';
      ['pistol', 'rifle', 'shotgun', 'smg', 'sharp', 'lmg'].forEach(function (id) { var w = MR.WEAPONS[id], r = el('div', 'item'), t = el('div'); t.appendChild(el('b', '', w.name)); t.appendChild(el('small', '', store.weaponOpen(id) ? w.note : 'Issued after mission ' + w.unlock + '.')); r.appendChild(t); box.appendChild(r); });
    },
    settings: function () {
      var box = $('setlist'); box.textContent = '';
      function range(k, name) { var r = el('div', 'item'), t = el('div'), i = el('input'); t.appendChild(el('b', '', name)); r.appendChild(t); i.type = 'range'; i.min = 0; i.max = 1; i.step = 0.05; i.value = S[k]; i.setAttribute('aria-label', name); i.oninput = function () { S[k] = +i.value; snd.volumes(S.sfx, S.music); }; i.onchange = function () { store.flush(); snd.play('rifle', 0.5); }; r.appendChild(i); box.appendChild(r); }
      function tog(k, name, note) { var r = el('div', 'item'), t = el('div'), b = el('button', 'tog', S[k] ? 'On' : 'Off'); t.appendChild(el('b', '', name)); t.appendChild(el('small', '', note)); r.appendChild(t); b.setAttribute('aria-pressed', !!S[k]); b.setAttribute('aria-label', name); b.onclick = function () { S[k] = S[k] ? 0 : 1; b.textContent = S[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', !!S[k]); applySettings(); snd.play('tap'); }; r.appendChild(b); box.appendChild(r); }
      range('sfx', 'Sound effects'); range('music', 'Music');
      tog('auto', 'Auto-fire', 'Shoots by itself when a clear target is in range'); tog('route', 'Route guide', 'Dots showing the way to your objective'); tog('assist', 'Aim assist', 'Nudges a manual aim onto a nearby enemy'); tog('lefty', 'Left-handed layout', 'Swaps the stick and the buttons'); tog('shake', 'Screen shake', 'Movement from nearby explosions'); tog('fx', 'Full effects', 'Turn off on older phones for a smoother picture'); tog('buzz', 'Vibration', 'On phones that support it');
      if (prev !== 'pause') { var r = el('div', 'item'), t = el('div'), b = el('button', '', 'Erase'), armed = false; t.appendChild(el('b', '', 'Campaign progress')); t.appendChild(el('small', '', 'Clears missions, medals and upgrades')); r.appendChild(t); b.onclick = function () { if (!armed) { armed = true; b.textContent = 'Tap again'; return; } store.reset(); S = store.d.set; sel = 0; b.textContent = 'Erased'; b.disabled = true; }; r.appendChild(b); box.appendChild(r); }
      if (!store.flush()) box.appendChild(el('p', 'note', 'This browser is blocking storage, so progress will be lost when you close the page.'));
    },
    record: function () {
      var L = store.d.life, st = $('rec-stats'), box = $('rec-hon'), h = Math.floor(L.time / 3600), m = Math.floor(L.time / 60) % 60; st.textContent = '';
      [['Missions won', store.total() + ' of ' + MR.MISSIONS.length], ['Battles fought', L.battles], ['Enemies beaten', L.kills], ['With the bayonet', L.blade], ['Landships stopped', L.tanks], ['Best Last Stand', store.d.stand.w ? 'Wave ' + store.d.stand.w : 'None yet'], ['Time in the line', (h ? h + ' h ' : '') + m + ' min']].forEach(function (r) { st.appendChild(el('dt', '', r[0])); st.appendChild(el('dd', '', r[1])); });
      box.textContent = ''; MR.HONOURS.forEach(function (q) { var got = !!store.d.hon[q.id], r = el('div', 'med' + (got ? ' got' : '')), t = el('div'); r.appendChild(el('i')); t.appendChild(el('b', '', q.name)); t.appendChild(el('small', '', q.note)); r.appendChild(t); box.appendChild(r); });
      box = $('rec-guide'); box.textContent = ''; MR.GUIDE.forEach(function (q) { var met = !!store.d.met[q[0]], r = el('div', 'item foe' + (met ? '' : ' unmet')), t = el('div'), p = ren.portrait(q[0]); p.setAttribute('aria-hidden', 'true'); r.appendChild(p); t.appendChild(el('b', '', met ? MR.KINDS[q[0]].name : 'Not yet met')); t.appendChild(el('small', '', met ? q[1] : 'Beat one to fill in this page.')); r.appendChild(t); box.appendChild(r); });
      document.querySelector('#s-record .scroll').scrollTop = 0;
    },
    pause: function () { var o = game.objs[game.oi]; $('p-goal').textContent = o ? o.text : ''; $('p-retry').textContent = cp ? 'To checkpoint' : 'Restart'; ren.sheet($('sheet')); },
    depot: function () {
      var box = $('d-list'); box.textContent = ''; $('d-n').textContent = game.supplies;
      MR.SHOP.forEach(function (it) { var r = el('div', 'item'), t = el('div'), b = el('button', '', it.cost + (it.cost > 1 ? ' supplies' : ' supply')); t.appendChild(el('b', '', it.name)); t.appendChild(el('small', '', it.note)); r.appendChild(t); b.disabled = game.supplies < it.cost; b.setAttribute('aria-label', it.name + ', ' + b.textContent); b.onclick = function () { var no = game.buy(it.id); snd.play(no ? 'empty' : 'pick'); build.depot(); $('d-msg').textContent = no || it.name + ' drawn.'; }; r.appendChild(b); box.appendChild(r); });
    },
    epilogue: function () { var b = $('e-text'); b.textContent = ''; MR.EPILOGUE.forEach(function (s, i) { var p = el('p', '', s); p.style.animationDelay = 0.4 + i * 1.7 + 's'; b.appendChild(p); }); store.d.epilogue = 1; store.flush(); }
  };

  /* ---------- Battle flow ---------- */
  function enter(q) {
    game = q; sel = q.mid; ren.reset(game); hud = {}; toasts = []; $('toasts').textContent = ''; $('banner').hidden = true; acc = 0; overT = 0; saveT = 0; show('play'); resize(); snd.setScene('battle', game.def.env.weather);
  }
  /* keep the screen on while fighting */
  var lock = null;
  function wake(on) {
    if (!navigator.wakeLock) return;
    if (on && !lock) { lock = 'asking'; navigator.wakeLock.request('screen').then(function (l) { if (lock !== 'asking') { l.release(); return; } lock = l; l.addEventListener('release', function () { if (lock === l) lock = null; }); }, function () { lock = null; }); }
    else if (!on && lock) { if (lock.release) lock.release(); lock = null; }
  }
  function startMission(i) { cp = null; enter(new MR.Game(i, { diff: S.diff, up: Object.assign({}, store.d.up), weapon: store.d.weapon, seed: (Date.now() % 1e9) | 0 })); }
  function resumeSaved() {
    var b = store.battle(), q = b && MR.Game.restore(b.cur); if (!q) { store.clearBattle(); show('title'); return; }
    cp = b.cp || null; enter(q); pause();
  }
  function retry() { var q = cp && MR.Game.restore(cp); if (q) { q.player.hp = Math.max(q.player.hp, q.player.max * 0.7); enter(q); banner('Back to the checkpoint', q.objs[q.oi].text); } else startMission(sel); }
  function suspend() { if (game && !game.over) store.saveBattle(game.save(), cp); }
  function pause() { if (state !== 'play' || !game || game.over) return; suspend(); show('pause'); }
  function finish() {
    var win = game.over === 'win', med = game.medals(), old = store.points(), box = $('r-medals'), st = $('r-stats'); if (!win && cp) store.saveBattle(cp, cp); else store.clearBattle();
    var stand = !!game.def.endless, oldBest = store.d.stand.w; if (win) store.record(game.mid, med, game.time, game.stats.kills);
    var hon = store.service(game), gain = store.points() - old, lastM = game.mid === MR.MISSIONS.length - 1; show('result'); $('r-title').textContent = win ? 'Mission complete' : 'Mission failed'; $('r-why').textContent = win ? (gain ? '+' + gain + ' commendations' : 'No new medals this time') : game.why; box.textContent = '';
    $('r-map').textContent = stand ? 'Main menu' : 'Campaign map';
    if (stand) { $('r-title').textContent = 'Held to wave ' + game.waveN; $('r-why').textContent = game.waveN > oldBest ? (oldBest ? 'A new best. The last was wave ' + oldBest + '.' : 'Your first stand is in the record.') : 'Your best is wave ' + oldBest + '.'; }
    if (win) [['Objective taken', med[0]], ['Under ' + MR.fmtTime(game.def.par), med[1]], ['Finished with 60 morale or more', med[2]]].forEach(function (m) { var r = el('div', 'med' + (m[1] ? ' got' : '')); r.appendChild(el('i')); r.appendChild(el('span', '', m[0] + (m[1] ? '' : ' (missed)'))); box.appendChild(r); });
    hon.forEach(function (h) { var r = el('div', 'med got hon'), t = el('div'); r.appendChild(el('i')); t.appendChild(el('b', '', h.name)); t.appendChild(el('small', '', h.note)); r.appendChild(t); box.appendChild(r); });
    [].forEach.call(box.children, function (r, i) { r.style.animationDelay = 0.25 + i * 0.28 + 's'; if (r.classList.contains('got')) setTimeout(function () { if (state === 'result') { snd.play('medal'); buzz(18); } }, 330 + i * 280); });
    st.textContent = ''; [['Time', MR.fmtTime(game.time)], ['Enemies beaten', game.stats.kills], ['Accuracy', game.stats.shots ? Math.min(100, Math.round(game.stats.hits / game.stats.shots * 100)) + '%' : '0%'], ['Section losses', game.stats.lost]].forEach(function (r) { st.appendChild(el('dt', '', r[0])); st.appendChild(el('dd', '', r[1])); });
    $('r-next').textContent = !win ? (cp ? 'Retry from checkpoint' : stand ? 'Stand again' : 'Try again') : lastM ? 'Epilogue' : 'Next orders'; $('r-again').textContent = win ? 'Play again' : 'Start over'; $('r-again').hidden = !win && !cp;
    var W = Object.keys(MR.WEAPONS).filter(function (k) { return win && gain >= 2 && MR.WEAPONS[k].unlock === store.total(); }); if (W.length) $('r-why').textContent += '. New weapon: ' + MR.WEAPONS[W[0]].name;
    $('r-next').onclick = function () { snd.play('tap'); if (!win) retry(); else if (lastM) show('epilogue'); else { sel = Math.min(game.mid + 1, MR.MISSIONS.length - 1); show('brief'); } };
  }
  function toast(s) { var v = /: "/.test(s); toasts.push({ s: s, v: v }); if (toasts.length > 6) toasts.shift(); pump(); }
  function pump() { var box = $('toasts'); if (box.children.length >= (toasts.length && toasts[0].v ? 1 : 2) || !toasts.length) return; var q = toasts.shift(), p = el('p', q.v ? 'voice' : '', q.v ? '' : q.s); if (q.v) { var at = q.s.indexOf(': "'); p.appendChild(el('b', '', q.s.slice(0, at))); p.appendChild(document.createTextNode(q.s.slice(at + 2))); } box.appendChild(p); setTimeout(function () { p.remove(); pump(); }, q.v ? 2200 + q.s.length * 38 : 1500 + q.s.length * 26); }
  function banner(a, b) { var n = $('banner'); n.children[0].textContent = a; n.children[1].textContent = b; n.hidden = false; bannerT = 2.6; }
  function buzz(n) { if (S.buzz && navigator.vibrate && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(n); } catch (e) { /* not allowed yet */ } } }
  function events() {
    var E = game.ev, p = game.player; game.ev = [];
    for (var i = 0; i < E.length; i++) {
      var e = E[i], v = e.x === undefined ? 1 : MR.clamp(1.15 - MR.dist(e.x, e.y, p.x, p.y) / 800, 0, 1); ren.on(e);
      switch (e.t) {
        case 'shot': snd.play({ r: 'rifle', s: 'rifle', g: 'rifle', pal: 'rifle', a: 'smg', x: 'smg', p: 'pistol', m: 'lmg', o: 'pistol', medic: 'pistol', h: 'pistol', t: 'pistol', lg: 'lmg', k: 'lmg', ally: 'lmg', sharp: 'rifle' }[e.k] || e.k, v * (e.k in MR.WEAPONS ? 0.9 : 0.55)); break;
        case 'boom': snd.play('boom', v); if (v > 0.75) buzz(60); break;
        case 'hit': if (e.p) { snd.play('hurt'); buzz(30); } else { snd.play('hit', v * 0.7); if (e.me) snd.play('tick'); } break;
        case 'die': if (e.side) { store.d.met[e.k] = 1; if (e.me) { snd.play('kill'); buzz(12); } } break;
        case 'clang': case 'flame': case 'thump': case 'cannon': case 'spot': snd.play(e.t, v); break;
        case 'standwave': banner('Wave ' + e.n, e.n % 8 === 0 ? 'Landship' : e.n % 5 === 0 ? 'An officer leads them' : 'Stand to'); snd.play('whistle'); break;
        case 'incoming': case 'flare': case 'whistle': case 'reload': case 'loaded': case 'empty': snd.play(e.t); break;
        case 'puff': case 'stab': case 'wire': case 'pick': snd.play(e.t, v); break;
        case 'cut': case 'charge': case 'buy': case 'swap': snd.play('reload'); break;
        case 'say': toast(e.s); break;
        case 'obj': if (game.oi) banner('New orders', e.s); else banner(game.def.date, game.def.name); break;
        case 'objdone': snd.play('done'); break;
        case 'checkpoint': cp = game.save(); store.saveBattle(cp, cp); toast('Checkpoint saved. +1 supply.'); break;
        case 'depot': show('depot'); $('d-msg').textContent = ''; break;
        case 'win': snd.play('win'); buzz(120); break;
        case 'lose': snd.play('lose'); buzz(200); break;
      }
    }
  }
  function put(id, key, v, fn) { if (hud[key] !== v) { hud[key] = v; fn($(id), v); } }
  function text(e, v) { e.textContent = v; } function scale(e, v) { e.style.transform = 'scaleX(' + v + ')'; }
  function drawHud() {
    var p = game.player, gun = p.guns[p.w], w = MR.WEAPONS[gun.id], o = game.objs[game.oi], m = Math.round(game.morale), n = 0, i, u = game.avail;
    put('hpfill', 'hp', Math.max(0, Math.round(p.hp / p.max * 100) / 100), scale); put('hptext', 'hpt', 'Health ' + Math.ceil(p.hp), text); put('hpfill', 'hplow', p.hp < p.max * 0.3, function (e, v) { e.parentNode.classList.toggle('low', v); }); put('mofill', 'mo', m / 100, scale);
    put('motext', 'mot', (m < 20 ? 'Broken' : m < 40 ? 'Shaken' : m < 65 ? 'Steady' : 'Resolute') + ' ' + m, text); put('supplies', 'sup', 'Supplies ' + game.supplies, text);
    n = game.section(); put('squad', 'sq', 'Section ' + n, text);
    var a = Math.round(game.air * 100); put('mask', 'air', a, function (e, v) { e.hidden = v >= 100; e.textContent = 'Mask ' + v + '%'; e.classList.toggle('low', v < 40); });
    put('mag', 'mag', p.rl > 0 ? '...' : gun.mag + '/' + (gun.res < 0 ? '\u221e' : gun.res), text); put('b-fire', 'low', gun.mag <= w.mag * 0.25, function (e, v) { e.classList.toggle('low', v); });
    put('bombs', 'nd', 'x' + game.nadesLeft, text); put('b-bomb', 'ndz', game.nadesLeft < 1, function (e, v) { e.classList.toggle('dim', v); }); put('gun', 'gun', { rifle: 'Rifle', shotgun: 'Trench', smg: 'Storm', sharp: 'Marks', lmg: 'LMG', pistol: 'Pistol' }[gun.id], text);
    put('order', 'ord', game.order === 'follow' ? 'On me' : 'Holding', text); put('b-use', 'use', u ? u.label : '', function (e, v) { e.hidden = !v; if (v) $('uselabel').textContent = v; else { input.useId = null; e.classList.remove('on'); } });
    if (!o) return;
    var sub = '', k = -1, warn = false, left;
    if (o.type === 'capture') { k = o.prog; warn = !!o.con; sub = o.con ? 'Contested' : Math.round(o.prog * 100) + '%'; }
    else if (o.type === 'defend') { k = o.integ / 100; warn = o.integ < 50 || !!o.con; sub = MR.fmtTime(o.time - o.t); }
    else if (o.type === 'stand') { k = o.integ / 100; warn = o.integ < 50 || !!o.con; sub = o.calm || !game.waveN ? 'Next in ' + Math.max(1, Math.ceil(o.wt)) : 'Wave ' + game.waveN; }
    else if (o.type === 'escort') { var bs = game.focus(); if (bs) { k = bs.hp / bs.max; warn = k < 0.45; sub = 'Hull ' + Math.ceil(k * 100) + '%'; } }
    else if (o.type === 'kill') { var tg = game.tagged(o.tag); if (tg > 1) sub = tg + ' left'; else if (tg) { var tu = game.focus(); if (tu && (tu.r || tu.k === 'o')) k = tu.hp / tu.max; } }
    else if (o.limit) { sub = MR.fmtTime(o.limit - o.t); k = 1 - o.t / o.limit; warn = o.limit - o.t < 20; }
    else if (o.targets) { left = o.targets.filter(function (t) { return t.done; }).length; sub = left + ' of ' + o.targets.length; k = left / o.targets.length; }
    put('goaltext', 'gt', o.text, text); put('goalsub', 'gs', sub, text); put('goalbar', 'gk', Math.round(k * 200) / 200, function (e, v) { e.style.display = v < 0 ? 'none' : ''; scale(e.firstChild, Math.max(0, v)); }); put('goal', 'gw', warn, function (e, v) { e.classList.toggle('warn', v); });
  }
  function frame(now) {
    g.requestAnimationFrame(frame); var dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; tick(dt);
    if (fpsBox) { fpsN++; fpsW = Math.max(fpsW, dt); if (now - fpsT > 1000) { fpsBox.textContent = Math.round(fpsN * 1000 / (now - fpsT)) + ' fps, worst ' + Math.round(fpsW * 1000) + ' ms'; fpsN = 0; fpsW = 0; fpsT = now; } }
  }
  /* The battle runs at 60 steps a second; a 120 Hz screen draws between steps instead of twice on the same one. */
  function mark() { [game.units, game.bullets, game.nades].forEach(function (L) { for (var i = 0; i < L.length; i++) { L[i].px = L[i].x; L[i].py = L[i].y; } }); }
  function between(k, fn) {
    var all = game.units.concat(game.bullets, game.nades), i, q;
    for (i = 0; i < all.length; i++) { q = all[i]; q.sx0 = q.x; q.sy0 = q.y; if (q.px !== undefined && Math.abs(q.x - q.px) + Math.abs(q.y - q.py) < 60) { q.x = q.px + (q.x - q.px) * k; q.y = q.py + (q.y - q.py) * k; } }
    try { fn(); } finally { for (i = 0; i < all.length; i++) { q = all[i]; q.x = q.sx0; q.y = q.sy0; delete q.sx0; delete q.sy0; } }
  }
  /* Lower the drawing resolution one notch if this phone keeps missing frames. */
  var CAPS = [2, 1.6, 1.3, 1.1], capI = 0, slowN = 0, seenN = 0;
  function watch(dt) {
    seenN++; if (dt > 1 / 45) slowN++; if (seenN < 150) return;
    if (slowN > 50 && capI < CAPS.length - 1) { capI++; ren.cap = CAPS[capI]; ren.resize($('app').clientWidth, $('app').clientHeight, g.devicePixelRatio || 1); }
    seenN = slowN = 0;
  }
  function tick(dt) {
    if (state === 'play' && game) {
      var inp = input.read(ren, game.player, S.assist), slow = game.over ? 0.45 : 1; acc += dt * slow; var n = 0;
      if (S.auto && !inp.fire && inp.aim === null) { var tq = game.byId(game.player.tgt); if (tq && tq.hp > 0 && !tq.r && game.map.clearShot(game.player.x, game.player.y, tq.x, tq.y)) inp.fire = true; }
      while (acc >= STEP && n < 6) { mark(); game.step(STEP, inp); acc -= STEP; n++; inp.nade = inp.reload = inp.swap = inp.order = inp.tap = false; }
      if (!n) { ['nade', 'reload', 'swap', 'order', 'tap'].forEach(function (k) { if (inp[k]) input.once[k] = inp[k]; }); }
      if (acc > STEP * 3) acc = 0;
      between(acc / STEP, function () { ren.update(dt * slow); }); events(); watch(dt);
      engT -= dt; if (engT < 0) { engT = 0.27; for (var ti = 0; ti < game.units.length; ti++) { var tu = game.units[ti]; if (tu.r) { snd.play('engine', MR.clamp(1.1 - MR.dist(tu.x, tu.y, game.player.x, game.player.y) / 620, 0, 1) * (tu.mv ? 1 : 0.5)); break; } } }
      if (game.player.mv) { stepT -= dt; if (stepT < 0) { stepT = 0.31; snd.play('step'); } }
      if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').hidden = true; }
      if (state === 'play') { drawHud(); saveT += dt; if (saveT > 15) { saveT = 0; suspend(); } }
      between(MR.clamp(acc / STEP, 0, 1), function () { ren.draw(input.view); });
      if (game.over) { overT += dt; if (overT > 2.3 && state === 'play') finish(); }
    } else if ($('battle').hidden && (state === 'title' || state === 'epilogue')) scene.draw(dt);
  }

  /* ---------- Wiring ---------- */
  ren.onThunder = function () { setTimeout(function () { snd.play('thunder'); }, 500); };
  /* A touch that began before this screen appeared must not press anything on it. */
  g.addEventListener('pointerdown', function () { downAt = g.performance.now(); }, true);
  g.addEventListener('click', function (e) { if (e.detail && downAt < shownAt) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-go]'); if (b) { snd.play('tap'); show(b.getAttribute('data-go')); } });
  $('t-play').onclick = function () { snd.play('tap'); sel = Math.min(store.wins(), MR.MISSIONS.length - 1); show('campaign'); };
  $('t-stand').onclick = function () { snd.play('tap'); sel = 'stand'; show('brief'); };
  /* Android offers installation through this event; the button only appears when it is really available. */
  var offer = null;
  g.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); offer = e; $('t-install').hidden = false; fitTitle($('app').clientWidth, $('app').clientHeight); });
  g.addEventListener('appinstalled', function () { offer = null; $('t-install').hidden = true; });
  $('t-install').onclick = function () { if (!offer) return; offer.prompt(); offer.userChoice.then(function () { offer = null; $('t-install').hidden = true; }); };
  $('t-continue').onclick = resumeSaved; $('br-go').onclick = function () { snd.play('whistle'); startMission(sel); };
  $('b-pause').addEventListener('click', function () { pause(); }); $('p-resume').onclick = $('d-close').onclick = function () { show('play'); };
  $('p-retry').onclick = retry; $('p-quit').onclick = function () { suspend(); game = null; show('title'); };
  $('r-again').onclick = function () { startMission(game.mid); }; $('r-map').onclick = function () { var st = game && game.def.endless; game = null; if (st) { show('title'); return; } sel = Math.min(store.wins(), MR.MISSIONS.length - 1); show('campaign'); }; $('e-done').onclick = function () { game = null; show('title'); };
  ['pointerdown', 'touchend', 'keydown'].forEach(function (n) { g.addEventListener(n, function () { snd.unlock(); }, { passive: true, capture: true }); });
  g.addEventListener('keydown', function (e) { if (e.code === 'Escape') { if (state === 'play') pause(); else if (state === 'pause' || state === 'depot') show('play'); } });
  /* Android's Back gesture steps back one screen (or pauses) instead of closing the game. */
  var guarded = false;
  function guard() { if (!guarded) { try { g.history.pushState({ ridge: 1 }, ''); guarded = true; } catch (e) { /* file:// may refuse */ } } }
  g.addEventListener('popstate', function () {
    guarded = false; var to = { play: 'pause', pause: 'play', depot: 'play', campaign: 'title', brief: sel === 'stand' ? 'title' : 'campaign', result: sel === 'stand' ? 'title' : 'campaign', epilogue: 'title', settings: 'back', how: 'back', armoury: 'back', record: 'back' }[state];
    if (!to) return; if (to === 'pause') pause(); else show(to); if (state !== 'title') guard();
  });
  function away() { if (state === 'play') pause(); else if (state === 'pause' || state === 'depot') suspend(); store.flush(); snd.suspend(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) away(); else { snd.unlock(); last = 0; } }); g.addEventListener('pagehide', away);
  g.addEventListener('resize', resize); g.addEventListener('orientationchange', function () { setTimeout(resize, 250); });
  ['contextmenu', 'gesturestart', 'dblclick'].forEach(function (n) { document.addEventListener(n, function (e) { e.preventDefault(); }); });
  document.addEventListener('touchmove', function (e) { if (!(e.target.closest && e.target.closest('.scroll,.panel,input'))) e.preventDefault(); }, { passive: false });
  if ('serviceWorker' in navigator && /^http/.test(g.location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () { /* offline copy is optional */ });
  MR.app = { get game() { return game; }, get state() { return state; }, store: store, ren: ren, input: input, tick: tick, start: startMission, show: show };
  /* While the title is up, paint some ground nobody sees, so the first battle does not stutter while the browser warms up. */
  (function () {
    var w = null, n = 0, c = document.createElement('canvas'); c.width = c.height = 320;
    (function next() {
      if (n > 23 || state === 'play') { c.width = c.height = 1; return; }
      if (state === 'title') { w = w || new MR.Game(0); var x = n % 6 * 4, y = 20 + (n / 6 | 0) * 4, q = c.getContext('2d'); q.setTransform(2, 0, 0, 2, -x * MR.TILE * 2, -y * MR.TILE * 2); MR.paintGround(q, w.map, w.def.env, x, y, x + 3, y + 3); n++; }
      setTimeout(next, 70);
    })();
  })();
  /* add #fps to the address to show the frame rate, for testing on phones */
  var fpsBox = null, fpsN = 0, fpsW = 0, fpsT = 0;
  if (/fps/.test(g.location.hash)) { fpsBox = document.createElement('div'); fpsBox.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 2px);z-index:99;font:700 12px system-ui,sans-serif;color:#ffe9a8;background:rgba(0,0,0,.6);padding:2px 6px;border-radius:4px;pointer-events:none'; document.body.appendChild(fpsBox); }
  applySettings(); show('title'); g.requestAnimationFrame(frame);
})(typeof globalThis !== 'undefined' ? globalThis : this);
