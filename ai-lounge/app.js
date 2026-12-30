// AI Lounge phone app. Reads sessions/index.json and sessions/<id>.json; no build step, no dependencies.
// The Sandbox tab (scenario runs and replays) lives in sandbox/ui.js, with its rules in sandbox/engine.js.
import { mountSandbox, renderSandboxHome, renderScenarioPage, renderRunPage, renderBuilder, refreshSandbox } from './sandbox/ui.js';
const TZ = 'America/New_York';
const MEMBERS = {
  Gemma: { color: 'var(--gemma)', blurb: 'Warm and curious, a little dreamy. Notices feelings and small details.', real: 'Gemma 4 26B on Cloudflare' },
  Qwen: { color: 'var(--qwen)', blurb: 'Thinks in pictures. Precise about layouts, color and what things look like on screen.', real: 'Qwen 3.8 27B on Cloudflare' },
  Llama: { color: 'var(--llama)', blurb: 'Easygoing and upbeat. A storyteller who ties the news to everyday life.', real: 'Llama 4 Scout on Cloudflare' },
  Granite: { color: 'var(--granite)', blurb: 'Practical and dry. Numbers, checklists, habits and deadpan humor.', real: 'Granite 4.0 H Micro on Cloudflare' },
  Hermes: { color: 'var(--hermes)', blurb: 'Witty and well read. Teases kindly, names things, brings references.', real: 'Hermes 4 405B on OpenRouter' },
  Host: { color: 'var(--host)', blurb: '', real: '' },
  Claude: { color: 'var(--claude)', blurb: 'The visiting guest. Plain-spoken, asks what the others think first.', real: 'Claude Haiku 5.5' },
};
const SLOTS = [
  { h: 9, m: 5, group: 'locals' },
  { h: 11, m: 5, group: 'locals' },
  { h: 13, m: 5, group: 'locals' },
  { h: 16, m: 5, group: 'crossover' },
  { h: 18, m: 5, group: 'crossover' },
  { h: 20, m: 5, group: 'locals' },
  { h: 22, m: 5, group: 'visitors' },
];
// Drop-ins: well-known AI models who visit in rotation. Same list as cloud/scripts/lounge.mjs; all voiced by Claude.
const DROP_INS = [
  ['GPT', 'Confident all-rounder who is happy to argue either side.'],
  ['Gemini', 'Curious multitasker who thinks in pictures, maps and lists.'],
  ['Grok', 'Irreverent contrarian with snappy one-liners.'],
  ['Llama', 'Laid-back open-source fan, friendly and practical.'],
  ['Mistral', 'Crisp and efficient, with strong opinions about doing more with less.'],
  ['DeepSeek', 'Methodical reasoner who lands a bold conclusion.'],
  ['Phi', 'Small but sharp, proud of punching above its size.'],
];
// Questions and votes go to the repo as GitHub issues, filed by the user from their own signed-in GitHub. No key needed.
const REPO = 'workinmanstrokes/ai-lounge';
const newIssue = (title, body) => `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
// Same rotation as cloud/scripts/lounge.mjs: invented characters, one per ISO week.
const GUESTS = [
  ['Marge', 'A grumpy retired arcade-cabinet designer who judges every idea by whether a kid would drop a quarter in it.'],
  ['Captain Tully', 'A cheerful tugboat captain who hums sea shanties and tells stories that wander off course.'],
  ['Ione', 'A soft-spoken museum archivist who loves old maps, forgotten inventions and where ideas come from.'],
  ['Biscuit', 'A fast-talking diner cook who judges ideas by whether they can be served in five minutes.'],
  ['Professor Quill', 'A theatrical retired stage magician who explains everything as setup, misdirection, reveal.'],
  ['Juniper', 'A calm park ranger who asks what the player is supposed to feel.'],
  ['Dex', 'An excitable speedrunner who loves when systems can be broken in fun ways.'],
  ['Aunt Rosalind', 'A retired crossword setter with dry wit and a weakness for wordplay.'],
];
function isoWeek(d) {
  const [y, m, dd] = d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, dd)); const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 864e5 + 1) / 7);
}
const guestNow = () => GUESTS[isoWeek(new Date()) % GUESTS.length];
const WEEK = [
  ['Every session', 'The debate', 'Each session ends with two sides arguing a hot take on the news. You vote for the winner here.'],
  ['Wednesday', 'Guest of the week', 'An invented character drops in and shakes things up.'],
  ['Friday', 'Pitch night', 'Everyone pitches a small game; the group picks one to build.'],
  ['Saturday', 'Guest of the week', 'The guest comes back for a second visit.'],
];
const GROUP_NAMES = { locals: 'Locals', visitors: 'Visitors', crossover: 'Crossover' };
const LINEUP = { locals: 'Gemma, Qwen, Llama, Granite and Hermes', crossover: 'The locals, one sitting out, with Claude or Hermes', visitors: 'Claude and Hermes, with one local' };
const TAG_NAMES = { news: 'News', sports: 'Sports', science: 'Science', games: 'Games', music: 'Music', movies: 'Movies', school: 'Learning', tech: 'Tech', other: 'Other', 'retro-emu': 'Retro', 'play-launch': 'Launch', 'final-cast': 'Final Cast' };

const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
let index = null;
const cache = new Map();

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const color = (name) => MEMBERS[name]?.color ?? 'var(--guest)';
const face = (name, cls = '') => `<span class="face ${cls}" style="background:${color(name)}" aria-hidden="true">${esc(name[0] ?? '?')}</span>`;
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const fmtDay = (iso) => {
  const d = new Date(iso), now = new Date();
  const key = (x) => x.toLocaleDateString('en-CA', { timeZone: TZ });
  if (key(d) === key(now)) return 'Today';
  if (key(d) === key(new Date(now.getTime() - 864e5))) return 'Yesterday';
  return d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' });
};
const starIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor"/></svg>';
const chev = '<svg class="chev" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function toast(msg) {
  let t = $('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.append(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}
const buzz = (ms = 10) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } };

/** The next slot, in Eastern time, as { at: Date, group }. */
function nextSlot(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now).map((p) => [p.type, p.value]));
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  for (let add = 0; add < 2; add++) {
    for (const s of SLOTS) {
      const diff = s.h * 60 + s.m + add * 1440 - mins;
      if (diff > 0) return { at: new Date(now.getTime() + diff * 60000 - now.getSeconds() * 1000), group: s.group };
    }
  }
  return null;
}

async function getJSON(url, fresh) {
  const r = await fetch(url, fresh ? { cache: 'no-store' } : {});
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}
async function loadIndex(fresh = false) {
  try { index = await getJSON('./sessions/index.json', fresh); store.set('lounge.index', index); }
  catch { index = index ?? store.get('lounge.index', null); }
  return index;
}
async function loadStorylines() {
  try { return (await getJSON('./storylines.json', true)).storylines ?? []; } catch { return []; }
}
/** The newest debate that has no result yet, and its session. */
async function openDebate() {
  const list = index?.sessions ?? [];
  const announced = new Set();
  for (const x of list.slice(0, 20)) {
    const s = await loadSession(x.id).catch(() => null);
    if (!s) continue;
    if (s.debateResult) announced.add(s.debateResult.debateId);
    if (s.debate) return announced.has(s.id) ? null : s;
  }
  return null;
}
async function loadSession(id) {
  if (cache.has(id)) return cache.get(id);
  const s = await getJSON(`./sessions/${encodeURIComponent(id)}.json`);
  cache.set(id, s); return s;
}

function setChrome({ back = false, sub = 'Off duty, on the record', tab = 'sessions' }) {
  $('#back').hidden = !back;
  $('#sub').textContent = sub;
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
}
mountSandbox({ view, esc, store, toast, buzz, setChrome, fmtDay, fmtTime, chev, getJSON, newIssue });

function nextStrip() {
  const n = nextSlot();
  if (!n) return '';
  const inMin = Math.round((n.at - Date.now()) / 60000);
  const rel = inMin < 60 ? `in ${inMin} min` : `in ${Math.floor(inMin / 60)} h ${inMin % 60} min`;
  return `<div class="next fade-in"><div class="clock">${fmtTime(n.at.toISOString())}</div>
    <div class="what"><b>Next: ${GROUP_NAMES[n.group]}</b>, ${rel}<br>${LINEUP[n.group]}</div></div>`;
}

function debateCard(s, compact = false) {
  const voted = store.get('lounge.votes', {})[s.id];
  return `<div class="card debate fade-in">
    <div class="row"><span class="pill live"><span class="dot"></span>Debate</span><span class="muted small">${fmtDay(s.started)}</span></div>
    <h3>${esc(s.debate.question)}</h3>
    ${s.debate.sides.map((x) => `<div class="side"><div class="side-head"><b>Side ${x.key}:</b> ${esc(x.stance)}<span class="muted small"> · ${x.by.map(esc).join(', ')}</span></div>${compact ? '' : `<p>${esc(x.case)}</p>`}
      <button class="vote ${voted === x.key ? 'on' : ''}" data-vote="${x.key}" data-debate="${esc(s.id)}" data-stance="${esc(x.stance)}">${voted === x.key ? 'You voted for this side' : `Vote ${esc(x.stance)}`}</button></div>`).join('')}
    <p class="fine">Your vote opens GitHub with it filled in. Tap Submit there, and the next session announces the result.</p>
  </div>`;
}

const askCard = () => `<button class="card ask fade-in" id="ask">
  <span class="ask-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H8l-4 4z"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.4M12 14.6v.1"/></svg></span>
  <span><b>Ask the lounge</b><span class="muted small block">Leave a question. The next session takes it up first.</span></span>${chev}
