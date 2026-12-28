// @ts-check
// Talking to the hub: health checks, uploading the queue, pulling changes.

import * as store from './store.js';

const TIMEOUT_MS = 8000;
const CONFIG_KEY = 'one-mind.hub';

/** @typedef {{url: string, token: string}} HubConfig */
/** @typedef {'setup' | 'syncing' | 'synced' | 'offline' | 'unreachable' | 'auth'} HubState */

/** @returns {HubConfig | null} */
export function getConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    return c && c.url && c.token ? c : null;
  } catch {
    return null;
  }
}

/** @param {HubConfig | null} c */
export function setConfig(c) {
  try {
    if (c) localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
    else localStorage.removeItem(CONFIG_KEY);
  } catch {
    /* storage full or blocked: keep going without saving */
  }
}

/** @param {string} url */
export function cleanUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

export class HubError extends Error {
  /**
   * @param {string} message
   * @param {number} status
   */
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/**
 * @param {HubConfig} c
 * @param {string} path
 * @param {RequestInit} [init]
 */
async function call(c, path, init = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(cleanUrl(c.url) + path, {
      ...init,
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${c.token}`,
        ...(init.headers || {}),
      },
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) throw new HubError((data && data.error) || `Hub answered ${res.status}`, res.status);
    return data;
  } catch (err) {
    if (err instanceof HubError) throw err;
    throw new HubError('Hub not reachable', 0);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check the address and token. Returns the hub's counts.
 * @param {HubConfig} c
 */
export async function testConnection(c) {
  const health = await call(c, '/health');
  if (!health || health.name !== 'one-mind-hub') throw new HubError('That address is not a One Mind hub', 0);
  return call(c, '/api/stats');
}

/**
 * Upload everything waiting in the queue. Stops at the first network failure
 * and keeps the rest for next time.
 * @param {HubConfig} c
 * @returns {Promise<{sent: number, problems: string[]}>}
 */
export async function flush(c) {
  const ops = await store.outbox();
  let sent = 0;
  /** @type {string[]} */
  const problems = [];
  const creates = ops.filter((o) => o.op === 'create');
  for (let i = 0; i < creates.length; i += 100) {
    const chunk = creates.slice(i, i + 100);
    /** @type {any[]} */
    const items = [];
    /** @type {number[]} */
    const orphaned = [];
    for (const o of chunk) {
      const m = await store.getMemory(o.localId);
      if (!m) orphaned.push(o.seq);
      else {
        items.push({
          client_id: m.id,
          text: m.text,
          about: m.about,
          kind: m.kind,
          source: m.source,
          source_ref: m.source_ref,
          learned_at: m.learned_at,
        });
      }
    }
    if (orphaned.length) await store.dropOutbox(orphaned);
    if (!items.length) continue;
    const res = await call(c, '/api/memories', { method: 'POST', body: JSON.stringify({ items }) });
    for (const r of res.results) {
      const local = await store.getMemory(r.client_id);
      if (r.ok) {
        const wasOutdated = local && local.status === 'outdated';
        await store.replaceLocal(r.client_id, r.memory);
        if (wasOutdated && r.memory.status !== 'outdated') {
          await store.patchLocal({ ...r.memory, status: 'outdated' }, { status: 'outdated' });
        }
      } else {
        problems.push(`${local ? local.text.slice(0, 40) : 'A memory'}: ${r.error}`);
        if (local) await store.putMemories([{ ...local, pending: false, failed: r.error }]);
      }
    }
    await store.dropOutbox(chunk.map((o) => o.seq));
    sent += items.length;
  }
  const patches = (await store.outbox()).filter((o) => o.op === 'patch');
  for (const o of patches) {
    try {
      const res = await call(c, `/api/memories/${o.id}`, { method: 'PATCH', body: JSON.stringify(o.patch) });
      await store.putMemories([res.memory]);
      sent += 1;
    } catch (err) {
      if (err instanceof HubError && err.status === 0) throw err;
      problems.push(err instanceof Error ? err.message : 'A change was refused');
    }
    await store.dropOutbox([o.seq]);
  }
  return { sent, problems };
}

/**
 * Pull everything that changed on the hub since the last pull.
 * @param {HubConfig} c
 * @returns {Promise<number>} how many records came in
 */
export async function pull(c) {
  let cursor = (await store.getMeta('cursor')) || '';
  let total = 0;
  for (let page = 0; page < 200; page += 1) {
    const res = await call(c, `/api/sync?limit=500&cursor=${encodeURIComponent(cursor)}`);
    if (res.memories.length) await store.putMemories(res.memories);
    total += res.memories.length;
    cursor = res.cursor;
    await store.setMeta('cursor', cursor);
    if (!res.more) break;
  }
  await store.setMeta('lastSync', new Date().toISOString());
  return total;
}

/**
 * One full sync: upload the queue, then pull changes.
 * @returns {Promise<{state: HubState, message?: string, problems?: string[]}>}
 */
export async function sync() {
  const c = getConfig();
  if (!c) return { state: 'setup' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { state: 'offline' };
  try {
    const { problems } = await flush(c);
    await pull(c);
    return { state: 'synced', problems };
  } catch (err) {
    if (err instanceof HubError && (err.status === 401 || err.status === 403)) {
      return { state: 'auth', message: 'The hub refused the token' };
    }
    if (err instanceof HubError && err.status === 503) {
      return { state: 'unreachable', message: err.message };
    }
    return { state: 'unreachable', message: err instanceof Error ? err.message : 'Hub not reachable' };
  }
}
