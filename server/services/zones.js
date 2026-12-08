'use strict';

// « Zones qui commandent » de l'espace livreur. Pour chaque quartier :
// - les commandes à livrer de la dernière heure, comptées au quartier du restaurant (là où les courses
//   commencent) ;
// - les commandes acceptées qui attendent encore un livreur ;
// - les autres livreurs disponibles (en ligne, sans course en cours).
// Le livreur voit où ça commande et où il manque des livreurs, pour s'y placer.
//
// Vie privée : aucune adresse de client, aucune position d'un autre livreur, seulement des nombres par
// quartier ; moins de 3 commandes dans l'heure s'affiche « moins de 3 ».
// Les chiffres sont recalculés au plus une fois par minute, une seule fois pour tous les livreurs.

const QUARTIERS = require('../data/quartiers');
const { distanceKm } = require('./geo');
const { COURIER_STATUSES } = require('./orders');

const WINDOW_MIN = 60; // commandes de la dernière heure
const REFRESH_MS = 60 * 1000; // calcul partagé, refait au plus une fois par minute
const MIN_SHOWN = 3; // en dessous, le nombre exact n'est pas affiché
const ZONE_MAX_KM = 6; // au-delà, le point n'est rattaché à aucun quartier connu
const SEEN_MIN = 10; // livreur « disponible » : position reçue dans les 10 dernières minutes
const ORDERS_PER_COURIER_HOUR = 4; // une course prend environ un quart d'heure

const ZONES = Object.entries(QUARTIERS).flatMap(([city, list]) => list.map((z) => ({ city, ...z })));
const round1 = (n) => Math.round(n * 10) / 10;
const placeholders = (list) => list.map(() => '?').join(', ');

// Quartier le plus proche d'un point (dans la limite de ZONE_MAX_KM), ou null.
function zoneOf(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  let best = null;
  for (const z of ZONES) {
    const d = distanceKm(lat, lng, z.latitude, z.longitude);
    if (d <= ZONE_MAX_KM && (!best || d < best.d)) best = { z, d };
  }
  return best ? best.z : null;
}

function compute(db) {
  const tally = new Map();
  const at = (z) => {
    const key = `${z.city}|${z.name}`;
    if (!tally.has(key)) tally.set(key, { city: z.city, name: z.name, latitude: z.latitude, longitude: z.longitude, recent: 0, waiting: 0, courierIds: [] });
    return tally.get(key);
  };
  const recent = db.prepare(`SELECT r.latitude, r.longitude FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
    WHERE o.fulfillment = 'DELIVERY' AND o.status NOT IN ('REFUSED', 'CANCELLED') AND o.created_at >= datetime('now', ?)`).all(`-${WINDOW_MIN} minutes`);
  for (const r of recent) { const z = zoneOf(r.latitude, r.longitude); if (z) at(z).recent += 1; }
  const waiting = db.prepare(`SELECT r.latitude, r.longitude FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
    WHERE o.fulfillment = 'DELIVERY' AND o.courier_id IS NULL AND o.status IN ('ACCEPTED', 'PREPARING', 'READY')`).all();
  for (const r of waiting) { const z = zoneOf(r.latitude, r.longitude); if (z) at(z).waiting += 1; }
  const free = db.prepare(`SELECT c.id, c.latitude, c.longitude FROM couriers c
    WHERE c.is_online = 1 AND c.latitude IS NOT NULL AND c.position_at >= datetime('now', ?)
      AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.courier_id = c.id AND o.status IN (${placeholders(COURIER_STATUSES)}))`)
    .all(`-${SEEN_MIN} minutes`, ...COURIER_STATUSES);
  for (const c of free) { const z = zoneOf(c.latitude, c.longitude); if (z) at(z).courierIds.push(c.id); }
  return [...tally.values()].filter((z) => z.recent > 0 || z.waiting > 0);
}

function createZones({ now = () => Date.now() } = {}) {
  let cache = null;

  // Ce que voit un livreur : quartiers actifs, du plus demandé au moins demandé, avec sa distance.
  function view(db, courier) {
    if (!cache || now() - cache.at >= REFRESH_MS) cache = { at: now(), zones: compute(db) };
    const hasPos = typeof courier.latitude === 'number' && typeof courier.longitude === 'number';
    const zones = cache.zones.map((z) => {
      const others = z.courierIds.filter((id) => id !== courier.id).length;
      const need = z.waiting + Math.ceil(z.recent / ORDERS_PER_COURIER_HOUR);
      const score = z.recent + 2 * z.waiting;
      return {
        city: z.city,
        name: z.name,
        latitude: z.latitude,
        longitude: z.longitude,
        orders_hour: z.recent >= MIN_SHOWN ? z.recent : null,
        orders_hour_low: z.recent > 0 && z.recent < MIN_SHOWN,
        waiting: z.waiting,
        couriers_free: others,
        // Il manque des livreurs : des commandes attendent, ou la demande de l'heure dépasse les livreurs présents.
        short: z.waiting > others || (z.recent >= MIN_SHOWN && need > others),
        level: score >= 6 ? 3 : score >= 3 ? 2 : 1,
        distance_km: hasPos ? round1(distanceKm(courier.latitude, courier.longitude, z.latitude, z.longitude)) : null,
      };
    }).sort((a, b) => (b.level - a.level) || (Number(b.short) - Number(a.short))
      || ((a.distance_km === null ? 1e9 : a.distance_km) - (b.distance_km === null ? 1e9 : b.distance_km)));
    return { updated_at: new Date(cache.at).toISOString(), refresh_seconds: REFRESH_MS / 1000, window_minutes: WINDOW_MIN, min_shown: MIN_SHOWN, zones };
  }

  return { view };
}

module.exports = { createZones, zoneOf, ZONES, MIN_SHOWN };
