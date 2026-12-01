'use strict';

// Itinéraires par les rues (données OpenStreetMap, moteur OSRM) : trajet affiché au client et au
// livreur, durée utilisée pour l'heure d'arrivée.
//
// Phase de test : serveur public de FOSSGIS (routing.openstreetmap.de). Ses conditions : une demande
// par seconde au plus, usage léger, attribution OpenStreetMap. D'où :
// - le livreur qui reste sur son itinéraire le garde : on raccourcit le tracé déjà calculé (aucune demande) ;
// - une mémoire des trajets ; les demandes attendent leur tour (au plus 2,5 s) au lieu de se bousculer.
// Avant le lancement public : notre propre serveur (ROUTING_URL).

const MIN_INTERVAL_MS = 1100;
const MAX_WAIT_MS = 2500;
const CACHE_MS = 15 * 60 * 1000;
const CACHE_MAX = 500;
const TIMEOUT_MS = 4000;
const MAX_POINTS = 400;
const ON_ROUTE_M = 40; // au-delà, le livreur a quitté l'itinéraire : on en recalcule un
const round = (v, digits) => Number(v.toFixed(digits));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Garde au plus MAX_POINTS points, en conservant le premier et le dernier.
function thin(coords) {
  if (coords.length <= MAX_POINTS) return coords;
  const step = (coords.length - 1) / (MAX_POINTS - 1);
  return Array.from({ length: MAX_POINTS }, (_, i) => coords[Math.round(i * step)]);
}

// Distances en mètres sur de petites étendues (approximation plane, suffisante en ville).
const meters = (a, b) => Math.hypot((b[0] - a[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (b[1] - a[1]) * 110540);
const pathLength = (pts) => pts.reduce((sum, q, k) => (k ? sum + meters(pts[k - 1], q) : 0), 0);

// Projection de `p` sur le tracé : distance (m), segment et point de la rue le plus proche.
function nearest(coords, p) {
  const kx = 111320 * Math.cos((p.latitude * Math.PI) / 180);
  const ky = 110540;
  let best = { d: Infinity, i: 0, point: coords[0] };
  for (let i = 0; i < coords.length - 1; i += 1) {
    const a = coords[i];
    const b = coords[i + 1];
    const ax = (a[0] - p.longitude) * kx;
    const ay = (a[1] - p.latitude) * ky;
    const dx = (b[0] - a[0]) * kx;
    const dy = (b[1] - a[1]) * ky;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best.d) best = { d, i, point: [round(a[0] + (b[0] - a[0]) * t, 6), round(a[1] + (b[1] - a[1]) * t, 6)] };
  }
  return best;
}

// Reste du trajet depuis le point de la rue où se trouve le livreur, puis chaque virage du tracé :
// distance et durée au prorata de ce qui reste.
function remainder(route, p, near) {
  const coordinates = [near.point, ...route.coordinates.slice(near.i + 1)];
  const share = pathLength(coordinates) / (pathLength(route.coordinates) || 1);
  return { coordinates, distance_m: Math.round(route.distance_m * share), duration_s: Math.round(route.duration_s * share) };
}

function createRouting({ url = null, fetchImpl = (...a) => fetch(...a), now = () => Date.now(), sleep = pause } = {}) {
  const base = url ? url.replace(/\/+$/, '') : null;
  const cache = new Map();
  const byDestination = new Map();
  const pending = new Map();
  let nextFree = 0;

  const remember = (map, key, value) => {
    map.delete(key);
    map.set(key, { at: now(), value });
    if (map.size > CACHE_MAX) map.delete(map.keys().next().value);
  };

  async function request(from, to) {
    const path = `/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}`;
    const res = await fetchImpl(`${base}${path}?overview=full&geometries=geojson&alternatives=false&steps=false`, {
      headers: { 'User-Agent': 'delivery-app-routing/1.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const r = data && data.code === 'Ok' && Array.isArray(data.routes) ? data.routes[0] : null;
    if (!r || !r.geometry || !Array.isArray(r.geometry.coordinates) || r.geometry.coordinates.length < 2) return null;
    return {
      coordinates: thin(r.geometry.coordinates.map(([lon, lat]) => [round(lon, 6), round(lat, 6)])),
      distance_m: Math.round(r.distance),
      duration_s: Math.round(r.duration),
    };
  }

  // Trajet de `from` à `to` ({ latitude, longitude }), ou null (service indisponible, file d'attente
  // trop longue, désactivé) : l'appelant revient alors à une estimation à vol d'oiseau.
  async function route(from, to) {
    if (!base || !from || !to) return null;
    const b = { latitude: round(to.latitude, 5), longitude: round(to.longitude, 5) };
    const destination = `${b.latitude},${b.longitude}`;

    // Toujours sur l'itinéraire déjà calculé vers cette destination : on le reprend, raccourci.
    const known = byDestination.get(destination);
    if (known && now() - known.at < CACHE_MS) {
      const near = nearest(known.value.coordinates, from);
      if (near.d <= ON_ROUTE_M) return remainder(known.value, from, near);
    }

    // Départ exact (à ~1 m) ; mémoire partagée par les positions à ~10 m près.
    const a = { latitude: round(from.latitude, 5), longitude: round(from.longitude, 5) };
    const key = `${round(from.latitude, 4)},${round(from.longitude, 4)};${destination}`;
    const hit = cache.get(key);
    if (hit && now() - hit.at < CACHE_MS) { remember(byDestination, destination, hit.value); return hit.value; }
    if (pending.has(key)) return pending.get(key);

    // Une demande par seconde au plus : on attend son tour, sauf si la file est trop longue.
    const wait = Math.max(0, nextFree - now());
    if (wait > MAX_WAIT_MS) return hit ? hit.value : null;
    nextFree = Math.max(now(), nextFree) + MIN_INTERVAL_MS;
    const job = sleep(wait)
      .then(() => request(a, b))
      .catch(() => null)
      .then((value) => {
        if (value) {
          remember(cache, key, value);
          remember(byDestination, destination, value);
        }
        return value || (hit ? hit.value : null);
      })
      .finally(() => pending.delete(key));
    pending.set(key, job);
    return job;
  }

  return { enabled: Boolean(base), route };
}

module.exports = { createRouting };
