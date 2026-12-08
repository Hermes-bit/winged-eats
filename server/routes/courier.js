'use strict';

// Espace livreur : connexion par code, mise en ligne, position GPS, courses.

const express = require('express');
const couriers = require('../services/couriers');
const { tracking } = require('../services/tracking');
const photos = require('../services/profile-photos');
const { MAX_PHOTO_BYTES } = require('../services/menu');
const { getOrderRow } = require('../services/orders');
const history = require('../services/history');
const { ApiError } = require('../errors');

const router = express.Router();
let loginAttempts = [];

function requireCourier(req, res, next) {
  const header = req.headers.authorization || '';
  const courier = couriers.findByCode(req.db, header.startsWith('Bearer ') ? header.slice(7) : '');
  if (!courier) return next(new ApiError(401, 'Code livreur invalide'));
  couriers.markSeen(req.db, courier);
  req.courier = courier;
  return next();
}

router.post('/login', (req, res) => {
  const now = Date.now();
  loginAttempts = loginAttempts.filter((t) => now - t < 60000);
  if (loginAttempts.length >= 20) throw new ApiError(429, 'Trop de tentatives. Réessayez dans une minute.');
  loginAttempts.push(now);
  const courier = couriers.findByCode(req.db, (req.body || {}).code);
  if (!courier) throw new ApiError(401, 'Code livreur invalide');
  couriers.markSeen(req.db, courier);
  res.json({ id: courier.id, name: courier.name, vehicle: courier.vehicle });
});

router.use(requireCourier);

// Profil, position connue et course en cours (s'il y en a une), avec le trajet par les rues jusqu'à
// la prochaine étape (restaurant, puis client) et l'heure d'arrivée estimée chez le client.
router.get('/me', (req, res, next) => {
  const me = couriers.profile(req.db, req.courier);
  const d = me.delivery;
  if (!d) { res.json(me); return; }
  const order = {
    status: d.status, fulfillment: 'DELIVERY', accepted_at: d.accepted_at, restaurant: d.restaurant,
    latitude: d.customer.latitude, longitude: d.customer.longitude, courier: { position: me.position },
  };
  tracking(req.routing, order).then((t) => res.json({ ...me, delivery: { ...d, ...t } })).catch(next);
});
router.patch('/me', (req, res) => {
  res.json(couriers.setOnline(req.db, req.courier, (req.body || {}).is_online));
});
router.post('/position', (req, res) => {
  const result = couriers.updatePosition(req.db, req.courier, req.body);
  if (result.arrived) announceArrival(req, result.arrived);
  res.json(result);
});

// Arrivée au point du client (détectée par la position, ou « Je suis arrivé ») : le client est prévenu.
function announceArrival(req, orderId) {
  const row = getOrderRow(req.db, orderId);
  req.talk.event(req.db, row, 'Livreur arrivé au point de livraison');
  req.notifier.toCustomer(req.db, row.id, { title: 'Votre livreur est arrivé', body: 'Rejoignez votre livreur à votre point de livraison et préparez votre code de remise.', tag: `arrive-${row.id}` });
}
router.post('/deliveries/:id/arrived', (req, res) => {
  const result = couriers.markArrived(req.db, req.courier, Number(req.params.id));
  if (result.arrived) announceArrival(req, result.order_id);
  res.json(result);
});
// Client injoignable : il est relancé (message et notification) ; l'assistance le voit dans l'admin.
router.post('/deliveries/:id/unreachable', (req, res) => {
  const { first, ...delivery } = couriers.markUnreachable(req.db, req.courier, Number(req.params.id));
  if (first) {
    const row = getOrderRow(req.db, delivery.id);
    req.talk.event(req.db, row, `Livreur sur place, sans réponse du client : attente de ${couriers.WAIT_MINUTES} minutes`);
    req.notifier.toCustomer(req.db, row.id, { title: 'Votre livreur n’arrive pas à vous joindre', body: `Votre livreur attend ${couriers.WAIT_MINUTES} minutes à votre point de livraison : répondez-lui dans l’application.`, tag: `unreachable-${row.id}` });
  }
  res.json(delivery);
});

router.get('/deliveries', (req, res) => {
  res.json(couriers.availableDeliveries(req.db, req.courier));
});

