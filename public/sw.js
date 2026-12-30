const CACHE = 'qb-static-v6';
const PRECACHE = [
  '/',
  '/mushaf/',
  '/the-quranic-library/',
  '/assets/css/style.css',
  '/assets/css/media.css',
  '/assets/js/enhancements.js',
  '/assets/js/mushaf.js',
  '/assets/img/logo.avif',
  '/assets/img/icon-192.png',
  '/assets/img/icon-512.png',
  '/manifest.webmanifest'
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const isAsset = /\.(?:png|svg|avif|webp|jpg|jpeg|gif|ico|woff2?|mp3)(?:\?|$)/i.test(url.pathname);
  // Cache-first for heavy static media/fonts; network-first for HTML/CSS/JS so updates appear.
  if (isAsset) {
    event.respondWith(caches.match(req).then((cached) => {
      const fetchAndCache = fetch(req).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => cached);
      return cached || fetchAndCache;
    }));
    return;
  }
  event.respondWith(fetch(req).then((res) => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((c) => c || caches.match('/mushaf/'))));
});
