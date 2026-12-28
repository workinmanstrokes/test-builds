// @ts-check
import { fingerprint, guessKind, isStale, localSearch, normalize, splitFacts, tokens } from './lib/facts.js';
import * as store from './lib/store.js';
import * as hub from './lib/hub.js';

const VERSION = '0.1.0';
const SYNC_EVERY_MS = 60_000;

const SOURCE_NAMES = /** @type {Record<string, string>} */ ({
  claude: 'Claude',
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  ollama: 'Ollama',
  hindsight: 'Hindsight',
  manual: 'You',
  mcp: 'AI tool',
  other: 'Other',
});
const PICKABLE = ['claude', 'chatgpt', 'gemini', 'ollama', 'hindsight', 'manual'];
const KIND_NAMES = /** @type {Record<string, string>} */ ({
  fact: 'Fact',
  preference: 'Preference',
  rule: 'Rule',
  status: 'Status',
});

const ASK_PROMPT =
  'List everything you remember about me so I can keep a copy. One fact per line, starting with "- ". ' +
  'Use my own wording where you have it. Cover how I like answers, facts about me, my work and projects, ' +
  'tools I use, and corrections I have given you. Do not merge or shorten items.';

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const state = {
  /** @type {any[]} */ memories: [],
  filter: 'all',
  query: '',
  source: 'claude',
  /** @type {{text: string, kind: string, fp: string, known: boolean, on: boolean}[]} */ preview: [],
  /** @type {any} */ open: null,
  /** @type {string} */ openKind: 'fact',
  syncing: false,
  /** @type {string | null} */ lastSync: null,
};

/* ---------- helpers ---------- */

/** @param {string} s */
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Wrap query words found in the text in <mark>, after escaping.
 * @param {string} text
 * @param {string} query
 */
function highlight(text, query) {
  const words = tokens(query).filter((w) => w.length >= 2);
  const safe = esc(text);
  if (!words.length) return safe;
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'giu');
  return safe.replace(re, '$1<mark>$2</mark>');
}

/** @param {string | null | undefined} iso */
function when(iso) {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  const d = new Date(t);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** @param {string} msg */
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(Number(el.dataset.t));
  el.dataset.t = String(setTimeout(() => el.classList.remove('is-on'), 2600));
}

function buzz() {
  try {
    navigator.vibrate?.(12);
  } catch {
    /* no vibration on this device */
  }
}

/** @param {string} text */
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    toast('Copy is blocked here; long-press to copy instead');
  }
}

/* ---------- status pill ---------- */

/**
 * @param {import('./lib/hub.js').HubState} s
 * @param {string} [detail]
 */
function setStatus(s, detail) {
  const pill = $('status');
  pill.dataset.state = s;
  const text = {
    setup: 'Phone only',
    syncing: 'Syncing',
    synced: 'Synced',
    offline: 'Offline · phone copy',
    unreachable: 'Hub not reachable',
    auth: 'Token refused',
  }[s];
  /** @type {HTMLElement} */ (pill.querySelector('.pill-text')).textContent = text;
  pill.title = detail || text;
}

/* ---------- data ---------- */

async function loadMemories() {
  state.memories = await store.allMemories();
  state.lastSync = (await store.getMeta('lastSync')) || null;
  renderResults();
  renderAboutList();
  renderSettingsStats();
}

async function runSync(quiet = true) {
  if (state.syncing) return;
  if (!hub.getConfig()) {
    setStatus(navigator.onLine === false ? 'offline' : 'setup');
    return;
  }
  state.syncing = true;
  setStatus('syncing');
  const res = await hub.sync();
  state.syncing = false;
  setStatus(res.state, res.message);
  if (res.problems?.length) toast(res.problems[0]);
  else if (!quiet && res.state === 'synced') toast('Up to date');
  else if (!quiet && res.message) toast(res.message);
  await loadMemories();
}

/* ---------- Ask ---------- */

function filtered() {
  const f = state.filter;
  return state.memories.filter((m) => {
    if (f === 'all') return true;
    if (f === 'stale') return m.status !== 'outdated' && isStale(m);
    const [k, v] = f.split(':');
    return m[k] === v;
  });
}

