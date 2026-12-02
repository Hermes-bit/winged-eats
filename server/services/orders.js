'use strict';

const crypto = require('crypto');
const { DELIVERY, PICKUP, DEFAULT_COMMISSION_RATE, PICKUP_CODE_DIGITS } = require('../config');
const { distanceKm, deliveryFee } = require('./geo');
const { ApiError } = require('../errors');
const { isReceiving, isItemAvailable } = require('./catalog');
const photos = require('./profile-photos');
const { badgesOf } = require('./badges');
const { courierRating } = require('./ratings');

// Commande prête (READY) :
// - retrait : remise au client au comptoir → DELIVERED ;
// - livraison par le livreur du restaurant (sans application) → DELIVERED ;
// - livraison par un livreur Winged Eats → IN_DELIVERY ; c'est lui qui confirme ensuite la remise
//   (DELIVERED) avec le code du client, depuis son espace livreur.
const TRANSITIONS = {
  PENDING: ['ACCEPTED', 'REFUSED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['IN_DELIVERY', 'DELIVERED'],
  IN_DELIVERY: ['DELIVERED'],
};
const ACTIVE_STATUSES = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'IN_DELIVERY'];
// Statuts pendant lesquels un livreur Winged Eats suit la commande (position visible du client).
const COURIER_STATUSES = ['ACCEPTED', 'PREPARING', 'READY', 'IN_DELIVERY'];
const FULFILLMENTS = ['DELIVERY', 'PICKUP'];
const TRAIL_POINTS = 400;
const MAX_QUANTITY = 20;
const MAX_LINES = 30;

// Numéro burkinabè (l'application ne sert que le Burkina Faso pour le moment) : 8 chiffres, écrits
// avec ou sans indicatif : « 70 12 34 56 », « +226 70 12 34 56 », « 00226 70123456 », « 226 70-12-34-56 ».
// Un autre indicatif (+33…) est refusé. Résultat : « +22670123456 », ou null.
function normalizePhone(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const text = String(raw).trim();
  if (!text || text.length > 32 || /[^\d\s.()+\-/]/.test(text)) return null;
  const compact = text.replace(/[\s.()\-/]/g, '');
  if (compact.indexOf('+') > 0 || (compact.match(/\+/g) || []).length > 1) return null;
  let digits = compact.replace('+', '');
  if (digits.length === 13 && digits.startsWith('00226')) digits = digits.slice(5);
  else if (digits.length === 11 && digits.startsWith('226')) digits = digits.slice(3);
  else if (compact.startsWith('+')) return null;
  return /^\d{8}$/.test(digits) ? `+226${digits}` : null;
}
const PHONE_HELP = 'Numéro burkinabè invalide : 8 chiffres, avec ou sans +226 ou 00226';

function requireText(value, field, max) {
  if (typeof value !== 'string' || value.trim() === '' || value.trim().length > max) {
    throw new ApiError(400, `Champ invalide : ${field}`);
  }
  return value.trim();
}

function requireCoordinates(body) {
  const lat = Number(body.latitude);
  const lon = Number(body.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new ApiError(400, 'Coordonnées GPS invalides');
  }
  return { latitude: lat, longitude: lon };
}

// Livreur Winged Eats affecté : identité, véhicule, position en direct et (pour le client) trajet parcouru.
// Son numéro n'est donné qu'au restaurant (`phone`) : le client le joint dans l'application.
function courierInfo(db, row, { trail = false, phone = false } = {}) {
  if (!row.courier_id) return null;
  const c = db.prepare('SELECT name, phone, vehicle, verified, plan, latitude, longitude, heading, position_at FROM couriers WHERE id = ?').get(row.courier_id);
  if (!c) return null;
  const info = {
    name: c.name, ...(phone ? { phone: c.phone } : {}), vehicle: c.vehicle, badges: badgesOf(c), assigned_at: row.courier_assigned_at, picked_up_at: row.picked_up_at, position: null,
    // Arrivé au point du client ; client signalé injoignable (le livreur l'attend).
    arrived_at: row.arrived_at || null, unreachable_at: row.unreachable_at || null,
    rating: courierRating(db, row.courier_id),
    // Photo du livreur : le client la voit avec sa commande (pour le reconnaître à la remise).
    photo_url: photos.photoUrl(db, photos.KINDS.COURIER, row.courier_id),
  };
  // La position n'est partagée que pendant la course.
  if (COURIER_STATUSES.includes(row.status) && c.latitude !== null && c.longitude !== null) {
    info.position = { latitude: c.latitude, longitude: c.longitude, heading: c.heading, at: c.position_at };
  }
  if (trail) {
    info.trail = COURIER_STATUSES.includes(row.status)
      ? db.prepare(`SELECT latitude, longitude FROM (SELECT id, latitude, longitude FROM courier_positions WHERE order_id = ?
          ORDER BY id DESC LIMIT ${TRAIL_POINTS}) ORDER BY id`).all(row.id).map((p) => [p.latitude, p.longitude])
      : [];
  }
  return info;
}

