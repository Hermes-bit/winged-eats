'use strict';

// Restaurants réels via l'API officielle Google Places (New).
//
// Règles Google Maps Platform respectées ici :
// - aucune donnée Google n'est enregistrée en base : chaque affichage interroge l'API en direct,
//   ce qui garde les photos, notes et horaires à jour automatiquement ;
// - la clé serveur ne quitte jamais le serveur (les photos passent par /api/places/photo) ;
// - l'interface affiche la mention « Google Maps » et l'auteur de chaque photo.
//
// Chaque fiche est renvoyée avec son diagnostic de qualité (`quality`, voir place-quality.js).
// Le tri (afficher, masquer) est fait par la route, qui applique aussi les décisions manuelles.

const { ApiError } = require('../errors');
const { distanceKm } = require('./geo');
const { CATEGORIES, CATEGORY_BY_KEY, categorize, publicCategories } = require('./categories');
const { assess, flagSharedPositions, cleanName, cleanAddress, reliableRating } = require('./place-quality');

// Types Google utilisés pour « populaires autour de vous » (types historiques, toujours acceptés).
const NEARBY_TYPES = ['restaurant', 'fast_food_restaurant', 'cafe', 'bar', 'bakery', 'meal_takeaway'];

const LIST_FIELDS = [
  'id', 'displayName', 'shortFormattedAddress', 'formattedAddress', 'location', 'types', 'primaryType',
  'primaryTypeDisplayName', 'rating', 'userRatingCount', 'currentOpeningHours', 'photos', 'googleMapsUri', 'businessStatus',
];
const DETAIL_FIELDS = [
  ...LIST_FIELDS, 'regularOpeningHours', 'nationalPhoneNumber', 'internationalPhoneNumber', 'websiteUri', 'editorialSummary',
];

const PLACE_ID_RE = /^[A-Za-z0-9_-]{8,300}$/;
const PHOTO_NAME_RE = /^places\/[A-Za-z0-9_-]{8,300}\/photos\/[A-Za-z0-9_-]{8,1200}$/;

const isValidPlaceId = (id) => typeof id === 'string' && PLACE_ID_RE.test(id);
const isValidPhotoName = (name) => typeof name === 'string' && PHOTO_NAME_RE.test(name);
const isValidPageToken = (token) => token === undefined || (typeof token === 'string' && token.length > 0 && token.length <= 2048 && !/[\u0000-\u001f\u007f]/.test(token));

function webUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function photoOf(p) {
  const authors = (p.authorAttributions || []).filter((a) => a.displayName).map((a) => ({ name: a.displayName, uri: webUrl(a.uri) }));
  return { name: p.name, author: authors[0]?.name || null, author_uri: authors[0]?.uri || null, authors };
}

function normalize(place, origin) {
  const cat = categorize(place);
  const loc = place.location || {};
  const hasLoc = Number.isFinite(loc.latitude) && Number.isFinite(loc.longitude);
  const km = origin && hasLoc ? distanceKm(origin.latitude, origin.longitude, loc.latitude, loc.longitude) : null;
  const rawName = place.displayName?.text || 'Établissement';
  const rawAddress = place.shortFormattedAddress || place.formattedAddress || null;
  const count = place.userRatingCount || 0;
  return {
    id: place.id,
    name: cleanName(rawName),
    address: cleanAddress(rawAddress),
    latitude: hasLoc ? loc.latitude : null,
    longitude: hasLoc ? loc.longitude : null,
    distance_km: km === null ? null : Math.round(km * 10) / 10,
    category: cat.key,
    category_label: cat.label,
    type_label: place.primaryTypeDisplayName?.text || null,
    // Note masquée tant qu'elle repose sur trop peu d'avis (5/5 sur un seul avis).
    rating: reliableRating(place.rating, count),
    rating_count: count,
    open_now: typeof place.currentOpeningHours?.openNow === 'boolean' ? place.currentOpeningHours.openNow : null,
    photo: place.photos && place.photos[0] ? photoOf(place.photos[0]) : null,
    maps_uri: webUrl(place.googleMapsUri),
    // Pour l'administration uniquement (retirés des réponses publiques).
    raw: { name: rawName, address: rawAddress, rating: typeof place.rating === 'number' ? place.rating : null, primary_type: place.primaryType || null },
    quality: assess(place),
  };
}

