// @ts-check
import { closeMatches, fingerprint, guessKind, isStale, localSearch, normalize, parseBackup, splitFacts, tokens } from './lib/facts.js';
import { docIdFor, DOC_PREFIX, parsePairing, upgradeLegacy } from './lib/mapping.js';
import * as store from './lib/store.js';
import * as hs from './lib/hindsight.js';

const VERSION = '0.3.0';
const SYNC_EVERY_MS = 60_000;
const RETRY_BACKUP_MS = 20_000;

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
  /** @type {{text: string, kind: string, fp: string, known: boolean, on: boolean, relation?: string, matchText?: string}[]} */ preview: [],
  /** @type {any} */ open: null,
  /** @type {string} */ openKind: 'fact',
  syncing: false,
  /** @type {string | null} */ lastSync: null,
  /** @type {hs.State} */ link: 'setup',
  /** @type {string} */ linkDetail: '',
  /** @type {{id: string, text: string, local: boolean}[]} */ recalled: [],
  recallFor: '',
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

/** @param {any} m */
const waiting = (m) => Boolean(m.dirty || m.stateDirty);

/** @param {number} n @param {string} one @param {string} many */
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** @param {string} msg */
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(Number(el.dataset.t));
  el.dataset.t = String(setTimeout(() => el.classList.remove('is-on'), 2800));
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

/* ---------- connection status ---------- */

/**
 * @param {hs.State} s
 * @param {string} [detail]
 */
function setStatus(s, detail = '') {
  state.link = s;
  state.linkDetail = detail;
  const pill = $('status');
  pill.dataset.state = s;
  const text = {
    setup: 'Phone only',
    syncing: 'Syncing',
    synced: 'Hindsight',
    backup: 'Backup copy',
    auth: 'Token refused',
  }[s];
  /** @type {HTMLElement} */ (pill.querySelector('.pill-text')).textContent = text;
  pill.title = detail || text;
  renderBanner();
}

function renderBanner() {
  const b = $('banner');
  const n = state.memories.filter(waiting).length;
  const queued = n ? ` ${plural(n, 'change waits', 'changes wait')} to go to Hindsight.` : '';
  if (state.link === 'backup') {
    b.hidden = false;
    b.dataset.tone = 'warn';
    $('banner-title').textContent = 'Using your phone\'s backup copy';
    $('banner-text').textContent = `${state.linkDetail || 'Hindsight can\'t be reached'}. Search and adding still work here.${queued}`;
    $('banner-action').hidden = false;
  } else if (state.link === 'auth') {
    b.hidden = false;
    b.dataset.tone = 'bad';
    $('banner-title').textContent = 'The bridge refused your token';
    $('banner-text').textContent = 'Check the One Mind token in Settings.';
    $('banner-action').hidden = true;
  } else {
    b.hidden = true;
  }
}

/* ---------- data ---------- */

async function loadMemories() {
  state.memories = await store.allMemories();
  state.lastSync = (await store.getMeta('lastSync')) || null;
  renderResults();
  renderAboutList();
  renderSettingsStats();
  renderBanner();
}

/** Move phone-only records from 0.1 onto Hindsight document ids. */
async function upgradeOldRecords() {
  const all = await store.allMemories();
  const old = all.filter((m) => m.v !== 2);
  if (!old.length) return;
  const ids = new Set(all.filter((m) => m.v === 2).map((m) => m.id));
  /** @type {any[]} */
  const put = [];
  for (const m of old) {
    const fp = await fingerprint(m.text);
    const next = upgradeLegacy(m, fp);
    if (ids.has(next.id)) continue;
    ids.add(next.id);
    put.push(next);
  }
  await store.swap(old.map((m) => m.id), put);
}

