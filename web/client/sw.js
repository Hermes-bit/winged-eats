'use strict';

// Service worker de l'application installée : l'interface s'ouvre même sans réseau.
// Stratégie « réseau d'abord » : on sert toujours la dernière version, le cache ne sert qu'hors connexion.
// Les appels /api/ (commandes, menus) ne sont jamais mis en cache.

const CACHE = 'winged-eats-v34';
const SHELL = [
  './', './index.html', './app.js?v=34', './auth.js?v=1', './osm-places.js?v=8', './open-map.js?v=6', './refinement.css?v=23',
  './search-images/blackened-chicken-with.webp',
  './card-grillades.svg', './card-africaine.svg', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  event.respondWith(fetch(req)
    .then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })
    .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html'))));
});
