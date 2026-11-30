'use strict';

// Qualité des fiches Google Places.
//
// Google renvoie « tout et n'importe quoi » autour d'un point : hôtels, discothèques, fiches sans
// position réelle, adresses faites de boîtes postales ou de numéros de téléphone. Ce module classe
// chaque fiche en trois niveaux :
//   - ok      : affichée ;
//   - review  : masquée tant qu'un administrateur ne l'a pas validée (doute raisonnable) ;
//   - reject  : masquée (ce n'est pas un restaurant, ou il est fermé).
// Les décisions manuelles (server/curation.json) passent avant ces règles, sauf pour une fiche
// fermée définitivement.
//
// Il nettoie aussi l'affichage : noms en MAJUSCULES remis en casse normale, adresses débarrassées
// des boîtes postales, téléphones, « Unnamed Road » et codes plus (« 9F56+RPC »).

const { distanceKm } = require('./geo');
const { fold, DRINK_TYPES } = require('./categories');

// Point utilisé par Google quand il ne connaît pas l'adresse exacte (constaté le 30/11/2026 :
// plusieurs fiches sans rapport placées exactement ici).
const LOCALITY_POINTS = [{ name: 'Ouagadougou', latitude: 12.3714277, longitude: -1.5196603 }];
const LOCALITY_TOLERANCE_KM = 0.02;
// Au moins 3 fiches aux coordonnées identiques : position par défaut, pas une vraie adresse.
const SHARED_POINT_MIN = 3;
const MIN_REVIEWS_WITHOUT_PHOTO = 3;
// En dessous, une note n'est pas représentative (5/5 sur un seul avis).
const MIN_REVIEWS_FOR_RATING = 5;

const FOOD_TYPE_RE = /_restaurant$|^(restaurant|meal_takeaway|meal_delivery|cafe|coffee_shop|bakery|ice_cream_shop|dessert_shop|juice_shop|sandwich_shop|food_court|cafeteria|tea_house|confectionery|chocolate_shop|donut_shop|bagel_shop|diner|deli|bar_and_grill|snack_bar|food)$/;
const FOOD_WORDS_RE = /(^|[^a-z])(maquis|resto|restau|grill|braise|brochette|poulet|porc|poisson|chicken|food|cuisine|kitchen|snack|cafe|pizza|burger|chawarma|shawarma|dibi|choukouya|attieke|garba|riz|tacos)/;
const SUSPECT_NAME_RE = /(^|[^a-z])(events?|evenementiel|traiteur|hotel|auberge|residence|location|agence)([^a-z]|$)/;

const reason = (code, label) => ({ code, label });
const isFoodType = (t) => typeof t === 'string' && FOOD_TYPE_RE.test(t);

function assess(place) {
  const reasons = { reject: [], review: [] };
  const name = fold(place.displayName?.text || place.name);
  const primary = place.primaryType || null;
  const types = (place.types || []).filter(Boolean);
  const typeLabel = place.primaryTypeDisplayName?.text || primary || 'type inconnu';
  const foodName = FOOD_WORDS_RE.test(name);

  if (place.businessStatus === 'CLOSED_PERMANENTLY') reasons.reject.push(reason('closed', 'Fermé définitivement'));
  else if (place.businessStatus === 'CLOSED_TEMPORARILY') reasons.reject.push(reason('closed_temporarily', 'Fermé temporairement'));

  if (primary && DRINK_TYPES.has(primary)) {
    // Bar ou discothèque : gardé seulement s'il sert à manger (maquis, grillades…).
    if (!foodName && !types.some(isFoodType)) reasons.reject.push(reason('drinks_only', `${typeLabel} sans restauration indiquée`));
  } else if (primary && !isFoodType(primary)) {
    reasons.reject.push(reason('not_food', `Pas un restaurant (${typeLabel})`));
  } else if (!primary && !types.some(isFoodType) && !foodName) {
    reasons.reject.push(reason('not_food', 'Pas un restaurant (type inconnu)'));
  }

  const loc = place.location || {};
  if (!Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)) {
    reasons.review.push(reason('no_position', 'Position absente'));
  } else if (LOCALITY_POINTS.some((p) => distanceKm(p.latitude, p.longitude, loc.latitude, loc.longitude) <= LOCALITY_TOLERANCE_KM)) {
    reasons.review.push(reason('default_position', 'Position imprécise : point par défaut de la ville'));
  }

  const count = place.userRatingCount || 0;
  const hasPhoto = Boolean(place.photos && place.photos.length);
  if (count === 0) reasons.review.push(reason('no_reviews', 'Aucun avis client'));
  else if (count < MIN_REVIEWS_WITHOUT_PHOTO && !hasPhoto) reasons.review.push(reason('sparse', 'Fiche très peu renseignée (peu d’avis, aucune photo)'));

  if (SUSPECT_NAME_RE.test(name)) reasons.review.push(reason('suspect_name', 'Nom à vérifier (événementiel, hôtel, traiteur…)'));
  if ((name.match(/\d/g) || []).length >= 8) reasons.review.push(reason('suspect_name', 'Nom à vérifier (numéro de téléphone)'));

  const status = reasons.reject.length ? 'reject' : reasons.review.length ? 'review' : 'ok';
  return { status, reasons: [...reasons.reject, ...reasons.review] };
}

