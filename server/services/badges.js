'use strict';

// Badges des restaurants et des livreurs, montrés aux clients :
// - « Vérifié » : Winged Eats a contrôlé les pièces (identité et permis du livreur ; existence et
//   responsable du restaurant) ;
// - l'abonnement choisi : Essentiel, Pro ou Premium pour un restaurant ; Standard ou Pro pour un livreur.
// Tant que le paiement mobile n'existe pas, c'est l'administrateur qui les attribue.

const { ApiError } = require('../errors');

const PLANS = {
  RESTAURANT: ['ESSENTIEL', 'PRO', 'PREMIUM'],
  COURIER: ['STANDARD', 'PRO'],
};
const TABLES = { RESTAURANT: 'restaurants', COURIER: 'couriers' };

// Ligne de la base (colonnes verified et plan) → badges publics.
const badgesOf = (row) => ({ verified: row.verified === 1, plan: row.plan || null });

function checkPlan(kind, plan) {
  if (plan === null || plan === undefined || plan === '') return null;
  if (!PLANS[kind].includes(plan)) throw new ApiError(400, `Abonnement inconnu : ${PLANS[kind].join(', ')} ou aucun`);
  return plan;
}

// { verified?, plan? } : chaque champ est facultatif ; plan null retire l'abonnement.
function setBadges(db, kind, id, body) {
  const b = body || {};
  const table = TABLES[kind];
  const row = Number.isSafeInteger(id) ? db.prepare(`SELECT id, verified, plan FROM ${table} WHERE id = ?`).get(id) : null;
  if (!row) throw new ApiError(404, kind === 'RESTAURANT' ? 'Restaurant introuvable' : 'Livreur introuvable');
  if (b.verified !== undefined && typeof b.verified !== 'boolean') throw new ApiError(400, 'verified doit être un booléen');
  const verified = b.verified === undefined ? row.verified : (b.verified ? 1 : 0);
  const plan = b.plan === undefined ? row.plan : checkPlan(kind, b.plan);
  db.prepare(`UPDATE ${table} SET verified = ?, plan = ? WHERE id = ?`).run(verified, plan, id);
  return { id, badges: badgesOf({ verified, plan }) };
}

module.exports = { PLANS, badgesOf, checkPlan, setBadges };
