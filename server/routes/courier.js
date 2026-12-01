'use strict';

// Espace livreur : connexion par code, mise en ligne, position GPS, courses.

const express = require('express');
const couriers = require('../services/couriers');
const { tracking } = require('../services/tracking');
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
  res.json(couriers.updatePosition(req.db, req.courier, req.body));
});

router.get('/deliveries', (req, res) => {
  res.json(couriers.availableDeliveries(req.db, req.courier));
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
router.delete('/push', (req, res) => {
  res.json(req.notifier.unsubscribe(req.db, 'COURIER', req.courier.id, (req.body || {}).endpoint));
});
router.post('/deliveries/:id/pickup', (req, res) => {
  res.json(couriers.markPickedUp(req.db, req.courier, Number(req.params.id)));
});
router.post('/deliveries/:id/deliver', (req, res) => {
  res.json(couriers.completeDelivery(req.db, req.courier, Number(req.params.id), (req.body || {}).code));
});

module.exports = router;
