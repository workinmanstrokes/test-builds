// Diddlerrr Arcade · Every Repo service worker.
// Its scope is this folder only, so the games elsewhere on the site keep their own workers and caches.
// Pages and the catalog load from the network first so updates arrive; everything else is cache-first.
// On update it deletes only this arcade's own old caches (prefix below), never another game's.
const PREFIX = 'diddlerrr-play-';
const CACHE = PREFIX + 'v3';
const SHELL = ['./', './index.html', './app.css', './app.js', './catalog.json', './manifest.webmanifest',
  './unbounded.woff2', './outfit.woff2', './icons/mark.svg', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
const put = (req, res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;
  const fresh = req.mode === 'navigate' || /\/(catalog\.json|app\.js|app\.css)$/.test(url.pathname) || url.pathname.endsWith('/');
  if (fresh) { e.respondWith(fetch(req).then(r => put(req, r)).catch(() => caches.match(req, { ignoreSearch: true }).then(h => h || caches.match('./')))); return; }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => put(req, r))));
});