function normalizeDetails(place, origin) {
  return {
    ...normalize(place, origin),
    address_full: cleanAddress(place.formattedAddress),
    phone: place.internationalPhoneNumber || place.nationalPhoneNumber || null,
    phone_display: place.nationalPhoneNumber || place.internationalPhoneNumber || null,
    website: webUrl(place.websiteUri),
    summary: place.editorialSummary?.text || null,
    hours: place.regularOpeningHours?.weekdayDescriptions || [],
    photos: (place.photos || []).slice(0, 6).map(photoOf),
  };
}

// Compteur d'appels : protège la facturation en cas de boucle ou d'abus.
function createLimiter({ perMinute, perDay, now = () => Date.now() }) {
  let minute = { start: 0, count: 0 };
  let day = { key: '', count: 0 };
  return {
    take() {
      const t = now();
      if (t - minute.start >= 60000) minute = { start: t, count: 0 };
      const dayKey = new Date(t).toISOString().slice(0, 10);
      if (day.key !== dayKey) day = { key: dayKey, count: 0 };
      if (day.count >= perDay) throw new ApiError(429, 'Limite quotidienne d’appels Google atteinte. Réessayez demain ou relevez GOOGLE_MAX_CALLS_PER_DAY.');
      if (minute.count >= perMinute) throw new ApiError(429, 'Trop de requêtes Google en une minute. Réessayez dans un instant.');
      minute.count += 1;
      day.count += 1;
    },
    stats: () => ({ today: day.count, minute: minute.count }),
  };
}

