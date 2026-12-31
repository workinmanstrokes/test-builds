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
  const fresh = () => ({ fav: [], recent: [], recentAt: {}, plays: {}, qs: [], set: { fs: true, buzz: true }, lib: { cat: 'all', sort: 'az', layout: 'grid' } });
  let S;
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = fresh(); }
  S.set = Object.assign({ fs: true, buzz: true }, S.set);
  S.lib = Object.assign({ cat: 'all', sort: 'az', layout: 'grid' }, S.lib);
  S.recentAt = S.recentAt || {}; S.qs = S.qs || [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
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
    if (/puzzle|idle|rhythm|party|tycoon|merge|prospect/i.test(g)) return 'casual';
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
  const initials = t => t.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  const coverSrc = e => e.cover || e.art || null;
  const ago = t => { const m = (Date.now() - t) / 6e4; return m < 2 ? 'just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 2880 ? 'yesterday' : `${Math.floor(m / 1440)} days ago`; };
  const sub = e => e.genre || (e.kind === 'app' ? 'App' : 'Game');
  const cc = e => CAT[e.cat].c;

  function genHTML(e) {
    const h = hue(e.id), h2 = (h + 55) % 360;
    const g = e.icon ? `<img class="fi" src="${esc(e.icon)}" alt="" loading="lazy" data-fb="glyph">` : esc(initials(e.title));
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
  const tile = e => `<div class="tile" style="--c:${cc(e)}"><div class="cw"><button class="cover" data-open="${esc(e.id)}" aria-label="${esc(e.title)} details">${badges(e)}${coverHTML(e)}${coverSrc(e) && e.icon ? `<span class="t-icon"><img class="fi" src="${esc(e.icon)}" alt="" loading="lazy" data-fb="hide"></span>` : ''}</button>${qbtn(e)}</div><button class="t-meta" data-open="${esc(e.id)}" tabindex="-1" aria-hidden="true"><b>${esc(e.title)}</b><small><i></i>${esc(sub(e))}</small></button></div>`;
  const iconBox = e => { const s = e.icon || coverSrc(e); return `<span class="ri" style="background:hsl(${hue(e.id)} 55% 22%)">${s ? `<img class="fi" src="${esc(s)}" alt="" loading="lazy" data-fb="glyph">` : esc(initials(e.title))}</span>`; };
  const goBtn = e => e.play ? `<button class="rgo" data-play="${esc(e.id)}" aria-label="Play ${esc(e.title)}">${ICON.play}</button>` : e.apk ? `<a class="rgo apk" href="${esc(e.apk)}" rel="noopener" aria-label="Download APK">${ICON.apk}</a>` : '';
  const row = (e, hl) => `<div class="row"><button class="rm" data-open="${esc(e.id)}">${iconBox(e)}<span class="rt"><b>${hl ? hl(e.title) : esc(e.title)}</b><small><span class="st st-${status(e)}">${STATUS[status(e)][0]}</span> · ${esc(sub(e))}</small></span>${e.private ? `<span class="rx lock">${ICON.lock}</span>` : ''}</button>${goBtn(e)}</div>`;
  const cont = e => `<div class="cont"><button class="ci" data-open="${esc(e.id)}" aria-label="${esc(e.title)} details">${e.icon || coverSrc(e) ? `<img class="fi" src="${esc(e.icon || coverSrc(e))}" alt="" loading="lazy" data-fb="glyph">` : genHTML(e)}</button><button class="ct" data-open="${esc(e.id)}"><b>${esc(e.title)}</b><small>${S.recentAt[e.id] ? 'Played ' + ago(S.recentAt[e.id]) : esc(sub(e))}</small></button><button class="go" data-play="${esc(e.id)}" aria-label="Play ${esc(e.title)}">${ICON.play}</button></div>`;
  const secH = (title, right, c) => `<div class="sec-h"><h2>${c ? `<span class="dot" style="--c:${c}"></span>` : ''}${title}</h2>${right || ''}</div>`;
  const see = href => `<a class="see" href="${href}">See all${ICON.chev}</a>`;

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
          <button class="btn btn-ghost btn-icon" data-open="${esc(e.id)}" aria-label="Details"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8h.01"/></svg></button>
          <button class="btn btn-ghost btn-icon" data-random aria-label="Surprise me">${ICON.dice}</button>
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
      <div class="cats">${CATS.filter(c => count(c.k)).map(c => `<a class="cat" style="--c:${c.c}" href="#/library?cat=${c.k}">${c.i}<b>${c.l}</b><small>${count(c.k)}</small></a>`).join('')}</div>
      ${recent.length ? `<div class="sec">${secH('Continue playing', see('#/library?sort=recent&cat=all'))}<div class="shelf">${recent.slice(0, 10).map(cont).join('')}</div></div>` : ''}
      ${favs.length ? `<div class="sec">${secH('Favorites', see('#/library?cat=fav'), 'var(--amber)')}<div class="shelf">${favs.map(tile).join('')}</div></div>` : ''}
      ${news.length ? `<div class="sec">${secH('New and updated', '<small>last 10 days</small>', 'var(--pink)')}<div class="shelf">${news.slice(0, 14).map(tile).join('')}</div></div>` : ''}
      ${shelves.map(({ c, list }) => `<div class="sec">${secH(`${c.l} <small>${list.length}</small>`, see('#/library?cat=' + c.k), c.c)}<div class="shelf">${list.map(tile).join('')}</div></div>`).join('')}
      <a class="row" href="#/repos" style="margin-top:26px"><span class="ri" style="background:linear-gradient(135deg,var(--pink),var(--violet))">${ICON.gh}</span><span class="rt"><b>Every repo, sorted</b><small>${REPOS.length} repos across ${new Set(REPOS.map(r => r.repo.split('/')[0])).size} accounts, and how each one runs</small></span><span class="rx">${ICON.chev}</span></a>
      <p class="foot">${playable().length} play here · ${E.filter(e => e.apk).length} on Android · catalog built ${esc(GEN)}<br><a href="../arcade/">Classic arcade</a></p>`;
    spotInit();
  }
  let spotTimer = 0, spotTouched = false;
  function spotInit() {
    const tr = $('#spot'); if (!tr) return;
    const cards = $$('.spot-card', tr), dots = $$('.dots i');
    const idx = () => Math.round(tr.scrollLeft / (cards[0].offsetWidth + 12));
    let last = 0;
    tr.addEventListener('scroll', () => { const i = idx(); if (i === last) return; last = i; cards.forEach((c, j) => c.classList.toggle('cur', j === i)); dots.forEach((d, j) => d.classList.toggle('on', j === i)); }, { passive: true });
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
    box.innerHTML = (es.length ? `<p class="s-hint">${es.length} game${es.length > 1 ? 's and apps' : ' or app'}</p><div class="list">${es.map(e => row(e, hl)).join('')}</div>` : '') +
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
      <div class="d-facts"><div><b>${esc(sub(e))}</b><small>Genre</small></div><div><b>${n ? n + '×' : '–'}</b><small>${last ? 'Last ' + ago(last) : 'Played'}</small></div><div><b>${esc(e.updated ? e.updated.slice(5).replace('-', '/') : '–')}</b><small>Updated</small></div></div>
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
      <button class="row" data-clear><span class="rt"><b>Clear history</b><small style="white-space:normal">Forgets recently played, play counts and searches. Favorites stay.</small></span><span class="rx">${ICON.chev}</span></button>
      <a class="row" href="../arcade/"><span class="rt"><b>Classic arcade</b><small>The original game list</small></span><span class="rx">${ICON.chev}</span></a>
      </div><p class="foot">Catalog built ${esc(GEN)} · ${E.length} games and apps · ${REPOS.length} repos</p></div>`;
  }
  function openSheet(html) {
    $('#sheet-body').innerHTML = html;
    $('#sheet').hidden = false; $('#scrim').hidden = false; $('#sheet-body').scrollTop = 0;
    document.body.classList.add('lock');
  }
  function closeSheet() { $('#sheet').hidden = true; $('#scrim').hidden = true; if ($('#player').hidden) document.body.classList.remove('lock'); }

  /* ---------- player ---------- */
  let current = null, dockTimer = 0, loadTimer = 0, histLen = 0;
  async function enterFull(e) {
    if (!S.set.fs) return;
    try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {}
    if (e.orient === 'landscape') try { await screen.orientation.lock('landscape'); } catch {}
  }
  const needsTurn = () => current && current.orient === 'landscape' && innerHeight > innerWidth;
  function checkTurn() { $('#rotate').hidden = !needsTurn() || $('#rotate').dataset.dismissed === '1'; }
  function startGame(e) {
    current = e;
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
    $('#frame').src = 'about:blank';
    $('#player').hidden = true; $('#dock').hidden = true;
    current = null;
    try { screen.orientation.unlock(); } catch {}
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if ($('#sheet').hidden) document.body.classList.remove('lock');
    renderCurrentView(true);
  }
  function showDock(ms = 4200) { $('#dock').hidden = false; clearTimeout(dockTimer); dockTimer = setTimeout(() => $('#dock').hidden = true, ms); }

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
    const overlay = a === 'g' || a === 'r' || a === 'play' || a === 'settings';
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
    if (a === 'settings') openSheet(settingsSheet());
    if (a === 'g') { const e = BY[rest[0]]; if (e) openSheet(entrySheet(e)); else history.replaceState(null, '', '#/'); }
    if (a === 'r') { const r = REPOS.find(x => x.repo === rest.join('/')); if (r) openSheet(repoSheet(r)); else history.replaceState(null, '', '#/repos'); }
  }
  const go = (hash, replace) => { if (replace) history.replaceState({ ov: 1 }, '', hash); else history.pushState({ ov: 1 }, '', hash); route(); };
  const back = () => { if (history.state && history.state.ov) history.back(); else go(view === 'home' ? '#/' : '#/' + view, true); };
  const baseHash = v => v === 'home' ? '#/' : '#/' + v;
  const setQuery = (v, q) => { const s = new URLSearchParams(q).toString(); history.replaceState(history.state, '', baseHash(v) + (s ? '?' + s : '')); lastBase = v + JSON.stringify(parse().q); };

  /* ---------- events ---------- */
  document.addEventListener('click', ev => {
    const nav = ev.target.closest('.dock-nav a');
    if (nav) {
      ev.preventDefault(); buzz(6);
      const v = nav.dataset.tab;
      if (v === view && $('#sheet').hidden) { scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' }); }
      else go(baseHash(v), !!(history.state && history.state.ov === 'tab'));
      if (v === 'search') { const i = $('#search-input'); i.focus(); }
      return;
    }
    const t = ev.target.closest('[data-open],[data-play],[data-repo],[data-cat],[data-sort],[data-layout],[data-rs],[data-fav],[data-random],[data-set],[data-clear],[data-q],[data-qclear]');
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
    if (d.open !== undefined) { if (view === 'search') rememberQuery(); buzz(5); go('#/g/' + encodeURIComponent(d.open), inSheet); return; }
    if (d.repo !== undefined) { buzz(5); go('#/r/' + d.repo.split('/').map(encodeURIComponent).join('/'), inSheet); return; }
    if (d.cat !== undefined) { buzz(5); S.lib.cat = d.cat; save(); setQuery('library', {}); renderLibrary({}); return; }
    if (d.sort !== undefined) { buzz(5); S.lib.sort = d.sort; save(); setQuery('library', {}); renderLibrary({}); return; }
    if (d.layout !== undefined) { buzz(5); S.lib.layout = d.layout; save(); renderLibrary({}); return; }
    if (d.rs !== undefined) { buzz(5); setQuery('repos', d.rs ? { s: d.rs } : {}); renderRepos(parse().q); return; }
    if (d.fav !== undefined) {
      const id = d.fav; S.fav = S.fav.includes(id) ? S.fav.filter(x => x !== id) : [id, ...S.fav]; save(); buzz(12);
      toast(S.fav.includes(id) ? '★ Added to favorites' : 'Removed from favorites');
      if (inSheet && BY[id]) { const y = $('#sheet-body').scrollTop; $('#sheet-body').innerHTML = entrySheet(BY[id]); $('#sheet-body').scrollTop = y; }
      renderCurrentView(true); return;
    }
    if (d.random !== undefined) { const p = playable().filter(e => e.id !== S.recent[0]); const e = p[Math.floor(Math.random() * p.length)]; buzz(14); go('#/g/' + encodeURIComponent(e.id)); return; }
    if (d.set !== undefined) { S.set[d.set] = !S.set[d.set]; save(); buzz(8); $('#sheet-body').innerHTML = settingsSheet(); return; }
    if (d.clear !== undefined) { S.recent = []; S.plays = {}; S.recentAt = {}; S.qs = []; save(); toast('History cleared'); renderCurrentView(true); return; }
    if (d.qclear !== undefined) { S.qs = []; save(); doSearch(''); return; }
    if (d.q !== undefined) { $('#search-input').value = d.q; doSearch(d.q); return; }
  });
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

  // images fade in when ready; a broken cover falls back to the generated one
  document.addEventListener('load', e => { if (e.target.tagName === 'IMG') e.target.classList.add('ld'); }, true);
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
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#btn-install').hidden = false; });
  $('#btn-install').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; $('#btn-install').hidden = true; });
  addEventListener('appinstalled', () => { $('#btn-install').hidden = true; toast('Arcade installed'); });

  // service worker: scoped to this folder, so it never touches the games' own caches
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('Arcade updated'); });
    addEventListener('load', () => navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}));
  }

  loadCatalog().then(route).catch(() => {
    $('#view-home').innerHTML = '<div class="empty" style="margin-top:40px"><b>The catalog did not load</b>Check your connection, then close and reopen the arcade.</div>';
  });
})();
