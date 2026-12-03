// Offline support: the app shell and game data are cached on first visit, so the game starts without a network.
// __BUILD__ is replaced with a build id by vite.config.js, so each release gets a fresh cache.
const CACHE = 'podilsk-__BUILD__';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('podilsk-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // weather API etc. go to the network as usual
  if (req.mode === 'navigate') {
    // the page: fresh when online, cached when offline
    e.respondWith(fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put('./index.html', copy));
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  // scripts, data, sounds: cached copy at once, refreshed in the background
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req);
    // revalidate with the server, not the 10-minute HTTP cache
    const net = fetch(req, { cache: 'no-cache' }).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
    if (hit) { net.catch(() => {}); return hit; }
    return net;
  }));
});