// Zones qui commandent : par quartier, commandes de la dernière heure, commandes qui attendent un
// livreur, autres livreurs disponibles (aucune adresse de client, aucune position d'un autre livreur).
router.get('/zones', (req, res) => {
  res.json(req.zones.view(req.db, req.courier));
});

// Historique des courses livrées et bilans des gains (jour, semaine, mois, année, depuis le début).
router.get('/history', (req, res) => {
  res.json(history.history(req.db, 'courier', req.courier.id, req.query));
});
router.get('/stats', (req, res) => {
  res.json(history.stats(req.db, 'courier', req.courier.id, req.query));
});
router.post('/deliveries/:id/accept', (req, res) => {
  res.json(couriers.acceptDelivery(req.db, req.courier, Number(req.params.id)));
});
router.post('/deliveries/:id/release', (req, res) => {
  const result = couriers.releaseDelivery(req.db, req.courier, Number(req.params.id));
  // La course redevient disponible : les autres livreurs proches sont prévenus.
  req.notifier.deliveryAvailable(req.db, Number(req.params.id), { exceptCourierId: req.courier.id });
  res.json(result);
});
// « Pas intéressé » : la course n'est plus proposée à ce livreur.
router.post('/deliveries/:id/decline', (req, res) => {
  res.json(couriers.declineDelivery(req.db, req.courier, Number(req.params.id)));
});

// Notifications sur le téléphone du livreur (courses proches).
router.post('/push', (req, res) => {
  res.json(req.notifier.subscribe(req.db, 'COURIER', req.courier.id, (req.body || {}).subscription));
});
// Photo de profil du livreur (montrée au client pendant sa livraison) : image réduite par le téléphone.
const photoBody = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_PHOTO_BYTES });
router.put('/photo', photoBody, (req, res) => {
  res.json(photos.savePhoto(req.db, photos.KINDS.COURIER, req.courier.id, Buffer.isBuffer(req.body) ? req.body : null));
});
router.delete('/photo', (req, res) => {
  res.json(photos.deletePhoto(req.db, photos.KINDS.COURIER, req.courier.id));
});

router.delete('/push', (req, res) => {
  res.json(req.notifier.unsubscribe(req.db, 'COURIER', req.courier.id, (req.body || {}).endpoint));
});
// Messagerie et appels avec le client de sa course (aucun numéro n'est échangé).
function ownOrder(req) {
  const id = Number(req.params.id);
  const row = Number.isSafeInteger(id) ? getOrderRow(req.db, id) : null;
  if (!row || row.courier_id !== req.courier.id) throw new ApiError(404, 'Course introuvable');
  return row;
}
const courierName = (req) => String(req.courier.name || '').replace(/\s*\(démo\)\s*$/i, '');

router.get('/deliveries/:id/talk', (req, res) => {
  const row = ownOrder(req);
  res.set('Cache-Control', 'no-store');
  res.json({ ...req.talk.view(req.db, row, 'COURIER', req.query.after), ice_servers: req.iceServers });
});
router.post('/deliveries/:id/talk/messages', (req, res) => {
  const row = ownOrder(req);
  const message = req.talk.send(req.db, row, 'COURIER', (req.body || {}).body, (req.body || {}).client_id);
  if (message.duplicate) { res.json(message); return; }
  req.notifier.toCustomer(req.db, row.id, { title: `Message de ${courierName(req)}, votre livreur`, body: message.body.slice(0, 140), tag: `talk-${row.id}` });
  res.status(201).json(message);
});
router.post('/deliveries/:id/talk/read', (req, res) => {
  res.json(req.talk.markRead(req.db, ownOrder(req), 'COURIER', (req.body || {}).up_to));
});
router.post('/deliveries/:id/talk/call', (req, res) => {
  const row = ownOrder(req);
  const result = req.talk.callAction(req.db, row, 'COURIER', req.body);
  if (result.started) {
    req.notifier.toCustomer(req.db, row.id, { title: `${courierName(req)}, votre livreur, vous appelle`, body: 'Ouvrez l’application pour répondre.', tag: `call-${row.id}` });
  }
  res.json(result);
});

router.post('/deliveries/:id/pickup', (req, res) => {
  res.json(couriers.markPickedUp(req.db, req.courier, Number(req.params.id)));
});
router.post('/deliveries/:id/deliver', (req, res) => {
  res.json(couriers.completeDelivery(req.db, req.courier, Number(req.params.id), (req.body || {}).code));
});

module.exports = router;