function renderResults() {
  const list = $('results');
  const all = state.memories.filter((m) => m.status !== 'outdated');
  const found = localSearch(filtered(), state.query, 80);
  const sources = new Set(all.map((m) => m.source));
  const pending = state.memories.filter((m) => m.pending).length;

  const bits = [];
  bits.push(`${all.length} ${all.length === 1 ? 'memory' : 'memories'}`);
  if (sources.size) bits.push(`${sources.size} ${sources.size === 1 ? 'source' : 'sources'}`);
  if (pending) bits.push(`${pending} waiting to upload`);
  else if (state.lastSync) bits.push(`synced ${when(state.lastSync)}`);
  $('meta').textContent = state.query ? `${found.length} found · ${bits[0]}` : bits.join(' · ');

  if (!all.length) {
    list.innerHTML = `
      <li class="empty">
        <svg class="empty-art" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="22" fill="none" stroke="#8b7bff" stroke-width="2" stroke-dasharray="4 6"/>
          <circle cx="32" cy="10" r="4" fill="#7cf0d4"/><circle cx="51" cy="43" r="4" fill="#8b7bff"/><circle cx="13" cy="43" r="4" fill="#7cf0d4"/>
          <circle cx="32" cy="32" r="7" fill="#eef0f7"/>
        </svg>
        <h2>Nothing remembered yet</h2>
        <p>Paste what Claude, ChatGPT or Gemini knows about you, and it all lands here.</p>
        <button class="primary" type="button" data-go="add">Add your first memories</button>
      </li>`;
    return;
  }
  if (!found.length) {
    list.innerHTML = `<li class="empty"><h2>No match</h2><p>Try fewer or different words.</p></li>`;
    return;
  }
  list.innerHTML = found
    .map((m, i) => {
      const stale = isStale(m);
      return `<li><button class="mem" type="button" data-id="${esc(m.id)}" style="--i:${Math.min(i, 12)}">
        <div class="mem-text">${highlight(m.text, state.query)}</div>
        <div class="mem-foot">
          <span class="src" data-src="${esc(m.source)}">${esc(SOURCE_NAMES[m.source] || m.source)}</span>
          ${m.about && m.about !== 'me' ? `<span class="tag">${esc(m.about)}</span>` : ''}
          <span class="tag">${esc(KIND_NAMES[m.kind] || m.kind)}</span>
          <span>${esc(when(m.last_seen))}</span>
          ${stale ? '<span class="tag stale">Still true?</span>' : ''}
          ${m.pending ? '<span class="tag pending">Not uploaded</span>' : ''}
        </div>
      </button></li>`;
    })
    .join('');
}

function renderAboutList() {
  const abouts = [...new Set(state.memories.map((m) => m.about).filter(Boolean))].sort();
  $('about-list').innerHTML = abouts.map((a) => `<option value="${esc(a)}"></option>`).join('');
}

/* ---------- Add ---------- */

function renderSourcePick() {
  $('source-pick').innerHTML = PICKABLE.map(
    (s) =>
      `<button class="chip${s === state.source ? ' is-on' : ''}" type="button" role="radio" aria-checked="${s === state.source}" data-src="${s}" data-pick="${s}">${SOURCE_NAMES[s]}</button>`,
  ).join('');
}

let previewTimer = 0;
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = window.setTimeout(buildPreview, 180);
}

async function buildPreview() {
  const text = /** @type {HTMLTextAreaElement} */ ($('paste')).value;
  const facts = splitFacts(text);
  const known = new Set(state.memories.map((m) => normalize(m.text)));
  const prevOn = new Map(state.preview.map((p) => [p.fp, p.on]));
  state.preview = await Promise.all(
    facts.map(async (f) => {
      const fp = await fingerprint(f);
      const isKnown = known.has(normalize(f));
      return { text: f, kind: guessKind(f), fp, known: isKnown, on: prevOn.has(fp) ? !!prevOn.get(fp) : !isKnown };
    }),
  );
  renderPreview();
}

