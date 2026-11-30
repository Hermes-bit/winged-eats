'use strict';

const { DELIVERY, PICKUP, PARTNER_PRESENCE_MINUTES } = require('../config');
const { distanceKm, deliveryFee } = require('./geo');

// Date SQLite (« AAAA-MM-JJ HH:MM:SS », UTC) → millisecondes.
const sqlTime = (s) => (s ? Date.parse(`${String(s).replace(' ', 'T')}Z`) : NaN);

// L'espace restaurateur a-t-il été actif récemment ? C'est la preuve que quelqu'un verra la commande.
function partnerPresent(lastSeenAt, minutes = PARTNER_PRESENCE_MINUTES, now = Date.now()) {
  if (!minutes) return true;
  const t = sqlTime(lastSeenAt);
  return Number.isFinite(t) && now - t <= minutes * 60000;
}

// Ouvert pour les clients = interrupteur sur « Ouvert » ET restaurateur connecté.
const isReceiving = (row) => row.is_open === 1 && partnerPresent(row.last_seen_at);

function listRestaurants(db, origin) {
  const rows = db.prepare(`SELECT id, name, category, quartier, address_hint, latitude, longitude,
      opening_hours, prep_minutes, is_open, delivery_enabled, pickup_enabled, last_seen_at FROM restaurants ORDER BY name`).all();

  const result = rows.map((r) => {
    const restaurant = {
      id: r.id,
      name: r.name,
      category: r.category,
      quartier: r.quartier,
      address_hint: r.address_hint,
      // Position publique de l'établissement : sert aux repères de l'écran Carte.
      latitude: r.latitude,
      longitude: r.longitude,
      opening_hours: r.opening_hours,
      prep_minutes: r.prep_minutes,
      is_open: isReceiving(r),
      delivery_enabled: r.delivery_enabled === 1,
      pickup_enabled: r.pickup_enabled === 1,
    };
    if (origin) {
      const km = distanceKm(origin.latitude, origin.longitude, r.latitude, r.longitude);
      restaurant.distance_km = Math.round(km * 10) / 10;
      restaurant.in_delivery_zone = restaurant.delivery_enabled && km <= DELIVERY.maxRadiusKm;
      restaurant.delivery_fee = deliveryFee(km, DELIVERY);
      restaurant.pickup_available = restaurant.pickup_enabled && km <= PICKUP.maxRadiusKm;
    }
    return restaurant;
  });

  if (origin) result.sort((a, b) => a.distance_km - b.distance_km);
  return result;
}

// Menu d'un restaurant. Côté client : plats et rubriques retirés cachés, rubriques vides omises,
// « is_open » = ouvert ET restaurateur connecté. Côté restaurateur (`partner`) : rubriques vides
// gardées et « is_open » = position de son interrupteur.
function getRestaurantMenu(db, restaurantId, { partner = false } = {}) {
  const restaurant = db.prepare(`SELECT id, name, category, quartier, address_hint, latitude, longitude, opening_hours,
      prep_minutes, is_open, delivery_enabled, pickup_enabled, last_seen_at FROM restaurants WHERE id = ?`).get(restaurantId);
  if (!restaurant) return null;

  const categories = db.prepare('SELECT id, name FROM menu_categories WHERE restaurant_id = ? AND archived = 0 ORDER BY position, id')
    .all(restaurantId);
  const items = db.prepare(`SELECT id, category_id, name, description, price, available
      FROM menu_items WHERE restaurant_id = ? AND archived = 0 ORDER BY id`).all(restaurantId);
  const groups = db.prepare(`SELECT g.id, g.item_id, g.name, g.required, g.max_choices
      FROM option_groups g JOIN menu_items i ON i.id = g.item_id
      WHERE i.restaurant_id = ? AND i.archived = 0 ORDER BY g.id`).all(restaurantId);
  const options = db.prepare(`SELECT o.id, o.group_id, o.name, o.price_delta
      FROM options o JOIN option_groups g ON g.id = o.group_id
      JOIN menu_items i ON i.id = g.item_id WHERE i.restaurant_id = ? AND i.archived = 0 ORDER BY o.id`).all(restaurantId);

  const groupsByItem = new Map();
  for (const g of groups) {
    const list = groupsByItem.get(g.item_id) || [];
    list.push({
      id: g.id,
      name: g.name,
      required: g.required === 1,
      max_choices: g.max_choices,
      options: options
        .filter((o) => o.group_id === g.id)
        .map((o) => ({ id: o.id, name: o.name, price_delta: o.price_delta })),
    });
    groupsByItem.set(g.item_id, list);
  }

  const { last_seen_at: lastSeen, ...pub } = restaurant;
  const menu = {
    ...pub,
    is_open: partner ? restaurant.is_open === 1 : isReceiving(restaurant),
    delivery_enabled: restaurant.delivery_enabled === 1,
    pickup_enabled: restaurant.pickup_enabled === 1,
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      items: items
        .filter((i) => i.category_id === c.id)
        .map((i) => ({
          id: i.id,
          name: i.name,
          description: i.description,
          price: i.price,
          available: i.available === 1,
          option_groups: groupsByItem.get(i.id) || [],
        })),
    })).filter((c) => partner || c.items.length > 0),
  };
  if (partner) menu.last_seen_at = lastSeen;
  return menu;
}

module.exports = { listRestaurants, getRestaurantMenu, partnerPresent, isReceiving };
