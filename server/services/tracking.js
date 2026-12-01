'use strict';

// Suivi d'une livraison : trajet restant par les rues et heure d'arrivée estimée.
//
// - Livreur pas encore au restaurant : trajet livreur → restaurant (affiché), puis restaurant → client.
//   Arrivée = max(trajet jusqu'au restaurant, préparation restante) + remise + trajet jusqu'au client.
// - Commande récupérée : trajet livreur → client.
// - Aucun livreur encore : trajet restaurant → client ; on ajoute le temps de trouver un livreur.
// - À emporter : heure à laquelle la commande sera prête.
// Sans itinéraire (services indisponibles et aucun trajet connu), durée estimée à vol d'oiseau avec un
// détour moyen, mais aucun tracé : on ne dessine jamais de ligne droite à travers les pâtés de maisons.

const { distanceKm } = require('./geo');

const HANDOFF_S = 120; // remise de la commande au livreur, au comptoir
const DOORSTEP_S = 60; // stationnement et remise au client
const SEARCH_S = 240; // temps moyen pour qu'un livreur accepte la course
const MIN_PREP_LEFT_S = 60;
const FALLBACK_KMH = 22; // vitesse moyenne en ville
const DETOUR = 1.35; // par les rues, ~35 % de plus qu'à vol d'oiseau
const ACTIVE = ['ACCEPTED', 'PREPARING', 'READY', 'IN_DELIVERY'];

const sqlTime = (s) => (s ? Date.parse(`${String(s).replace(' ', 'T')}Z`) : NaN);
const point = (o) => (o && Number.isFinite(o.latitude) && Number.isFinite(o.longitude) ? { latitude: o.latitude, longitude: o.longitude } : null);

function estimate(a, b) {
  const km = distanceKm(a.latitude, a.longitude, b.latitude, b.longitude) * DETOUR;
  return {
    coordinates: [],
    distance_m: Math.round(km * 1000),
    duration_s: Math.round((km / FALLBACK_KMH) * 3600),
    source: 'estimate',
  };
}

async function leg(routing, a, b) {
  const r = routing ? await routing.route(a, b) : null;
  return r ? { ...r, source: 'streets' } : estimate(a, b);
}

// Préparation restante, d'après l'heure d'acceptation et le temps de préparation du restaurant.
function prepLeft(order, now) {
  if (order.status === 'READY' || order.status === 'IN_DELIVERY') return 0;
  const minutes = (order.restaurant && order.restaurant.prep_minutes) || 20;
  const start = sqlTime(order.accepted_at || order.updated_at);
  const end = (Number.isFinite(start) ? start : now) + minutes * 60000;
  return Math.max(MIN_PREP_LEFT_S, Math.round((end - now) / 1000));
}

const eta = (kind, seconds, now) => ({ kind, seconds: Math.round(seconds), at: new Date(now + seconds * 1000).toISOString() });

// `order` : commande formatée (statut, position du client, restaurant, livreur et sa position).
async function tracking(routing, order, now = Date.now()) {
  const none = { route: null, next_route: null, eta: null };
  if (!order || !ACTIVE.includes(order.status)) return none;
  const prep = prepLeft(order, now);
  if (order.fulfillment === 'PICKUP') return { ...none, eta: eta('READY', prep, now) };

  const resto = point(order.restaurant);
  const home = point(order);
  if (!resto || !home) return none;
  const pos = point(order.courier && order.courier.position);
  const toHome = await leg(routing, resto, home);

  if (order.status === 'IN_DELIVERY') {
    const route = pos ? await leg(routing, pos, home) : toHome;
    return { route: { leg: 'TO_CUSTOMER', ...route }, next_route: null, eta: eta('ARRIVAL', route.duration_s + DOORSTEP_S, now) };
  }
  if (pos) {
    const route = await leg(routing, pos, resto);
    const seconds = Math.max(route.duration_s, prep) + HANDOFF_S + toHome.duration_s + DOORSTEP_S;
    return { route: { leg: 'TO_RESTAURANT', ...route }, next_route: { leg: 'TO_CUSTOMER', ...toHome }, eta: eta('ARRIVAL', seconds, now) };
  }
  const seconds = Math.max(prep, SEARCH_S) + HANDOFF_S + toHome.duration_s + DOORSTEP_S;
  return { route: null, next_route: { leg: 'TO_CUSTOMER', ...toHome }, eta: eta('ARRIVAL', seconds, now) };
}

module.exports = { tracking, prepLeft, HANDOFF_S, DOORSTEP_S, SEARCH_S };
