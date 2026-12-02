'use strict';

// Service worker de l'application installée : l'interface s'ouvre même sans réseau.
// Stratégie « réseau d'abord » : on sert toujours la dernière version, le cache ne sert qu'hors connexion.
// Les appels /api/ (commandes, menus) ne sont jamais mis en cache.

const CACHE = 'winged-eats-v62';
const SHELL = [
  './', './index.html', './app.js?v=61', './talk.js?v=3', './auth.js?v=1', './osm-places.js?v=8', './open-map.js?v=8', './refinement.css?v=39',
  './search-images/blackened-chicken-with.webp',
  './card-grillades.svg', './card-africaine.svg', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/livreur-moto.png', './icons/livreur-voiture.png',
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

// Notifications (nouvelle commande, nouvelle course) : affichées même application fermée.
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* message illisible */ }
  event.waitUntil(self.registration.showNotification(data.title || 'Winged Eats', {
    body: data.body || '', tag: data.tag, renotify: Boolean(data.tag), requireInteraction: true,
    icon: './icons/icon-192.png', badge: './icons/icon-192.png', vibrate: [300, 120, 300, 120, 300],
    data: { url: data.url || '#/' },
  }));
});

// Toucher la notification ouvre l'application au bon écran (espace restaurateur ou livreur).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(`./${(event.notification.data && event.notification.data.url) || ''}`, self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.startsWith(self.registration.scope));
    if (open) { if ('navigate' in open) open.navigate(target).catch(() => {}); return open.focus(); }
    return self.clients.openWindow(target);
  }));
});
