'use strict';

const express = require('express');
const { listRestaurants, getRestaurantMenu } = require('../services/catalog');
const { getPhoto } = require('../services/menu');
const orders = require('../services/orders');
const { tracking } = require('../services/tracking');
const { getByToken } = require('../services/profile-photos');
const ratings = require('../services/ratings');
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
  // Livrée : notes du client (livreur, repas) et heure à partir de laquelle le repas se note.
  const rating = order.status === 'DELIVERED' ? ratings.view(req.db, orders.getOrderRow(req.db, order.id)) : null;
  tracking(req.routing, order).then((t) => res.json({ ...order, ...t, ratings: rating })).catch(next);
});

// Messagerie et appels avec le livreur, réservés au téléphone qui a passé la commande : il présente la
// clé secrète reçue à la commande (Authorization: Bearer …). Aucun numéro n'est échangé.
function customerRow(req) {
  checkDemoOrder(req, req.params.id);
  const match = /^Bearer ([A-Za-z0-9_-]{16,64})$/.exec(req.get('Authorization') || '');
  return orders.customerOrderRow(req.db, Number(req.params.id), match ? match[1] : null);
}
const shortName = (name) => String(name || '').replace(/\s*\(démo\)\s*$/i, '');

router.get('/orders/:id/talk', (req, res) => {
  const row = customerRow(req);
  res.set('Cache-Control', 'no-store');
  res.json({ ...req.talk.view(req.db, row, 'CUSTOMER', req.query.after), ice_servers: req.iceServers });
});
router.post('/orders/:id/talk/messages', (req, res) => {
  const row = customerRow(req);
  const message = req.talk.send(req.db, row, 'CUSTOMER', (req.body || {}).body, (req.body || {}).client_id);
  if (message.duplicate) { res.json(message); return; }
  req.notifier.toCourier(req.db, row.courier_id, { title: `Message de ${shortName(row.customer_name)}`, body: message.body.slice(0, 140), tag: `talk-${row.id}` });
  res.status(201).json(message);
});
// Notes du client (téléphone qui a commandé) : { target: 'COURIER' | 'FOOD', stars, tags, comment }.
router.post('/orders/:id/rating', (req, res) => {
  const row = customerRow(req);
  res.json(ratings.rate(req.db, row, (req.body || {}).target, req.body));
});
router.post('/orders/:id/talk/read', (req, res) => {
  res.json(req.talk.markRead(req.db, customerRow(req), 'CUSTOMER', (req.body || {}).up_to));
});
router.post('/orders/:id/talk/call', (req, res) => {
  const row = customerRow(req);
  const result = req.talk.callAction(req.db, row, 'CUSTOMER', req.body);
  if (result.started) {
    req.notifier.toCourier(req.db, row.courier_id, { title: 'Appel de votre client', body: `${shortName(row.customer_name)} vous appelle : ouvrez l’application pour répondre.`, tag: `call-${row.id}` });
  }
  res.json(result);
});
// Notifications des messages et appels du livreur sur le téléphone du client.
router.post('/orders/:id/push', (req, res) => {
  const row = customerRow(req);
  res.json(req.notifier.subscribeOrder(req.db, row.id, (req.body || {}).subscription));
});

router.post('/orders/:id/cancel', (req, res) => {
  checkDemoOrder(req, req.params.id);
  res.json(orders.cancelCustomerOrder(req.db, Number(req.params.id), (req.body || {}).phone));
});

module.exports = router;
