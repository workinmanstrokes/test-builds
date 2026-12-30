// AI Lounge on the arcade. Scope is this folder only, and it touches only caches named ai-lounge-*,
// so it never clears or answers for another arcade game. cloud/scripts/arcade-sync.sh copies this file to the
// arcade and sets VERSION, bumping it whenever the app shell changes so phones pick up the new app.
// App shell is cache-first; sessions, storylines and sandbox runs and scenarios are network-first so new ones
// show up, with the cache as the offline fallback.
const VERSION = 'ai-lounge-v5';
const SHELL = ['./', './index.html', './app.css', './app.js', './sandbox/engine.js', './sandbox/ui.js', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ai-lounge-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const fromCache = (req) => caches.open(VERSION).then((c) => c.match(req, { ignoreSearch: true }));
const fresh = (p) => p.includes('/sessions/') || p.endsWith('/storylines.json') || p.includes('/sandbox/runs/') || p.includes('/sandbox/scenarios/');
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;
  if (fresh(url.pathname)) {
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(() => fromCache(e.request)));
    return;
  }
  e.respondWith(fromCache(e.request).then((hit) => hit || fetch(e.request).then((r) => {
    if (r.ok && /\.(png|svg|css|js|webmanifest)$/.test(url.pathname)) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => fromCache('./index.html'))));
});