function createPlacesService(google, { fetchImpl = globalThis.fetch } = {}) {
  const enabled = Boolean(google && google.placesKey);
  const limiter = createLimiter({ perMinute: google?.maxCallsPerMinute || 120, perDay: google?.maxCallsPerDay || 3000 });
  const radius = google?.searchRadiusM || 5000;

  function ensureEnabled() {
    if (!enabled) throw new ApiError(503, 'Google Places non configuré : ajoutez GOOGLE_PLACES_API_KEY dans le fichier .env');
  }

  async function call(path, { method = 'GET', body, fields } = {}) {
    ensureEnabled();
    limiter.take();
    let res;
    try {
      res = await fetchImpl(`${google.placesBaseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': google.placesKey,
          ...(fields ? { 'X-Goog-FieldMask': fields } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(502, 'Google Places injoignable. Vérifiez la connexion du serveur.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = data?.error?.message || `HTTP ${res.status}`;
      const errorInfo = Array.isArray(data?.error?.details)
        ? data.error.details.find((entry) => entry?.['@type'] === 'type.googleapis.com/google.rpc.ErrorInfo')
        : null;
      const reason = errorInfo?.reason;
      const code = typeof reason === 'string' && /^[A-Z][A-Z0-9_]{0,79}$/.test(reason) ? reason : null;
      const diagnostic = code ? ` [code Google : ${code}]` : '';
      console.error(`[google-places] ${method} ${path.split('?')[0]} → ${res.status} ${detail}${diagnostic}`);
      if (res.status === 404) throw new ApiError(404, 'Établissement introuvable sur Google');
      throw new ApiError(502, `Google Places a refusé la requête : ${detail}${diagnostic}`);
    }
    return data;
  }

  const circle = (origin, r = radius) => ({ circle: { center: { latitude: origin.latitude, longitude: origin.longitude }, radius: r } });
  const normalizeAll = (places, origin) => flagSharedPositions((places || []).filter((p) => isValidPlaceId(p?.id)).map((p) => normalize(p, origin)));

  return {
    enabled,
    stats: () => limiter.stats(),

    // Établissements populaires autour d'un point (20 au maximum par appel, limite Google).
    async nearby(origin) {
      const data = await call('/places:searchNearby', {
        method: 'POST',
        fields: LIST_FIELDS.map((f) => `places.${f}`).join(','),
        body: {
          includedTypes: NEARBY_TYPES,
          maxResultCount: 20,
          rankPreference: 'POPULARITY',
          languageCode: 'fr',
          regionCode: 'BF',
          locationRestriction: circle(origin),
        },
      });
      return normalizeAll(data.places, origin);
    },

    // Recherche libre ou par catégorie, centrée sur l'adresse du client.
    async search(origin, { text, category }) {
      const cat = category ? CATEGORY_BY_KEY.get(category) : null;
      if (category && !cat) throw new ApiError(400, 'Catégorie inconnue');
      const textQuery = cat ? cat.query : String(text || '').trim().slice(0, 120);
      if (textQuery.length < 2) throw new ApiError(400, 'Recherche trop courte');
      const data = await call('/places:searchText', {
        method: 'POST',
        fields: LIST_FIELDS.map((f) => `places.${f}`).join(','),
        body: { textQuery, pageSize: 20, languageCode: 'fr', regionCode: 'BF', locationBias: circle(origin) },
      });
      let list = normalizeAll(data.places, origin);
      // La recherche Google est « orientée » vers la zone, pas limitée : on écarte ce qui est trop loin.
      list = list.filter((p) => p.distance_km === null || p.distance_km <= 15);
      // Recherche par catégorie : on écarte les fiches classées avec certitude ailleurs (plus de maquis
      // dans « Pizza ») ; un « Restaurant » sans précision est gardé et rangé dans la catégorie demandée.
      if (cat) {
        list = list.filter((p) => p.category === cat.key || p.category === 'restaurant')
          .map((p) => ({ ...p, category: cat.key, category_label: cat.label }));
      }
      return list;
    },

    async neighborhood(origin, { name, pageToken }) {
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(name)) {
        throw new ApiError(400, 'Nom de quartier invalide');
      }
      if (!isValidPageToken(pageToken)) {
        throw new ApiError(400, 'Page de résultats invalide');
      }
      const body = {
        textQuery: `restaurant ${name.trim()}, Ouagadougou, Burkina Faso`,
        includedType: 'restaurant',
        pageSize: 20,
        languageCode: 'fr',
        regionCode: 'BF',
        locationBias: circle({ latitude: 12.3714, longitude: -1.5197 }, 20000),
      };
      if (pageToken) body.pageToken = pageToken;
      const data = await call('/places:searchText', {
        method: 'POST',
        fields: ['nextPageToken', ...LIST_FIELDS.map((f) => `places.${f}`)].join(','),
        body,
      });
      return { places: normalizeAll(data.places, origin), nextPageToken: data.nextPageToken || null };
    },

    async mapSearch(origin, { pageToken }) {
      if (!isValidPageToken(pageToken)) throw new ApiError(400, 'Page de résultats invalide');
      const body = {
        textQuery: 'restaurants', includedType: 'restaurant', pageSize: 20,
        languageCode: 'fr', regionCode: 'BF', locationBias: circle(origin, 10000),
      };
      if (pageToken) body.pageToken = pageToken;
      const data = await call('/places:searchText', {
        method: 'POST',
        fields: ['nextPageToken', ...LIST_FIELDS.map((f) => `places.${f}`)].join(','),
        body,
      });
      return {
        places: normalizeAll(data.places, origin)
          .filter((p) => p.latitude !== null && distanceKm(origin.latitude, origin.longitude, p.latitude, p.longitude) <= 10),
        nextPageToken: data.nextPageToken || null,
      };
    },

    async details(placeId, origin) {
      if (!isValidPlaceId(placeId)) throw new ApiError(400, 'Identifiant Google invalide');
      const place = await call(`/places/${encodeURIComponent(placeId)}?languageCode=fr&regionCode=BF`, { fields: DETAIL_FIELDS.join(',') });
      return normalizeDetails(place, origin);
    },

    // Renvoie l'URL temporaire de l'image hébergée par Google (rien n'est téléchargé ni stocké ici).
    async photoUri(photoName, width) {
      if (!isValidPhotoName(photoName)) throw new ApiError(400, 'Nom de photo invalide');
      const w = Math.min(1200, Math.max(100, Math.round(Number(width) || 480)));
      const data = await call(`/${photoName}/media?maxWidthPx=${w}&skipHttpRedirect=true`);
      if (!data.photoUri || !/^https?:\/\//.test(data.photoUri)) throw new ApiError(502, 'Photo Google indisponible');
      return data.photoUri;
    },
  };
}

module.exports = {
  createPlacesService, categorize, normalize, isValidPlaceId, isValidPhotoName, createLimiter, publicCategories, CATEGORIES,
};
