/* Diddlerrr Arcade · Every Repo
   One launcher for every game, app and repo. Games open inside the arcade in a full-screen player;
   Android-only builds link to their APK; PC projects say how to run them.
   Built for one thumb: navigation, search and Play buttons all sit in the bottom half of the screen. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const md = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- saved state (same key as before, so favorites and history carry over) ---------- */
  const KEY = 'diddlerrr-play.v1';
  const fresh = () => ({ fav: [], recent: [], recentAt: {}, plays: {}, time: {}, days: [], badges: [], night: false, qs: [], set: { fs: true, buzz: true, acc: 'lime' }, lib: { cat: 'all', sort: 'az', layout: 'grid' }, hideInstall: false });
  let S;
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = fresh(); }
  S.set = Object.assign({ fs: true, buzz: true, acc: 'lime' }, S.set);
  S.time = S.time || {}; S.days = S.days || []; S.badges = S.badges || [];
  S.lib = Object.assign({ cat: 'all', sort: 'az', layout: 'grid' }, S.lib);
  S.recentAt = S.recentAt || {}; S.qs = S.qs || [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const applyAcc = () => { if (S.set.acc && S.set.acc !== 'lime') document.documentElement.dataset.acc = S.set.acc; else delete document.documentElement.dataset.acc; };
  applyAcc();
  // cover colors, worked out once from each cover and kept, so every tile can glow in its own color
  const CKEY = 'diddlerrr-play.colors';
  let COL; try { COL = JSON.parse(localStorage.getItem(CKEY) || '{}'); } catch { COL = {}; }
  const buzz = (ms = 8) => { if (S.set.buzz && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };

  /* ---------- icons ---------- */
  const svg = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
  const ICON = {
    play: svg('<path d="M8 5.5v13l10.5-6.5z"/>'),
    apk: svg('<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>'),
    open: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>'),
    star: svg('<path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>'),
    lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
    land: svg('<rect x="3" y="7" width="18" height="10" rx="2.5"/>'),
    dice: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/>'),
    chev: svg('<path d="m9 6 6 6-6 6"/>'),
    grid: svg('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>'),
    list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>'),
    bolt: svg('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>'),
    info: svg('<circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8h.01"/>'),
    chart: svg('<path d="M5 20V10M12 20V4M19 20v-7"/>'),
    clock: svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'),
    gh: svg('<path d="M9 19c-4 1.3-4-2-6-2.5m12 4.5v-3.5a3 3 0 0 0-.9-2.4c3-.3 6.1-1.5 6.1-6.6a5.1 5.1 0 0 0-1.4-3.6 4.8 4.8 0 0 0-.1-3.5s-1.1-.4-3.7 1.4a12.6 12.6 0 0 0-6.6 0C6 1 4.9 1.4 4.9 1.4a4.8 4.8 0 0 0-.1 3.5 5.1 5.1 0 0 0-1.4 3.6c0 5 3 6.3 6.1 6.6a3 3 0 0 0-.9 2.4V21"/>')
  };

  /* ---------- categories: the catalog's 50-odd genres folded into a few shelves ---------- */
  const CATS = [
    { k: 'action', l: 'Action', c: 'var(--pink)', i: svg('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>') },
    { k: 'sports', l: 'Sports', c: 'var(--cyan)', i: svg('<circle cx="12" cy="12" r="8"/><path d="M4.5 9.5c3 1 12 1 15 0M4.5 14.5c3-1 12-1 15 0M12 4v16"/>') },
    { k: 'fishing', l: 'Fishing', c: 'var(--sky)', i: svg('<path d="M3 12c3-4 8-5 12-3l5-3v12l-5-3c-4 2-9 1-12-3z"/><circle cx="9" cy="11" r=".8"/>') },
    { k: 'strategy', l: 'Strategy & RPG', c: 'var(--amber)', i: svg('<path d="M12 3 4 7v5c0 5 3.5 8 8 9 4.5-1 8-4 8-9V7z"/><path d="m9 12 2 2 4-4"/>') },
    { k: 'casual', l: 'Casual', c: 'var(--lime)', i: svg('<circle cx="12" cy="12" r="8"/><path d="M9 14.5s1 1.5 3 1.5 3-1.5 3-1.5M9.5 10h.01M14.5 10h.01"/>') },
    { k: 'casino', l: 'Casino', c: '#ff7a5c', i: svg('<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M12 8.5c-1.5-2-4-.5-3 1.5L12 14l3-4c1-2-1.5-3.5-3-1.5z"/>') },
    { k: 'apps', l: 'Apps & tools', c: 'var(--violet)', i: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 12h6M12 9v6"/>') },
    { k: 'more', l: 'More', c: '#9a96b8', i: svg('<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>') }
  ];
  const CAT = Object.fromEntries(CATS.map(c => [c.k, c]));
  // Fills in a genre where the catalog has none, so these land on the right shelf.
  const FIX = { 'aether-surge-darkrift': ['Survivor RPG'], 'brainrot-tactical-aura-rush-tester-fix-update': ['Strategy'], 'michigan-lunker-rush': ['Fishing'],
    'paydirt-soil-assay': ['Prospecting'], 'ollama-forge': ['AI maker', 'app'], 'soundboard': ['Soundboard', 'app'] };
  function catOf(e) {
    const g = e.genre || '';
    if (e.kind === 'app') return 'apps';
    if (/fish|outdoor/i.test(g)) return 'fishing';
    if (/sport|basket|racing|hockey/i.test(g)) return 'sports';
    if (/casino/i.test(g)) return 'casino';
    if (/action|shoot|rogue|surviv|marksman|beat|mech|horror|flight|adventure|runner/i.test(g)) return 'action';
    if (/strateg|rpg|creature/i.test(g)) return 'strategy';
    if (/puzzle|idle|rhythm|party|tycoon|merge|prospect|casual/i.test(g)) return 'casual';
    return 'more';
  }

  /* ---------- catalog ---------- */
  let E = [], BY = {}, REPOS = [], GEN = '';
  const STATUS = {
    plays: ['Plays here', 'Opens right inside the arcade.'],
    apk: ['Android install', 'Install the APK on your phone.'],
    pc: ['Runs on your PC', 'Needs your computer, Ollama or a server.'],
    build: ['Needs a build', 'Can play here once it is built for the web.'],
    code: ['Code and notes', 'Not something to play or open.'],
    empty: ['Empty', 'Nothing pushed yet.']
  };
  function prep(e) {
    const f = FIX[e.id];
    if (f && !e.genre) { e.genre = f[0]; if (f[1]) e.kind = f[1]; }
    e.cat = catOf(e);
    e.repos = e.repos || [];
    if (e.icon && !/[./]/.test(e.icon)) { e.emoji = e.icon; e.icon = null; }   // some games use an emoji as their icon
    return e;
  }
  async function loadCatalog() {
    const cat = await fetch('catalog.json', { cache: 'no-cache' }).then(r => r.json());
    GEN = cat.generated; REPOS = cat.repos;
    E = cat.entries.map(prep); E.forEach(e => BY[e.id] = e);
    // Games added to the classic arcade after this catalog was built still show up here.
    try {
      const arc = await fetch('../arcade/games.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null);
      const paths = new Set(E.map(e => e.play));
      (arc?.games || []).forEach(g => {
        if (BY[g.id] || paths.has(g.play)) return;
        const e = prep({ id: g.id, title: g.title, kind: g.kind || 'game', genre: g.genre, desc: g.desc || '', play: g.play, apk: g.apk,
          icon: g.icon && !/brand-512/.test(g.icon) ? g.icon : null, cover: null, art: g.art, updated: g.updated, added: g.added,
          orient: 'portrait', repos: g.repo ? [g.repo.replace('https://github.com/', '')] : [], private: false });
        E.push(e); BY[e.id] = e;
      });
    } catch {}
    E.sort((a, b) => a.title.localeCompare(b.title));
  }

  const status = e => e.play ? 'plays' : e.apk ? 'apk' : 'code';
  const isNew = e => e.updated && (Date.now() - Date.parse(e.updated)) / 864e5 <= 10;
  const playable = () => E.filter(e => e.play);
  const hue = id => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
  const glyph = e => e.emoji || initials(e.title);
  const initials = t => t.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  const coverSrc = e => e.cover || e.art || null;
  const ago = t => { const m = (Date.now() - t) / 6e4; return m < 2 ? 'just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 2880 ? 'yesterday' : `${Math.floor(m / 1440)} days ago`; };
  const sub = e => e.genre || (e.kind === 'app' ? 'App' : 'Game');
  const cc = e => CAT[e.cat].c;

  function genHTML(e) {
    const h = hue(e.id), h2 = (h + 55) % 360;
    const g = e.icon ? `<img class="fi" src="${esc(e.icon)}" alt="" loading="lazy" data-fb="glyph">` : esc(glyph(e));
    return `<div class="gen" style="background:linear-gradient(150deg,hsl(${h} 70% 30%),hsl(${h2} 75% 13%))"><span class="glyph">${g}</span><em>${esc(e.title)}</em></div>`;
  }
  function coverHTML(e, lazy = true) {
    const src = coverSrc(e);
    return src ? `<img class="c fi" src="${esc(src)}" alt="" ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async" data-fb="${esc(e.id)}">` : genHTML(e);
  }
  function badges(e) {
    const l = [];
    if (S.fav.includes(e.id)) l.push(`<span class="pill fav">${ICON.star}</span>`);
    else if (isNew(e)) l.push('<span class="pill new">NEW</span>');
    else l.push('<span></span>');
    if (!e.play && e.apk) l.push('<span class="pill apk">APK</span>');
    else if (e.orient === 'landscape') l.push(`<span class="pill land">${ICON.land}</span>`);
    return `<div class="badges">${l.join('')}</div>`;
  }
  const qbtn = e => e.play ? `<button class="qplay" data-play="${esc(e.id)}" aria-label="Play ${esc(e.title)}"><i>${ICON.play}</i></button>`
    : e.apk ? `<a class="qplay apk" href="${esc(e.apk)}" rel="noopener" aria-label="Download ${esc(e.title)} APK"><i>${ICON.apk}</i></a>` : '';
  const tile = e => `<div class="tile" style="--c:${cc(e)}${COL[e.id] ? ';--glow:' + COL[e.id] : ''}"><div class="cw"><button class="cover" data-open="${esc(e.id)}" aria-label="${esc(e.title)} details">${badges(e)}${coverHTML(e)}${coverSrc(e) && e.icon ? `<span class="t-icon"><img class="fi" src="${esc(e.icon)}" alt="" loading="lazy" data-fb="hide"></span>` : ''}</button>${qbtn(e)}</div><button class="t-meta" data-open="${esc(e.id)}" tabindex="-1" aria-hidden="true"><b>${esc(e.title)}</b><small><i></i>${esc(sub(e))}</small></button></div>`;
  const iconBox = e => { const s = e.icon || coverSrc(e); return `<span class="ri" style="background:hsl(${hue(e.id)} 55% 22%)">${s ? `<img class="fi" src="${esc(s)}" alt="" loading="lazy" data-fb="glyph">` : esc(glyph(e))}</span>`; };
  const goBtn = e => e.play ? `<button class="rgo" data-play="${esc(e.id)}" aria-label="Play ${esc(e.title)}">${ICON.play}</button>` : e.apk ? `<a class="rgo apk" href="${esc(e.apk)}" rel="noopener" aria-label="Download APK">${ICON.apk}</a>` : '';
  const row = (e, hl) => `<div class="row"><button class="rm" data-open="${esc(e.id)}">${iconBox(e)}<span class="rt"><b>${hl ? hl(e.title) : esc(e.title)}</b><small><span class="st st-${status(e)}">${STATUS[status(e)][0]}</span> · ${esc(sub(e))}</small></span>${e.private ? `<span class="rx lock">${ICON.lock}</span>` : ''}</button>${goBtn(e)}</div>`;
  const cont = e => `<div class="cont"><button class="ci" data-open="${esc(e.id)}" aria-label="${esc(e.title)} details">${e.icon || coverSrc(e) ? `<img class="fi" src="${esc(e.icon || coverSrc(e))}" alt="" loading="lazy" data-fb="glyph">` : genHTML(e)}</button><button class="ct" data-open="${esc(e.id)}"><b>${esc(e.title)}</b><small>${S.recentAt[e.id] ? 'Played ' + ago(S.recentAt[e.id]) : esc(sub(e))}</small></button><button class="go" data-play="${esc(e.id)}" aria-label="Play ${esc(e.title)}">${ICON.play}</button></div>`;
  const secH = (title, right, c) => `<div class="sec-h"><h2>${c ? `<span class="dot" style="--c:${c}"></span>` : ''}${title}</h2>${right || ''}</div>`;
  const see = href => `<a class="see" href="${href}">See all${ICON.chev}</a>`;

  /* ---------- your stats and badges ---------- */
  const dayKey = d => d.toLocaleDateString('en-CA');
  function streak() { const set = new Set(S.days), d = new Date(); if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1); let n = 0; while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); } return n; }
  function bestStreak() { const ds = [...new Set(S.days)].sort(); let best = 0, run = 0, prev = null; ds.forEach(k => { const t = Date.parse(k); run = prev !== null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }); return best; }
  const totalTime = () => Object.values(S.time).reduce((a, b) => a + b, 0);
  const tried = () => Object.keys(S.plays).filter(id => BY[id]).length;
  const fmtTime = ms => { const m = Math.round(ms / 6e4); return m < 1 ? '<1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}`; };
  const BADGES = [
    ['first', '🕹️', 'First play', 'Play any game', () => tried() >= 1],
    ['five', '🎮', 'Warmed up', 'Try 5 games', () => tried() >= 5],
    ['ten', '🔥', 'On a roll', 'Try 10 games', () => tried() >= 10],
    ['explorer', '🌟', 'Explorer', 'Try 25 games', () => tried() >= 25],
    ['all', '👑', 'Completionist', 'Try every game that plays here', () => playable().every(e => S.plays[e.id])],
    ['types', '🧭', 'All-rounder', 'Play an Action, Sports, Fishing, Strategy and Casual game', () => ['action', 'sports', 'fishing', 'strategy', 'casual'].every(k => Object.keys(S.plays).some(id => BY[id]?.cat === k))],
    ['hour', '⏱️', 'Hour in', 'Play for an hour in total', () => totalTime() >= 36e5],
    ['regular', '💎', 'Regular', 'Play for 10 hours in total', () => totalTime() >= 36e6],
    ['s3', '📅', 'Three in a row', 'Play 3 days in a row', () => bestStreak() >= 3],
    ['s7', '🏆', 'Week streak', 'Play 7 days in a row', () => bestStreak() >= 7],
    ['fav5', '⭐', 'Collector', 'Favorite 5 games', () => S.fav.length >= 5],
    ['night', '🌙', 'Night owl', 'Play between midnight and 4 AM', () => !!S.night],
    ['spin', '🎰', 'Lucky spin', 'Play a game the Spin picked', () => !!S.spun],
    ['marathon', '🫡', 'Marathon', 'Play one game for 30 minutes straight', () => !!S.marathon]
  ];
  function checkBadges(quiet) {
    const fresh = BADGES.filter(b => !S.badges.includes(b[0]) && b[4]());
    if (!fresh.length) return;
    S.badges.push(...fresh.map(b => b[0])); save();
    if (!quiet) { buzz([18, 60, 18]); toast(`${fresh[0][1]} Badge unlocked: ${fresh[0][2]}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}`); }
  }
  function meCard() {
    const P = playable().length, t = tried(), st = streak(), next = BADGES.find(b => !S.badges.includes(b[0]));
    return `<button class="me" data-go="#/stats"><div class="me-top"><h2>Your arcade</h2><span>Badges${ICON.chev}</span></div>
      <div class="me-nums"><div><b>${fmtTime(totalTime())}</b><small>played</small></div><div><b>${t}</b><small>games tried</small></div><div><b>${st}</b><small>day streak</small></div><div><b>${S.badges.length}<span style="font-size:12px;color:var(--dim)">/${BADGES.length}</span></b><small>badges</small></div></div>
      <div class="me-bar"><i style="width:${Math.min(100, Math.round(t / Math.max(1, P) * 100))}%"></i></div>
      <div class="me-cap"><span>Tried ${t} of ${P}</span><span>${next ? 'Next: ' + esc(next[2]) : 'Every badge earned'}</span></div></button>`;
  }
  function statsSheet() {
    const top = Object.keys(S.plays).filter(id => BY[id]).sort((a, b) => (S.time[b] || 0) - (S.time[a] || 0) || S.plays[b] - S.plays[a]).slice(0, 3).map(id => BY[id]);
    return `<div class="sh-scroll" style="padding-top:30px"><h2 class="set-h" style="margin-top:0" id="sheet-title">Your arcade</h2>
      <div class="me" style="margin-top:0"><div class="me-nums"><div><b>${fmtTime(totalTime())}</b><small>played</small></div><div><b>${Object.values(S.plays).reduce((a, b) => a + b, 0)}</b><small>sessions</small></div><div><b>${streak()}</b><small>day streak</small></div><div><b>${bestStreak()}</b><small>best streak</small></div></div></div>
      ${top.length ? `<div class="d-repos"><h3>Most played</h3><div class="top3">${top.map(e => `<div class="row"><button class="rm" data-open="${esc(e.id)}">${iconBox(e)}<span class="rt"><b>${esc(e.title)}</b><small>${S.time[e.id] ? fmtTime(S.time[e.id]) + ' · ' : ''}${S.plays[e.id]} play${S.plays[e.id] > 1 ? 's' : ''}</small></span></button>${goBtn(e)}</div>`).join('')}</div></div>` : ''}
      <div class="d-repos"><h3>Badges · ${S.badges.length} of ${BADGES.length}</h3><div class="badges-grid">${BADGES.map(b => `<div class="badge ${S.badges.includes(b[0]) ? 'got' : ''}"><div class="bi">${b[1]}</div><b>${b[2]}</b><small>${b[3]}</small></div>`).join('')}</div></div>
      <p class="foot">Play time counts while a game is open on screen.</p></div>`;
  }

  /* ---------- spin: the arcade picks a game for you ---------- */
  let spinPick = null;
  const spinSheet = () => `<div class="spin"><h2 id="sheet-title">Spin for a game</h2><p class="sub">Can't pick? Let the arcade choose.</p>
    <div class="reel-win"><div class="reel" id="reel"></div></div>
    <div class="spin-name" id="spin-name"></div><div class="spin-genre" id="spin-genre"></div>
    <div class="spin-acts" id="spin-acts" aria-disabled="true"><button class="btn btn-play" id="spin-play">${ICON.play}Play</button><button class="btn btn-ghost btn-icon" id="spin-info" aria-label="Details">${ICON.info}</button><button class="btn btn-ghost btn-icon" data-respin aria-label="Spin again">${ICON.dice}</button></div></div>`;
  function runSpin() {
    const reel = $('#reel'); if (!reel) return;
    const pool = playable().filter(e => coverSrc(e) && e.kind !== 'app' && e.id !== spinPick);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const strip = Array.from({ length: 16 }, () => pool[Math.floor(Math.random() * pool.length)]).concat(pick);
    reel.style.transition = 'none'; reel.style.transform = 'translateY(0)';
    reel.innerHTML = strip.map(e => `<div><img src="${esc(coverSrc(e))}" alt=""></div>`).join('');
    $('#spin-acts').setAttribute('aria-disabled', 'true'); $('#spin-name').textContent = ''; $('#spin-genre').textContent = '';
    const land = () => {
      spinPick = pick.id; buzz(30);
      $('#spin-name').textContent = pick.title; $('#spin-genre').textContent = sub(pick);
      $('#spin-play').dataset.play = pick.id; $('#spin-info').dataset.open = pick.id;
      $('#spin-acts').setAttribute('aria-disabled', 'false');
    };
    const h = reel.firstElementChild.offsetHeight, y = -(strip.length - 1) * h;
    if (reduced.matches) { reel.style.transform = `translateY(${y}px)`; land(); return; }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      reel.style.transition = 'transform 2.3s cubic-bezier(.12,.75,.18,1)'; reel.style.transform = `translateY(${y}px)`;
      let n = 0; const tick = setInterval(() => { buzz(4); if (++n > 9) clearInterval(tick); }, 140);
      reel.addEventListener('transitionend', land, { once: true });
    }));
  }

  /* ---------- quick actions (long-press any game) ---------- */
  function quickSheet(e) {
    const fav = S.fav.includes(e.id);
    return `<div class="qm"><div class="qm-head">${iconBox(e).replace('class="ri"', 'class="ri"')}<span><b id="sheet-title">${esc(e.title)}</b><small>${esc(sub(e))} · ${STATUS[status(e)][0]}</small></span></div>
      <div class="qm-grid">
        ${e.play ? `<button class="btn btn-play" data-play="${esc(e.id)}">${ICON.play}Play</button>` : e.apk ? `<a class="btn btn-apk" style="grid-column:1/-1" href="${esc(e.apk)}" rel="noopener">${ICON.apk}Get the APK</a>` : ''}
        <button class="btn btn-ghost ${fav ? 'on' : ''}" data-fav="${esc(e.id)}">${ICON.star}${fav ? 'Favorited' : 'Favorite'}</button>
        <button class="btn btn-ghost" data-open="${esc(e.id)}">${ICON.info}Details</button>
        ${e.play ? `<a class="btn btn-ghost" href="${esc(e.play)}" target="_blank" rel="noopener">${ICON.open}Own tab</a>` : ''}
        ${e.repos[0] ? `<button class="btn btn-ghost" data-repo="${esc(e.repos[0])}">${ICON.gh}Source</button>` : ''}
      </div></div>`;
  }

  /* ---------- home ---------- */
  function spotPicks() {
    const P = playable(), seen = new Set(), out = [];
    const add = (e, why, c) => { if (e && e.play && !seen.has(e.id) && out.length < 5) { seen.add(e.id); out.push({ e, why, c }); } };
    const news = P.filter(e => coverSrc(e) && e.updated).sort((a, b) => b.updated.localeCompare(a.updated));
    add(BY[S.recent[0]], 'Jump back in', 'var(--lime)');
    add(news[0], 'Just updated', 'var(--pink)');
    add(BY[S.fav.find(id => !seen.has(id) && BY[id]?.play)], 'Your favorite', 'var(--amber)');
    const day = Math.floor(Date.now() / 864e5), withArt = P.filter(e => coverSrc(e) && !seen.has(e.id));
    add(withArt[(day * 7919) % Math.max(1, withArt.length)], "Today's pick", 'var(--cyan)');
    news.slice(1).forEach(e => add(e, 'Just updated', 'var(--pink)'));
    return out;
  }
  function spotCard({ e, why, c }, i) {
    const src = coverSrc(e);
    return `<div class="spot-card${i ? '' : ' cur'}" style="--c:${c}">
      <div class="bg" ${src ? `style="background-image:url('${esc(src)}')"` : `style="background:linear-gradient(140deg,hsl(${hue(e.id)} 70% 32%),#08070f)"`}></div>
      <button class="art" data-open="${esc(e.id)}" aria-label="${esc(e.title)} details">${src ? `<img class="fi" src="${esc(src)}" alt="" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} data-fb="${esc(e.id)}">` : genHTML(e)}</button>
      <div class="spot-in"><span class="eyebrow">${why}</span>
        ${i ? '<h2' : '<h1'} data-open="${esc(e.id)}">${esc(e.title)}${i ? '</h2>' : '</h1>'}<p>${esc(e.desc)}</p>
        <div class="spot-actions">
          <button class="btn btn-play" data-play="${esc(e.id)}">${ICON.play}Play</button>
          <button class="btn btn-ghost btn-icon" data-open="${esc(e.id)}" aria-label="Details">${ICON.info}</button>
          <button class="btn btn-ghost btn-icon" data-go="#/spin" aria-label="Spin for a random game">${ICON.dice}</button>
        </div></div></div>`;
  }
  function renderHome() {
    const recent = S.recent.map(id => BY[id]).filter(e => e && e.play);
    const favs = S.fav.map(id => BY[id]).filter(Boolean);
    const news = E.filter(e => e.play && isNew(e)).sort((a, b) => b.updated.localeCompare(a.updated));
    const picks = spotPicks();
    const count = k => E.filter(e => e.cat === k).length;
    const shelves = CATS.filter(c => c.k !== 'more').map(c => ({ c, list: E.filter(e => e.cat === c.k && (e.play || e.apk)) })).filter(x => x.list.length >= 2);
    $('#view-home').innerHTML = `
      <div class="spot"><div class="spot-track" id="spot">${picks.map(spotCard).join('')}</div>
        <div class="dots" aria-hidden="true">${picks.length > 1 ? picks.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('') : ''}</div></div>
      ${deferred && !S.hideInstall && !standalone() ? `<div class="install-card"><img src="icons/icon-192.png" alt=""><span class="t"><b>Put the arcade on your home screen</b><small>Opens full screen, like an app</small></span><button class="btn btn-play btn-sm" data-install>Install</button><button class="x" data-hideinstall aria-label="Hide">✕</button></div>` : ''}
      <div class="cats">${CATS.filter(c => count(c.k)).map(c => `<a class="cat" style="--c:${c.c}" href="#/library?cat=${c.k}">${c.i}<b>${c.l}</b><small>${count(c.k)}</small></a>`).join('')}</div>
      ${recent.length ? `<div class="sec">${secH('Continue playing', see('#/library?sort=recent&cat=all'))}<div class="shelf">${recent.slice(0, 10).map(cont).join('')}</div></div>` : ''}
      ${favs.length ? `<div class="sec">${secH('Favorites', see('#/library?cat=fav'), 'var(--amber)')}<div class="shelf">${favs.map(tile).join('')}</div></div>` : ''}
      ${news.length ? `<div class="sec">${secH('New and updated', '<small>last 10 days</small>', 'var(--pink)')}<div class="shelf">${news.slice(0, 14).map(tile).join('')}</div></div>` : ''}
      ${shelves.map(({ c, list }) => `<div class="sec">${secH(`${c.l} <small>${list.length}</small>`, see('#/library?cat=' + c.k), c.c)}<div class="shelf">${list.map(tile).join('')}</div></div>`).join('')}
      ${meCard()}
      <a class="row" href="#/repos" style="margin-top:12px"><span class="ri" style="background:linear-gradient(135deg,var(--pink),var(--violet))">${ICON.gh}</span><span class="rt"><b>Every repo, sorted</b><small>${REPOS.length} repos across ${new Set(REPOS.map(r => r.repo.split('/')[0])).size} accounts, and how each one runs</small></span><span class="rx">${ICON.chev}</span></a>
      <p class="foot">${playable().length} play here · ${E.filter(e => e.apk).length} on Android · catalog built ${esc(GEN)}<br><a href="../arcade/">Classic arcade</a></p>`;
    spotInit();
  }
  let spotTimer = 0, spotTouched = false;
  function spotInit() {
    const tr = $('#spot'); if (!tr) return;
    const cards = $$('.spot-card', tr), dots = $$('.dots i');
    const idx = () => Math.round(tr.scrollLeft / (cards[0].offsetWidth + 12));
    let last = 0;
    tr.addEventListener('scroll', () => { const i = idx(); if (i === last) return; last = i; if (spotTouched) buzz(4); cards.forEach((c, j) => c.classList.toggle('cur', j === i)); dots.forEach((d, j) => d.classList.toggle('on', j === i)); }, { passive: true });
    tr.addEventListener('pointerdown', () => { spotTouched = true; }, { passive: true });
    clearInterval(spotTimer);
    if (cards.length > 1 && !reduced.matches) spotTimer = setInterval(() => {
      if (spotTouched || document.hidden || view !== 'home' || current || !$('#sheet').hidden) return;
      const n = (idx() + 1) % cards.length; tr.scrollTo({ left: n * (cards[0].offsetWidth + 12), behavior: 'smooth' });
    }, 6500);
  }

  /* ---------- library ---------- */
  function renderLibrary(q = {}) {
    if (q.cat) S.lib.cat = q.cat;
    if (q.sort) S.lib.sort = q.sort;
    if (q.cat || q.sort) save();
    const L = S.lib;
    const pool = k => k === 'all' ? E : k === 'fav' ? E.filter(e => S.fav.includes(e.id)) : k === 'apk' ? E.filter(e => e.apk) : E.filter(e => e.cat === k);
    const chipsDef = [['all', 'All', null], ['fav', 'Favorites', 'var(--amber)'], ...CATS.map(c => [c.k, c.l, c.c]), ['apk', 'Android APK', 'var(--cyan)']].filter(([k]) => k === 'all' || k === L.cat || pool(k).length);
    let list = pool(L.cat);
    if (L.sort === 'recent') { const r = S.recent; list = list.filter(e => r.includes(e.id)).sort((a, b) => r.indexOf(a.id) - r.indexOf(b.id)); }
    else if (L.sort === 'played') list = [...list].sort((a, b) => (S.plays[b.id] || 0) - (S.plays[a.id] || 0) || a.title.localeCompare(b.title));
    else if (L.sort === 'new') list = [...list].sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
    const label = L.cat === 'all' ? 'Everything' : L.cat === 'fav' ? 'Favorites' : L.cat === 'apk' ? 'Android APKs' : CAT[L.cat].l;
    const emptyMsg = L.sort === 'recent' ? ['Nothing played yet', 'Games you play show up here.'] : L.cat === 'fav' ? ['No favorites yet', 'Tap the star on any game to keep it here.'] : ['Nothing here', 'Try another filter.'];
    $('#view-library').innerHTML = `
      <div class="lib-head"><h1>${esc(label)}</h1><small>${list.length} of ${E.length}</small></div>
      <div class="controls">
        <div class="chips" id="lib-chips">${chipsDef.map(([k, l, c]) => `<button class="chip ${L.cat === k ? 'on' : ''}" data-cat="${k}" aria-pressed="${L.cat === k}">${c ? `<span class="cd" style="--c:${c}"></span>` : ''}${l} <span class="n">${pool(k).length}</span></button>`).join('')}</div>
        <div class="bar2"><div class="seg" role="group" aria-label="Sort">${[['az', 'A–Z'], ['new', 'Newest'], ['recent', 'Recent'], ['played', 'Top played']].map(([k, l]) => `<button class="${L.sort === k ? 'on' : ''}" data-sort="${k}" aria-pressed="${L.sort === k}">${l}</button>`).join('')}</div>
          <div class="view-toggle" role="group" aria-label="Layout"><button class="${L.layout === 'grid' ? 'on' : ''}" data-layout="grid" aria-label="Grid">${ICON.grid}</button><button class="${L.layout === 'list' ? 'on' : ''}" data-layout="list" aria-label="List">${ICON.list}</button></div></div>
      </div>
      ${list.length ? (L.layout === 'grid' ? `<div class="grid">${list.map(tile).join('')}</div>` : `<div class="list">${list.map(e => row(e)).join('')}</div>`) : `<div class="empty"><b>${emptyMsg[0]}</b>${emptyMsg[1]}</div>`}`;
    const on = $('#lib-chips .chip.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  /* ---------- repos ---------- */
  const rrow = r => {
    const name = r.repo.split('/')[1], first = r.entries.map(i => BY[i]).find(Boolean);
    const what = r.note || (first ? first.desc : ''), src = first && (first.icon || coverSrc(first));
    return `<button class="row" data-repo="${esc(r.repo)}"><span class="ri" style="background:hsl(${hue(r.repo)} 45% 20%)">${src ? `<img class="fi" src="${esc(src)}" alt="" loading="lazy" data-fb="glyph">` : esc(initials(name))}</span><span class="rt"><b>${esc(name)}</b><small><span class="st st-${r.status}">${STATUS[r.status][0]}</span> · ${esc(what.replace(/`/g, ''))}</small></span><span class="rx">${r.private ? `<span class="lock" title="Private repo">${ICON.lock}</span>` : ''}${ICON.chev}</span></button>`;
  };
  function renderRepos(q = {}) {
    const only = q.s || '', order = ['plays', 'apk', 'build', 'pc', 'code', 'empty'];
    const counts = Object.fromEntries(order.map(k => [k, REPOS.filter(r => r.status === k).length]));
    const accts = [...new Set(REPOS.map(r => r.repo.split('/')[0]))];
    const list = REPOS.filter(r => !only || r.status === only);
    $('#view-repos').innerHTML = `
      <div class="lib-head"><h1>Every repo</h1><small>${REPOS.length} in ${accts.length} accounts</small></div>
      <p class="sec-note" style="margin-top:8px">How each repo runs today. Tap one to play it, get its APK or see how to start it.</p>
      <div class="controls"><div class="chips"><button class="chip ${!only ? 'on' : ''}" data-rs="">All <span class="n">${REPOS.length}</span></button>${order.filter(k => counts[k]).map(k => `<button class="chip ${only === k ? 'on' : ''}" data-rs="${k}"><span class="st st-${k}"></span>${STATUS[k][0]} <span class="n">${counts[k]}</span></button>`).join('')}</div></div>
      <div class="legend"><span>${ICON.lock.replace('<svg', '<svg style="width:13px;height:13px;vertical-align:-2px"')} Private repo on GitHub</span><span class="st st-plays">opens inside the arcade</span><span class="st st-pc">needs your PC</span></div>
      ${accts.map(a => { const rs = list.filter(r => r.repo.startsWith(a + '/')); return rs.length ? `<div class="acct">${esc(a)} <span>${rs.length}</span></div><div class="list">${rs.map(rrow).join('')}</div>` : ''; }).join('')}`;
  }

  /* ---------- search ---------- */
  const POPULAR = ['fishing', 'hockey', 'brainrot', 'rpg', 'casino', 'racing', 'ollama', 'scanner'];
  function doSearch(raw) {
    const q = raw.trim().toLowerCase(), box = $('#search-results');
    $('#search-clear').hidden = !raw;
    if (!q) {
      box.innerHTML = `
        ${S.qs.length ? `<div class="sec" style="margin-top:4px">${secH('Recent searches', '<button class="see" data-qclear>Clear</button>')}<div class="chips" style="flex-wrap:wrap;overflow:visible;margin:0;padding:0">${S.qs.map(w => `<button class="chip" data-q="${esc(w)}">${ICON.clock.replace('<svg', '<svg style="width:15px;height:15px"')}${esc(w)}</button>`).join('')}</div></div>` : ''}
        <div class="sec" style="margin-top:${S.qs.length ? 22 : 4}px">${secH('Try')}<div class="chips" style="flex-wrap:wrap;overflow:visible;margin:0;padding:0">${POPULAR.map(w => `<button class="chip" data-q="${w}">${w}</button>`).join('')}</div></div>
        <div class="sec">${secH('Browse by type')}<div class="grid" style="grid-template-columns:repeat(2,1fr);gap:10px">${CATS.filter(c => E.some(e => e.cat === c.k)).map(c => `<a class="cat" style="--c:${c.c};height:74px" href="#/library?cat=${c.k}">${c.i}<b>${c.l}</b><small>${E.filter(e => e.cat === c.k).length}</small></a>`).join('')}</div></div>`;
      return;
    }
    const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
    const hl = t => esc(t).replace(re, '<mark>$1</mark>');
    const score = e => (e.title.toLowerCase().startsWith(q) ? 0 : e.title.toLowerCase().includes(q) ? 1 : (e.genre || '').toLowerCase().includes(q) ? 2 : 3);
    const es = E.filter(e => [e.title, e.genre, CAT[e.cat].l, e.desc, ...e.repos].join(' ').toLowerCase().includes(q)).sort((a, b) => score(a) - score(b) || a.title.localeCompare(b.title));
    const rs = REPOS.filter(r => (r.repo + ' ' + r.note).toLowerCase().includes(q) && !es.some(e => e.repos.includes(r.repo)));
    const top = es[0] && score(es[0]) === 0 && (es[0].play || es[0].apk) ? es[0] : null;
    const rest = top ? es.slice(1) : es;
    box.innerHTML = (top ? `<div class="tophit" style="--c:${cc(top)}"><button class="cv" data-open="${esc(top.id)}" aria-label="${esc(top.title)} details"><div class="cover">${coverHTML(top)}</div></button><button class="tt" data-open="${esc(top.id)}"><small>Top hit</small><b>${hl(top.title)}</b><span>${esc(sub(top))}</span></button>${top.play ? `<button class="btn btn-play" data-play="${esc(top.id)}">${ICON.play}Play</button>` : `<a class="btn btn-apk" href="${esc(top.apk)}" rel="noopener">${ICON.apk}APK</a>`}</div>` : '') +
      (rest.length ? `<p class="s-hint">${es.length} game${es.length > 1 ? 's and apps' : ' or app'}</p><div class="list">${rest.map(e => row(e, hl)).join('')}</div>` : '') +
      (rs.length ? `<div class="acct">Repos <span>${rs.length}</span></div><div class="list">${rs.map(rrow).join('')}</div>` : '') ||
      `<div class="empty"><b>No match for “${esc(raw.trim())}”</b>Try a genre or part of a repo name.</div>`;
  }
  const rememberQuery = () => { const q = $('#search-input').value.trim().toLowerCase(); if (q.length < 2) return; S.qs = [q, ...S.qs.filter(x => x !== q)].slice(0, 6); save(); };

  /* ---------- sheets ---------- */
  function entrySheet(e) {
    const st = status(e), fav = S.fav.includes(e.id), n = S.plays[e.id] || 0, last = S.recentAt[e.id], src = coverSrc(e);
    const repos = e.repos.map(full => REPOS.find(r => r.repo === full) || { repo: full, private: false, status: st });
    const ext = e.play && /^https?:/.test(e.play);
    const primary = e.play ? `<button class="btn btn-play" data-play="${esc(e.id)}">${ICON.play}Play${e.orient === 'landscape' ? ' in landscape' : ''}</button>`
      : e.apk ? `<a class="btn btn-apk" href="${esc(e.apk)}" rel="noopener">${ICON.apk}Get the Android APK</a>`
      : repos[0] ? `<a class="btn btn-ghost" href="https://github.com/${esc(repos[0].repo)}" target="_blank" rel="noopener">${ICON.gh}Open on GitHub</a>` : '';
    return `<div class="sh-scroll">
      <div class="sh-hero">${src ? `<div class="bg" style="background-image:url('${esc(src)}')"></div>` : ''}
        <div class="d-top"><div class="d-cover"><div class="cover">${badges(e)}${coverHTML(e, false)}</div></div>
        <div class="d-head"><h2 id="sheet-title">${esc(e.title)}</h2>
          <div class="d-tags"><span class="tag st st-${st}">${STATUS[st][0]}</span><span class="tag" style="color:${cc(e)}">${esc(CAT[e.cat].l)}</span>${e.orient === 'landscape' ? '<span class="tag">Landscape</span>' : ''}${e.private ? `<span class="tag lock">${ICON.lock.replace('<svg', '<svg style="width:13px;height:13px"')} Private repo</span>` : ''}</div>
        </div></div></div>
      <p class="d-desc">${md(e.desc)}</p>
      <div class="d-facts"><div><b>${esc(sub(e))}</b><small>Genre</small></div><div><b>${S.time[e.id] ? fmtTime(S.time[e.id]) : n ? n + '×' : '–'}</b><small>${S.time[e.id] ? `${n} play${n > 1 ? 's' : ''}${last ? ', ' + ago(last) : ''}` : last ? 'Last ' + ago(last) : 'Played'}</small></div><div><b>${esc(e.updated ? e.updated.slice(5).replace('-', '/') : '–')}</b><small>Updated</small></div></div>
      ${e.play && e.apk ? `<div class="d-actions" style="margin-top:12px"><a class="btn btn-ghost btn-sm" style="width:100%" href="${esc(e.apk)}" rel="noopener">${ICON.apk}Also on Android: get the APK</a></div>` : ''}
      ${ext ? '<p class="d-note">This one lives on the Scofather site and opens from there.</p>' : ''}
      ${repos.length ? `<div class="d-repos"><h3>Source</h3><div class="list">${repos.map(r => `<button class="row" data-repo="${esc(r.repo)}"><span class="ri">${ICON.gh}</span><span class="rt"><b>${esc(r.repo)}</b><small>${r.private ? 'Private, opens on GitHub when you are signed in' : 'Public on GitHub'}</small></span><span class="rx">${r.private ? `<span class="lock">${ICON.lock}</span>` : ''}${ICON.chev}</span></button>`).join('')}</div></div>` : ''}
      </div>
      <div class="sh-foot">${primary}
        <button class="btn btn-ghost btn-icon ${fav ? 'on' : ''}" data-fav="${esc(e.id)}" aria-label="${fav ? 'Remove from favorites' : 'Add to favorites'}" aria-pressed="${fav}">${ICON.star}</button>
        ${e.play ? `<a class="btn btn-ghost btn-icon" href="${esc(e.play)}" target="_blank" rel="noopener" aria-label="Open in its own tab">${ICON.open}</a>` : ''}</div>`;
  }
  function repoSheet(r) {
    const name = r.repo.split('/')[1], ents = r.entries.map(i => BY[i]).filter(Boolean);
    const what = r.note || (ents[0] ? ents[0].desc : ''), how = r.status === 'pc' || r.status === 'build';
    return `<div class="sh-scroll" style="padding-top:30px">
      <div class="d-head"><h2 id="sheet-title">${esc(name)}</h2>
        <div class="d-tags"><span class="tag st st-${r.status}">${STATUS[r.status][0]}</span><span class="tag">${esc(r.repo.split('/')[0])}</span>${r.private ? `<span class="tag lock">${ICON.lock.replace('<svg', '<svg style="width:13px;height:13px"')} Private</span>` : '<span class="tag">Public</span>'}</div></div>
      ${how ? `<div class="how"><b>${r.status === 'pc' ? 'How to run it' : 'What it needs'}</b><br>${md(what)}</div>` : `<p class="d-desc">${md(what)}</p>`}
      ${ents.length ? `<div class="d-repos"><h3>${r.status === 'code' ? 'Related' : 'In the arcade'}</h3><div class="grid">${ents.map(tile).join('')}</div></div>` : ''}
      ${r.private ? '<p class="d-note">Private repo: GitHub shows it only when you are signed in.</p>' : ''}
      </div><div class="sh-foot"><a class="btn btn-ghost" href="https://github.com/${esc(r.repo)}" target="_blank" rel="noopener">${ICON.gh}Open on GitHub</a></div>`;
  }
  function settingsSheet() {
    const sw = (k, t, d) => `<button class="row" data-set="${k}" role="switch" aria-checked="${S.set[k]}"><span class="rt"><b>${t}</b><small style="white-space:normal">${d}</small></span><span class="switch ${S.set[k] ? 'on' : ''}"></span></button>`;
    return `<div class="sh-scroll"><h2 class="set-h" id="sheet-title">Settings</h2><div class="list">
      ${sw('fs', 'Full screen when playing', 'Hides the browser bars. Landscape games turn sideways.')}
      ${sw('buzz', 'Vibration', 'A small buzz when you tap Play and other buttons.')}
      <div class="row" style="flex-direction:column;align-items:stretch;gap:8px"><span class="rt"><b>Accent color</b><small>Play buttons, search and highlights</small></span>
        <div class="swatches">${[['lime', '#c6ff3d'], ['cyan', '#2de2e6'], ['pink', '#ff4f96'], ['amber', '#ffb547'], ['violet', '#b392ff']].map(([k, c]) => `<button class="sw ${S.set.acc === k ? 'on' : ''}" style="--s:${c}" data-acc="${k}" aria-label="${k}" aria-pressed="${S.set.acc === k}"></button>`).join('')}</div></div>
      <button class="row" data-go="#/stats"><span class="rt"><b>Your stats and badges</b><small>${fmtTime(totalTime())} played · ${S.badges.length} of ${BADGES.length} badges</small></span><span class="rx">${ICON.chev}</span></button>
      <button class="row" data-clear><span class="rt"><b>Clear history</b><small style="white-space:normal">Forgets recently played, play counts, play time and searches. Favorites and badges stay.</small></span><span class="rx">${ICON.chev}</span></button>
      <a class="row" href="../arcade/"><span class="rt"><b>Classic arcade</b><small>The original game list</small></span><span class="rx">${ICON.chev}</span></a>
      </div><p class="foot">Catalog built ${esc(GEN)} · ${E.length} games and apps · ${REPOS.length} repos</p></div>`;
  }
  function openSheet(html, kind) {
    $('#sheet-body').innerHTML = html; $('#sheet-body').dataset.kind = kind || '';
    $('#sheet').hidden = false; $('#scrim').hidden = false; $('#sheet-body').scrollTop = 0;
    document.body.classList.add('lock');
  }
  function closeSheet() { $('#sheet').hidden = true; $('#scrim').hidden = true; if ($('#player').hidden) document.body.classList.remove('lock'); }

  /* ---------- player ---------- */
  let current = null, dockTimer = 0, loadTimer = 0, histLen = 0, sess = null;
  const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  // play time: counts only while the game is on screen
  function sessCommit() { if (!sess) return; if (sess.t) { const now = Date.now(); sess.acc += now - sess.t; sess.t = now; } const ms = Math.min(sess.acc, 4 * 36e5); sess.run += ms; S.time[sess.id] = (S.time[sess.id] || 0) + ms; sess.acc = 0; if (sess.run >= 18e5) S.marathon = true; save(); }
  function sessEnd() { if (!sess) return; sessCommit(); sess = null; checkBadges(); }
  document.addEventListener('visibilitychange', () => { if (!sess) return; if (document.hidden) { sessCommit(); sess.t = 0; } else sess.t = Date.now(); });
  async function enterFull(e) {
    if (!S.set.fs) return;
    try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {}
    if (e.orient === 'landscape') try { await screen.orientation.lock('landscape'); } catch {}
  }
  const needsTurn = () => current && current.orient === 'landscape' && innerHeight > innerWidth;
  function checkTurn() { $('#rotate').hidden = !needsTurn() || $('#rotate').dataset.dismissed === '1'; }
  function startGame(e) {
    sessEnd();
    current = e;
    sess = { id: e.id, t: Date.now(), acc: 0, run: 0 };
    const k = dayKey(new Date()); if (!S.days.includes(k)) S.days = [...S.days, k].slice(-120);
    if (new Date().getHours() < 4) S.night = true;
    if (spinPick === e.id) S.spun = true;
    S.plays[e.id] = (S.plays[e.id] || 0) + 1;
    S.recent = [e.id, ...S.recent.filter(x => x !== e.id)].slice(0, 30);
    S.recentAt[e.id] = Date.now();
    save();
    $('#loading-title').textContent = e.title;
    const art = e.icon || coverSrc(e);
    $('#load-art').innerHTML = art ? `<img src="${esc(art)}" alt="">` : genHTML(e);
    $('#loading').classList.remove('done');
    $('#rotate').dataset.dismissed = '';
    $('#player').hidden = false; document.body.classList.add('lock');
    $('#p-fav').classList.toggle('on', S.fav.includes(e.id));
    histLen = history.length;
    $('#frame').src = new URL(e.play, location.href).href;
    clearTimeout(loadTimer); loadTimer = setTimeout(() => $('#loading').classList.add('done'), 9000);
    checkTurn(); showDock(2800);
  }
  function stopGame() {
    sessEnd();
    $('#frame').src = 'about:blank';
    $('#player').hidden = true; $('#dock').hidden = true;
    current = null;
    try { screen.orientation.unlock(); } catch {}
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if ($('#sheet').hidden) document.body.classList.remove('lock');
    renderCurrentView(true);
  }
  function showDock(ms = 4200) {
    const others = S.recent.map(id => BY[id]).filter(x => x && x.play && x.id !== current?.id).slice(0, 5);
    $('#switcher').hidden = !others.length;
    $('#switcher').innerHTML = others.length ? '<small>Switch</small>' + others.map(x => `<button data-switch="${esc(x.id)}" aria-label="Switch to ${esc(x.title)}">${x.icon || coverSrc(x) ? `<img src="${esc(x.icon || coverSrc(x))}" alt="">` : genHTML(x)}</button>`).join('') : '';
    $('#dock').hidden = false; clearTimeout(dockTimer); dockTimer = setTimeout(() => $('#dock').hidden = true, ms); }

  /* ---------- routing ---------- */
  let view = 'home';
  const VIEWS = { home: renderHome, library: renderLibrary, repos: renderRepos, search: () => doSearch($('#search-input').value) };
  function parse() {
    const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
    return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), q: Object.fromEntries(new URLSearchParams(qs || '')) };
  }
  function setView(v, q) {
    view = v;
    $$('.view').forEach(s => s.hidden = s.dataset.view !== v);
    $$('.dock-nav a').forEach(a => { a.classList.toggle('on', a.dataset.tab === v); a.toggleAttribute('aria-current', a.dataset.tab === v); });
    document.body.classList.remove('top-hide');
    VIEWS[v](q || {});
  }
  function renderCurrentView(keepScroll) { const y = scrollY; VIEWS[view](parse().q); if (keepScroll) scrollTo(0, y); }
  let lastBase = '';
  function route() {
    const { parts, q } = parse();
    const [a, ...rest] = parts;
    const overlay = ['g', 'r', 'q', 'play', 'settings', 'stats', 'spin'].includes(a);
    if (!overlay) {
      const v = VIEWS[a] ? a : 'home';
      const key = v + JSON.stringify(q);
      if (key !== lastBase) { setView(v, q); lastBase = key; scrollTo(0, 0); }
      closeSheet();
      if (current) stopGame();
      return;
    }
    if (!lastBase) { setView('home', {}); lastBase = 'home{}'; }
    if (a === 'play') { const e = BY[rest[0]]; closeSheet(); if (e && e.play) { if (current?.id !== e.id) startGame(e); } else history.replaceState(null, '', '#/'); return; }
    if (current) stopGame();
    if (a === 'settings') openSheet(settingsSheet(), 'settings');
    if (a === 'stats') openSheet(statsSheet(), 'stats');
    if (a === 'spin') { openSheet(spinSheet(), 'spin'); runSpin(); }
    if (a === 'q') { const e = BY[rest[0]]; if (e) openSheet(quickSheet(e), 'q'); else history.replaceState(null, '', '#/'); }
    if (a === 'g') { const e = BY[rest[0]]; if (e) openSheet(entrySheet(e), 'g'); else history.replaceState(null, '', '#/'); }
    if (a === 'r') { const r = REPOS.find(x => x.repo === rest.join('/')); if (r) openSheet(repoSheet(r), 'r'); else history.replaceState(null, '', '#/repos'); }
  }
  const go = (hash, replace) => { if (replace) history.replaceState({ ov: 1 }, '', hash); else history.pushState({ ov: 1 }, '', hash); route(); };
  const back = () => { if (history.state && history.state.ov) history.back(); else go(view === 'home' ? '#/' : '#/' + view, true); };
  const baseHash = v => v === 'home' ? '#/' : '#/' + v;
  const setQuery = (v, q) => { const s = new URLSearchParams(q).toString(); history.replaceState(history.state, '', baseHash(v) + (s ? '?' + s : '')); lastBase = v + JSON.stringify(parse().q); };

  /* ---------- events ---------- */
  document.addEventListener('click', ev => {
    if (lp && lp.fired) { lp = null; ev.preventDefault(); ev.stopPropagation(); return; }   // the long-press already opened quick actions
    const nav = ev.target.closest('.dock-nav a');
    if (nav) {
      ev.preventDefault(); buzz(6);
      const v = nav.dataset.tab;
      if (v === view && $('#sheet').hidden) { scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' }); }
      else go(baseHash(v), !!(history.state && history.state.ov === 'tab'));
      if (v === 'search') { const i = $('#search-input'); i.focus(); }
      return;
    }
    const t = ev.target.closest('[data-open],[data-play],[data-repo],[data-cat],[data-sort],[data-layout],[data-rs],[data-fav],[data-set],[data-clear],[data-q],[data-qclear],[data-go],[data-acc],[data-respin],[data-install],[data-hideinstall],[data-switch]');
    if (!t) return;
    const d = t.dataset;
    const inSheet = !$('#sheet').hidden;
    if (d.play !== undefined) {
      const e = BY[d.play]; if (!e) return;
      if (view === 'search') rememberQuery();
      buzz(14); enterFull(e);
      go('#/play/' + encodeURIComponent(e.id), inSheet);   // replaces the sheet entry, so Back returns to the list
      return;
    }
    if (d.switch !== undefined) { const e = BY[d.switch]; if (e) { buzz(10); go('#/play/' + encodeURIComponent(e.id), true); } return; }
    if (d.open !== undefined) {
      if (view === 'search') rememberQuery(); buzz(5);
      const hash = '#/g/' + encodeURIComponent(d.open);
      // the cover grows into the details sheet where the browser can animate it
      if (!inSheet && t.matches('.cover,.art') && document.startViewTransition && !reduced.matches) {
        t.style.viewTransitionName = 'cov'; $('#sheet').classList.add('no-anim');
        const vt = document.startViewTransition(() => { t.style.viewTransitionName = ''; go(hash); const dc = $('#sheet .d-cover .cover'); if (dc) dc.style.viewTransitionName = 'cov'; });
        vt.finished.finally(() => { const dc = $('#sheet .d-cover .cover'); if (dc) dc.style.viewTransitionName = ''; $('#sheet').classList.remove('no-anim'); });
      } else go(hash, inSheet);
      return;
    }
    if (d.repo !== undefined) { buzz(5); go('#/r/' + d.repo.split('/').map(encodeURIComponent).join('/'), inSheet); return; }
    if (d.cat !== undefined) { buzz(5); S.lib.cat = d.cat; save(); setQuery('library', {}); renderLibrary({}); return; }
    if (d.sort !== undefined) { buzz(5); S.lib.sort = d.sort; save(); setQuery('library', {}); renderLibrary({}); return; }
    if (d.layout !== undefined) { buzz(5); S.lib.layout = d.layout; save(); renderLibrary({}); return; }
    if (d.rs !== undefined) { buzz(5); setQuery('repos', d.rs ? { s: d.rs } : {}); renderRepos(parse().q); return; }
    if (d.fav !== undefined) {
      const id = d.fav; S.fav = S.fav.includes(id) ? S.fav.filter(x => x !== id) : [id, ...S.fav]; save(); buzz(12);
      toast(S.fav.includes(id) ? '★ Added to favorites' : 'Removed from favorites');
      const kind = $('#sheet-body').dataset.kind;
      if (inSheet && BY[id] && (kind === 'g' || kind === 'q')) { const y = $('#sheet-body').scrollTop; $('#sheet-body').innerHTML = (kind === 'q' ? quickSheet : entrySheet)(BY[id]); $('#sheet-body').scrollTop = y; }
      checkBadges(); renderCurrentView(true); return;
    }
    if (d.go !== undefined) { buzz(6); go(d.go, inSheet); return; }
    if (d.respin !== undefined) { buzz(8); runSpin(); return; }
    if (d.acc !== undefined) { S.set.acc = d.acc; save(); applyAcc(); buzz(8); $('#sheet-body').innerHTML = settingsSheet(); return; }
    if (d.install !== undefined) { if (deferred) { deferred.prompt(); deferred.userChoice.finally(() => { deferred = null; $('#btn-install').hidden = true; renderCurrentView(true); }); } return; }
    if (d.hideinstall !== undefined) { S.hideInstall = true; save(); renderCurrentView(true); return; }
    if (d.set !== undefined) { S.set[d.set] = !S.set[d.set]; save(); buzz(8); $('#sheet-body').innerHTML = settingsSheet(); return; }
    if (d.clear !== undefined) { S.recent = []; S.plays = {}; S.recentAt = {}; S.time = {}; S.qs = []; save(); toast('History cleared'); renderCurrentView(true); return; }
    if (d.qclear !== undefined) { S.qs = []; save(); doSearch(''); return; }
    if (d.q !== undefined) { $('#search-input').value = d.q; doSearch(d.q); return; }
  });
  // long-press a game for quick actions
  let lp = null;
  const lpEnd = () => { if (!lp) return; clearTimeout(lp.timer); clearTimeout(lp.pre); lp.el.classList.remove('pressing'); if (!lp.fired) lp = null; };
  document.addEventListener('pointerdown', ev => {
    lp = null;
    const t = ev.target.closest('.tile [data-open],.row [data-open],.cont [data-open],.spot-card [data-open],.tophit [data-open]');
    if (!t || ev.button > 0) return;
    const el = t.closest('.tile,.row,.cont,.spot-card,.tophit'), id = t.dataset.open;
    lp = { x: ev.clientX, y: ev.clientY, el, fired: false,
      pre: setTimeout(() => el.classList.add('pressing'), 140),
      timer: setTimeout(() => { lp.fired = true; el.classList.remove('pressing'); buzz(28); go('#/q/' + encodeURIComponent(id), !$('#sheet').hidden); }, 480) };
  }, { passive: true });
  document.addEventListener('pointermove', ev => { if (lp && !lp.fired && Math.hypot(ev.clientX - lp.x, ev.clientY - lp.y) > 10) lpEnd(); }, { passive: true });
  ['pointerup', 'pointercancel', 'scroll'].forEach(n => document.addEventListener(n, lpEnd, { passive: true, capture: true }));
  document.addEventListener('contextmenu', ev => { if (ev.target.closest('.tile,.row,.cont,.spot-card,.tophit')) ev.preventDefault(); });

  $('#scrim').addEventListener('click', back);
  $('#btn-settings').addEventListener('click', () => { buzz(5); go('#/settings', !$('#sheet').hidden); });
  window.addEventListener('popstate', route);
  window.addEventListener('keydown', ev => { if (ev.key === 'Escape' && (!$('#sheet').hidden || current)) back(); });

  // swipe the sheet down to close
  (() => { let y0 = null; const sh = $('#sheet'), body = $('#sheet-body');
    sh.addEventListener('touchstart', e => { y0 = body.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
    sh.addEventListener('touchmove', e => { if (y0 === null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
    sh.addEventListener('touchend', e => { if (y0 === null) return; const dy = e.changedTouches[0].clientY - y0; sh.style.transform = ''; y0 = null; if (dy > 100) back(); });
  })();

  // top bar slides away while scrolling down and comes back on the way up
  let lastY = 0;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (Math.abs(y - lastY) < 8) return;
    document.body.classList.toggle('top-hide', y > lastY && y > 120 && view !== 'search');
    lastY = y;
  }, { passive: true });

  // search: the bar sits just above the nav, then above the keyboard while typing
  const si = $('#search-input');
  si.addEventListener('input', e => doSearch(e.target.value));
  si.addEventListener('focus', () => document.body.classList.add('typing'));
  si.addEventListener('blur', () => setTimeout(() => document.body.classList.remove('typing'), 120));
  $('#search-form').addEventListener('submit', e => { e.preventDefault(); rememberQuery(); si.blur(); });
  $('#search-clear').addEventListener('click', () => { si.value = ''; doSearch(''); si.focus(); });
  $('#search-results').addEventListener('touchstart', () => si.blur(), { passive: true });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    const mic = $('#search-mic'); mic.hidden = false; let rec = null;
    mic.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      try {
        rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1;
        rec.onresult = ev => { const tx = [...ev.results].map(r => r[0].transcript).join(' '); si.value = tx; doSearch(tx); if (ev.results[ev.results.length - 1].isFinal) rememberQuery(); };
        rec.onend = rec.onerror = () => { mic.classList.remove('live'); rec = null; };
        rec.start(); mic.classList.add('live'); buzz(10);
      } catch { rec = null; mic.classList.remove('live'); toast('Voice search is not available here'); }
    });
  }

  // images fade in when ready; a broken cover falls back to the generated one
  let colTimer = 0;
  document.addEventListener('load', e => {
    const im = e.target; if (im.tagName !== 'IMG') return;
    im.classList.add('ld');
    const id = im.classList.contains('c') && im.dataset.fb;
    if (!id || COL[id] || !BY[id]) return;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { const w = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) + 10; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w; }
      const col = `rgb(${Math.round(r / n)} ${Math.round(g / n)} ${Math.round(b / n)} / .55)`;
      COL[id] = col; $$('.tile').forEach(t => { if (t.querySelector(`[data-open="${CSS.escape(id)}"]`)) t.style.setProperty('--glow', col); });
      clearTimeout(colTimer); colTimer = setTimeout(() => { try { localStorage.setItem(CKEY, JSON.stringify(COL)); } catch {} }, 800);
    } catch {}
  }, true);
  document.addEventListener('error', e => {
    const im = e.target; if (im.tagName !== 'IMG' || !im.dataset.fb) return;
    const fb = im.dataset.fb; delete im.dataset.fb;
    if (fb === 'hide') im.parentElement.remove();
    else if (fb === 'glyph') { const box = im.parentElement; box.textContent = initials(box.closest('[data-open],[data-repo],.row,.cont')?.textContent || '?'); }
    else if (BY[fb]) im.outerHTML = genHTML(BY[fb]);
  }, true);

  // player controls
  $('#frame').addEventListener('load', () => { if (current) { clearTimeout(loadTimer); setTimeout(() => $('#loading').classList.add('done'), 300); } });
  $('#handle').addEventListener('click', () => { buzz(5); showDock(); });
  // A game that navigates inside the player adds its own history entries; skip past them in one go.
  $('#p-back').addEventListener('click', () => {
    const extra = Math.max(0, history.length - histLen);
    if (history.state && history.state.ov) history.go(-(extra + 1));
    else go(baseHash(view), true);
  });
  $('#p-reload').addEventListener('click', () => { if (!current) return; $('#loading').classList.remove('done'); $('#frame').src = new URL(current.play, location.href).href; showDock(1600); });
  $('#p-fav').addEventListener('click', () => { if (!current) return; const id = current.id; S.fav = S.fav.includes(id) ? S.fav.filter(x => x !== id) : [id, ...S.fav]; save(); buzz(12); $('#p-fav').classList.toggle('on', S.fav.includes(id)); toast(S.fav.includes(id) ? '★ Added to favorites' : 'Removed from favorites'); showDock(); });
  $('#p-open').addEventListener('click', () => { if (current) window.open(new URL(current.play, location.href).href, '_blank', 'noopener'); });
  $('#rotate-dismiss').addEventListener('click', () => { $('#rotate').dataset.dismissed = '1'; checkTurn(); });
  addEventListener('resize', checkTurn);

  // toast
  let tt = 0;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 1900); }

  // offline notice
  const net = () => { $('#offline').hidden = navigator.onLine; };
  addEventListener('online', net); addEventListener('offline', net); net();

  // install
  let deferred = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#btn-install').hidden = false; if (view === 'home' && !current && E.length) renderCurrentView(true); });
  $('#btn-install').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; $('#btn-install').hidden = true; });
  addEventListener('appinstalled', () => { $('#btn-install').hidden = true; toast('Arcade installed'); });

  // service worker: scoped to this folder, so it never touches the games' own caches
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('Arcade updated'); });
    addEventListener('load', () => navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}));
  }

  loadCatalog().then(() => { checkBadges(true); route(); }).catch(() => {
    $('#view-home').innerHTML = '<div class="empty" style="margin-top:40px"><b>The catalog did not load</b>Check your connection, then close and reopen the arcade.</div>';
  });
})();
