'use strict';

const express = require('express');
const { ApiError } = require('../errors');
const { isValidPlaceId } = require('../services/places');
const { publicCategories } = require('../services/categories');
const { isPublic } = require('./places');
const partners = require('../services/partners');
const couriers = require('../services/couriers');
const applications = require('../services/applications');
const badges = require('../services/badges');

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
    const reset = partners.resetPartnerCode(req.db, Number(req.params.id));
    applications.markCodeGiven(req.db, 'RESTAURANT', reset.id);
    res.json(reset);
  });
  // Badges : { verified, plan } (abonnement ESSENTIEL, PRO, PREMIUM ou null).
  router.patch('/partners/:id/badges', (req, res) => {
    res.json(badges.setBadges(req.db, 'RESTAURANT', Number(req.params.id), req.body));
  });

  // Livreurs : comptes créés par l'administrateur, code de connexion montré une fois.
  router.get('/couriers', (req, res) => {
    res.json({ couriers: couriers.listCouriers(req.db, { codeSecret: req.demoCodeSecret }) });
  });
  router.post('/couriers', (req, res) => {
    res.status(201).json(couriers.createCourier(req.db, req.body));
  });
  router.post('/couriers/:id/code', (req, res) => {
    const reset = couriers.resetCourierCode(req.db, Number(req.params.id));
    applications.markCodeGiven(req.db, 'COURIER', reset.id);
    res.json(reset);
  });
  // Badges : { verified, plan } (abonnement STANDARD, PRO ou null).
  router.patch('/couriers/:id/badges', (req, res) => {
    res.json(badges.setBadges(req.db, 'COURIER', Number(req.params.id), req.body));
  });

  // Assistance : livraisons où le livreur n'arrive pas à joindre le client (avec les deux numéros).
  router.get('/assistance', (req, res) => {
    res.json({ orders: couriers.assistanceList(req.db), wait_minutes: couriers.WAIT_MINUTES });
  });
  router.post('/assistance/:id/resolve', (req, res) => {
    const row = couriers.resolveAssistance(req.db, Number(req.params.id));
    req.talk.event(req.db, row, 'Winged Eats a pris le relais : la situation est réglée');
    res.json({ resolved: true });
  });

  // Candidatures envoyées depuis l'application : à accepter (le compte est créé) ou à refuser.
  router.get('/applications', (req, res) => {
    res.json({ ...applications.listApplications(req.db, req.query.status), categories: partners.PARTNER_CATEGORIES, plans: badges.PLANS });
  });
  router.post('/applications/:id/approve', (req, res) => {
    res.json(applications.approve(req.db, Number(req.params.id), req.body));
  });
  router.post('/applications/:id/reject', (req, res) => {
    res.json(applications.reject(req.db, Number(req.params.id), req.body));
  });

  return router;
}

module.exports = { createAdminRouter };