function renderPreview() {
  const box = $('preview');
  const items = state.preview;
  box.hidden = !items.length;
  const chosen = items.filter((p) => p.on).length;
  const knownCount = items.filter((p) => p.known).length;
  $('preview-count').textContent =
    `${items.length} ${items.length === 1 ? 'fact' : 'facts'} found` + (knownCount ? ` · ${knownCount} already known` : '');
  $('toggle-all').textContent = chosen ? 'Select none' : 'Select all';
  $('preview-list').innerHTML = items
    .map(
      (p, i) => `<li class="pv${p.known ? ' is-known' : ''}">
        <input type="checkbox" data-pv="${i}" ${p.on ? 'checked' : ''} aria-label="Keep this fact">
        <div class="pv-body">
          <div class="pv-text">${esc(p.text)}</div>
          <div class="pv-meta"><span class="tag">${KIND_NAMES[p.kind]}</span>${p.known ? '<span class="tag">Already known</span>' : ''}</div>
        </div>
      </li>`,
    )
    .join('');
  const save = /** @type {HTMLButtonElement} */ ($('save'));
  save.disabled = !chosen;
  save.textContent = chosen ? `Save ${chosen} ${chosen === 1 ? 'memory' : 'memories'}` : 'Save memories';
}

async function saveNew() {
  const chosen = state.preview.filter((p) => p.on);
  if (!chosen.length) return;
  const about = /** @type {HTMLInputElement} */ ($('about')).value.trim() || 'me';
  const now = new Date().toISOString();
  const list = chosen.map((p) => ({
    id: `local-${crypto.randomUUID()}`,
    text: p.text,
    about,
    kind: p.kind,
    source: state.source,
    source_ref: `Pasted ${now.slice(0, 10)}`,
    status: 'active',
    learned_at: now,
    last_seen: now,
    created_at: now,
    updated_at: now,
    fp: p.fp,
    pending: true,
  }));
  await store.addLocal(list);
  buzz();
  /** @type {HTMLTextAreaElement} */ ($('paste')).value = '';
  state.preview = [];
  renderPreview();
  await loadMemories();
  toast(`Saved ${list.length} ${list.length === 1 ? 'memory' : 'memories'}`);
  show('ask');
  runSync();
}

/* ---------- Memory sheet ---------- */

/** @param {string} id */
function openMemory(id) {
  const m = state.memories.find((x) => x.id === id);
  if (!m) return;
  state.open = m;
  state.openKind = m.kind;
  /** @type {HTMLTextAreaElement} */ ($('m-text')).value = m.text;
  /** @type {HTMLInputElement} */ ($('m-about')).value = m.about || 'me';
  renderKind();
  $('m-status').textContent = m.status === 'outdated' ? 'Restore' : 'Mark outdated';
  const rows = [
    ['From', SOURCE_NAMES[m.source] || m.source],
    ['Details', m.source_ref || '—'],
    ['Learned', when(m.learned_at)],
    ['Last seen', when(m.last_seen)],
    ['Status', m.status === 'outdated' ? 'Outdated' : isStale(m) ? 'Active, may be out of date' : 'Active'],
  ];
  if (m.pending) rows.push(['Upload', 'Waiting for the hub']);
  if (m.failed) rows.push(['Problem', m.failed]);
  $('m-facts').innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  /** @type {HTMLDialogElement} */ ($('sheet')).showModal();
}

function renderKind() {
  for (const b of $('m-kind').querySelectorAll('button')) {
    b.setAttribute('aria-checked', String(b.dataset.kind === state.openKind));
  }
}

/** @param {Record<string, string>} patch */
async function applyPatch(patch) {
  const m = state.open;
  if (!m || !Object.keys(patch).length) return;
  const next = { ...m, ...patch, updated_at: new Date().toISOString() };
  if (patch.text) next.fp = await fingerprint(patch.text);
  await store.patchLocal(next, patch);
  buzz();
  /** @type {HTMLDialogElement} */ ($('sheet')).close();
  await loadMemories();
  runSync();
}

async function saveMemory() {
  const m = state.open;
  if (!m) return;
  const text = /** @type {HTMLTextAreaElement} */ ($('m-text')).value.trim();
  const about = /** @type {HTMLInputElement} */ ($('m-about')).value.trim() || 'me';
  if (!text) {
    toast('A memory needs some words');
    return;
  }
  /** @type {Record<string, string>} */
  const patch = {};
  if (text !== m.text) patch.text = text;
  if (about !== m.about) patch.about = about;
  if (state.openKind !== m.kind) patch.kind = state.openKind;
  if (!Object.keys(patch).length) {
    /** @type {HTMLDialogElement} */ ($('sheet')).close();
    return;
  }
  await applyPatch(patch);
  toast('Saved');
}

/* ---------- Settings ---------- */

