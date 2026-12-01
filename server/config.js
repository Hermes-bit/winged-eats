'use strict';

const fs = require('fs');
const path = require('path');

// Clés et réglages locaux : fichier .env à la racine du projet (jamais versionné, voir .env.example).
// Les variables déjà définies dans l'environnement restent prioritaires.
const ENV_FILE = path.join(__dirname, '..', '.env');
if (!process.env.WE_SKIP_DOTENV && fs.existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

const clean = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

module.exports = {
  PORT: Number(process.env.PORT) || 3000,
  DB_PATH: process.env.DB_PATH || 'data/winged_eats.db',
  // Hypothèses de tarification à valider (voir docs/CADRAGE_MVP.md)
  DELIVERY: {
    baseFee: 300,
    perKm: 250,
    roundTo: 50,
    maxRadiusKm: 6,
  },
  // Retrait sur place : pas de frais ; distance maximale pour éviter les commandes passées par erreur
  // dans un restaurant à l'autre bout du pays.
  PICKUP: {
    maxRadiusKm: 30,
  },
  // Un restaurant n'apparaît « Ouvert » que si son interrupteur est sur Ouvert ET que son espace
  // restaurateur a été actif dans ce délai (minutes). Preuve que quelqu'un recevra la commande.
  // 0 désactive cette vérification.
  PARTNER_PRESENCE_MINUTES: process.env.PARTNER_PRESENCE_MINUTES === undefined ? 15 : Number(process.env.PARTNER_PRESENCE_MINUTES),
  // Restaurants de démonstration (marqués « démo ») : SEED_DEMO=1 pour les créer et les afficher.
  SEED_DEMO: process.env.SEED_DEMO === '1',
  // Codes fixes pour les comptes de test (démo), calculés à partir de ce secret. Sans lui, ils sont
  // tirés au hasard à chaque création. L'admin les affiche (« Code de test »).
  DEMO_CODE_SECRET: clean(process.env.DEMO_CODE_SECRET),
  // Itinéraires par les rues (OpenStreetMap, OSRM). Par défaut, le serveur public de FOSSGIS (phase de
  // test : usage léger). « off » désactive : trajets et durées estimés à vol d'oiseau.
  ROUTING: {
    url: clean(process.env.ROUTING_URL) === 'off' ? null : clean(process.env.ROUTING_URL) || 'https://routing.openstreetmap.de/routed-car',
    // Service de secours (même format OSRM) ; « off » le désactive. Sans service principal, pas de secours.
    fallbackUrl: clean(process.env.ROUTING_URL) === 'off' || clean(process.env.ROUTING_FALLBACK_URL) === 'off' ? null
      : clean(process.env.ROUTING_FALLBACK_URL) || 'https://router.project-osrm.org',
  },
  DEFAULT_COMMISSION_RATE: 0.15,
  PICKUP_CODE_DIGITS: 4,
  // Tri des fiches Google : décisions dans un fichier versionné, administration en local seulement.
  CURATION_PATH: process.env.CURATION_PATH || path.join(__dirname, 'curation.json'),
  ADMIN_PASSWORD: clean(process.env.ADMIN_PASSWORD),
  // Numéro de l'assistance Winged Eats, montré aux livreurs quand un client est injoignable (facultatif).
  SUPPORT_PHONE: clean(process.env.SUPPORT_PHONE),
  // Appels client ↔ livreur dans l'application (WebRTC). STUN : trouve l'adresse publique de chaque
  // téléphone. TURN (facultatif, recommandé avant le lancement) : relaie la voix quand les réseaux
  // mobiles empêchent la liaison directe. TURN_URL accepte plusieurs adresses séparées par des virgules.
  ICE_SERVERS: [
    { urls: (clean(process.env.STUN_URL) || 'stun:stun.l.google.com:19302').split(',').map((u) => u.trim()).filter(Boolean) },
    ...(clean(process.env.TURN_URL) ? [{
      urls: clean(process.env.TURN_URL).split(',').map((u) => u.trim()).filter(Boolean),
      username: clean(process.env.TURN_USERNAME) || undefined,
      credential: clean(process.env.TURN_CREDENTIAL) || undefined,
    }] : []),
  ],
  // Notifications Web Push (restaurateurs, livreurs). Clés à générer une fois : npx web-push generate-vapid-keys
  VAPID: {
    publicKey: clean(process.env.VAPID_PUBLIC_KEY),
    privateKey: clean(process.env.VAPID_PRIVATE_KEY),
    subject: clean(process.env.VAPID_SUBJECT),
  },

  // Google Maps Platform (facultatif : sans clé, l'application fonctionne avec ses seules données).
  GOOGLE: {
    // Clé serveur : Places API (New). Ne quitte jamais le serveur.
    placesKey: clean(process.env.GOOGLE_PLACES_API_KEY),
    // Clé navigateur : Maps JavaScript API (fond de carte). Visible dans le navigateur, à restreindre au domaine.
    browserKey: clean(process.env.GOOGLE_MAPS_BROWSER_KEY),
    // Identifiant de carte (Map ID) requis pour les repères avancés. DEMO_MAP_ID suffit pour tester.
    mapId: clean(process.env.GOOGLE_MAPS_MAP_ID) || 'DEMO_MAP_ID',
    placesBaseUrl: clean(process.env.GOOGLE_PLACES_BASE_URL) || 'https://places.googleapis.com/v1',
    // Garde-fous de facturation : au-delà, l'API répond 429 jusqu'à la minute / au jour suivant.
    maxCallsPerMinute: Number(process.env.GOOGLE_MAX_CALLS_PER_MINUTE) || 120,
    maxCallsPerDay: Number(process.env.GOOGLE_MAX_CALLS_PER_DAY) || 3000,
    searchRadiusM: 5000,
  },
};