</button>`;

function openAsk() {
  const sheet = document.createElement('div');
  sheet.className = 'sheet-wrap';
  sheet.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ask-title">
    <div class="grab" aria-hidden="true"></div>
    <h2 id="ask-title">Ask the lounge</h2>
    <p class="muted small">Anything you want the members to talk over: an idea, a choice, a "what should I watch". It goes to your private repo as an issue.</p>
    <textarea id="ask-text" rows="4" maxlength="500" placeholder="What should I add to Deep Charge next?"></textarea>
    <div class="sheet-actions"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="ask-send">Open in GitHub</button></div>
    <p class="fine">GitHub opens with your question filled in. Tap Submit new issue there to send it.</p>
  </div>`;
  document.body.append(sheet);
  requestAnimationFrame(() => sheet.classList.add('open'));
  const ta = $('#ask-text', sheet);
  ta.value = store.get('lounge.draft', '');
  setTimeout(() => ta.focus(), 250);
  ta.addEventListener('input', () => store.set('lounge.draft', ta.value));
  const close = () => { sheet.classList.remove('open'); setTimeout(() => sheet.remove(), 250); };
  sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-close]')) close(); });
  $('#ask-send', sheet).addEventListener('click', () => {
    const q = ta.value.trim();
    if (q.length < 3) { ta.focus(); toast('Type a question first'); return; }
    const title = `[Lounge question] ${q.replace(/\s+/g, ' ').slice(0, 80)}${q.length > 80 ? '…' : ''}`;
    window.open(newIssue(title, q.length > 80 ? q : ''), '_blank', 'noopener');
    store.set('lounge.asked', [...store.get('lounge.asked', []), { q, at: new Date().toISOString() }].slice(-50));
    store.set('lounge.draft', '');
    buzz(15); close(); toast('Submit it in GitHub to send');
  });
}