async function renderSettingsStats() {
  const c = hub.getConfig();
  const all = state.memories.length;
  const pending = (await store.outbox()).length;
  const bits = [`${all} ${all === 1 ? 'memory' : 'memories'} on this phone`];
  if (pending) bits.push(`${pending} ${pending === 1 ? 'change' : 'changes'} waiting to upload`);
  bits.push(c ? (state.lastSync ? `last synced ${when(state.lastSync)}` : 'not synced yet') : 'no hub connected');
  $('copy-stats').textContent = `${bits.join(', ')}.`;
  $('mcp-cmd').textContent = c
    ? `claude mcp add --transport http one-mind ${hub.cleanUrl(c.url)}/mcp \\\n  --header "Authorization: Bearer <your HUB_TOKEN>"`
    : 'Connect a hub first.';
}

function fillSettings() {
  const c = hub.getConfig();
  /** @type {HTMLInputElement} */ ($('hub-url')).value = c?.url || '';
  /** @type {HTMLInputElement} */ ($('hub-token')).value = c?.token || '';
  /** @type {HTMLButtonElement} */ ($('disconnect')).hidden = !c;
}

/**
 * @param {string} msg
 * @param {'ok' | 'bad' | ''} kind
 */
function connectNote(msg, kind) {
  const n = $('connect-note');
  n.textContent = msg;
  n.className = `note ${kind}`;
}

async function connect() {
  const url = hub.cleanUrl(/** @type {HTMLInputElement} */ ($('hub-url')).value);
  const token = /** @type {HTMLInputElement} */ ($('hub-token')).value.trim();
  if (!/^https:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url)) {
    connectNote('The address should start with https://', 'bad');
    return;
  }
  if (!token) {
    connectNote('Add the hub token too', 'bad');
    return;
  }
  connectNote('Checking…', '');
  try {
    const stats = await hub.testConnection({ url, token });
    if (hub.getConfig()?.url !== url) await store.setMeta('cursor', '');
    hub.setConfig({ url, token });
    fillSettings();
    await runSync(true);
    const after = await hub.testConnection({ url, token }).catch(() => stats);
    const waiting = (await store.outbox()).length;
    connectNote(
      `Connected. The hub holds ${after.active} active ${after.active === 1 ? 'memory' : 'memories'}` +
        (waiting ? `, and ${waiting} ${waiting === 1 ? 'change is' : 'changes are'} still waiting to upload.` : '.'),
      'ok',
    );
  } catch (err) {
    const status = err instanceof hub.HubError ? err.status : 0;
    connectNote(
      status === 401 ? 'The hub refused that token.' : err instanceof Error ? err.message : 'Could not reach the hub.',
      'bad',
    );
  }
}

async function backup() {
  const data = {
    app: 'one-mind',
    version: VERSION,
    exported_at: new Date().toISOString(),
    memories: state.memories.map(({ fp, ...m }) => (void fp, m)),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `one-mind-backup-${data.exported_at.slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- navigation ---------- */

/** @param {string} name */
function show(name) {
  for (const s of document.querySelectorAll('.screen')) {
    const on = s.id === `screen-${name}`;
    /** @type {HTMLElement} */ (s).hidden = !on;
    s.classList.toggle('is-active', on);
  }
  for (const t of document.querySelectorAll('.tab')) {
    const on = /** @type {HTMLElement} */ (t).dataset.screen === name;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', String(on));
  }
  if (name === 'settings') {
    fillSettings();
    renderSettingsStats();
  }
  try {
    history.replaceState(null, '', `#${name}`);
  } catch {
    /* ignore */
  }
}

/* ---------- voice ---------- */

function setupVoice() {
  const SR = /** @type {any} */ (window).SpeechRecognition || /** @type {any} */ (window).webkitSpeechRecognition;
  if (!SR) return;
  const mic = $('mic');
  mic.hidden = false;
  /** @type {any} */
  let rec = null;
  mic.addEventListener('click', () => {
    if (rec) {
      rec.stop();
      return;
    }
    rec = new SR();
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = true;
    mic.classList.add('is-listening');
    rec.onresult = (/** @type {any} */ e) => {
      const text = Array.from(e.results)
        .map((r) => /** @type {any} */ (r)[0].transcript)
        .join('');
      /** @type {HTMLInputElement} */ ($('q')).value = text;
      state.query = text;
      renderResults();
    };
    rec.onend = () => {
      mic.classList.remove('is-listening');
      rec = null;
    };
    rec.onerror = () => toast('Voice input is not available right now');
    rec.start();
  });
}

