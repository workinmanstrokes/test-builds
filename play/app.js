/* Diddlerrr Arcade · Every Repo
   One launcher for every game, app and repo. Games open inside the arcade in a full-screen player;
   Android-only builds link to their APK; PC projects say how to run them. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const md = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');

  /* ---------- saved state ---------- */
  const KEY = 'diddlerrr-play.v1';
  const fresh = () => ({ fav: [], recent: [], plays: {}, set: { fs: true, buzz: true }, chip: 'all', sort: 'az' });
  let S;
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = fresh(); }
  S.set = Object.assign({ fs: true, buzz: true }, S.set);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const buzz = (ms = 8) => { if (S.set.buzz && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };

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
  const ICON = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    apk: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/></svg>',
    open: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
    land: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="2.5"/></svg>',
    dice: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/></svg>',
    gh: '<svg viewBox="0 0 24 24"><path d="M9 19c-4 1.3-4-2-6-2.5m12 4.5v-3.5a3 3 0 0 0-.9-2.4c3-.3 6.1-1.5 6.1-6.6a5.1 5.1 0 0 0-1.4-3.6 4.8 4.8 0 0 0-.1-3.5s-1.1-.4-3.7 1.4a12.6 12.6 0 0 0-6.6 0C6 1 4.9 1.4 4.9 1.4a4.8 4.8 0 0 0-.1 3.5 5.1 5.1 0 0 0-1.4 3.6c0 5 3 6.3 6.1 6.6a3 3 0 0 0-.9 2.4V21"/></svg>'
  };

  async function loadCatalog() {
    const cat = await fetch('catalog.json', { cache: 'no-cache' }).then(r => r.json());
    GEN = cat.generated;
    E = cat.entries; REPOS = cat.repos;
    E.forEach(e => BY[e.id] = e);
    // Games added to the classic arcade after this catalog was built still show up here.
    try {
      const arc = await fetch('../arcade/games.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null);
      const paths = new Set(E.map(e => e.play));
      (arc?.games || []).forEach(g => {
        if (BY[g.id] || paths.has(g.play)) return;
        const e = { id: g.id, title: g.title, kind: g.kind || 'game', genre: g.genre, desc: g.desc || '', play: g.play, apk: g.apk,
          icon: g.icon && !/brand-512/.test(g.icon) ? g.icon : null, cover: null, art: g.art, updated: g.updated, added: g.added,
          orient: 'portrait', repos: g.repo ? [g.repo.replace('https://github.com/', '')] : [], private: false };
        E.push(e); BY[e.id] = e;
      });
      E.sort((a, b) => a.title.localeCompare(b.title));
    } catch {}
  }

  const status = e => e.play ? 'plays' : e.apk ? 'apk' : 'code';
  const isNew = e => e.updated && (Date.now() - Date.parse(e.updated)) / 864e5 <= 10;
  const playable = () => E.filter(e => e.play);
  const hue = id => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
  const initials = t => t.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  const coverSrc = e => e.cover || (e.art ? e.art : null);

  function coverHTML(e, lazy = true) {
    const src = coverSrc(e);
    if (src) return `<img src="${esc(src)}" alt="" ${lazy ? 'loading="lazy"' : ''} decoding="async">`;
    const h = hue(e.id), h2 = (h + 55) % 360;
    const g = e.icon ? `<img src="${esc(e.icon)}" alt="" loading="lazy">` : esc(initials(e.title));
    return `<div class="gen" style="background:linear-gradient(150deg,hsl(${h} 70% 30%),hsl(${h2} 75% 14%))"><span class="glyph">${g}</span><em>${esc(e.title)}</em></div>`;
  }
  function badges(e) {
    const l = [];
    if (S.fav.includes(e.id)) l.push(`<span class="pill fav">${ICON.star}</span>`);
    else if (isNew(e)) l.push('<span class="pill new">NEW</span>');
    else l.push('<span></span>');
    if (!e.play && e.apk) l.push('<span class="pill" style="color:var(--cyan)">APK</span>');
    else if (e.orient === 'landscape') l.push(`<span class="pill land">${ICON.land}</span>`);
    return `<div class="badges">${l.join('')}</div>`;
  }
  const sub = e => [e.genre, e.kind === 'app' ? 'App' : null].filter(Boolean).join(' · ') || (e.kind === 'app' ? 'App' : 'Game');
  const tile = e => `<button class="tile" data-open="${esc(e.id)}"><div class="cover">${badges(e)}${coverHTML(e)}</div><div class="t-meta"><b>${esc(e.title)}</b><small>${esc(sub(e))}</small></div></button>`;
  const iconBox = e => `<span class="ri" style="background:hsl(${hue(e.id)} 55% 22%)">${e.icon ? `<img src="${esc(e.icon)}" alt="" loading="lazy">` : coverSrc(e) ? `<img src="${esc(coverSrc(e))}" alt="" loading="lazy">` : esc(initials(e.title))}</span>`;
  const row = e => `<button class="row" data-open="${esc(e.id)}">${iconBox(e)}<span class="rt"><b>${esc(e.title)}</b><small><span class="st st-${status(e)}">${STATUS[status(e)][0]}</span> · ${esc(sub(e))}</small></span><span class="rx">${e.private ? `<span class="lock">${ICON.lock}</span>` : ''}${e.play ? ICON.play : e.apk ? ICON.apk : ''}</span></button>`;

  /* ---------- views ---------- */
  const CHIPS = [['all', 'All'], ['game', 'Games'], ['app', 'Apps'], ['apk', 'Android'], ['land', 'Landscape']];
  const chipFilter = (k, e) => k === 'all' ? !!e.play : k === 'game' ? e.play && e.kind !== 'app' : k === 'app' ? e.play && e.kind === 'app' : k === 'apk' ? !!e.apk : k === 'land' ? e.play && e.orient === 'landscape' : true;

  function renderHome() {
    const recent = S.recent.map(id => BY[id]).filter(Boolean);
    const favs = S.fav.map(id => BY[id]).filter(Boolean);
    const news = E.filter(e => e.play && isNew(e)).sort((a, b) => b.updated.localeCompare(a.updated));
    const pick = recent[0] || news.find(e => coverSrc(e)) || playable()[0];
    const counts = { plays: playable().length, apk: E.filter(e => e.apk).length, pc: REPOS.filter(r => r.status === 'pc').length, repos: REPOS.length };
    const list = E.filter(e => chipFilter(S.chip, e));
    const heroBg = coverSrc(pick) ? `style="background-image:url('${esc(coverSrc(pick))}')"` : `style="background:linear-gradient(140deg,hsl(${hue(pick.id)} 70% 32%),#08070f)"`;
    $('#view-home').innerHTML = `
      <div class="hero"><div class="bg" ${heroBg}></div>${coverSrc(pick) ? `<button class="hero-art" data-open="${esc(pick.id)}" aria-label="${esc(pick.title)} details"><img src="${esc(coverSrc(pick))}" alt=""></button>` : ''}<div class="hero-in">
        <span class="eyebrow">${recent[0] ? 'Jump back in' : isNew(pick) ? 'Just updated' : 'Spotlight'}</span>
        <h1>${esc(pick.title)}</h1><p>${esc(pick.desc)}</p>
        <div class="hero-actions">
          <button class="btn btn-play" data-play="${esc(pick.id)}">${ICON.play}Play</button>
          <button class="btn btn-ghost" data-open="${esc(pick.id)}">Details</button>
          <button class="btn btn-ghost" data-random aria-label="Surprise me">${ICON.dice}</button>
        </div></div></div>
      <div class="stats">
        <a class="stat" href="#/library"><b>${counts.plays}</b><small>play here</small></a>
        <button class="stat" data-chip-go="apk"><b>${counts.apk}</b><small>Android</small></button>
        <a class="stat" href="#/repos?s=pc"><b>${counts.pc}</b><small>PC projects</small></a>
        <a class="stat" href="#/repos"><b>${counts.repos}</b><small>repos</small></a>
      </div>
      ${recent.length > 1 ? `<div class="sec"><div class="sec-h"><h2>Recently played</h2><a href="#/library?sort=recent">See all</a></div><div class="shelf">${recent.slice(0, 12).map(tile).join('')}</div></div>` : ''}
      ${favs.length ? `<div class="sec"><div class="sec-h"><h2>Favorites</h2><small>${favs.length}</small></div><div class="shelf">${favs.map(tile).join('')}</div></div>` : ''}
      ${news.length ? `<div class="sec"><div class="sec-h"><h2>New and updated</h2><small>last 10 days</small></div><div class="shelf">${news.slice(0, 14).map(tile).join('')}</div></div>` : ''}
      <div class="sec" id="browse"><div class="sec-h"><h2>Browse</h2><small>${list.length} ${S.chip === 'apk' ? 'with an APK' : 'to play'}</small></div>
        <div class="chips" role="tablist">${CHIPS.map(([k, l]) => `<button class="chip ${S.chip === k ? 'on' : ''}" data-chip="${k}" role="tab" aria-selected="${S.chip === k}">${l} <span class="n">${E.filter(e => chipFilter(k, e)).length}</span></button>`).join('')}</div>
        ${S.chip === 'apk' ? `<p class="sec-note">Open an APK link on your phone and allow installs from your browser when Android asks.</p>` : ''}
        <div class="grid">${list.map(tile).join('')}</div>
      </div>
      <a class="row" href="#/repos" style="margin-top:22px"><span class="ri" style="background:linear-gradient(135deg,var(--pink),var(--violet))">${ICON.gh}</span><span class="rt"><b>Every repo, sorted</b><small>${counts.repos} repos across ${new Set(REPOS.map(r => r.repo.split('/')[0])).size} accounts, and how each one runs</small></span><span class="rx">›</span></a>
      <p class="foot">Catalog built ${esc(GEN)} · <a href="../arcade/">Classic arcade</a></p>`;
  }

  function renderLibrary(q = {}) {
    if (q.sort) S.sort = q.sort;
    const genres = [...new Set(E.map(e => e.genre).filter(Boolean))].sort();
    const g = q.genre || '';
    let list = E.filter(e => !g || e.genre === g);
    if (S.sort === 'recent') { const r = S.recent; list = list.filter(e => r.includes(e.id)).sort((a, b) => r.indexOf(a.id) - r.indexOf(b.id)); }
    else if (S.sort === 'played') list = [...list].sort((a, b) => (S.plays[b.id] || 0) - (S.plays[a.id] || 0) || a.title.localeCompare(b.title));
    else if (S.sort === 'new') list = [...list].sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
    $('#view-library').innerHTML = `
      <div class="sec" style="margin-top:14px"><div class="sec-h"><h2>Library</h2><small>${E.length} games and apps</small></div>
        <div class="chips">${[['az', 'A–Z'], ['new', 'Newest'], ['recent', 'Recently played'], ['played', 'Most played']].map(([k, l]) => `<button class="chip ${S.sort === k ? 'on' : ''}" data-sort="${k}">${l}</button>`).join('')}</div>
        <div class="chips"><button class="chip ${!g ? 'on' : ''}" data-genre="">Every genre</button>${genres.map(x => `<button class="chip ${g === x ? 'on' : ''}" data-genre="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <div class="list">${list.map(row).join('') || `<div class="empty"><b>Nothing here yet</b>${S.sort === 'recent' ? 'Games you play show up here.' : 'Try another genre.'}</div>`}</div>
      </div>
      <div class="sec"><div class="sec-h"><h2>Settings</h2></div><div class="list">
        <button class="row" data-set="fs"><span class="ri">⛶</span><span class="rt"><b>Full screen when playing</b><small>Hides the browser bars. Landscape games turn sideways.</small></span><span class="rx">${S.set.fs ? 'On' : 'Off'}</span></button>
        <button class="row" data-set="buzz"><span class="ri">〰</span><span class="rt"><b>Vibration</b><small>A small buzz when you tap Play.</small></span><span class="rx">${S.set.buzz ? 'On' : 'Off'}</span></button>
        <button class="row" data-clear><span class="ri">↺</span><span class="rt"><b>Clear history</b><small>Forgets recently played and play counts. Favorites stay.</small></span><span class="rx"></span></button>
      </div></div>`;
  }

  function renderRepos(q = {}) {
    const only = q.s || '';
    const order = ['plays', 'apk', 'build', 'pc', 'code', 'empty'];
    const counts = Object.fromEntries(order.map(k => [k, REPOS.filter(r => r.status === k).length]));
    const accts = [...new Set(REPOS.map(r => r.repo.split('/')[0]))];
    const list = REPOS.filter(r => !only || r.status === only);
    const rrow = r => {
      const name = r.repo.split('/')[1];
      const first = r.entries.map(i => BY[i]).find(Boolean);
      const what = r.note || (first ? first.desc : '');
      return `<button class="row" data-repo="${esc(r.repo)}"><span class="ri" style="background:hsl(${hue(r.repo)} 45% 20%)">${first && (first.icon || coverSrc(first)) ? `<img src="${esc(first.icon || coverSrc(first))}" alt="" loading="lazy">` : esc(initials(name))}</span><span class="rt"><b>${esc(name)}</b><small><span class="st st-${r.status}">${STATUS[r.status][0]}</span> · ${esc(what.replace(/`/g, ''))}</small></span><span class="rx">${r.private ? `<span class="lock" title="Private repo">${ICON.lock}</span>` : ''}›</span></button>`;
    };
    $('#view-repos').innerHTML = `
      <div class="sec" style="margin-top:14px"><div class="sec-h"><h2>Every repo</h2><small>${REPOS.length} in ${accts.length} accounts</small></div>
        <p class="sec-note">How each repo runs today. Tap one to play it, get its APK or see how to start it.</p>
        <div class="chips"><button class="chip ${!only ? 'on' : ''}" data-rs="">All <span class="n">${REPOS.length}</span></button>${order.filter(k => counts[k]).map(k => `<button class="chip ${only === k ? 'on' : ''}" data-rs="${k}"><span class="st st-${k}"></span>${STATUS[k][0]} <span class="n">${counts[k]}</span></button>`).join('')}</div>
        <div class="legend"><span>${ICON.lock.replace('<svg', '<svg style="width:13px;height:13px;vertical-align:-2px"')} Private repo on GitHub</span><span class="st st-plays">opens inside the arcade</span><span class="st st-pc">needs your PC</span></div>
        ${accts.map(a => { const rs = list.filter(r => r.repo.startsWith(a + '/')); return rs.length ? `<div class="acct">${esc(a)} <span>${rs.length}</span></div><div class="list">${rs.map(rrow).join('')}</div>` : ''; }).join('')}
      </div>`;
  }

  /* ---------- sheets ---------- */
  const ago = t => { const d = (Date.now() - t) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : `${Math.floor(d)} days ago`; };
  function entrySheet(e) {
    const st = status(e), fav = S.fav.includes(e.id), n = S.plays[e.id] || 0;
    const last = S.recentAt?.[e.id];
    const repos = e.repos.map(full => REPOS.find(r => r.repo === full) || { repo: full, private: false, status: st });
    const ext = e.play && /^https?:/.test(e.play);
    return `
      <div class="d-top"><div class="d-cover"><div class="cover">${coverHTML(e, false)}</div></div>
      <div class="d-head"><h2 id="sheet-title">${esc(e.title)}</h2>
        <div class="d-tags"><span class="tag st st-${st}">${STATUS[st][0]}</span>${e.genre ? `<span class="tag">${esc(e.genre)}</span>` : ''}${e.orient === 'landscape' ? '<span class="tag">Landscape</span>' : ''}${e.private ? `<span class="tag lock">${ICON.lock.replace('<svg', '<svg style="width:13px;height:13px"')} Private repo</span>` : ''}</div>
        ${n ? `<div class="d-stat">Played ${n} time${n > 1 ? 's' : ''}${last ? ', last ' + ago(last) : ''}</div>` : e.updated ? `<div class="d-stat">Updated ${esc(e.updated)}</div>` : ''}
      </div></div>
      <p class="d-desc">${md(e.desc)}</p>
      <div class="d-actions">
        ${e.play ? `<button class="btn btn-play" data-play="${esc(e.id)}">${ICON.play}Play here</button>` : ''}
        ${e.apk ? `<a class="btn btn-apk" href="${esc(e.apk)}" rel="noopener">${ICON.apk}Download the Android APK</a>` : ''}
        <div class="two">
          ${e.play ? `<a class="btn btn-ghost btn-sm" href="${esc(e.play)}" target="_blank" rel="noopener">${ICON.open}Own tab</a>` : '<span></span>'}
          <button class="btn btn-ghost btn-sm" data-fav="${esc(e.id)}">${ICON.star.replace('<svg', `<svg style="${fav ? 'fill:var(--amber);stroke:var(--amber)' : ''}"`)}${fav ? 'Favorited' : 'Favorite'}</button>
        </div>
      </div>
      ${ext ? '<p class="d-note">This one lives on the Scofather site and opens from there.</p>' : ''}
      ${repos.length ? `<div class="d-repos"><h3>Source</h3><div class="list">${repos.map(r => `<button class="row" data-repo="${esc(r.repo)}"><span class="ri">${ICON.gh}</span><span class="rt"><b>${esc(r.repo)}</b><small>${r.private ? 'Private, opens on GitHub when you are signed in' : 'Public on GitHub'}</small></span><span class="rx">${r.private ? `<span class="lock">${ICON.lock}</span>` : ''}›</span></button>`).join('')}</div></div>` : ''}`;
  }
  function repoSheet(r) {
    const name = r.repo.split('/')[1];
    const ents = r.entries.map(i => BY[i]).filter(Boolean);
    const first = ents[0];
    const what = r.note || (first ? first.desc : '');
    const how = r.status === 'pc' || r.status === 'build';
    return `
      <div class="d-head"><h2 id="sheet-title">${esc(name)}</h2>
        <div class="d-tags"><span class="tag st st-${r.status}">${STATUS[r.status][0]}</span><span class="tag">${esc(r.repo.split('/')[0])}</span>${r.private ? `<span class="tag lock">${ICON.lock.replace('<svg', '<svg style="width:13px;height:13px"')} Private</span>` : '<span class="tag">Public</span>'}</div></div>
      ${how ? `<div class="how"><b>${r.status === 'pc' ? 'How to run it' : 'What it needs'}</b><br>${md(what)}</div>` : `<p class="d-desc">${md(what)}</p>`}
      ${ents.length ? `<div class="d-repos"><h3>${r.status === 'code' ? 'Related' : 'In the arcade'}</h3><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr))">${ents.map(tile).join('')}</div></div>` : ''}
      <div class="d-actions"><a class="btn btn-ghost" href="https://github.com/${esc(r.repo)}" target="_blank" rel="noopener">${ICON.gh}Open on GitHub</a></div>
      ${r.private ? '<p class="d-note">Private repo: GitHub shows it only when you are signed in.</p>' : ''}`;
  }
  function openSheet(html) {
    $('#sheet-body').innerHTML = html;
    $('#sheet').hidden = false; $('#scrim').hidden = false; $('#sheet').scrollTop = 0;
    document.body.classList.add('lock');
  }
  function closeSheet() { $('#sheet').hidden = true; $('#scrim').hidden = true; if ($('#player').hidden && $('#search').hidden) document.body.classList.remove('lock'); }

  /* ---------- search ---------- */
  function doSearch(q) {
    q = q.trim().toLowerCase();
    const box = $('#search-results');
    if (!q) { box.innerHTML = `<div class="sec-h" style="margin-top:6px"><h2>Try</h2></div><div class="chips" style="flex-wrap:wrap;overflow:visible">${['fishing', 'hockey', 'brainrot', 'ollama', 'rpg', 'casino', 'racing', 'scanner'].map(w => `<button class="chip" data-q="${w}">${w}</button>`).join('')}</div>`; return; }
    const hit = e => [e.title, e.genre, e.desc, ...(e.repos || [])].join(' ').toLowerCase().includes(q);
    const es = E.filter(hit);
    const rs = REPOS.filter(r => (r.repo + ' ' + r.note).toLowerCase().includes(q) && !es.some(e => e.repos.includes(r.repo)));
    box.innerHTML = (es.length ? `<div class="list">${es.map(row).join('')}</div>` : '') +
      (rs.length ? `<div class="acct">Repos</div><div class="list">${rs.map(r => `<button class="row" data-repo="${esc(r.repo)}"><span class="ri">${ICON.gh}</span><span class="rt"><b>${esc(r.repo.split('/')[1])}</b><small><span class="st st-${r.status}">${STATUS[r.status][0]}</span> · ${esc(r.repo.split('/')[0])}</small></span><span class="rx">›</span></button>`).join('')}</div>` : '') ||
      `<div class="empty"><b>No match for “${esc(q)}”</b>Try a genre or part of a repo name.</div>`;
  }

  /* ---------- player ---------- */
  let current = null, dockTimer = 0, loadTimer = 0, histLen = 0;
  const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  async function enterFull(e) {
    if (!S.set.fs) return;
    try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {}
    if (e.orient === 'landscape') try { await screen.orientation.lock('landscape'); } catch {}
  }
  function needsTurn() { return current && current.orient === 'landscape' && innerHeight > innerWidth; }
  function checkTurn() { $('#rotate').hidden = !needsTurn() || $('#rotate').dataset.dismissed === '1'; }
  function startGame(e) {
    current = e;
    S.plays[e.id] = (S.plays[e.id] || 0) + 1;
    S.recent = [e.id, ...S.recent.filter(x => x !== e.id)].slice(0, 30);
    S.recentAt = Object.assign(S.recentAt || {}, { [e.id]: Date.now() });
    save();
    const f = $('#frame');
    $('#loading-title').textContent = e.title;
    $('#loading').classList.remove('done');
    $('#rotate').dataset.dismissed = '';
    $('#player').hidden = false; document.body.classList.add('lock');
    $('#p-fav').classList.toggle('on', S.fav.includes(e.id));
    histLen = history.length;
    f.src = new URL(e.play, location.href).href;
    clearTimeout(loadTimer); loadTimer = setTimeout(() => $('#loading').classList.add('done'), 9000);
    checkTurn();
    showDock(2600);
  }
  function stopGame() {
    $('#frame').src = 'about:blank';
    $('#player').hidden = true; $('#dock').hidden = true;
    current = null;
    try { screen.orientation.unlock(); } catch {}
    if (document.fullscreenElement && !standalone()) document.exitFullscreen().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if ($('#sheet').hidden) document.body.classList.remove('lock');
    renderCurrentView();
  }
  function showDock(ms = 4200) { $('#dock').hidden = false; clearTimeout(dockTimer); dockTimer = setTimeout(() => $('#dock').hidden = true, ms); }

  /* ---------- routing ---------- */
  let view = 'home';
  function parse() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const q = Object.fromEntries(new URLSearchParams(qs || ''));
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
    return { parts, q };
  }
  function setView(v, q) {
    view = v;
    $$('.view').forEach(s => s.hidden = s.dataset.view !== v);
    $$('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === v));
    (v === 'library' ? renderLibrary : v === 'repos' ? renderRepos : renderHome)(q || {});
  }
  function renderCurrentView() { (view === 'library' ? renderLibrary : view === 'repos' ? renderRepos : renderHome)(parse().q); }
  let lastBase = '';
  function route() {
    const { parts, q } = parse();
    const [a, ...rest] = parts;
    const overlay = a === 'g' || a === 'r' || a === 'play';
    if (!overlay) {
      const v = a === 'library' || a === 'repos' ? a : 'home';
      const key = v + JSON.stringify(q);
      if (key !== lastBase) { setView(v, q); lastBase = key; if (!q.keep) scrollTo(0, 0); }
      closeSheet();
      if (current) stopGame();
      return;
    }
    if (!lastBase) { setView('home', {}); lastBase = 'home{}'; }
    if (a === 'play') { const e = BY[rest[0]]; closeSheet(); if (e && e.play) { if (current?.id !== e.id) startGame(e); } else history.replaceState(null, '', '#/'); return; }
    if (current) stopGame();
    if (a === 'g') { const e = BY[rest[0]]; if (e) openSheet(entrySheet(e)); else history.replaceState(null, '', '#/'); }
    if (a === 'r') { const r = REPOS.find(x => x.repo === rest.join('/')); if (r) openSheet(repoSheet(r)); else history.replaceState(null, '', '#/repos'); }
  }
  const go = (hash, replace) => { if (replace) history.replaceState({ ov: 1 }, '', hash); else history.pushState({ ov: 1 }, '', hash); route(); };
  const back = () => { if (history.state && history.state.ov) history.back(); else go(view === 'home' ? '#/' : '#/' + view, true); };

  /* ---------- events ---------- */
  document.addEventListener('click', ev => {
    const t = ev.target.closest('[data-open],[data-play],[data-repo],[data-chip],[data-chip-go],[data-sort],[data-genre],[data-rs],[data-fav],[data-random],[data-set],[data-clear],[data-q]');
    if (!t) return;
    const d = t.dataset;
    if (d.play !== undefined) {
      const e = BY[d.play]; if (!e) return;
      buzz(12); enterFull(e);
      // a Play tap inside a sheet replaces the sheet entry so Back returns to the list
      go('#/play/' + encodeURIComponent(e.id), !$('#sheet').hidden);
      return;
    }
    if (d.open !== undefined) { buzz(5); go('#/g/' + encodeURIComponent(d.open), !$('#sheet').hidden); return; }
    if (d.repo !== undefined) { buzz(5); go('#/r/' + d.repo.split('/').map(encodeURIComponent).join('/'), !$('#sheet').hidden); return; }
    if (d.chip !== undefined) { S.chip = d.chip; save(); renderHome(); $('#browse').scrollIntoView({ block: 'start' }); scrollBy(0, -66); return; }
    if (d.chipGo !== undefined) { S.chip = d.chipGo; save(); renderHome(); $('#browse').scrollIntoView({ block: 'start' }); scrollBy(0, -66); return; }
    if (d.sort !== undefined) { S.sort = d.sort; save(); renderLibrary(parse().q); return; }
    if (d.genre !== undefined) { history.replaceState(history.state, '', d.genre ? '#/library?genre=' + encodeURIComponent(d.genre) : '#/library'); lastBase = 'library' + JSON.stringify(parse().q); renderLibrary(parse().q); return; }
    if (d.rs !== undefined) { history.replaceState(history.state, '', d.rs ? '#/repos?s=' + d.rs : '#/repos'); lastBase = 'repos' + JSON.stringify(parse().q); renderRepos(parse().q); return; }
    if (d.fav !== undefined) {
      const id = d.fav; S.fav = S.fav.includes(id) ? S.fav.filter(x => x !== id) : [id, ...S.fav]; save(); buzz(10);
      toast(S.fav.includes(id) ? 'Added to favorites' : 'Removed from favorites');
      if (!$('#sheet').hidden && BY[id]) $('#sheet-body').innerHTML = entrySheet(BY[id]);
      renderCurrentView(); return;
    }
    if (d.random !== undefined) { const p = playable().filter(e => e.id !== S.recent[0]); const e = p[Math.floor(Math.random() * p.length)]; buzz(12); go('#/g/' + encodeURIComponent(e.id)); return; }
    if (d.set !== undefined) { S.set[d.set] = !S.set[d.set]; save(); renderLibrary(parse().q); return; }
    if (d.clear !== undefined) { S.recent = []; S.plays = {}; S.recentAt = {}; save(); renderLibrary(parse().q); toast('History cleared'); return; }
    if (d.q !== undefined) { $('#search-input').value = d.q; doSearch(d.q); return; }
  });
  $('#scrim').addEventListener('click', back);
  window.addEventListener('popstate', route);
  window.addEventListener('keydown', ev => { if (ev.key === 'Escape') { if (!$('#search').hidden) closeSearch(); else if (!$('#sheet').hidden || current) back(); } });

  // swipe the sheet down to close
  (() => { let y0 = null; const sh = $('#sheet');
    sh.addEventListener('touchstart', e => { y0 = sh.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
    sh.addEventListener('touchmove', e => { if (y0 === null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
    sh.addEventListener('touchend', e => { if (y0 === null) return; const dy = e.changedTouches[0].clientY - y0; sh.style.transform = ''; y0 = null; if (dy > 110) back(); });
  })();

  // search
  function openSearch() { $('#search').hidden = false; document.body.classList.add('lock'); doSearch($('#search-input').value); setTimeout(() => $('#search-input').focus(), 60); }
  function closeSearch() { $('#search').hidden = true; if ($('#sheet').hidden && !current) document.body.classList.remove('lock'); }
  $('#btn-search').addEventListener('click', openSearch);
  $('#search-close').addEventListener('click', closeSearch);
  $('#search-input').addEventListener('input', e => doSearch(e.target.value));
  $('#search-results').addEventListener('click', e => { if (e.target.closest('[data-open],[data-repo]')) closeSearch(); });

  // player controls
  $('#frame').addEventListener('load', () => { if (current) { clearTimeout(loadTimer); setTimeout(() => $('#loading').classList.add('done'), 250); } });
  $('#handle').addEventListener('click', () => showDock());
  // A game that navigates inside the player adds its own history entries; skip past them in one go.
  $('#p-back').addEventListener('click', () => {
    const extra = Math.max(0, history.length - histLen);
    if (history.state && history.state.ov) history.go(-(extra + 1));
    else go(view === 'home' ? '#/' : '#/' + view, true);
  });
  $('#p-reload').addEventListener('click', () => { if (!current) return; $('#loading').classList.remove('done'); $('#frame').src = new URL(current.play, location.href).href; showDock(1600); });
  $('#p-fav').addEventListener('click', () => { if (!current) return; const id = current.id; S.fav = S.fav.includes(id) ? S.fav.filter(x => x !== id) : [id, ...S.fav]; save(); $('#p-fav').classList.toggle('on', S.fav.includes(id)); toast(S.fav.includes(id) ? 'Added to favorites' : 'Removed from favorites'); showDock(); });
  $('#p-open').addEventListener('click', () => { if (current) window.open(new URL(current.play, location.href).href, '_blank', 'noopener'); });
  $('#rotate-dismiss').addEventListener('click', () => { $('#rotate').dataset.dismissed = '1'; checkTurn(); });
  addEventListener('resize', checkTurn);

  // toast
  let tt = 0;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 1800); }

  // install
  let deferred = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#btn-install').hidden = false; });
  $('#btn-install').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; $('#btn-install').hidden = true; });
  addEventListener('appinstalled', () => { $('#btn-install').hidden = true; toast('Arcade installed'); });

  // service worker: scoped to this folder, so it never touches the games' own caches
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}));

  loadCatalog().then(route).catch(() => {
    $('#view-home').innerHTML = '<div class="empty" style="margin-top:40px"><b>The catalog did not load</b>Check your connection and pull down to try again.</div>';
  });
})();
