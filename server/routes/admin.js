'use strict';

const express = require('express');
const { ApiError } = require('../errors');
const { isValidPlaceId } = require('../services/places');
const { publicCategories } = require('../services/categories');
const { isPublic } = require('./places');
const partners = require('../services/partners');
const couriers = require('../services/couriers');

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const EMPTY_DECISION = { status: null, category: null, quartier: null, photos_hidden: false, note: null };

// Fiche vue par l'administrateur : diagnostic complet, décision enregistrée et visibilité finale.
function forAdmin(place, decision) {
  return {
    ...place,
    decision: decision || EMPTY_DECISION,
    visible: isPublic(place, decision),
  };
}

function createAdminRouter(places, curation) {
  const router = express.Router();
  let loginAttempts = [];
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  router.post('/login', wrap(async (req, res) => {
    const now = Date.now();
    loginAttempts = loginAttempts.filter((time) => now - time < 60000);
    if (loginAttempts.length >= 10) throw new ApiError(429, 'Trop de tentatives de connexion. Réessayez dans une minute.');
    loginAttempts.push(now);
    res.json(await curation.login(req.body?.password));
  }));

  router.use(wrap(async (req, res, next) => {
    const match = /^Bearer ([^\s]+)$/.exec(req.get('Authorization') || '');
    await curation.authenticate(match?.[1]);
    next();
  }));

  router.get('/summary', (req, res) => {
    res.json({ categories: publicCategories(), decisions: curation.stats() });
  });

  // Toutes les fiches d'un quartier, y compris celles écartées automatiquement, avec leur diagnostic.
  router.get('/restaurants', wrap(async (req, res) => {
    const data = await places.neighborhood(null, { name: req.query.name, pageToken: req.query.pageToken });
    const decisions = await curation.decisions(data.places.map((p) => p.id));
    res.json({ ...data, places: data.places.map((p) => forAdmin(p, decisions.get(p.id))) });
  }));

  router.get('/decisions', wrap(async (req, res) => {
    const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
    const rows = await curation.list(offset);
    res.json({ rows, nextOffset: rows.length === 100 ? offset + 100 : null });
  }));

  router.get('/restaurants/:id', wrap(async (req, res) => {
    if (!isValidPlaceId(req.params.id)) throw new ApiError(400, 'Identifiant Google invalide.');
    const place = await places.details(req.params.id, null);
    const decisions = await curation.decisions([place.id]);
    res.json(forAdmin(place, decisions.get(place.id)));
  }));

  // Décision : { status: 'verified' | 'hidden' | null, category, quartier, photos_hidden, note }.
  router.put('/restaurants/:id', wrap(async (req, res) => {
    if (!isValidPlaceId(req.params.id)) throw new ApiError(400, 'Identifiant Google invalide.');
    const decision = await curation.save(req.params.id, req.body || {});
    res.json({ saved: true, decision: decision || EMPTY_DECISION });
  }));

  // Restaurants partenaires : comptes créés par l'administrateur, code de connexion montré une fois.
  router.get('/partners', (req, res) => {
    res.json({ partners: partners.listPartners(req.db, { codeSecret: req.demoCodeSecret }), categories: partners.PARTNER_CATEGORIES });
  });
  router.post('/partners', (req, res) => {
    res.status(201).json(partners.createPartner(req.db, req.body));
  });
  router.post('/partners/:id/code', (req, res) => {
    res.json(partners.resetPartnerCode(req.db, Number(req.params.id)));
  });

  // Livreurs : comptes créés par l'administrateur, code de connexion montré une fois.
  router.get('/couriers', (req, res) => {
    res.json({ couriers: couriers.listCouriers(req.db, { codeSecret: req.demoCodeSecret }) });
  });
  router.post('/couriers', (req, res) => {
    res.status(201).json(couriers.createCourier(req.db, req.body));
  });
  router.post('/couriers/:id/code', (req, res) => {
    res.json(couriers.resetCourierCode(req.db, Number(req.params.id)));
  });

  return router;
}

module.exports = { createAdminRouter };
