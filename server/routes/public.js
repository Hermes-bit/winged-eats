'use strict';

const express = require('express');
const { listRestaurants, getRestaurantMenu } = require('../services/catalog');
const { getPhoto } = require('../services/menu');
const orders = require('../services/orders');
const { tracking } = require('../services/tracking');
const { getByToken } = require('../services/profile-photos');
const { ApiError } = require('../errors');

const router = express.Router();
const isDemo = (name) => /\(démo\)\s*$/i.test(name || '');
function checkDemoRestaurant(req, id) {
  const parsed = Number(id);
  if (!req.hideDemo || !Number.isSafeInteger(parsed) || parsed < 1) return;
  const row = req.db.prepare('SELECT name FROM restaurants WHERE id = ?').get(parsed);
  if (row && isDemo(row.name)) throw new ApiError(404, 'Restaurant introuvable');
}
function checkDemoOrder(req, id) {
  const parsed = Number(id);
  if (!req.hideDemo || !Number.isSafeInteger(parsed) || parsed < 1) return;
  const row = req.db.prepare('SELECT r.name FROM orders o JOIN restaurants r ON r.id = o.restaurant_id WHERE o.id = ?').get(parsed);
  if (row && isDemo(row.name)) throw new ApiError(404, 'Commande introuvable');
}

router.get('/restaurants', (req, res) => {
  const lat = req.query.lat;
  const lon = req.query.lon;
  let origin = null;
  if (lat !== undefined || lon !== undefined) {
    const latitude = Number(lat);
    const longitude = Number(lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new ApiError(400, 'Paramètres lat et lon invalides');
    }
    origin = { latitude, longitude };
  }
  const list = listRestaurants(req.db, origin);
  res.json(req.hideDemo ? list.filter((r) => !isDemo(r.name)) : list);
});

router.get('/restaurants/:id', (req, res) => {
  checkDemoRestaurant(req, req.params.id);
  const menu = getRestaurantMenu(req.db, Number(req.params.id));
  if (!menu) throw new ApiError(404, 'Restaurant introuvable');
  res.json(menu);
});

// Photo d'un plat. L'adresse contient sa version (?v=) : le téléphone peut la garder en cache une semaine.
router.get('/photos/items/:id', (req, res) => {
  const photo = getPhoto(req.db, Number(req.params.id));
  if (!photo) throw new ApiError(404, 'Photo introuvable');
  res.set('Content-Type', photo.mime);
  res.set('Cache-Control', 'public, max-age=604800, immutable');
  res.set('X-Content-Type-Options', 'nosniff');
  res.send(Buffer.from(photo.data));
});

// Photo de livreur ou logo de restaurant : l'adresse contient un jeton aléatoire, renouvelé à chaque envoi.
router.get('/photos/profiles/:token', (req, res) => {
  const photo = getByToken(req.db, req.params.token);
  if (!photo) throw new ApiError(404, 'Photo introuvable');
  res.set('Content-Type', photo.mime);
  res.set('Cache-Control', 'public, max-age=604800, immutable');
  res.set('X-Content-Type-Options', 'nosniff');
  res.send(Buffer.from(photo.data));
});

router.post('/orders', (req, res) => {
  checkDemoRestaurant(req, (req.body || {}).restaurant_id);
  const order = orders.createOrder(req.db, req.body || {});
  // Le restaurant est prévenu sur ses téléphones (sans attendre l'envoi).
  req.notifier.newOrder(req.db, order);
  res.status(201).json(order);
});

// Suivi : la commande, le trajet restant par les rues et l'heure d'arrivée estimée.
router.get('/orders/:id', (req, res, next) => {
  checkDemoOrder(req, req.params.id);
  const order = orders.getCustomerOrder(req.db, Number(req.params.id), req.query.phone);
  tracking(req.routing, order).then((t) => res.json({ ...order, ...t })).catch(next);
});

router.post('/orders/:id/cancel', (req, res) => {
  checkDemoOrder(req, req.params.id);
  res.json(orders.cancelCustomerOrder(req.db, Number(req.params.id), (req.body || {}).phone));
});

module.exports = router;
