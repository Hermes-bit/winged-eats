'use strict';

const path = require('path');
const express = require('express');
const { ApiError } = require('./errors');
const publicRoutes = require('./routes/public');
const partnerRoutes = require('./routes/partner');
const courierRoutes = require('./routes/courier');
const { createPlacesRouter } = require('./routes/places');
const { createPlacesService } = require('./services/places');
const { createCuration } = require('./services/curation');
const { createNotifier } = require('./services/notify');
const { createRouting } = require('./services/routing');
const { createAdminRouter } = require('./routes/admin');
const { createApplicationsRouter } = require('./routes/applications');
const { createTalk } = require('./services/talk');
const { createZones } = require('./services/zones');
const { askFoodRatings } = require('./services/ratings');
const config = require('./config');

// Site publié sur GitHub Pages : il appelle ce serveur depuis un autre domaine.
const PAGES_ORIGIN = 'https://hermes-bit.github.io';

// `options.places` et `options.curation` permettent aux tests d'injecter des services simulés.
function createApp(db, options = {}) {
  const app = express();
  const places = options.places || createPlacesService(config.GOOGLE);
  const curation = options.curation || createCuration({ file: config.CURATION_PATH, adminPassword: config.ADMIN_PASSWORD });
  const notifier = options.notifier || createNotifier(config.VAPID);
  const routing = options.routing || createRouting(config.ROUTING);
  // Messagerie et appels client ↔ livreur (état des appels gardé en mémoire).
  const talk = options.talk || createTalk();
  // Zones qui commandent (espace livreur) : chiffres par quartier, recalculés une fois par minute.
  const zones = options.zones || createZones();
  const iceServers = options.iceServers || config.ICE_SERVERS;
  app.use(express.json({ limit: '100kb' }));
  app.use((req, res, next) => {
    req.db = db;
    req.hideDemo = Boolean(options.hideDemo);
    req.demoCodeSecret = options.demoCodeSecret || null;
    req.notifier = notifier;
    req.routing = routing;
    req.talk = talk;
    req.zones = zones;
    req.iceServers = iceServers;
    next();
  });

  // Toute l'API (restaurants, commandes, espace partenaire, fiches Google) est accessible au site
  // GitHub Pages, et à lui seul. Aucun cookie n'est utilisé : les accès protégés passent par un jeton.
  app.use('/api', (req, res, next) => {
    res.vary('Origin');
    if (req.get('Origin') === PAGES_ORIGIN) {
      res.set('Access-Control-Allow-Origin', PAGES_ORIGIN);
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.set('Access-Control-Max-Age', '600');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    return next();
  });

  // Clé publique des notifications (le téléphone en a besoin pour s'abonner).
  app.get('/api/push/key', (req, res) => res.json({ enabled: notifier.enabled, public_key: notifier.publicKey }));
  app.use('/api/partner', partnerRoutes);
  app.use('/api/courier', courierRoutes);
  app.use('/api/admin', createAdminRouter(places, curation));
  app.use('/api/applications', createApplicationsRouter());
  app.use('/api', createPlacesRouter(places, options.google || config.GOOGLE, curation));
  app.use('/api', publicRoutes);

  const webRoot = path.join(__dirname, '..', 'web');
  app.get('/', (req, res) => res.redirect('/client/'));
  app.use('/client', express.static(path.join(webRoot, 'client')));
  app.use('/partner', express.static(path.join(webRoot, 'partner')));
  app.use('/admin', express.static(path.join(webRoot, 'admin')));
  app.use('/courier', express.static(path.join(webRoot, 'courier')));
  app.use('/shared', express.static(path.join(webRoot, 'shared')));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Route introuvable' }));

  // Rappels programmés (serveur en marche seulement, pas dans les tests) : « Comment était votre repas ? ».
  app.locals.startReminders = () => {
    const tick = () => { try { askFoodRatings(db, notifier); } catch (err) { console.error('[notes]', err.message); } };
    const timer = setInterval(tick, 60000);
    timer.unref();
    tick();
    return timer;
  };

  // Gestionnaire d'erreurs unique : messages lisibles, aucune trace interne exposée.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({ error: err.message, ...(err.details && { details: err.details }) });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'JSON invalide' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Envoi trop volumineux' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erreur interne' });
  });

  return app;
}

module.exports = { createApp };
