'use strict';

// Notes du client après la livraison :
// - le livreur, tout de suite (étoiles, mots-clés, commentaire facultatif) ;
// - le repas du restaurant, une fois goûté : 45 minutes après la livraison (entre 30 min et 1 h), un
//   message le demande au client (notification), et l'application le lui propose aussi.
// Les moyennes apparaissent sur la page du restaurant, sur la carte du livreur et dans les espaces pro.

const { ApiError } = require('../errors');

const TAGS = {
  COURIER: ['Rapide', 'Aimable', 'Commande intacte', 'M’a bien trouvé', 'En retard', 'Commande abîmée'],
  FOOD: ['Délicieux', 'Bien chaud', 'Copieux', 'Bien emballé', 'Froid', 'Pas assez'],
};
const FOOD_OPEN_MIN = 30; // le repas se note à partir de 30 min après la livraison…
const FOOD_ASK_MIN = 45; // …et le message est envoyé au bout de 45 min
const FOOD_ASK_MAX_H = 24; // au-delà, plus de message (trop tard pour s'en souvenir)
const sqlTime = (s) => (s ? Date.parse(`${String(s).replace(' ', 'T')}Z`) : NaN);
const round1 = (n) => Math.round(n * 10) / 10;

function parse(target, body) {
  const b = body || {};
  const stars = Number(b.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new ApiError(400, 'Note : de 1 à 5 étoiles');
  const tags = Array.isArray(b.tags) ? [...new Set(b.tags)] : [];
  if (tags.length > 4 || tags.some((t) => !TAGS[target].includes(t))) throw new ApiError(400, 'Mots-clés inconnus');
  let comment = null;
  if (b.comment !== undefined && b.comment !== null && String(b.comment).trim()) {
    if (typeof b.comment !== 'string' || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(b.comment)) throw new ApiError(400, 'Commentaire invalide');
    comment = b.comment.trim().replace(/\s+/g, ' ');
    if (comment.length > 300) throw new ApiError(400, 'Commentaire : 300 caractères au plus');
  }
  return { stars, tags: tags.length ? tags.join('|') : null, comment };
}

const ensureRow = (db, order) => db.prepare('INSERT OR IGNORE INTO order_ratings (order_id, restaurant_id, courier_id) VALUES (?, ?, ?)')
  .run(order.id, order.restaurant_id, order.courier_id || null);

// `target` : COURIER (la livraison) ou FOOD (le repas). Modifiable pendant 7 jours.
function rate(db, order, target, body) {
  if (!['COURIER', 'FOOD'].includes(target)) throw new ApiError(400, 'Note : livreur ou repas');
  if (order.status !== 'DELIVERED') throw new ApiError(409, 'Vous pourrez noter une fois la commande livrée');
  if (target === 'COURIER' && !order.courier_id) throw new ApiError(409, 'Aucun livreur Winged Eats pour cette commande');
  const delivered = sqlTime(order.delivered_at || order.updated_at);
  if (Number.isFinite(delivered) && Date.now() - delivered > 7 * 24 * 3600 * 1000) throw new ApiError(409, 'Trop tard pour noter cette commande');
  const r = parse(target, body);
  ensureRow(db, order);
  const col = target === 'COURIER' ? 'courier' : 'food';
  db.prepare(`UPDATE order_ratings SET ${col}_stars = ?, ${col}_tags = ?, ${col}_comment = ?, ${col}_rated_at = datetime('now') WHERE order_id = ?`)
    .run(r.stars, r.tags, r.comment, order.id);
  return view(db, order);
}

const part = (row, col) => (row && row[`${col}_stars`] ? {
  stars: row[`${col}_stars`],
  tags: row[`${col}_tags`] ? row[`${col}_tags`].split('|') : [],
  comment: row[`${col}_comment`],
} : null);

// Ce que voit le client : ses notes, et à partir de quand le repas peut être noté.
function view(db, order) {
  const row = db.prepare('SELECT * FROM order_ratings WHERE order_id = ?').get(order.id);
  const delivered = sqlTime(order.delivered_at || (order.status === 'DELIVERED' ? order.updated_at : null));
  return {
    courier: part(row, 'courier'),
    food: part(row, 'food'),
    can_rate_courier: order.status === 'DELIVERED' && Boolean(order.courier_id),
    food_open_at: order.status === 'DELIVERED' && Number.isFinite(delivered) ? new Date(delivered + FOOD_OPEN_MIN * 60000).toISOString() : null,
    tags: TAGS,
  };
}

// Moyennes (arrondies à 0,1) : { avg, count }, ou null sans aucune note.
function average(db, column, idColumn, id) {
  if (!id) return null;
  const r = db.prepare(`SELECT AVG(${column}) AS avg, COUNT(${column}) AS n FROM order_ratings WHERE ${idColumn} = ? AND ${column} IS NOT NULL`).get(id);
  return r && r.n ? { avg: round1(r.avg), count: r.n } : null;
}
const courierRating = (db, courierId) => average(db, 'courier_stars', 'courier_id', courierId);
const foodRating = (db, restaurantId) => average(db, 'food_stars', 'restaurant_id', restaurantId);

// Message « Comment était votre repas ? » : 45 min après la livraison, une seule fois, si le repas
// n'est pas encore noté (et pas plus de 24 h après). Renvoie le nombre de commandes concernées.
function askFoodRatings(db, notifier) {
  const due = db.prepare(`SELECT o.id, o.restaurant_id, o.courier_id, r.name AS restaurant FROM orders o
      JOIN restaurants r ON r.id = o.restaurant_id
      LEFT JOIN order_ratings g ON g.order_id = o.id
    WHERE o.status = 'DELIVERED' AND o.delivered_at IS NOT NULL
      AND o.delivered_at <= datetime('now', ?) AND o.delivered_at >= datetime('now', ?)
      AND g.food_stars IS NULL AND g.food_asked_at IS NULL
    ORDER BY o.id LIMIT 50`).all(`-${FOOD_ASK_MIN} minutes`, `-${FOOD_ASK_MAX_H} hours`);
  for (const o of due) {
    ensureRow(db, o);
    db.prepare("UPDATE order_ratings SET food_asked_at = datetime('now') WHERE order_id = ?").run(o.id);
    notifier.toCustomer(db, o.id, {
      title: 'Comment était votre repas ?',
      body: `Notez ${String(o.restaurant).replace(/\s*\(démo\)\s*$/i, '')} : votre avis aide les autres clients.`,
      tag: `note-${o.id}`,
    });
  }
  return due.length;
}

module.exports = { rate, view, courierRating, foodRating, askFoodRatings, TAGS, FOOD_OPEN_MIN, FOOD_ASK_MIN };