let retryTimer = 0;
async function runSync(quiet = true) {
  if (state.syncing) return;
  clearTimeout(retryTimer);
  if (!hs.getConfig()) {
    setStatus('setup');
    return;
  }
  const before = state.link;
  const waitingBefore = state.memories.filter(waiting).length;
  state.syncing = true;
  setStatus('syncing');
  const res = await hs.sync();
  state.syncing = false;
  setStatus(res.state, res.message);
  await loadMemories();
  if (res.problems?.length) toast(res.problems[0]);
  else if (res.state === 'synced' && before === 'backup') {
    toast(waitingBefore ? `Hindsight is back. Sent ${plural(waitingBefore, 'change', 'changes')}.` : 'Hindsight is back');
  } else if (!quiet && res.state === 'synced') toast(res.sent ? `Sent ${plural(res.sent, 'change', 'changes')}` : 'Up to date');
  else if (!quiet && res.message) toast(res.message);
  if (res.state === 'backup') {
    retryTimer = window.setTimeout(() => {
      if (document.visibilityState === 'visible') runSync();
    }, RETRY_BACKUP_MS);
  }
  if (res.state === 'synced') scheduleRecall();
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

/** @param {any} m @param {number} i */
function card(m, i) {
  const stale = isStale(m);
  return `<li><button class="mem" type="button" data-id="${esc(m.id)}" style="--i:${Math.min(i, 12)}">
    <div class="mem-text">${highlight(m.text, state.query)}</div>
    <div class="mem-foot">
      <span class="src" data-src="${esc(m.source)}">${esc(SOURCE_NAMES[m.source] || m.source)}</span>
      ${m.about && m.about !== 'me' ? `<span class="tag">${esc(m.about)}</span>` : ''}
      <span class="tag">${esc(KIND_NAMES[m.kind] || m.kind)}</span>
      <span>${esc(when(m.last_seen))}</span>
      ${m.pinned ? '<span class="tag">Pinned</span>' : ''}
      ${m.wrong ? '<span class="tag stale">Marked wrong</span>' : ''}
      ${stale ? '<span class="tag stale">Still true?</span>' : ''}
      ${waiting(m) ? '<span class="tag pending">Not in Hindsight yet</span>' : ''}
      ${m.failed ? '<span class="tag stale">Refused</span>' : ''}
    </div>
  </button></li>`;
}

function renderResults() {
  const list = $('results');
  const all = state.memories.filter((m) => m.status !== 'outdated');
  const found = localSearch(filtered(), state.query, 80);
  const sources = new Set(all.map((m) => m.source));
  const queued = state.memories.filter(waiting).length;

  const bits = [plural(all.length, 'memory', 'memories')];
  if (sources.size) bits.push(plural(sources.size, 'source', 'sources'));
  if (queued) bits.push(`${queued} waiting for Hindsight`);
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
        <p>Paste what Claude, ChatGPT or Gemini knows about you, and it all lands here and in Hindsight.</p>
        <button class="primary" type="button" data-go="add">Add your first memories</button>
      </li>`;
    renderRecall([]);
    return;
  }
  if (!found.length) {
    list.innerHTML = `<li class="empty"><h2>No match on this phone</h2><p>${
      state.link === 'synced' ? 'Hindsight is searching by meaning below.' : 'Try fewer or different words.'
    }</p></li>`;
  } else {
    list.innerHTML = found.map(card).join('');
  }
  renderRecall(found.map((m) => m.id));
}

/**
 * Hindsight's own matches that the phone's word search didn't show.
 * @param {string[]} shownIds
 */
function renderRecall(shownIds) {
  const box = $('recall');
  const shown = new Set(shownIds);
  const extra = state.query && state.recallFor === state.query ? state.recalled.filter((r) => !shown.has(r.id)) : [];
  box.hidden = !extra.length;
  if (!extra.length) return;
  $('recall-list').innerHTML = extra
    .slice(0, 8)
    .map((r, i) => {
      const m = state.memories.find((x) => x.id === r.id);
      return m ? card(m, i) : `<li><div class="mem is-static"><div class="mem-text">${esc(r.text)}</div></div></li>`;
    })
    .join('');
}

let recallTimer = 0;
function scheduleRecall() {
  clearTimeout(recallTimer);
  const q = state.query.trim();
  const c = hs.getConfig();
  if (!c || state.link !== 'synced' || q.length < 3) {
    state.recalled = [];
    renderRecall([]);
    return;
  }
  recallTimer = window.setTimeout(async () => {
    try {
      const results = await hs.recall(c, q);
      if (state.query.trim() !== q) return;
      state.recalled = results.map((r) => {
        const id = typeof r.document_id === 'string' && r.document_id.startsWith(DOC_PREFIX) ? r.document_id : `hs-${r.id}`;
        return { id, text: String(r.text || ''), local: state.memories.some((m) => m.id === id) };
      });
      state.recallFor = state.query;
      renderResults();
    } catch {
      /* recall is a bonus; the phone's own search already answered */
    }
  }, 450);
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
  const known = new Set(state.memories.filter((m) => m.status !== 'outdated').map((m) => normalize(m.text)));
  const prevOn = new Map(state.preview.map((p) => [p.fp, p.on]));
  state.preview = await Promise.all(
    facts.map(async (f) => {
      const fp = await fingerprint(f);
      const isKnown = known.has(normalize(f));
      const close = isKnown ? null : closeMatches(f, state.memories)[0];
      return { text: f, kind: guessKind(f), fp, known: isKnown, relation: close?.relation, matchText: close?.memory.text, on: prevOn.has(fp) ? !!prevOn.get(fp) : !isKnown };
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
    `${plural(items.length, 'fact', 'facts')} found` + (knownCount ? ` · ${knownCount} already known` : '');
  $('toggle-all').textContent = chosen ? 'Select none' : 'Select all';
  $('preview-list').innerHTML = items
    .map(
      (p, i) => `<li class="pv${p.known ? ' is-known' : ''}">
        <input type="checkbox" data-pv="${i}" ${p.on ? 'checked' : ''} aria-label="Keep this fact">
        <div class="pv-body">
          <div class="pv-text">${esc(p.text)}</div>
          <div class="pv-meta"><span class="tag">${KIND_NAMES[p.kind]}</span>${p.known ? '<span class="tag">Already known</span>' : ''}${p.relation === 'conflict' ? `<span class="tag stale">May conflict with: ${esc(p.matchText || '')} — both are kept, nothing is merged for you</span>` : p.relation ? `<span class="tag">Close to: ${esc(p.matchText || '')}</span>` : ''}</div>
        </div>
      </li>`,
    )
    .join('');
  const save = /** @type {HTMLButtonElement} */ ($('save'));
  save.disabled = !chosen;
  save.textContent = chosen ? `Save ${plural(chosen, 'memory', 'memories')}` : 'Save memories';
}

async function saveNew() {
  const chosen = state.preview.filter((p) => p.on);
  if (!chosen.length) return;
  const about = /** @type {HTMLInputElement} */ ($('about')).value.trim() || 'me';
  const now = new Date().toISOString();
  const byId = new Map(state.memories.map((m) => [m.id, m]));
  /** @type {any[]} */
  const put = [];
  for (const p of chosen) {
    const id = docIdFor(p.fp);
    const old = byId.get(id);
    if (old && old.status !== 'outdated') continue;
    if (old) {
      put.push({ ...old, status: 'active', stateDirty: true, last_seen: now, updated_at: now });
      continue;
    }
    put.push({
      id,
      fp: p.fp,
      hs_id: null,
      native: false,
      text: p.text,
      original_text: p.text,
      about,
      kind: p.kind,
      source: state.source,
      source_ref: `Pasted ${now.slice(0, 10)}`,
      status: 'active',
      learned_at: now,
      last_seen: now,
      updated_at: now,
      dirty: true,
      v: 2,
    });
  }
  await store.putMemories(put);
  buzz();
  /** @type {HTMLTextAreaElement} */ ($('paste')).value = '';
  state.preview = [];
  renderPreview();
  await loadMemories();
  toast(`Saved ${plural(put.length, 'memory', 'memories')}`);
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
  const about = /** @type {HTMLInputElement} */ ($('m-about'));
  about.value = m.about || 'me';
  about.disabled = Boolean(m.native);
  for (const b of $('m-kind').querySelectorAll('button')) /** @type {HTMLButtonElement} */ (b).disabled = Boolean(m.native);
  $('m-native').hidden = !m.native;
  renderKind();
  $('m-status').textContent = m.status === 'outdated' ? 'Restore' : 'Mark outdated';
  $('m-pin').textContent = m.pinned ? 'Unpin' : 'Pin';
  const rows = [
    ['From', SOURCE_NAMES[m.source] || m.source],
    ['Details', m.source_ref || '—'],
    ['Learned', when(m.learned_at)],
    ['Last changed', when(m.last_seen)],
    ['Status', m.wrong ? 'Marked wrong' : m.status === 'outdated' ? 'Outdated' : isStale(m) ? 'Current, may be out of date' : 'Current'],
    ...(m.original_text && m.original_text !== m.text ? [['Originally', m.original_text]] : []),
  ];
  if (waiting(m)) rows.push(['Hindsight', 'Waiting to send']);
  if (m.failed) rows.push(['Problem', m.failed]);
  $('m-facts').innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  /** @type {HTMLDialogElement} */ ($('sheet')).showModal();
}

function renderKind() {
  for (const b of $('m-kind').querySelectorAll('button')) {
    b.setAttribute('aria-checked', String(/** @type {HTMLElement} */ (b).dataset.kind === state.openKind));
  }
}

/** @param {Record<string, any>} patch */
async function applyPatch(patch) {
  const m = state.open;
  if (!m || !Object.keys(patch).length) return;
  const now = new Date().toISOString();
  const next = { ...m, ...patch, updated_at: now, last_seen: now, failed: undefined };
  if ('text' in patch && !next.original_text) next.original_text = m.text;
  if ('text' in patch || 'about' in patch || 'kind' in patch || 'pinned' in patch || 'wrong' in patch) next.dirty = true;
  if ('status' in patch) next.stateDirty = true;
  await store.putMemories([next]);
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
  /** @type {Record<string, any>} */
  const patch = {};
  if (text !== m.text) patch.text = text;
  if (!m.native && about !== m.about) patch.about = about;
  if (!m.native && state.openKind !== m.kind) patch.kind = state.openKind;
  if (!Object.keys(patch).length) {
    /** @type {HTMLDialogElement} */ ($('sheet')).close();
    return;
  }
  await applyPatch(patch);
  toast('Saved');
}

/* ---------- Settings ---------- */

function renderSettingsStats() {
  const c = hs.getConfig();
  const all = state.memories.length;
  const queued = state.memories.filter(waiting).length;
  const bits = [`${plural(all, 'memory', 'memories')} on this phone`];
  if (queued) bits.push(`${plural(queued, 'change', 'changes')} waiting for Hindsight`);
  bits.push(c ? (state.lastSync ? `last synced ${when(state.lastSync)}` : 'not synced yet') : 'Hindsight not connected');
  $('copy-stats').textContent = `${bits.join(', ')}.`;
  const bank = c?.bank || 'one-mind';
  $('mcp-cmd').textContent = `claude mcp add --transport http hindsight-one-mind http://localhost:8888/mcp/${bank}/`;
}

function fillSettings() {
  const c = hs.getConfig();
  /** @type {HTMLInputElement} */ ($('hs-url')).value = c?.url || '';
  /** @type {HTMLInputElement} */ ($('hs-token')).value = c?.token || '';
  /** @type {HTMLInputElement} */ ($('hs-bank')).value = c?.bank || 'one-mind';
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
  $('connect').classList.remove('is-ready');
  const url = hs.cleanUrl(/** @type {HTMLInputElement} */ ($('hs-url')).value);
  const token = /** @type {HTMLInputElement} */ ($('hs-token')).value.trim();
  const bank = hs.cleanBank(/** @type {HTMLInputElement} */ ($('hs-bank')).value || 'one-mind');
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url);
  if (/^http:\/\//i.test(url) && !local && location.protocol === 'https:') {
    connectNote('Your phone blocks plain http addresses from this app. Use the https address that tailscale serve gives you.', 'bad');
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    connectNote('The address should start with https://', 'bad');
    return;
  }
  if (!token) {
    connectNote('Add the One Mind token you gave the bridge', 'bad');
    return;
  }
  if (!bank) {
    connectNote('A bank name can use letters, numbers, dots, dashes and underscores', 'bad');
    return;
  }
  connectNote('Checking…', '');
  const prev = hs.getConfig();
  try {
    const res = await hs.connect({ url, token, bank });
    if (prev && (prev.url !== url || prev.bank !== bank)) {
      // A different Hindsight or bank: anything not yet sent still goes to the new one.
      await store.setMeta('lastSync', null);
    }
    hs.setConfig({ url, token, bank });
    fillSettings();
    await runSync(true);
    const total = state.memories.filter((m) => !waiting(m)).length;
    const queued = state.memories.filter(waiting).length;
    connectNote(
      `${res.created ? `Made the "${bank}" bank in Hindsight. ` : ''}Connected. Hindsight holds ${plural(total, 'memory', 'memories')} for One Mind` +
        (queued ? `, and ${plural(queued, 'change is', 'changes are')} still waiting to send.` : '.'),
      state.link === 'synced' ? 'ok' : 'bad',
    );
  } catch (err) {
    const e = err instanceof hs.HindsightError ? err : null;
    connectNote(
      e?.status === 401
        ? 'The bridge refused that token.'
        : e?.down
          ? 'The bridge answered, but Hindsight isn\'t running behind it.'
          : e?.status === 0
            ? 'Couldn\'t reach the bridge at that address. Is Tailscale on, on this phone and the PC?'
            : err instanceof Error
              ? err.message
              : 'Couldn\'t connect.',
      'bad',
    );
  }
}

