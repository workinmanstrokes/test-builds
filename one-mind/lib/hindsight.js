// @ts-check
// Talking to Hindsight through the One Mind bridge: checking the connection,
// sending phone changes, pulling everything back, and recall.

import * as store from './store.js';
import { fromListItem, toRetainItem } from './mapping.js';

const TIMEOUT_MS = 12000;
const CONFIG_KEY = 'one-mind.hindsight';
const PAGE = 500;

/** @typedef {{url: string, token: string, bank: string}} Config */
/** @typedef {'setup' | 'syncing' | 'synced' | 'backup' | 'auth'} State */

/** @returns {Config | null} */
export function getConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    return c && c.url && c.token && c.bank ? c : null;
  } catch {
    return null;
  }
}

/** @param {Config | null} c */
export function setConfig(c) {
  try {
    if (c) localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
    else localStorage.removeItem(CONFIG_KEY);
  } catch {
    /* storage blocked: keep going without saving */
  }
}

/** @param {string} url */
export function cleanUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

/** Bank names Hindsight accepts in a path. */
export function cleanBank(bank) {
  const b = String(bank || '').trim();
  return /^[A-Za-z0-9_.:-]{1,64}$/.test(b) ? b : '';
}

export class HindsightError extends Error {
  /**
   * @param {string} message
   * @param {number} status 0 when nothing answered
   * @param {boolean} [down] the bridge answered but Hindsight didn't
   */
  constructor(message, status, down = false) {
    super(message);
    this.status = status;
    this.down = down;
  }
}

/**
 * @param {Config} c
 * @param {string} path
 * @param {RequestInit & {json?: unknown}} [init]
 */