// Plusieurs fiches au même point exact : la position est un point par défaut, pas l'adresse réelle.
function flagSharedPositions(list) {
  const groups = new Map();
  for (const p of list) {
    if (p.latitude === null || p.longitude === null) continue;
    const key = `${p.latitude},${p.longitude}`;
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  for (const p of list) {
    const shared = groups.get(`${p.latitude},${p.longitude}`) || 0;
    if (shared < SHARED_POINT_MIN || p.quality.reasons.some((r) => r.code === 'default_position')) continue;
    p.quality.reasons.push(reason('shared_position', `Position imprécise : partagée avec ${shared - 1} autres fiches`));
    if (p.quality.status === 'ok') p.quality.status = 'review';
  }
  return list;
}

// ---------------------------------------------------------------------
// Nettoyage de l'affichage
// ---------------------------------------------------------------------

const SMALL_WORDS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'a', 'au', 'aux', 'd', 'l', 'en', 'sur', 'the', 'and', 'of']);
const capitalize = (w) => (w ? w.charAt(0).toLocaleUpperCase('fr') + w.slice(1) : w);

function titleCase(text) {
  return text.split(' ').map((token, index) => {
    if (/^[A-ZÀ-Þ0-9]{1,3}$/.test(token) && !SMALL_WORDS.has(token.toLowerCase())) return token; // sigle : VIP, GC, 24H
    return token.toLocaleLowerCase('fr').split(/(['’´])/).map((part, i, parts) => {
      if (/^['’´]$/.test(part)) return part;
      // Article en milieu de nom : « Maison des Saveurs d'Afrique ». Le premier mot garde sa majuscule.
      const isSmall = SMALL_WORDS.has(fold(part)) && index > 0 && i === 0;
      if (isSmall) return part;
      return capitalize(part);
    }).join('');
  }).join(' ');
}

function cleanName(raw) {
  let name = String(raw || '').replace(/\s+/g, ' ').trim().replace(/[\s\-–|,(]+$/, '');
  const letters = name.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  const upper = letters.replace(/[^A-ZÀ-ÖØ-Þ]/g, '').length;
  if (letters.length >= 4 && upper / letters.length > 0.8) name = titleCase(name);
  return name || 'Établissement';
}

const PLUS_CODE_RE = /^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{0,3}$/i;
const CITY_RE = /^(ouaga(dougou)?|bobo(-?dioulasso)?|burkina faso)$/;

function cleanAddress(raw) {
  const kept = [];
  for (const piece of String(raw || '').split(',')) {
    let part = piece.replace(/\s+/g, ' ').trim();
    // Boîte postale en fin de morceau (« 114 Rue Gandaogo 09 BP 897 ») : on garde la rue.
    const bp = part.search(/\d*\s*b\.?\s?p\.?\s*\d/i);
    if (bp > 0) part = part.slice(0, bp).trim().replace(/\s+\d+$/, '');
    const f = fold(part);
    const compact = f.replace(/[\s.]/g, '');
    if (!part || (part.match(/[A-Za-zÀ-ÿ]/g) || []).length < 2 && !/\d/.test(part)) continue;
    if (PLUS_CODE_RE.test(part)) continue; // code plus Google (9F56+RPC)
    if (/bp\d/.test(compact) || /^\d*bp$/.test(compact)) continue; // boîte postale seule (01 BP 3852)
    if (/^\+?226/.test(compact) || (part.match(/\d/g) || []).length >= 8) continue; // téléphone
    if (/^[\d\s]+$/.test(part) && (part.match(/\d/g) || []).length >= 4) continue; // morceau de téléphone
    if (/^\d{1,5}$/.test(part)) continue; // numéro seul, sans rue
    if (/^(unnamed road|route sans nom)$/.test(f)) continue;
    if (CITY_RE.test(f) || /^\d+\s+commune\b/.test(f)) continue; // la ville est affichée à part
    if (!kept.some((k) => fold(k) === f)) kept.push(part);
  }
  return kept.length ? kept.join(', ') : null;
}

const reliableRating = (rating, count) => (typeof rating === 'number' && count >= MIN_REVIEWS_FOR_RATING ? rating : null);

// Doublons : même nom (sans accents ni ponctuation) à moins de 150 m. On garde la fiche la plus suivie.
function dedupe(list) {
  const key = (p) => fold(p.name).replace(/[^a-z0-9]/g, '');
  const kept = [];
  for (const p of list) {
    const twin = kept.findIndex((k) => key(k) === key(p) && k.latitude !== null && p.latitude !== null
      && distanceKm(k.latitude, k.longitude, p.latitude, p.longitude) < 0.15);
    if (twin === -1) kept.push(p);
    else if ((p.rating_count || 0) > (kept[twin].rating_count || 0)) kept[twin] = p;
  }
  return kept;
}

module.exports = {
  assess, flagSharedPositions, cleanName, cleanAddress, reliableRating, dedupe, titleCase,
  LOCALITY_POINTS, MIN_REVIEWS_FOR_RATING,
};
