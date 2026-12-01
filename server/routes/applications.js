'use strict';

// Inscriptions depuis l'application (formulaire public) et suivi de la candidature par le téléphone
// du candidat, grâce à son jeton secret (envoyé dans le corps, jamais dans l'adresse).

const express = require('express');
const applications = require('../services/applications');
const { ApiError } = require('../errors');

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 20;

function createApplicationsRouter() {
  const router = express.Router();
  let recent = [];
  // La réponse peut contenir un code de connexion : jamais gardée en cache.
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  router.post('/', (req, res) => {
    const now = Date.now();
    recent = recent.filter((t) => now - t < WINDOW_MS);
    if (recent.length >= MAX_PER_WINDOW) throw new ApiError(429, 'Beaucoup d’inscriptions en ce moment. Réessayez dans quelques minutes.');
    const created = applications.createApplication(req.db, req.body);
    recent.push(now);
    res.status(201).json(created);
  });

  router.post('/status', (req, res) => {
    res.json(applications.applicantView(req.db, (req.body || {}).token));
  });

  router.post('/withdraw', (req, res) => {
    res.json(applications.withdraw(req.db, (req.body || {}).token));
  });

  return router;
}

module.exports = { createApplicationsRouter };
