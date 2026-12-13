/* Версия кэша = cache-bust. При релизе подними вместе с ?v= в index.html. */
const VERSION = '1.0.21';
const CACHE = `split-money-travel-v${VERSION}`;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  `./styles.css?v=${VERSION}`,
  `./js/app.js?v=${VERSION}`,
  './js/app.js',
  './js/backup.js',
  './js/calc.js',
  './js/currency.js',
  './js/format.js',
  './js/icons.js',
  './js/i18n.js',
  './js/money.js',
  './js/render.js',
  './js/state.js',
  './js/viewport.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(event.request).then((hit) => {
      if (hit) return hit;
      return fetch(event.request)
        .then((res) => res)
        .catch(() => caches.match('./index.html'));
    }),
  );
});