function formatOrder(db, row, { internal = false } = {}) {
  const items = db.prepare(`SELECT item_name, unit_price, quantity, options_label, line_total
    FROM order_items WHERE order_id = ? ORDER BY id`).all(row.id);
  const restaurant = db.prepare('SELECT name, quartier, address_hint, latitude, longitude, prep_minutes FROM restaurants WHERE id = ?').get(row.restaurant_id);
  const order = {
    id: row.id,
    restaurant_id: row.restaurant_id,
    fulfillment: row.fulfillment,
    status: row.status,
    customer_name: row.customer_name,
    latitude: row.latitude,
    longitude: row.longitude,
    repere: row.repere,
    note: row.note,
    distance_km: row.distance_km,
    subtotal: row.subtotal,
    delivery_fee: row.delivery_fee,
    total: row.total,
    payment_method: row.payment_method,
    pickup_code: row.pickup_code,
    created_at: row.created_at,
    updated_at: row.updated_at,
    accepted_at: row.accepted_at,
    items,
    // Position du restaurant : point de départ de la course sur la carte de suivi ; et son logo.
    restaurant: restaurant ? { ...restaurant, logo_url: photos.photoUrl(db, photos.KINDS.RESTAURANT, row.restaurant_id) } : null,
    courier: courierInfo(db, row, { trail: !internal, phone: internal }),
    // Livraison acceptée par le restaurant, mais aucun livreur Winged Eats ne l'a encore prise.
    searching_courier: row.fulfillment === 'DELIVERY' && !row.courier_id && ['ACCEPTED', 'PREPARING', 'READY'].includes(row.status),
  };
  if (internal) {
    order.commission = row.commission;
    order.net_to_restaurant = row.subtotal - row.commission;
    order.customer_phone = row.customer_phone;
  }
  return order;
}

function getOrderRow(db, id) {
  return db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
}

