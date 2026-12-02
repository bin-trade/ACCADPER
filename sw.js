/* ACCAD PERCEPTION — service worker : l'application s'ouvre sans réseau.
   (Les opérations métier sont dans IndexedDB, jamais dans ce cache.) Changer CACHE à chaque mise à jour publiée. */
const CACHE = 'accadp-perception-1.0.0';
const FILES = ['./', 'index.html', 'offline.html', 'manifest.json', 'app.js', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable-512.png',
  '../shared/app.css', '../shared/config.js', '../shared/core.js', '../shared/sync.js', '../shared/receipt.js', '../shared/vendor/qrcode.js', '../shared/assets/logo-accad.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('accadp-perception-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return; // l'API (autre domaine) n'est jamais mise en cache
  e.respondWith(fetch(r).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then((c) => c || (r.mode === 'navigate' ? caches.match('./').then((i) => i || caches.match('offline.html')) : Response.error()))));
});