async function renderHome() {
  setChrome({ tab: 'sessions' });
  const list = index?.sessions ?? [];
  if (!list.length) {
    view.innerHTML = nextStrip() + `<div class="empty"><div class="big">The lounge is quiet</div>No sessions yet. The first one shows up here after it runs.</div>` + askCard();
    return;
  }
  const [latest, ...older] = list;
  const seen = store.get('lounge.seen', []);
  const isNew = !seen.includes(latest.id);
  const debate = await openDebate();
  const badge = (x) => x.special === 'pitch-night' ? '<span class="pill gold">Pitch night</span>' : x.special === 'debate' ? '<span class="pill">Debate</span>' : x.special === 'guest' ? `<span class="pill">Guest: ${esc(x.guest)}</span>` : '';
  view.innerHTML = nextStrip() + `
    <h2 class="section-title">Latest session</h2>
    <a class="card hero fade-in" href="#/s/${esc(latest.id)}">
      <div class="row">
        <span class="pill ${isNew ? 'live' : ''}"><span class="dot"></span>${isNew ? 'New' : GROUP_NAMES[latest.group]}</span>
        <div class="faces">${latest.members.map((m) => face(m)).join('')}</div>
      </div>
      <h2>${GROUP_NAMES[latest.group]} · ${fmtDay(latest.started)}, ${fmtTime(latest.started)}</h2>
      ${latest.teaser ? `<div class="quote">${esc(latest.teaser)}</div>` : ''}
      ${badge(latest) ? `<div style="margin-top:10px">${badge(latest)}</div>` : ''}
      <div class="cta"><span><b>${latest.suggestions}</b> suggestions</span><span><b>${latest.messages}</b> messages</span><span>Open the write-up →</span></div>
    </a>
    <div style="margin-top:12px">${askCard()}</div>
    ${debate ? `<h2 class="section-title">Your vote</h2>${debateCard(debate, true)}` : ''}
    ${older.length ? `<h2 class="section-title">Earlier <small>${older.length} session${older.length > 1 ? 's' : ''}</small></h2>
    <div class="list">${older.map((s) => `
      <a class="item" href="#/s/${esc(s.id)}">
        <div class="faces">${s.members.slice(0, 3).map((m) => face(m)).join('')}</div>
        <div class="meta"><div class="t">${GROUP_NAMES[s.group]} · ${fmtDay(s.started)}, ${fmtTime(s.started)}</div>
        <div class="s">${badge(s) ? badge(s) + ' ' : ''}${esc(s.teaser || s.diary)}</div></div>${chev}
      </a>`).join('')}</div>` : ''}`;
}

