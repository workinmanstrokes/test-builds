/* Fresh files when the network answers quickly, the saved copy when it is slow or absent. Raise NAME with every release. */
var NAME = 'marrow-ridge-v8';
var FILES = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'js/util.js', 'js/map.js', 'js/data.js', 'js/game.js', 'js/store.js', 'js/audio.js', 'js/ground.js', 'js/render.js', 'js/input.js', 'js/scene.js', 'js/main.js'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(NAME).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n.indexOf('marrow-ridge-') === 0 && n !== NAME; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  var saved = function () { return caches.match(e.request, { ignoreSearch: true }); };
  var net = fetch(e.request).then(function (r) { if (r.ok) { var c = r.clone(); caches.open(NAME).then(function (q) { q.put(e.request, c); }); } return r; });
  var late = new Promise(function (ok) { setTimeout(ok, 2500); }).then(saved);
  /* whichever is usable first; if the wait finds nothing saved, stay with the network */
  e.respondWith(Promise.race([net.catch(saved), late]).then(function (r) { return r || net; }));
});
