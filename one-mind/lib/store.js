// @ts-check
// The phone's own copy of every memory, in IndexedDB. It is the backup that
// keeps One Mind working when Hindsight can't be reached. A memory changed on
// the phone carries `dirty` (its words, about or kind need saving) or
// `stateDirty` (it was marked outdated or restored) until Hindsight has it.

const DB_NAME = 'one-mind';
const DB_VERSION = 2;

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
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      // 0.1 kept an upload queue; changes now live on the memories themselves.
      if (db.objectStoreNames.contains('outbox')) db.deleteObjectStore('outbox');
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

/**
 * Replace records in one step: delete some ids, put some records.
 * @param {string[]} remove
 * @param {any[]} put
 */
export function swap(remove, put) {
  return tx(['memories'], 'readwrite', (t) => {
    const s = t.objectStore('memories');
    for (const id of remove) s.delete(id);
    for (const m of put) s.put(m);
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
  return tx(['memories', 'meta'], 'readwrite', (t) => {
    t.objectStore('memories').clear();
    t.objectStore('meta').clear();
  });
}