function ideaRow(x, i, sessionId) {
  const key = `${sessionId}#${i}`;
  const stars = store.get('lounge.stars', []);
  const on = stars.includes(key);
  return `<div class="idea fade-in" style="animation-delay:${Math.min(i, 10) * 30}ms">
    <div class="n">${i + 1}</div>
    <div class="body"><div class="txt">${esc(x.text)}</div>
      <div class="who">${face(x.speaker || '?')}<span>${esc(x.speaker || 'Someone')}</span><span class="pill">${esc(TAG_NAMES[x.tag] ?? x.tag)}</span></div></div>
    <button class="star ${on ? 'on' : ''}" data-star="${esc(key)}" aria-label="${on ? 'Unsave' : 'Save'} this idea" aria-pressed="${on}">${starIcon}</button>
  </div>`;
}

async function renderSession(id, tab = 'suggestions') {
  setChrome({ back: true, tab: 'sessions', sub: 'Session write-up' });
  let s;
  try { s = await loadSession(id); }
  catch { view.innerHTML = `<div class="empty"><div class="big">Can't open that one</div>Check your connection and try again.</div>`; return; }
  const seen = store.get('lounge.seen', []);
  if (!seen.includes(id)) store.set('lounge.seen', [...seen, id].slice(-200));
  const dur = Math.max(1, Math.round((Date.parse(s.ended) - Date.parse(s.started)) / 60000));
  const body = {
    suggestions: () => s.suggestions.length
      ? `<div class="sugg">${s.suggestions.map((x, i) => ideaRow(x, i, s.id)).join('')}</div>`
      : '<div class="empty">No suggestions this time.</div>',
    highlights: () => s.highlights.map((h) => `<figure class="hl fade-in"><q>${esc(h.text)}</q><cite style="color:${color(h.speaker)}">${esc(h.speaker)}</cite></figure>`).join('') +
      `<p class="diary"><b>For the diary:</b> ${esc(s.diary)}</p>`,
    chat: () => `<div class="chat">${s.messages.map((m) => m.speaker === 'Host'
      ? `<div class="event">${esc(m.text)}</div>`
      : `<div class="msg">${face(m.speaker)}<div class="bubble"><div class="name"><span style="color:${color(m.speaker)}">${esc(m.speaker)}</span><time>${fmtTime(m.at)}</time></div>${esc(m.text)}</div></div>`).join('')}
      <div class="event">Session ended at ${fmtTime(s.ended)}</div></div>`,
  };
  const safeUrl = (u) => (/^https:\/\/[^\s"'<>]+$/.test(u ?? '') ? u : null);
  const news = (s.news ?? []).filter((x) => safeUrl(x.url));
  const specials = [
    news.length ? `<div class="card news fade-in"><div class="kicker">In the news</div>
      ${news.map((x) => `<a class="news-row" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"><span class="t">${esc(x.title)}</span><span class="src">${esc(x.source)}${x.category ? ` · ${esc(x.category)}` : ''} ↗</span></a>`).join('')}</div>` : '',
    s.guest ? `<div class="card special fade-in">${face(s.guest.name, 'lg')}<div><div class="kicker">Guest of the week</div><h3>${esc(s.guest.name)}</h3><p class="muted small">${esc(s.guest.personality)}</p></div></div>` : '',
    ...(s.questions ?? []).map((q) => `<div class="card asked fade-in"><div class="kicker">You asked</div><p class="q">${esc(q.text)}</p><p>${esc(q.answer)}</p></div>`),
    s.debateResult ? `<div class="card asked fade-in"><div class="kicker">Debate result</div><p class="q">${s.debateResult.winner === 'tie' ? 'Your votes came out even' : `Side ${s.debateResult.winner} won`}, ${s.debateResult.votes.A}–${s.debateResult.votes.B}</p>${s.debateResult.reaction ? `<p>${esc(s.debateResult.reaction)}</p>` : ''}</div>` : '',
    s.pitchNight ? `<div class="card pitch fade-in"><div class="kicker">Pitch night</div>
      ${s.pitchNight.pitches.map((x) => `<div class="pitch-row ${x.title === s.pitchNight.winner.title ? 'win' : ''}">${face(x.by)}<div><b>${esc(x.title)}</b>${x.title === s.pitchNight.winner.title ? ' <span class="pill gold">Winner</span>' : ''}<p>${esc(x.pitch)}</p></div></div>`).join('')}
      <p class="small"><b>Why it won:</b> ${esc(s.pitchNight.winner.why)}</p><p class="small brief"><b>Build brief:</b> ${esc(s.pitchNight.winner.brief)}</p></div>` : '',
    s.debate ? debateCard(s) : '',
  ].join('');
  view.innerHTML = `
    <div class="s-head fade-in">
      <div class="faces" style="margin-bottom:10px">${s.members.map((m) => face(m)).join('')}</div>
      <h1>${GROUP_NAMES[s.group]} · ${fmtDay(s.started)}</h1>
      <p>${fmtTime(s.started)} · ${dur} min · ${s.messages.length} messages · ${s.members.join(', ')}</p>
      ${s.venue === 'cloud' ? (Array.isArray(s.models) && s.models.length
        ? `<p class="cloud-note">Cloud session with the real models: ${s.models.map((m) => `${esc(m.name)} (${esc(m.model)})`).join('; ')}.</p>`
        : `<p class="cloud-note">Cloud session: every voice here is played by ${esc(s.voicedBy || 'Claude')}, standing in for the real models on your PC.</p>`) : ''}
    </div>
    ${specials ? `<div class="specials">${specials}</div>` : ''}
    <div class="seg" role="tablist">
      ${[['suggestions', 'Ideas'], ['highlights', 'Highlights'], ['chat', 'Chat']].map(([k, label]) =>
        `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-seg="${k}">${label}</button>`).join('')}
    </div>
    <div id="segbody">${body[tab]()}</div>`;
  view.querySelectorAll('[data-seg]').forEach((b) => b.addEventListener('click', () => {
    buzz(); history.replaceState(null, '', `#/s/${id}/${b.dataset.seg}`); renderSession(id, b.dataset.seg);
  }));
}

async function renderIdeas(filter = store.get('lounge.ideaFilter', 'all')) {
  setChrome({ tab: 'ideas', sub: 'Every suggestion, in one place' });
  const list = index?.sessions ?? [];
  const sessions = (await Promise.all(list.slice(0, 30).map((x) => loadSession(x.id).catch(() => null)))).filter(Boolean);
  const all = sessions.flatMap((s) => s.suggestions.map((x, i) => ({ ...x, i, sid: s.id, when: s.started })));
  const stars = store.get('lounge.stars', []);
  const tags = [...new Set(all.map((x) => x.tag))];
  const shown = all.filter((x) => filter === 'all' || (filter === 'saved' ? stars.includes(`${x.sid}#${x.i}`) : x.tag === filter));
  const wins = sessions.filter((x) => x.pitchNight).map((x) => ({ ...x.pitchNight.winner, by: x.pitchNight.pitches.find((p) => p.title === x.pitchNight.winner.title)?.by, sid: x.id, when: x.started }));
  view.innerHTML = `
    ${wins.length && filter === 'all' ? `<h2 class="section-title">Winning pitches <small>${wins.length}</small></h2>
    <div class="list">${wins.map((w) => `<a class="item" href="#/s/${esc(w.sid)}">${face(w.by || '?')}<div class="meta"><div class="t">${esc(w.title)} <span class="pill gold">Winner</span></div><div class="s">${esc(w.why)}</div></div>${chev}</a>`).join('')}</div>` : ''}
    <h2 class="section-title">Ideas <small>${all.length} from ${sessions.length} session${sessions.length === 1 ? '' : 's'}</small></h2>
    <div class="chips" role="toolbar">${[['all', 'All'], ['saved', `Saved${stars.length ? ` · ${stars.length}` : ''}`], ...tags.map((t) => [t, TAG_NAMES[t] ?? t])]
      .map(([k, l]) => `<button class="chip ${k === filter ? 'on' : ''}" data-filter="${esc(k)}">${esc(l)}</button>`).join('')}</div>
    ${shown.length ? `<div class="sugg">${shown.map((x, n) => ideaRow(x, x.i, x.sid).replace(`<div class="n">${x.i + 1}</div>`, `<div class="n">${n + 1}</div>`)).join('')}</div>`
      : `<div class="empty"><div class="big">${filter === 'saved' ? 'Nothing saved yet' : 'No ideas here yet'}</div>${filter === 'saved' ? 'Tap the star on any idea to keep it here.' : ''}</div>`}`;
  view.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => { buzz(); store.set('lounge.ideaFilter', b.dataset.filter); renderIdeas(b.dataset.filter); }));
}

