// Retro Emu service worker: the app shell is precached at install and served cache-first, so the app opens offline.
// 'reload' skips the HTTP cache so a stale page from the previous release is never stored under a new cache name.
// Lookups use this release's cache only (github.io shares one origin across repos).
// It stores ONLY the files listed below. It never caches anything it fetches later, so ROMs (picked from the
// device's files) and saved games (IndexedDB) can never end up in here.
// The build (scripts/precache.ts) fills in the file list and a content-derived version, so each release that
// changes any byte gets a new cache name and the previous one is deleted on activate.
const VERSION = 'cb7f93bb20';
const PREFIX = 'retro-emu-';
const CACHE = PREFIX + VERSION;
const SHELL = /*SHELL*/["assets/audio-worklet-BCLRwWuT.js","assets/audio-worklet-DKYk4y-r.js","assets/index-C0XKp0pd.css","assets/index-COcOBnvr.js","icons/icon.svg","index.html","manifest.webmanifest"]/*END*/;
const SCOPE = self.registration.scope;
const PAGE = new URL('index.html', SCOPE).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((p) => new Request(new URL(p, SCOPE).href, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;
  url.search = '';
  url.hash = '';
  // The scope root is the app page; a query on it (like ?audio=message) must still find it.
  const key = url.href === SCOPE ? PAGE : url.href;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(key).then((hit) => hit || (req.mode === 'navigate' ? cache.match(PAGE) : undefined)))
      .then((hit) => hit || fetch(req)),
  );
});
