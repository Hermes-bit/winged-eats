'use strict';

// Comptes des restaurants partenaires, créés par l'administrateur.
// Le code de connexion est montré une seule fois ; seule son empreinte (SHA-256) est enregistrée.

const { ApiError } = require('../errors');
const { hashCode, randomCode, testCode } = require('../seed');
const { partnerPresent } = require('./catalog');
const { badgesOf } = require('./badges');
const { foodRating } = require('./ratings');

// Catégories proposées (les mêmes libellés que l'application client sait illustrer).
const PARTNER_CATEGORIES = ['Maquis', 'Grillades', 'Cuisine africaine', 'Fast-food', 'Pizza', 'Chawarma', 'Asiatique', 'Européenne', 'Café', 'Boulangerie', 'Desserts'];
// Burkina Faso (avec une marge) : évite une position saisie à l'envers ou hors du pays.
const BOUNDS = { minLat: 9.3, maxLat: 15.2, minLon: -5.6, maxLon: 2.5 };

function text(value, label, min, max, { required = true } = {}) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    if (required) throw new ApiError(400, `${label} : champ obligatoire`);
    return null;
  }
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) throw new ApiError(400, `${label} : texte invalide`);
  const clean = value.trim().replace(/\s+/g, ' ');
  if (clean.length < min || clean.length > max) throw new ApiError(400, `${label} : entre ${min} et ${max} caractères`);
  return clean;
}

function validatePartner(body) {
  const b = body || {};
  const latitude = Number(b.latitude);
  const longitude = Number(b.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < BOUNDS.minLat || latitude > BOUNDS.maxLat || longitude < BOUNDS.minLon || longitude > BOUNDS.maxLon) {
    throw new ApiError(400, 'Position invalide : latitude et longitude au Burkina Faso (ex. 12.3657, -1.5340)');
  }
  if (!PARTNER_CATEGORIES.includes(b.category)) throw new ApiError(400, 'Catégorie inconnue');
  const prep = b.prep_minutes === undefined ? 20 : b.prep_minutes;
  if (!Number.isInteger(prep) || prep < 5 || prep > 120) throw new ApiError(400, 'Temps de préparation : entre 5 et 120 minutes');
  const delivery = b.delivery_enabled === undefined ? true : b.delivery_enabled;
  const pickup = b.pickup_enabled === undefined ? true : b.pickup_enabled;
  if (typeof delivery !== 'boolean' || typeof pickup !== 'boolean') throw new ApiError(400, 'Modes de commande invalides');
  if (!delivery && !pickup) throw new ApiError(400, 'Choisissez au moins un mode : livraison ou retrait sur place');
  return {
    name: text(b.name, 'Nom du restaurant', 2, 80),
    category: b.category,
    quartier: text(b.quartier, 'Quartier', 2, 60),
    address_hint: text(b.address_hint, 'Repère', 3, 200),
    latitude: Math.round(latitude * 1e6) / 1e6,
    longitude: Math.round(longitude * 1e6) / 1e6,
    opening_hours: text(b.opening_hours, 'Horaires', 2, 60, { required: false }),
    prep_minutes: prep,
    delivery_enabled: delivery,
    pickup_enabled: pickup,
  };
}

// `codeSecret` : les comptes de test (démo) montrent leur code fixe, tant qu'il fonctionne.
function listPartners(db, { codeSecret = null } = {}) {
  return db.prepare(`SELECT r.id, r.name, r.category, r.quartier, r.address_hint, r.latitude, r.longitude, r.opening_hours,
      r.prep_minutes, r.is_open, r.delivery_enabled, r.pickup_enabled, r.last_seen_at, r.created_at, r.partner_code_hash, r.always_open,
      r.verified, r.plan,
      (SELECT COUNT(*) FROM menu_items i WHERE i.restaurant_id = r.id AND i.archived = 0) AS dishes,
      (SELECT COUNT(*) FROM orders o WHERE o.restaurant_id = r.id) AS orders,
      (SELECT CASE WHEN a.code_given_at IS NULL THEN 'waiting' ELSE 'given' END FROM applications a
        WHERE a.kind = 'RESTAURANT' AND a.account_id = r.id) AS signup
    FROM restaurants r ORDER BY r.name`).all().map(({ partner_code_hash: hash, verified, plan, ...r }) => ({
    ...r,
    badges: badgesOf({ verified, plan }),
    rating: foodRating(db, r.id),
    test_code: testCode(codeSecret, 'restaurant', r.name, hash),
    always_open: r.always_open === 1,
    is_open: r.is_open === 1,
    delivery_enabled: r.delivery_enabled === 1,
    pickup_enabled: r.pickup_enabled === 1,
    online: partnerPresent(r.last_seen_at),
  }));
}

function createPartner(db, body) {
  const p = validatePartner(body);
  // Code unique : on recommence dans le cas (très improbable) d'une collision.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomCode();
    try {
      const id = Number(db.prepare(`INSERT INTO restaurants
        (name, category, quartier, address_hint, latitude, longitude, opening_hours, prep_minutes,
         delivery_enabled, pickup_enabled, is_open, partner_code_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`).run(
        p.name, p.category, p.quartier, p.address_hint, p.latitude, p.longitude, p.opening_hours, p.prep_minutes,
        p.delivery_enabled ? 1 : 0, p.pickup_enabled ? 1 : 0, hashCode(code),
      ).lastInsertRowid);
      return { id, name: p.name, partner_code: code };
    } catch (err) {
      if (!/UNIQUE/.test(String(err.message))) throw err;
    }
  }
  throw new ApiError(500, 'Création du code impossible, réessayez.');
}

// Nouveau code (oubli, ou départ d'un employé) : l'ancien ne fonctionne plus.
function resetPartnerCode(db, id) {
  const row = Number.isSafeInteger(id) ? db.prepare('SELECT id, name FROM restaurants WHERE id = ?').get(id) : null;
  if (!row) throw new ApiError(404, 'Restaurant introuvable');
  const code = randomCode();
  db.prepare('UPDATE restaurants SET partner_code_hash = ? WHERE id = ?').run(hashCode(code), id);
  return { id: row.id, name: row.name, partner_code: code };
}

module.exports = { listPartners, createPartner, resetPartnerCode, validatePartner, text, PARTNER_CATEGORIES, BOUNDS };
