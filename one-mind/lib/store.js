// @ts-check
// The phone's own copy of every memory, in IndexedDB, plus a queue of changes
// waiting to upload. Everything here works with no network.

const DB_NAME = 'one-mind';
const DB_VERSION = 1;

/** @type {Promise<IDBDatabase> | null} */
let dbPromise = null;

/** @returns {Promise<IDBDatabase>} */
function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('memories')) db.createObjectStore('memories', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

/**
 * @template T
 * @param {string[]} stores
 * @param {IDBTransactionMode} mode
 * @param {(tx: IDBTransaction) => T | Promise<T>} fn
 * @returns {Promise<T>}
 */
async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    /** @type {T} */
    let out;
    Promise.resolve(fn(t)).then((v) => {
      out = v;
    }, reject);
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

/**
 * @template T
 * @param {IDBRequest<T>} req
 * @returns {Promise<T>}
 */
function done(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** @returns {Promise<any[]>} */
export function allMemories() {
  return tx(['memories'], 'readonly', (t) => done(t.objectStore('memories').getAll()));
}

/** @param {string} id */
export function getMemory(id) {
  return tx(['memories'], 'readonly', (t) => done(t.objectStore('memories').get(id)));
}

/** @param {any[]} list */
export function putMemories(list) {
  return tx(['memories'], 'readwrite', (t) => {
    const s = t.objectStore('memories');
    for (const m of list) s.put(m);
  });
}

/** @param {string} id */
export function deleteMemory(id) {
  return tx(['memories'], 'readwrite', (t) => {
    t.objectStore('memories').delete(id);
  });
}

/**
 * Save memories made on this phone and queue them for upload, in one step.
 * @param {any[]} list
 */
export function addLocal(list) {
  return tx(['memories', 'outbox'], 'readwrite', (t) => {
    const ms = t.objectStore('memories');
    const ob = t.objectStore('outbox');
    for (const m of list) {
      ms.put(m);
      ob.add({ op: 'create', localId: m.id, at: new Date().toISOString() });
    }
  });
}

/**
 * Change a memory here and queue the change. A change to a memory that hasn't
 * uploaded yet simply rides along with its create.
 * @param {any} memory the memory after the change
 * @param {Record<string, string>} patch
 */
export function patchLocal(memory, patch) {
  return tx(['memories', 'outbox'], 'readwrite', (t) => {
    t.objectStore('memories').put(memory);
    if (!memory.pending) t.objectStore('outbox').add({ op: 'patch', id: memory.id, patch, at: new Date().toISOString() });
  });
}

/** @returns {Promise<any[]>} */
export function outbox() {
  return tx(['outbox'], 'readonly', (t) => done(t.objectStore('outbox').getAll()));
}

/** @param {number[]} seqs */
export function dropOutbox(seqs) {
  return tx(['outbox'], 'readwrite', (t) => {
    const s = t.objectStore('outbox');
    for (const q of seqs) s.delete(q);
  });
}

/**
 * Swap a phone-made memory for the hub's saved copy.
 * @param {string} localId
 * @param {any} memory
 */
export function replaceLocal(localId, memory) {
  return tx(['memories'], 'readwrite', (t) => {
    const s = t.objectStore('memories');
    s.delete(localId);
    s.put(memory);
  });
}

/**
 * @param {string} key
 * @returns {Promise<any>}
 */
export function getMeta(key) {
  return tx(['meta'], 'readonly', (t) => done(t.objectStore('meta').get(key)));
}

/**
 * @param {string} key
 * @param {any} value
 */
export function setMeta(key, value) {
  return tx(['meta'], 'readwrite', (t) => {
    t.objectStore('meta').put(value, key);
  });
}

export function clearAll() {
  return tx(['memories', 'outbox', 'meta'], 'readwrite', (t) => {
    t.objectStore('memories').clear();
    t.objectStore('outbox').clear();
    t.objectStore('meta').clear();
  });
}
