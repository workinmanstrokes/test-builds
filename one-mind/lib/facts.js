// @ts-check
// Shared memory logic for the One Mind hub (Worker) and the phone app.
// Plain ESM JavaScript with JSDoc types, so the app can load it with no build
// step and the Worker can import it from TypeScript.

/** @typedef {'fact' | 'preference' | 'rule' | 'status'} Kind */
/** @typedef {'active' | 'outdated'} Status */

export const KINDS = /** @type {const} */ (['fact', 'preference', 'rule', 'status']);
export const STATUSES = /** @type {const} */ (['active', 'outdated']);
export const SOURCES = /** @type {const} */ ([
  'claude',
  'chatgpt',
  'gemini',
  'ollama',
  'hindsight',
  'manual',
  'mcp',
  'other',
]);

export const MAX_TEXT = 1000;
export const STALE_DAYS = 60;

/**
 * Strip markdown bullets, numbering, checkboxes and memory tags like
 * "[stated]" from one line, and trim it.
 * @param {string} line
 * @returns {string}
 */
export function cleanLine(line) {
  let s = String(line).replace(/\r/g, '').trim();
  s = s.replace(/^(?:[-*+•·]|\d{1,3}[.)])\s+/, '');
  s = s.replace(/^\[[ xX]\]\s+/, '');
  s = s.replace(/^\[(?:stated|inferred|confirmed|proposed)\]\s*/i, '');
  s = s.replace(/^\*\*(.+?):?\*\*:?\s*/, '$1: ');
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Normalized form used for duplicate checks: lower case, letters and digits
 * only, single spaces.
 * @param {string} text
 * @returns {string}
 */