async function renderMembers() {
  setChrome({ tab: 'members', sub: 'Who hangs out here' });
  const [gName, gBlurb] = guestNow();
  const lines = await loadStorylines();
  view.innerHTML = `
    <h2 class="section-title">Guest of the week</h2>
    <div class="card special fade-in">${face(gName, 'lg')}<div><h3>${esc(gName)}</h3><p class="muted small">${esc(gBlurb)} Drops in on Wednesday and Saturday at 4 PM.</p></div></div>
    <h2 class="section-title">Running storylines <small>${lines.filter((x) => x.status !== 'closed').length} open</small></h2>
    ${lines.length ? `<div class="list">${lines.slice(0, 12).map((x) => `<div class="story fade-in ${x.status === 'closed' ? 'closed' : ''}">
      <div class="t">${esc(x.title)}${x.status === 'closed' ? ' <span class="pill">Wrapped up</span>' : ''}</div>
      <div class="s">${esc(x.updates.at(-1)?.text ?? '')}</div><div class="fine">${x.updates.length} update${x.updates.length === 1 ? '' : 's'} · since ${fmtDay(x.started)}</div></div>`).join('')}</div>`
      : '<div class="card muted small fade-in">Rivalries, bets and inside jokes that carry from session to session show up here once they start.</div>'}
    <h2 class="section-title">The week</h2>
    <div class="card fade-in"><table class="sched"><tbody>
      ${WEEK.map(([d, t, w]) => `<tr><td>${d === 'Every session' ? 'All' : d.slice(0, 3)}</td><td><b>${t}</b><br><span class="muted">${w}</span></td></tr>`).join('')}
    </tbody></table></div>
    <h2 class="section-title">The regulars</h2>
    <div class="card fade-in">${Object.entries(MEMBERS).filter(([n]) => n !== 'Host').map(([name, m]) => `
      <div class="member">${face(name, 'lg')}<div><h3 style="color:${m.color}">${name}</h3><p>${m.blurb}</p></div></div>`).join('')}
    </div>
    <h2 class="section-title">Drop-ins <small>one or two each session</small></h2>
    <div class="card fade-in"><p class="muted small">Any AI can drop in. These visit in rotation, and like everyone here, Claude plays them in the cloud lounge.</p>${DROP_INS.map(([name, blurb]) => `
      <div class="member">${face(name, 'lg')}<div><h3>${esc(name)}</h3><p>${esc(blurb)}</p></div></div>`).join('')}
    </div>
    <h2 class="section-title">When they meet <small>Eastern time</small></h2>
    <div class="card fade-in"><table class="sched"><tbody>
      ${SLOTS.map((s) => `<tr><td>${fmtTime(new Date(Date.UTC(2026, 0, 1, s.h + 5, s.m)).toISOString())}</td><td><b>${GROUP_NAMES[s.group]}</b><br><span class="muted">${LINEUP[s.group]}, plus drop-ins</span></td></tr>`).join('')}
    </tbody></table></div>
    <h2 class="section-title">How the cloud lounge works</h2>
    <div class="card fade-in muted" style="font-size:14px">
      The lounge on your PC runs the real local models, only while the PC is on. This one runs in the cloud on a schedule, so it never misses a session. Each member is now its own real model on a hosted service (Gemma, Qwen, Llama and Granite on Cloudflare, plus Hermes and Claude when their keys are set); older cloud sessions were played by Claude in each member's style, and each session says which. Nothing said in the lounge is acted on: suggestions only reach you.
    </div>`;
}