function createOrder(db, body) {
  const restaurantId = Number(body.restaurant_id);
  if (!Number.isInteger(restaurantId)) throw new ApiError(400, 'restaurant_id invalide');

  // Livraison à domicile par défaut (compatibilité avec les anciennes versions de l'application).
  const fulfillment = body.fulfillment === undefined ? 'DELIVERY' : body.fulfillment;
  if (!FULFILLMENTS.includes(fulfillment)) throw new ApiError(400, 'Mode de commande invalide (DELIVERY ou PICKUP)');
  const isPickup = fulfillment === 'PICKUP';

  const customerName = requireText(body.customer_name, 'customer_name', 80);
  const phone = normalizePhone(body.customer_phone);
  if (!phone) throw new ApiError(400, PHONE_HELP);
  // Repère facultatif (anciennes versions de l'application) : le livreur a le point exact sur la carte.
  const repere = !isPickup && typeof body.repere === 'string' ? body.repere.trim().slice(0, 200) : '';
  const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 300) : null;
  const point = requireCoordinates(body);

  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > MAX_LINES) {
    throw new ApiError(400, 'Le panier doit contenir entre 1 et 30 lignes');
  }

  const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(restaurantId);
  if (!restaurant) throw new ApiError(404, 'Restaurant introuvable');
  // Fermé = interrupteur sur « Fermé », ou personne de connecté pour recevoir la commande
  // (sauf restaurant de test ouvert 24h/24).
  if (!isReceiving(restaurant)) throw new ApiError(409, 'Restaurant fermé pour le moment');
  if (isPickup && restaurant.pickup_enabled !== 1) throw new ApiError(409, 'Ce restaurant ne propose pas le retrait sur place');
  if (!isPickup && restaurant.delivery_enabled !== 1) throw new ApiError(409, 'Ce restaurant ne propose pas la livraison');

  const km = distanceKm(point.latitude, point.longitude, restaurant.latitude, restaurant.longitude);
  if (!isPickup && km > DELIVERY.maxRadiusKm) {
    throw new ApiError(422, `Hors zone de livraison (maximum ${DELIVERY.maxRadiusKm} km). Le retrait sur place reste possible.`);
  }
  if (isPickup && km > PICKUP.maxRadiusKm) {
    throw new ApiError(422, `Restaurant trop éloigné pour un retrait (plus de ${PICKUP.maxRadiusKm} km)`);
  }

  // Les prix sont toujours recalculés ici : le client ne transmet jamais de montant.
  const lines = body.items.map((line) => {
    const itemId = Number(line.item_id);
    const quantity = Number(line.quantity);
    if (!Number.isInteger(itemId)) throw new ApiError(400, 'item_id invalide');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      throw new ApiError(400, `Quantité invalide (1 à ${MAX_QUANTITY})`);
    }
    const selectedIds = [...new Set(Array.isArray(line.option_ids) ? line.option_ids.map(Number) : [])];

    const item = db.prepare('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ? AND archived = 0').get(itemId, restaurantId);
    if (!item) throw new ApiError(400, `Article ${itemId} absent de ce restaurant`);
    if (!isItemAvailable(item)) throw new ApiError(409, `${item.name} est indisponible pour le moment`);

    const groups = db.prepare('SELECT * FROM option_groups WHERE item_id = ?').all(itemId);
    const options = db.prepare(`SELECT o.* FROM options o JOIN option_groups g ON g.id = o.group_id
      WHERE g.item_id = ?`).all(itemId);

    const chosen = selectedIds.map((optId) => {
      const opt = options.find((o) => o.id === optId);
      if (!opt) throw new ApiError(400, `Option ${optId} invalide pour ${item.name}`);
      return opt;
    });

    for (const g of groups) {
      const count = chosen.filter((o) => o.group_id === g.id).length;
      if (g.required === 1 && count === 0) throw new ApiError(400, `Choix obligatoire : ${g.name} (${item.name})`);
      if (count > g.max_choices) throw new ApiError(400, `Trop de choix pour ${g.name} (${item.name})`);
    }

    const unitPrice = item.price + chosen.reduce((sum, o) => sum + o.price_delta, 0);
    return {
      item_id: item.id,
      item_name: item.name,
      unit_price: unitPrice,
      quantity,
      options_label: chosen.map((o) => o.name).join(' + '),
      line_total: unitPrice * quantity,
    };
  });

  const subtotal = lines.reduce((sum, l) => sum + l.line_total, 0);
  const fee = isPickup ? 0 : deliveryFee(km, DELIVERY);
  const rate = restaurant.commission_rate ?? DEFAULT_COMMISSION_RATE;
  const commission = Math.round(subtotal * rate);
  const pickupCode = String(crypto.randomInt(0, 10 ** PICKUP_CODE_DIGITS)).padStart(PICKUP_CODE_DIGITS, '0');
  // Clé secrète remise au seul téléphone du client : elle ouvre la messagerie et les appels avec le livreur.
  const customerKey = crypto.randomBytes(18).toString('base64url');

  db.exec('BEGIN');
  try {
    const orderId = Number(db.prepare(`INSERT INTO orders
      (restaurant_id, fulfillment, customer_name, customer_phone, latitude, longitude, repere, note, distance_km,
       subtotal, delivery_fee, total, commission, pickup_code, customer_key_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      restaurantId, fulfillment, customerName, phone, point.latitude, point.longitude, repere, note,
      Math.round(km * 100) / 100, subtotal, fee, subtotal + fee, commission, pickupCode, keyHash(customerKey),
    ).lastInsertRowid);

    const insertLine = db.prepare(`INSERT INTO order_items
      (order_id, item_id, item_name, unit_price, quantity, options_label, line_total)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
    for (const l of lines) {
      insertLine.run(orderId, l.item_id, l.item_name, l.unit_price, l.quantity, l.options_label, l.line_total);
    }
    db.exec('COMMIT');
    return { ...formatOrder(db, getOrderRow(db, orderId)), customer_key: customerKey };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function getCustomerOrder(db, id, rawPhone) {
  const row = getOrderRow(db, id);
  const phone = normalizePhone(rawPhone);
  if (!row || !phone || row.customer_phone !== phone) throw new ApiError(404, 'Commande introuvable');
  return formatOrder(db, row);
}

const keyHash = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');

// Commande ouverte par la clé secrète du client (messagerie, appels, notifications).
function customerOrderRow(db, id, key) {
  const row = Number.isSafeInteger(id) ? getOrderRow(db, id) : null;
  if (!row || !row.customer_key_hash || typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(key)
    || !crypto.timingSafeEqual(Buffer.from(row.customer_key_hash), Buffer.from(keyHash(key)))) {
    throw new ApiError(404, 'Commande introuvable');
  }
  return row;
}

function cancelCustomerOrder(db, id, rawPhone) {
  const current = getCustomerOrder(db, id, rawPhone);
  if (current.status !== 'PENDING') {
    throw new ApiError(409, 'Commande déjà acceptée : annulation impossible');
  }
  db.prepare("UPDATE orders SET status = 'CANCELLED', updated_at = datetime('now') WHERE id = ?").run(id);
  return getCustomerOrder(db, id, rawPhone);
}

function listPartnerOrders(db, restaurantId) {
  const rows = db.prepare(`SELECT * FROM orders WHERE restaurant_id = ?
    ORDER BY (status IN (${ACTIVE_STATUSES.map(() => '?').join(',')})) DESC, id DESC LIMIT 100`)
    .all(restaurantId, ...ACTIVE_STATUSES);
  return rows.map((r) => formatOrder(db, r, { internal: true }));
}

function updatePartnerOrderStatus(db, restaurantId, id, nextStatus) {
  const row = getOrderRow(db, id);
  if (!row || row.restaurant_id !== restaurantId) throw new ApiError(404, 'Commande introuvable');
  const allowed = TRANSITIONS[row.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new ApiError(409, `Transition interdite : ${row.status} → ${nextStatus}`);
  }
  // Règles du restaurant face au livreur Winged Eats.
  if (nextStatus === 'IN_DELIVERY' && (row.fulfillment !== 'DELIVERY' || !row.courier_id)) {
    throw new ApiError(409, 'Aucun livreur Winged Eats n’a pris cette commande');
  }
  if (nextStatus === 'DELIVERED' && row.status === 'READY' && row.courier_id) {
    throw new ApiError(409, 'Un livreur a pris cette commande : remettez-la-lui, il confirmera la livraison avec le code du client');
  }
  if (nextStatus === 'DELIVERED' && row.status === 'IN_DELIVERY') {
    throw new ApiError(409, 'Le livreur confirme lui-même la livraison avec le code du client');
  }
  if (nextStatus === 'IN_DELIVERY') {
    db.prepare("UPDATE orders SET status = 'IN_DELIVERY', picked_up_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(id);
  } else if (nextStatus === 'ACCEPTED') {
    db.prepare("UPDATE orders SET status = 'ACCEPTED', accepted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(id);
  } else if (nextStatus === 'DELIVERED') {
    db.prepare("UPDATE orders SET status = 'DELIVERED', delivered_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(id);
  } else {
    db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(nextStatus, id);
  }
  return formatOrder(db, getOrderRow(db, id), { internal: true });
}

module.exports = {
  createOrder,
  getCustomerOrder,
  cancelCustomerOrder,
  listPartnerOrders,
  updatePartnerOrderStatus,
  normalizePhone,
  customerOrderRow,
  PHONE_HELP,
  formatOrder,
  getOrderRow,
  TRANSITIONS,
  COURIER_STATUSES,
};
