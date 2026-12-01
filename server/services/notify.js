'use strict';

// Notifications Web Push : le restaurant est prévenu de chaque nouvelle commande, les livreurs proches
// de chaque livraison acceptée par un restaurant (et de nouveau si un livreur se désiste).
// Fonctionne téléphone verrouillé ou application fermée (Android ; iPhone avec l'application installée).
// Sans clés VAPID (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY), les notifications sont simplement désactivées.

const webpush = require('web-push');
const { ApiError } = require('../errors');
const { distanceKm } = require('./geo');
const { partnerPresent } = require('./catalog');

const NEAR_KM = 8;
const MAX_PER_OWNER = 5;

function validSubscription(sub) {
  if (!sub || typeof sub !== 'object' || typeof sub.endpoint !== 'string' || !sub.keys) return null;
  let url;
  try { url = new URL(sub.endpoint); } catch { return null; }
  const { p256dh, auth } = sub.keys;
  const b64 = /^[A-Za-z0-9_-]{8,200}={0,2}$/;
  if (url.protocol !== 'https:' || sub.endpoint.length > 1000 || !b64.test(p256dh || '') || !b64.test(auth || '')) return null;
  return { endpoint: sub.endpoint, p256dh, auth };
}

function createNotifier({ publicKey, privateKey, subject } = {}, { send = null } = {}) {
  const enabled = Boolean(publicKey && privateKey);
  const sender = send || ((sub, payload) => webpush.sendNotification(sub, payload, {
    vapidDetails: { subject: subject || 'https://hermes-bit.github.io/winged-eats/', publicKey, privateKey }, TTL: 600,
  }));

  async function deliver(db, rows, message, table = 'push_subscriptions') {
    if (!enabled || !rows.length) return 0;
    const payload = JSON.stringify(message);
    const results = await Promise.allSettled(rows.map((r) => sender({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload)));
    results.forEach((res, i) => {
      // Abonnement expiré ou révoqué par le téléphone : on l'oublie.
      const code = res.status === 'rejected' && res.reason && res.reason.statusCode;
      if (code === 404 || code === 410) db.prepare(`DELETE FROM ${table} WHERE endpoint = ?`).run(rows[i].endpoint);
    });
    return results.filter((r) => r.status === 'fulfilled').length;
  }
  const safely = (promise) => promise.catch((err) => { console.error('[notifications]', err.message); return 0; });

  return {
    enabled,
    publicKey: enabled ? publicKey : null,

    subscribe(db, role, ownerId, raw) {
      if (!enabled) throw new ApiError(503, 'Notifications non configurées sur ce serveur');
      const sub = validSubscription(raw);
      if (!sub) throw new ApiError(400, 'Abonnement aux notifications invalide');
      db.prepare(`INSERT INTO push_subscriptions (role, owner_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET role = excluded.role, owner_id = excluded.owner_id, p256dh = excluded.p256dh, auth = excluded.auth`)
        .run(role, ownerId, sub.endpoint, sub.p256dh, sub.auth);
      // Au plus quelques appareils par compte : on garde les plus récents.
      db.prepare(`DELETE FROM push_subscriptions WHERE role = ? AND owner_id = ? AND id NOT IN
        (SELECT id FROM push_subscriptions WHERE role = ? AND owner_id = ? ORDER BY id DESC LIMIT ${MAX_PER_OWNER})`).run(role, ownerId, role, ownerId);
      return { subscribed: true };
    },

    unsubscribe(db, role, ownerId, endpoint) {
      db.prepare('DELETE FROM push_subscriptions WHERE role = ? AND owner_id = ? AND endpoint = ?').run(role, ownerId, String(endpoint || ''));
      return { subscribed: false };
    },

    // Client : être prévenu des messages et des appels de son livreur pour cette commande.
    subscribeOrder(db, orderId, raw) {
      if (!enabled) throw new ApiError(503, 'Notifications non configurées sur ce serveur');
      const sub = validSubscription(raw);
      if (!sub) throw new ApiError(400, 'Abonnement aux notifications invalide');
      db.prepare(`INSERT INTO order_push (order_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?)
        ON CONFLICT(order_id, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`).run(orderId, sub.endpoint, sub.p256dh, sub.auth);
      db.prepare(`DELETE FROM order_push WHERE order_id = ? AND id NOT IN
        (SELECT id FROM order_push WHERE order_id = ? ORDER BY id DESC LIMIT ${MAX_PER_OWNER})`).run(orderId, orderId);
      return { subscribed: true };
    },

    // Message ou appel du livreur : téléphones du client pour cette commande.
    toCustomer(db, orderId, message) {
      const rows = db.prepare('SELECT * FROM order_push WHERE order_id = ?').all(orderId);
      return safely(deliver(db, rows, { url: `#/order/${orderId}`, ...message }, 'order_push'));
    },

    // Message ou appel du client : téléphones du livreur.
    toCourier(db, courierId, message) {
      const rows = db.prepare("SELECT * FROM push_subscriptions WHERE role = 'COURIER' AND owner_id = ?").all(courierId);
      return safely(deliver(db, rows, { url: '#/pro/livreur', ...message }));
    },

    // Nouvelle commande : tous les appareils du restaurant.
    newOrder(db, order) {
      const rows = db.prepare("SELECT * FROM push_subscriptions WHERE role = 'RESTAURANT' AND owner_id = ?").all(order.restaurant_id);
      const count = order.items.reduce((n, it) => n + it.quantity, 0);
      return safely(deliver(db, rows, {
        title: `Nouvelle commande n°${order.id}`,
        body: `${count} article${count > 1 ? 's' : ''} · ${order.total} F · ${order.fulfillment === 'PICKUP' ? 'À emporter' : 'Livraison'}. Acceptez-la vite.`,
        url: '#/pro/restaurant', tag: `order-${order.id}`,
      }));
    },

    // Livraison à prendre : livreurs en ligne, avec une position connue, à moins de 8 km du restaurant.
    deliveryAvailable(db, orderId, { exceptCourierId = null } = {}) {
      const o = db.prepare(`SELECT o.id, o.delivery_fee, o.courier_id, o.fulfillment, r.name, r.latitude, r.longitude
        FROM orders o JOIN restaurants r ON r.id = o.restaurant_id WHERE o.id = ?`).get(orderId);
      if (!o || o.fulfillment !== 'DELIVERY' || o.courier_id) return Promise.resolve(0);
      const couriers = db.prepare(`SELECT id, latitude, longitude, last_seen_at FROM couriers
        WHERE is_online = 1 AND latitude IS NOT NULL AND id IS NOT ?`).all(exceptCourierId)
        .filter((c) => partnerPresent(c.last_seen_at) && distanceKm(c.latitude, c.longitude, o.latitude, o.longitude) <= NEAR_KM)
        .filter((c) => !db.prepare('SELECT 1 FROM courier_declines WHERE order_id = ? AND courier_id = ?').get(o.id, c.id));
      if (!couriers.length) return Promise.resolve(0);
      const rows = db.prepare(`SELECT * FROM push_subscriptions WHERE role = 'COURIER' AND owner_id IN (${couriers.map(() => '?').join(',')})`)
        .all(...couriers.map((c) => c.id));
      return safely(deliver(db, rows, {
        title: 'Nouvelle course près de vous',
        body: `${o.name.replace(/\s*\(démo\)\s*$/i, '')} · ${o.delivery_fee} F à gagner. Le premier qui accepte l’obtient.`,
        url: '#/pro/livreur', tag: `course-${o.id}`,
      }));
    },
  };
}

module.exports = { createNotifier, validSubscription };