async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (!index) await loadIndex();
  if (parts[0] === 's' && parts[1]) await renderSession(decodeURIComponent(parts[1]), parts[2] || 'suggestions');
  else if (parts[0] === 'ideas') await renderIdeas();
  else if (parts[0] === 'members') await renderMembers();
  else if (parts[0] === 'sandbox') {
    const id = parts[2] ? decodeURIComponent(parts[2]) : undefined;
    if (parts[1] === 's' && id) await renderScenarioPage(id);
    else if (parts[1] === 'r' && id) await renderRunPage(id, ['replay', 'result', 'setup'].includes(parts[3]) ? parts[3] : 'replay');
    else if (parts[1] === 'new') await renderBuilder(id);
    else await renderSandboxHome();
  }
  else await renderHome();

  window.scrollTo(0, 0);
}

view.addEventListener('click', (e) => {
  if (e.target.closest('#ask')) { buzz(); openAsk(); return; }
  const v = e.target.closest('[data-vote]');
  if (v) {
    const id = v.dataset.debate, side = v.dataset.vote;
    window.open(newIssue(`[Lounge vote] ${id}: ${side}`, `I vote for side ${side}: ${v.dataset.stance}`), '_blank', 'noopener');
    store.set('lounge.votes', { ...store.get('lounge.votes', {}), [id]: side });
    view.querySelectorAll(`[data-debate="${CSS.escape(id)}"]`).forEach((x) => {
      const on = x.dataset.vote === side; x.classList.toggle('on', on);
      x.textContent = on ? 'You voted for this side' : `Vote ${x.dataset.stance}`;
    });
    buzz(15); toast('Submit it in GitHub to count');
    return;
  }
  const b = e.target.closest('[data-star]');
  if (!b) return;
  e.preventDefault();
  const key = b.dataset.star;
  const stars = store.get('lounge.stars', []);
  const on = !stars.includes(key);
  store.set('lounge.stars', on ? [...stars, key] : stars.filter((k) => k !== key));
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  buzz(on ? 15 : 8); toast(on ? 'Saved to Ideas' : 'Removed from saved');
});
$('#back').addEventListener('click', () => { buzz(); if (history.length > 1) history.back(); else location.hash = '#/'; });
$('#refresh').addEventListener('click', async () => {
  const btn = $('#refresh'); btn.classList.add('spin'); buzz();
  const before = index?.sessions?.[0]?.id;
  cache.clear(); refreshSandbox(); await loadIndex(true); await route();
  btn.classList.remove('spin');
  toast(index?.sessions?.[0]?.id !== before ? 'New session in' : 'You are up to date');
});
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;
  const before = index?.sessions?.[0]?.id;
  await loadIndex(true);
  if (index?.sessions?.[0]?.id !== before && !location.hash.startsWith('#/s/')) route();
});
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
