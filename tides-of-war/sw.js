// Tides of War service worker. Its scope is this folder only, so other arcade games keep their own
// workers and caches. On update it deletes only its own old caches (prefix below), never another game's.
const PREFIX = 'tides-of-war-';
const CACHE = PREFIX + 'v10';
const SHELL = ['./', './index.html', './manifest.webmanifest', './vendor/three.module.min.js',
  './src/game.js', './src/ai.js', './src/ballistics.js', './src/buoyancy.js', './src/ocean.js', './src/physics.js',
  './src/sailing.js', './src/rpg.js', './src/fishing.js', './src/port.js', './src/audio.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const base = new URL('./', self.registration.scope).pathname;
  if (url.origin !== location.origin || !url.pathname.startsWith(base) || url.pathname.startsWith(base + 'tests/')) return;
  // The page itself comes from the network first so a new version shows up; the rest is cache-first.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  })));
});