export function normalize(text) {
  return cleanLine(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Words used for search, at least two characters long.
 * @param {string} text
 * @returns {string[]}
 */
export function tokens(text) {
  return normalize(text)
    .split(' ')
    .filter((t) => t.length >= 2);
}

/**
 * Hex SHA-256 of the normalized text, cut to 32 characters. Works in the
 * Worker and in the browser.
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function fingerprint(text) {
  const data = new TextEncoder().encode(normalize(text));
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

/**
 * Guess the kind of a fact from its wording. The user can change it later.
 * @param {string} text
 * @returns {Kind}
 */
export function guessKind(text) {
  const s = text.toLowerCase();
  if (/\b(prefers?|likes?|loves?|hates?|wants?|favou?rite|rather)\b/.test(s)) return 'preference';
  if (/\b(always|never|every|must|don'?t|do not|standing rule|rule:)\b/.test(s)) return 'rule';
  if (/\b(working on|in progress|status|merged|shipped|deployed|blocked|waiting on|is live|next step)\b/.test(s)) {
    return 'status';
  }
  return 'fact';
}

/**
 * Split pasted text (a memory summary, notes, a markdown memory file) into
 * short facts. Headings, front matter, code fences and lines of fewer than
 * two words are dropped; duplicates within the paste are removed.
 * @param {string} input
 * @returns {string[]}
 */
export function splitFacts(input) {
  const lines = String(input || '').split('\n');
  /** @type {string[]} */
  const out = [];
  const seen = new Set();
  let inFront = false;
  let inFence = false;
  lines.forEach((raw, i) => {
    const t = raw.trim();
    if (t.startsWith('```')) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    if (t === '---') {
      if (i === 0 || inFront) inFront = !inFront;
      return;
    }
    if (inFront) return;
    if (!t || t.startsWith('#') || t.startsWith('|') || t.startsWith('>')) return;
    for (const part of splitLong(cleanLine(t))) {
      if (part.split(' ').length < 2) continue;
      const key = normalize(part);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(part.slice(0, MAX_TEXT));
    }
  });
  return out;
}

/**
 * Break a long paragraph into sentences so each memory stays short.
 * @param {string} text
 * @returns {string[]}
 */
function splitLong(text) {
  if (text.length <= 280) return [text];
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * A status fact not seen for STALE_DAYS days may no longer be true.
 * @param {{kind: string, last_seen: string}} m
 * @param {number} [now]
 * @returns {boolean}
 */
export function isStale(m, now = Date.now()) {
  if (m.kind !== 'status') return false;
  const seen = Date.parse(m.last_seen);
  if (Number.isNaN(seen)) return false;
  return now - seen > STALE_DAYS * 86400000;
}

/**
 * Rank memories for a query on this device, for the offline copy. Exact word
 * hits count most, word starts next; newer facts break ties.
 * @template {{text: string, about?: string, source?: string, status?: string, last_seen?: string}} M
 * @param {M[]} memories
 * @param {string} query
 * @param {number} [limit]
 * @returns {M[]}
 */
export function localSearch(memories, query, limit = 50) {
  const q = tokens(query);
  const active = memories.filter((m) => m.status !== 'outdated');
  if (!q.length) {
    return active
      .slice()
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || String(b.last_seen || '').localeCompare(String(a.last_seen || '')))
      .slice(0, limit);
  }
  /** @type {{m: M, score: number}[]} */
  const scored = [];
  for (const m of active) {
    const words = tokens(`${m.text} ${m.about || ''} ${m.source || ''}`);
    let score = 0;
    let hits = 0;
    for (const t of q) {
      let best = 0;
      for (const w of words) {
        if (w === t) best = Math.max(best, 3);
        else if (w.startsWith(t)) best = Math.max(best, 2);
        else if (t.length >= 4 && w.includes(t)) best = Math.max(best, 1);
      }
      if (best) hits += 1;
      score += best;
    }
    if (!hits) continue;
    score += (hits / q.length) * 4;
    scored.push({ m, score });
  }
  scored.sort(
    (a, b) =>
      Number(Boolean(b.m.pinned)) - Number(Boolean(a.m.pinned)) || b.score - a.score ||
      String(b.m.last_seen || '').localeCompare(String(a.m.last_seen || '')),
  );
  return scored.slice(0, limit).map((s) => s.m);
}

/**
 * Check and clean a memory sent to the hub or saved in the app.
 * @param {Record<string, unknown>} input
 * @returns {{ok: true, value: {text: string, about: string, kind: Kind, source: string, source_ref: string | null, learned_at: string | null}} | {ok: false, error: string}}
 */
export function validateMemory(input) {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Expected an object' };
  const text = cleanLine(String(input.text ?? ''));
  if (!text) return { ok: false, error: 'text is required' };
  if (text.length > MAX_TEXT) return { ok: false, error: `text is over ${MAX_TEXT} characters` };
  const about = String(input.about ?? 'me').trim().slice(0, 60) || 'me';
  const kindRaw = String(input.kind ?? '').trim();
  const kind = /** @type {Kind} */ (
    (KINDS).includes(/** @type {any} */ (kindRaw)) ? kindRaw : guessKind(text)
  );
  const sourceRaw = String(input.source ?? 'manual').trim().toLowerCase();
  const source = (SOURCES).includes(/** @type {any} */ (sourceRaw)) ? sourceRaw : 'other';
  const ref = input.source_ref == null ? null : String(input.source_ref).trim().slice(0, 200) || null;
  let learned = null;
  if (input.learned_at != null && input.learned_at !== '') {
    const t = Date.parse(String(input.learned_at));
    if (Number.isNaN(t)) return { ok: false, error: 'learned_at is not a date' };
    learned = new Date(t).toISOString();
  }
  return { ok: true, value: { text, about, kind, source, source_ref: ref, learned_at: learned } };
}

const NEGATIONS = new Set(['not','never','no','none','dont','doesnt','isnt','arent','wont','cant','hates','dislikes','private','closed','off','false','wrong','outdated']);
const POSITIVES = new Set(['likes','loves','prefers','public','open','on','true','always','must']);

/**
 * Classify a candidate against an existing memory. One Mind never silently
 * merges close-but-different memories: duplicates are flagged, conflicts are
 * kept side by side for the maker to judge.
 * @param {string} a @param {string} b
 * @returns {'duplicate'|'conflict'|'related'|'distinct'}
 */
export function classifyPair(a, b) {
  if (normalize(a) === normalize(b)) return 'duplicate';
  const A = new Set(tokens(a)); const B = new Set(tokens(b));
  if (!A.size || !B.size) return 'distinct';
  const shared = [...A].filter((t) => B.has(t)).length;
  const jaccard = shared / new Set([...A, ...B]).size;
  if (jaccard < 0.35) return 'distinct';
  const polarity = (s) => [...s].some((t) => NEGATIONS.has(t)) ? -1 : [...s].some((t) => POSITIVES.has(t)) ? 1 : 0;
  if (polarity(A) !== 0 && polarity(B) !== 0 && polarity(A) !== polarity(B)) return 'conflict';
  // Same subject, different details (e.g. two different values) = related, keep both.
  return jaccard >= 0.55 ? 'conflict' : 'related';
}

/**
 * Close matches for an import candidate, strongest first.
 * @template {{text: string, status?: string}} M
 * @param {string} text @param {M[]} memories
 * @returns {{memory: M, relation: string}[]}
 */
export function closeMatches(text, memories) {
  const rank = { duplicate: 0, conflict: 1, related: 2 };
  return memories
    .filter((m) => m.status !== 'outdated')
    .map((m) => ({ memory: m, relation: classifyPair(text, m.text) }))
    .filter((x) => x.relation !== 'distinct')
    .sort((x, y) => rank[/** @type {keyof typeof rank} */ (x.relation)] - rank[/** @type {keyof typeof rank} */ (y.relation)]);
}

/**
 * Validate an open-format One Mind backup before restore. Rejects anything
 * that is not a One Mind export; skips rows without usable text.
 * @param {unknown} data
 * @returns {{ok: true, memories: any[]} | {ok: false, error: string}}
 */
export function parseBackup(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'That file is not a One Mind backup.' };
  const d = /** @type {any} */ (data);
  if (d.app !== 'one-mind' || !Array.isArray(d.memories)) return { ok: false, error: 'That file is not a One Mind backup.' };
  const memories = d.memories.filter((m) => m && typeof m.id === 'string' && typeof m.text === 'string' && m.text.trim());
  if (!memories.length) return { ok: false, error: 'That backup holds no memories.' };
  return { ok: true, memories };
}
