'use strict';

const express = require('express');
const { hashCode } = require('../seed');
const { getRestaurantMenu, partnerPresent } = require('../services/catalog');
const orders = require('../services/orders');
const menu = require('../services/menu');
const photos = require('../services/profile-photos');
const history = require('../services/history');
const { PARTNER_PRESENCE_MINUTES } = require('../config');
const { ApiError } = require('../errors');

const router = express.Router();
const isDemo = (name) => /\(démo\)\s*$/i.test(name || '');

function findByCode(req, code) {
  const restaurant = code
    ? req.db.prepare('SELECT id, name, last_seen_at FROM restaurants WHERE partner_code_hash = ?').get(hashCode(code))
    : null;
  if (!restaurant || (req.hideDemo && isDemo(restaurant.name))) return null;
  return restaurant;
}

// Chaque requête du restaurateur prouve qu'il est connecté pour recevoir les commandes.
// L'espace actualise les commandes toutes les 5 s ; on n'écrit qu'une fois toutes les 30 s.
function markPresent(req, restaurant) {
  if (!partnerPresent(restaurant.last_seen_at, 0.5)) {
    req.db.prepare("UPDATE restaurants SET last_seen_at = datetime('now') WHERE id = ?").run(restaurant.id);
  }
}

// Authentification partenaire MVP : code remis au restaurant, stocké haché.
function requirePartner(req, res, next) {
  const header = req.headers.authorization || '';
  const restaurant = findByCode(req, header.startsWith('Bearer ') ? header.slice(7).trim() : '');
  if (!restaurant) return next(new ApiError(401, 'Code partenaire invalide'));
  markPresent(req, restaurant);
  req.restaurant = { id: restaurant.id, name: restaurant.name };
  return next();
}

router.post('/login', (req, res) => {
  const restaurant = findByCode(req, typeof (req.body || {}).code === 'string' ? req.body.code.trim() : '');
  if (!restaurant) throw new ApiError(401, 'Code partenaire invalide');
  markPresent(req, restaurant);
  res.json({ id: restaurant.id, name: restaurant.name, presence_minutes: PARTNER_PRESENCE_MINUTES });
});

router.use(requirePartner);

// Menu complet vu par le restaurateur (rubriques vides comprises, position de son interrupteur).
router.get('/menu', (req, res) => {
  res.json({ ...getRestaurantMenu(req.db, req.restaurant.id, { partner: true }), presence_minutes: PARTNER_PRESENCE_MINUTES });
});

router.get('/orders', (req, res) => {
  res.json(orders.listPartnerOrders(req.db, req.restaurant.id));
});

// Historique des commandes terminées et bilans (jour, semaine, mois, année, depuis le début).
router.get('/history', (req, res) => {
  res.json(history.history(req.db, 'restaurant', req.restaurant.id, req.query));
});
router.get('/stats', (req, res) => {
  res.json(history.stats(req.db, 'restaurant', req.restaurant.id, req.query));
});

router.post('/orders/:id/status', (req, res) => {
  const status = (req.body || {}).status;
  const order = orders.updatePartnerOrderStatus(req.db, req.restaurant.id, Number(req.params.id), status);
  // Livraison acceptée : les livreurs proches sont prévenus qu'une course est à prendre.
  if (status === 'ACCEPTED') req.notifier.deliveryAvailable(req.db, order.id);
  res.json(order);
});

// Notifications sur les téléphones du restaurant (nouvelle commande).
router.post('/push', (req, res) => {
  res.json(req.notifier.subscribe(req.db, 'RESTAURANT', req.restaurant.id, (req.body || {}).subscription));
});
router.delete('/push', (req, res) => {
  res.json(req.notifier.unsubscribe(req.db, 'RESTAURANT', req.restaurant.id, (req.body || {}).endpoint));
});