/* ---------- wiring ---------- */

function wire() {
  for (const t of document.querySelectorAll('.tab')) {
    t.addEventListener('click', () => show(/** @type {HTMLElement} */ (t).dataset.screen || 'ask'));
  }
  document.addEventListener('click', (e) => {
    const go = /** @type {HTMLElement} */ (e.target).closest('[data-go]');
    if (go) show(/** @type {HTMLElement} */ (go).dataset.go || 'ask');
  });

  const q = /** @type {HTMLInputElement} */ ($('q'));
  q.addEventListener('input', () => {
    state.query = q.value;
    renderResults();
  });
  $('search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    q.blur();
  });

  $('filters').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-filter]');
    if (!b) return;
    state.filter = /** @type {HTMLElement} */ (b).dataset.filter || 'all';
    for (const c of $('filters').querySelectorAll('.chip')) c.classList.toggle('is-on', c === b);
    renderResults();
  });

  $('results').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-id]');
    if (b) openMemory(/** @type {HTMLElement} */ (b).dataset.id || '');
  });

  $('source-pick').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-pick]');
    if (!b) return;
    state.source = /** @type {HTMLElement} */ (b).dataset.pick || 'manual';
    renderSourcePick();
  });
  $('paste').addEventListener('input', schedulePreview);
  $('preview-list').addEventListener('change', (e) => {
    const box = /** @type {HTMLInputElement} */ (e.target);
    const i = Number(box.dataset.pv);
    if (state.preview[i]) state.preview[i].on = box.checked;
    renderPreview();
  });
  $('toggle-all').addEventListener('click', () => {
    const any = state.preview.some((p) => p.on);
    for (const p of state.preview) p.on = !any;
    renderPreview();
  });
  $('save').addEventListener('click', saveNew);
  $('copy-prompt').addEventListener('click', () => copy(ASK_PROMPT));

  $('m-kind').addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-kind]');
    if (!b) return;
    state.openKind = /** @type {HTMLElement} */ (b).dataset.kind || 'fact';
    renderKind();
  });
  $('m-save').addEventListener('click', saveMemory);
  $('m-status').addEventListener('click', async () => {
    const m = state.open;
    if (!m) return;
    const status = m.status === 'outdated' ? 'active' : 'outdated';
    await applyPatch({ status });
    toast(status === 'outdated' ? 'Marked outdated' : 'Restored');
  });
  const sheet = /** @type {HTMLDialogElement} */ ($('sheet'));
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) sheet.close();
  });

  $('connect').addEventListener('click', connect);
  $('disconnect').addEventListener('click', () => {
    hub.setConfig(null);
    fillSettings();
    connectNote('Disconnected. Memories stay on this phone.', '');
    setStatus('setup');
    renderSettingsStats();
  });
  $('sync-now').addEventListener('click', () => runSync(false));
  $('backup').addEventListener('click', backup);
  $('copy-mcp').addEventListener('click', () => {
    const c = hub.getConfig();
    if (!c) {
      toast('Connect a hub first');
      return;
    }
    copy(`claude mcp add --transport http one-mind ${hub.cleanUrl(c.url)}/mcp --header "Authorization: Bearer ${c.token}"`);
  });
  $('clear').addEventListener('click', async () => {
    const pending = (await store.outbox()).length;
    const warn = pending ? ` ${pending} ${pending === 1 ? 'change has' : 'changes have'} not uploaded and will be lost.` : '';
    if (!confirm(`Clear every memory from this phone?${warn}`)) return;
    await store.clearAll();
    await loadMemories();
    toast('Phone copy cleared');
  });

  $('status').addEventListener('click', () => {
    if (hub.getConfig()) runSync(false);
    else show('settings');
  });

  window.addEventListener('online', () => runSync());
  window.addEventListener('offline', () => setStatus(hub.getConfig() ? 'offline' : 'setup'));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') runSync();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') runSync();
  }, SYNC_EVERY_MS);
}

async function main() {
  renderSourcePick();
  wire();
  setupVoice();
  const start = (location.hash || '#ask').slice(1);
  show(['ask', 'add', 'settings'].includes(start) ? start : 'ask');
  setStatus(hub.getConfig() ? 'syncing' : 'setup');
  await loadMemories();
  runSync();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline install not available; the app still works */
    });
  }
}

main();