async function call(c, path, init = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const { json, ...rest } = init;
  try {
    const res = await fetch(cleanUrl(c.url) + path, {
      ...rest,
      body: json === undefined ? rest.body : JSON.stringify(json),
      signal: ctrl.signal,
      headers: {
        ...(json === undefined ? {} : { 'Content-Type': 'application/json' }),
        Authorization: `Bearer ${c.token}`,
      },
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const msg = (data && (data.error || (typeof data.detail === 'string' ? data.detail : ''))) || `Answered ${res.status}`;
      throw new HindsightError(msg, res.status, Boolean(data && data.hindsight_down));
    }
    return data;
  } catch (err) {
    if (err instanceof HindsightError) throw err;
    throw new HindsightError('Not reachable', 0);
  } finally {
    clearTimeout(timer);
  }
}

/** @param {Config} c */
const bankPath = (c) => `/v1/default/banks/${encodeURIComponent(c.bank)}`;

/**
 * Check the bridge, Hindsight behind it, and the token, and make the bank if
 * it doesn't exist yet. A new bank stores each fact as written, with no
 * language-model step, so saving can't stall on a slow model.
 * @param {Config} c
 * @returns {Promise<{created: boolean, total: number}>}
 */
export async function connect(c) {
  const health = await call(c, '/health');
  if (!health || health.name !== 'one-mind-bridge') {
    throw new HindsightError('That address is not a One Mind bridge', 0);
  }
  if (!health.hindsight) throw new HindsightError('The bridge is up, but Hindsight is not answering', 502, true);
  try {
    const stats = await call(c, `${bankPath(c)}/stats`);
    return { created: false, total: Number(stats?.total_nodes ?? 0) };
  } catch (err) {
    if (!(err instanceof HindsightError) || err.status !== 404) throw err;
  }
  await call(c, bankPath(c), {
    method: 'PUT',
    json: {
      name: 'One Mind',
      mission: 'Short facts about the user and their projects, gathered from all of their AI assistants.',
      retain_extraction_mode: 'chunks',
    },
  });
  try {
    await call(c, `${bankPath(c)}/config`, {
      method: 'PATCH',
      json: { updates: { retain_extraction_mode: 'chunks', enable_observations: false } },
    });
  } catch {
    /* older servers may not take every setting; the bank still works */
  }
  return { created: true, total: 0 };
}

/**
 * Find the Hindsight memory id that holds a One Mind document.
 * @param {Config} c
 * @param {string} docId
 */
async function memoryIdFor(c, docId) {
  const res = await call(c, `${bankPath(c)}/memories/list?document_id=${encodeURIComponent(docId)}&limit=5`);
  const row = res?.items?.[0];
  return row ? String(row.id) : null;
}

/**
 * Send every phone change to Hindsight. Stops at the first failure to reach it
 * and keeps the rest for next time.
 * @param {Config} c
 * @returns {Promise<{sent: number, problems: string[]}>}
 */
export async function flush(c) {
  const all = await store.allMemories();
  const changed = all.filter((m) => m.dirty || m.stateDirty);
  let sent = 0;
  /** @type {string[]} */
  const problems = [];
  for (const m of changed) {
    let rec = { ...m };
    try {
      if (rec.dirty) {
        if (rec.native) {
          if (!rec.hs_id) throw new HindsightError('Missing Hindsight id', 400);
          await call(c, `${bankPath(c)}/memories/${encodeURIComponent(rec.hs_id)}`, {
            method: 'PATCH',
            json: { text: rec.text, reason: 'edited in One Mind' },
          });
        } else {
          await call(c, `${bankPath(c)}/memories`, { method: 'POST', json: { items: [toRetainItem(rec)], async: false } });
          rec.hs_id = await memoryIdFor(c, rec.id);
          // Saving a document again brings it back as current.
          if (rec.status === 'outdated') rec.stateDirty = true;
        }
        rec.dirty = false;
      }
      if (rec.stateDirty) {
        if (!rec.hs_id) rec.hs_id = await memoryIdFor(c, rec.id);
        if (rec.hs_id) {
          await call(c, `${bankPath(c)}/memories/${encodeURIComponent(rec.hs_id)}`, {
            method: 'PATCH',
            json: {
              state: rec.status === 'outdated' ? 'invalidated' : 'valid',
              reason: rec.status === 'outdated' ? 'marked outdated in One Mind' : 'restored in One Mind',
            },
          });
        }
        rec.stateDirty = false;
      }
      rec.failed = undefined;
      await store.putMemories([rec]);
      sent += 1;
    } catch (err) {
      if (err instanceof HindsightError && (err.status === 0 || err.down || err.status === 401 || err.status >= 500)) {
        if (rec !== m) await store.putMemories([rec]);
        throw err;
      }
      const msg = err instanceof Error ? err.message : 'refused';
      problems.push(`${m.text.slice(0, 40)}: ${msg}`);
      await store.putMemories([{ ...rec, dirty: false, stateDirty: false, failed: msg }]);
    }
  }
  return { sent, problems };
}

/**
 * Make the phone copy match Hindsight. Phone changes not yet sent are kept.
 * @param {Config} c
 * @returns {Promise<number>} how many memories Hindsight holds
 */
export async function pull(c) {
  /** @type {any[]} */
  const rows = [];
  for (let offset = 0; offset < 20000; offset += PAGE) {
    const res = await call(c, `${bankPath(c)}/memories/list?limit=${PAGE}&offset=${offset}`);
    const items = Array.isArray(res?.items) ? res.items : [];
    rows.push(...items);
    if (items.length < PAGE) break;
  }
  const remote = new Map();
  for (const row of rows) {
    if (row.fact_type === 'observation') continue;
    const m = fromListItem(row);
    remote.set(m.id, m);
  }
  const local = await store.allMemories();
  const byId = new Map(local.map((m) => [m.id, m]));
  /** @type {string[]} */
  const remove = [];
  /** @type {any[]} */
  const put = [];
  for (const m of local) {
    if (!remote.has(m.id) && !m.dirty && !m.stateDirty) remove.push(m.id);
  }
  for (const [id, m] of remote) {
    const mine = byId.get(id);
    if (mine && (mine.dirty || mine.stateDirty)) continue;
    put.push({ ...m, fp: mine?.fp, v: 2 });
  }
  await store.swap(remove, put);
  await store.setMeta('lastSync', new Date().toISOString());
  return remote.size;
}

/**
 * Ask Hindsight's own search, which also matches by meaning.
 * @param {Config} c
 * @param {string} query
 */
export async function recall(c, query) {
  const res = await call(c, `${bankPath(c)}/memories/recall`, {
    method: 'POST',
    json: { query, budget: 'low', max_tokens: 1500 },
  });
  return Array.isArray(res?.results) ? res.results : [];
}

/**
 * One full sync: send phone changes, then pull Hindsight's copy.
 * @returns {Promise<{state: State, sent?: number, message?: string, problems?: string[]}>}
 */
export async function sync() {
  const c = getConfig();
  if (!c) return { state: 'setup' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { state: 'backup', message: 'This phone is offline' };
  }
  try {
    const { sent, problems } = await flush(c);
    await pull(c);
    return { state: 'synced', sent, problems };
  } catch (err) {
    if (err instanceof HindsightError && (err.status === 401 || err.status === 403)) {
      return { state: 'auth', message: 'The bridge refused the token' };
    }
    if (err instanceof HindsightError && err.down) {
      return { state: 'backup', message: 'Hindsight is not answering' };
    }
    return { state: 'backup', message: 'The bridge is not reachable' };
  }
}