// Rubriques du menu.
router.post('/categories', (req, res) => {
  res.status(201).json(menu.createCategory(req.db, req.restaurant.id, req.body));
});
router.patch('/categories/:id', (req, res) => {
  res.json(menu.renameCategory(req.db, req.restaurant.id, Number(req.params.id), req.body));
});
router.delete('/categories/:id', (req, res) => {
  res.json(menu.archiveCategory(req.db, req.restaurant.id, Number(req.params.id)));
});

// Plats : création, modification complète (avec les choix), disponibilité, retrait.
router.post('/items', (req, res) => {
  res.status(201).json(menu.createItem(req.db, req.restaurant.id, req.body));
});
router.put('/items/:id', (req, res) => {
  res.json(menu.updateItem(req.db, req.restaurant.id, Number(req.params.id), req.body));
});
// Disponibilité : { available, reason?, available_at? } (raison et heure de retour facultatives).
router.patch('/items/:id', (req, res) => {
  res.json(menu.setItemAvailability(req.db, req.restaurant.id, Number(req.params.id), req.body));
});
// Photo du plat : image brute (JPEG, PNG ou WebP), réduite au préalable par le téléphone.
const photoBody = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: menu.MAX_PHOTO_BYTES });
router.put('/items/:id/photo', photoBody, (req, res) => {
  res.json(menu.savePhoto(req.db, req.restaurant.id, Number(req.params.id), Buffer.isBuffer(req.body) ? req.body : null));
});
// Logo du restaurant (fiches restaurant de l'application, espace restaurateur).
router.put('/logo', photoBody, (req, res) => {
  res.json(photos.savePhoto(req.db, photos.KINDS.RESTAURANT, req.restaurant.id, Buffer.isBuffer(req.body) ? req.body : null));
});
router.delete('/logo', (req, res) => {
  res.json(photos.deletePhoto(req.db, photos.KINDS.RESTAURANT, req.restaurant.id));
});
// Photo de couverture (en haut de la page du restaurant et sur sa carte dans la liste).
router.put('/cover', photoBody, (req, res) => {
  res.json(photos.savePhoto(req.db, photos.KINDS.COVER, req.restaurant.id, Buffer.isBuffer(req.body) ? req.body : null));
});
router.delete('/cover', (req, res) => {
  res.json(photos.deletePhoto(req.db, photos.KINDS.COVER, req.restaurant.id));
});
router.delete('/items/:id/photo', (req, res) => {
  res.json(menu.deletePhoto(req.db, req.restaurant.id, Number(req.params.id)));
});
router.delete('/items/:id', (req, res) => {
  res.json(menu.archiveItem(req.db, req.restaurant.id, Number(req.params.id)));
});

// Ouverture et modes de commande (livraison, retrait). Chaque champ est facultatif ;
// au moins un mode doit rester actif pour que le restaurant soit commandable.
const RESTAURANT_FLAGS = ['is_open', 'delivery_enabled', 'pickup_enabled'];
router.patch('/restaurant', (req, res) => {
  const body = req.body || {};
  const changes = RESTAURANT_FLAGS.filter((k) => body[k] !== undefined);
  if (!changes.length) throw new ApiError(400, 'Aucune modification');
  for (const k of changes) if (typeof body[k] !== 'boolean') throw new ApiError(400, `${k} doit être un booléen`);
  const current = req.db.prepare('SELECT is_open, delivery_enabled, pickup_enabled FROM restaurants WHERE id = ?').get(req.restaurant.id);
  const next = { ...current };
  for (const k of changes) next[k] = body[k] ? 1 : 0;
  if (!next.delivery_enabled && !next.pickup_enabled) {
    throw new ApiError(409, 'Gardez au moins un mode actif : livraison ou retrait sur place');
  }
  req.db.prepare('UPDATE restaurants SET is_open = ?, delivery_enabled = ?, pickup_enabled = ? WHERE id = ?')
    .run(next.is_open, next.delivery_enabled, next.pickup_enabled, req.restaurant.id);
  res.json({
    id: req.restaurant.id,
    is_open: next.is_open === 1,
    delivery_enabled: next.delivery_enabled === 1,
    pickup_enabled: next.pickup_enabled === 1,
  });
});

module.exports = router;
