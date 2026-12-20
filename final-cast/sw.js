// Offline cache for the web/PWA build (not used inside the Android app).
// Game files (pages, scripts, manifest) are fetched network-first, so an installed copy picks up a new build
// on its next launch without anyone bumping CACHE. The cached copy is used offline, or when the network takes
// longer than NET_WAIT. Fonts and icons never change, so they come from the cache first.
var CACHE='final-cast-v8';
// Every game on the arcade site shares one cache storage, so only clear this game's own old caches.
var OWN=CACHE.slice(0,CACHE.lastIndexOf('-')+1);
var FILES=['./','index.html','portal.js','js/config.js','js/ads.js','telemetry.js','privacy.html','manifest.webmanifest','fonts/pixelify.woff2','fonts/atkinson-400.woff2','fonts/atkinson-700.woff2','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png'];
var NET_WAIT=3000;
self.addEventListener('install',function(e){e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(FILES.map(function(u){return new Request(u,{cache:'reload'})}))}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(n){return n.indexOf(OWN)===0&&n!==CACHE}).map(function(n){return caches.delete(n)}))}).then(function(){return self.clients.claim()}))});
function fromCache(req){return caches.open(CACHE).then(function(c){return c.match(req,{ignoreSearch:req.mode==='navigate'})})}
function networkFirst(req){
  var net=fetch(req).then(function(r){
    if(r&&r.ok){var copy=r.clone();caches.open(CACHE).then(function(c){return c.put(req,copy)}).catch(function(){})}
    return r;
  });
  var offline=net.catch(function(){return fromCache(req).then(function(r){return r||Promise.reject(new Error('offline'))})});
  var slow=new Promise(function(res){setTimeout(res,NET_WAIT)}).then(function(){return fromCache(req).then(function(r){return r||offline})});
  return Promise.race([offline,slow]);
}
function cacheFirst(req){return fromCache(req).then(function(r){return r||fetch(req)})}
self.addEventListener('fetch',function(e){
  var req=e.request;if(req.method!=='GET')return;
  var url=new URL(req.url);if(url.origin!==self.location.origin)return; // third-party requests go straight to the network
  var fresh=req.mode==='navigate'||/(\/|\.html|\.js|\.webmanifest)$/.test(url.pathname);
  e.respondWith(fresh?networkFirst(req):cacheFirst(req));
});