/**
 * Fill in what the PC setup page's QR code carried. It doesn't connect by
 * itself: the person checks the address and taps Connect, so a link from
 * anyone else can't quietly point the app at their server.
 * @param {{url: string, token: string, bank: string}} p
 */
function offerPairing(p) {
  /** @type {HTMLInputElement} */ ($('hs-url')).value = p.url;
  /** @type {HTMLInputElement} */ ($('hs-token')).value = p.token;
  /** @type {HTMLInputElement} */ ($('hs-bank')).value = p.bank;
  const host = p.url.replace(/^https:\/\//, '');
  connectNote(`Filled in from your PC's setup page. If ${host} is your PC, tap Connect.`, '');
  const btn = $('connect');
  btn.classList.add('is-ready');
  btn.focus();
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

/** Restore an open-format backup file, merging by id; nothing is sent anywhere. @param {File} file */
async function restoreBackup(file) {
  try {
    const parsed = parseBackup(JSON.parse(await file.text()));
    if (!parsed.ok) { toast(parsed.error); return; }
    const byId = new Map(state.memories.map((m) => [m.id, m]));
    const put = parsed.memories.filter((m) => !byId.has(m.id)).map((m) => ({ ...m, dirty: true, stateDirty: m.status === 'outdated', v: 2 }));
    await store.putMemories(put);
    await loadMemories();
    toast(put.length ? `Restored ${plural(put.length, 'memory', 'memories')}` : 'Everything in that backup is already here');
    runSync();
  } catch { toast('That file could not be read as a backup.'); }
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
      scheduleRecall();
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
    scheduleRecall();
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

  for (const listId of ['results', 'recall-list']) {
    $(listId).addEventListener('click', (e) => {
      const b = /** @type {HTMLElement} */ (e.target).closest('[data-id]');
      if (b) openMemory(/** @type {HTMLElement} */ (b).dataset.id || '');
    });
  }

  $('banner-action').addEventListener('click', () => runSync(false));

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
    if (!b || /** @type {HTMLButtonElement} */ (b).disabled) return;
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
    hs.setConfig(null);
    fillSettings();
    connectNote('Disconnected. Memories stay on this phone.', '');
    setStatus('setup');
    renderSettingsStats();
  });
  $('sync-now').addEventListener('click', () => runSync(false));
  $('backup').addEventListener('click', backup);
  $('restore').addEventListener('change', (e) => { const input = /** @type {HTMLInputElement} */ (e.target); const f = input.files?.[0]; if (f) restoreBackup(f); input.value = ''; });
  $('m-pin').addEventListener('click', async () => { const m = state.open; if (m) { await applyPatch({ pinned: !m.pinned }); toast(m.pinned ? 'Unpinned' : 'Pinned'); } });
  $('m-wrong').addEventListener('click', async () => { if (state.open) { await applyPatch({ status: 'outdated', wrong: true }); toast('Marked wrong — kept for audit, out of search'); } });
  $('m-delete').addEventListener('click', async () => {
    const m = state.open; if (!m) return;
    if (!confirm('Delete this from the phone copy? If Hindsight holds it, mark it wrong instead or it will come back on sync.')) return;
    await store.swap([m.id], []); /** @type {HTMLDialogElement} */ ($('sheet')).close(); await loadMemories(); toast('Deleted from this phone');
  });
  $('copy-mcp').addEventListener('click', () => copy($('mcp-cmd').textContent || ''));
  $('clear').addEventListener('click', async () => {
    const queued = state.memories.filter(waiting).length;
    const warn = queued ? ` ${plural(queued, 'change has', 'changes have')} not reached Hindsight and will be lost.` : '';
    if (!confirm(`Clear every memory from this phone?${warn}`)) return;
    await store.clearAll();
    await loadMemories();
    toast('Phone copy cleared');
  });

  $('status').addEventListener('click', () => {
    if (hs.getConfig()) runSync(false);
    else show('settings');
  });

  window.addEventListener('online', () => runSync());
  window.addEventListener('offline', () => {
    if (hs.getConfig()) setStatus('backup', 'This phone is offline');
  });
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
  // A scan of the QR code on the PC setup page opens the app at #pair=…
  const pairing = location.hash.startsWith('#pair=') ? parsePairing(location.hash) : undefined;
  if (pairing !== undefined) history.replaceState(null, '', `${location.pathname}${location.search}#settings`);
  const start = pairing !== undefined ? 'settings' : (location.hash || '#ask').slice(1);
  show(['ask', 'add', 'settings'].includes(start) ? start : 'ask');
  if (pairing) offerPairing(pairing);
  else if (pairing === null) connectNote('That setup code didn\'t work. Type the bridge address and token from your PC instead.', 'bad');
  setStatus(hs.getConfig() ? 'syncing' : 'setup');
  await upgradeOldRecords();
  await loadMemories();
  runSync();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline install not available; the app still works */
    });
  }
}

main();
