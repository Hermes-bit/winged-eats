'use strict';

// Inscriptions depuis l'application : « Inscrire mon restaurant » et « Devenir livreur ».
//
// 1. Le candidat remplit le formulaire. La candidature est enregistrée « en attente » ; son téléphone
//    garde un jeton secret pour suivre la réponse (le serveur n'en garde que l'empreinte).
// 2. Winged Eats l'appelle et vérifie ses pièces, puis l'administrateur accepte (le compte est créé,
//    avec ses badges) ou refuse (motif facultatif, montré au candidat).
// 3. Acceptée : à sa prochaine visite, le téléphone du candidat reçoit son code de connexion, une
//    seule fois. Le code est créé à ce moment-là : il n'est jamais enregistré en clair.

const crypto = require('crypto');
const { ApiError } = require('../errors');
const { hashCode, isDemoName } = require('../seed');
const { normalizePhone } = require('./orders');
const partners = require('./partners');
const couriers = require('./couriers');
const badges = require('./badges');

const KINDS = ['RESTAURANT', 'COURIER'];
const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];
const CITIES = { ouaga: 'Ouagadougou', bobo: 'Bobo-Dioulasso' };
// Garde-fou contre l'envoi massif de candidatures (formulaire public).
const MAX_PENDING = 300;
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

const { text } = partners;
const optional = (value, label, min, max) => text(value, label, min, max, { required: false });

function name(value, label, max) {
  const clean = text(value, label, 2, max);
  if (isDemoName(clean)) throw new ApiError(400, `${label} : la mention « (démo) » est réservée aux comptes de test`);
  return clean;
}

function position(b) {
  if ((b.latitude === undefined || b.latitude === null) && (b.longitude === undefined || b.longitude === null)) return [null, null];
  const lat = Number(b.latitude);
  const lon = Number(b.longitude);
  const { BOUNDS } = partners;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < BOUNDS.minLat || lat > BOUNDS.maxLat || lon < BOUNDS.minLon || lon > BOUNDS.maxLon) {
    throw new ApiError(400, 'Position du restaurant hors du Burkina Faso : réessayez depuis le restaurant, ou laissez-la vide');
  }
  return [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6];
}

function validate(body) {
  const b = body || {};
  if (!KINDS.includes(b.kind)) throw new ApiError(400, 'Type de candidature inconnu');
  const phone = normalizePhone(b.phone);
  if (!phone) throw new ApiError(400, 'Téléphone invalide (8 chiffres, +226)');
  if (!CITIES[b.city]) throw new ApiError(400, 'Ville : Ouagadougou ou Bobo-Dioulasso');
  if (b.consent !== true) throw new ApiError(400, 'Acceptez que Winged Eats vous appelle pour vérifier votre candidature');
  const common = {
    kind: b.kind, phone, city: b.city,
    plan: b.plan ? badges.checkPlan(b.kind, b.plan) : null,
    message: optional(b.message, 'Message', 2, 300),
  };
  if (b.kind === 'COURIER') {
    if (!couriers.VEHICLES.includes(b.vehicle)) throw new ApiError(400, 'Véhicule : moto ou voiture');
    if (b.documents !== true) throw new ApiError(400, 'Il faut une pièce d’identité et un permis de conduire valides');
    return { ...common, name: name(b.name, 'Nom', 60), vehicle: b.vehicle, quartier: optional(b.quartier, 'Quartier', 2, 60) };
  }
  if (!partners.PARTNER_CATEGORIES.includes(b.category)) throw new ApiError(400, 'Choisissez le type de cuisine');
  const [latitude, longitude] = position(b);
  return {
    ...common,
    name: name(b.name, 'Nom du restaurant', 80),
    contact_name: text(b.contact_name, 'Nom du responsable', 2, 60),
    category: b.category,
    quartier: text(b.quartier, 'Quartier', 2, 60),
    address_hint: text(b.address_hint, 'Repère', 3, 200),
    latitude,
    longitude,
  };
}

function createApplication(db, body) {
  const a = validate(body);
  if (db.prepare("SELECT 1 FROM applications WHERE kind = ? AND phone = ? AND status = 'PENDING'").get(a.kind, a.phone)) {
    throw new ApiError(409, 'Une candidature est déjà en cours pour ce numéro. Suivez-la dans l’application.');
  }
  if (db.prepare("SELECT COUNT(*) AS n FROM applications WHERE status = 'PENDING'").get().n >= MAX_PENDING) {
    throw new ApiError(503, 'Trop de candidatures en attente pour le moment. Réessayez dans quelques jours.');
  }
  const token = crypto.randomBytes(24).toString('base64url');
  const id = Number(db.prepare(`INSERT INTO applications
    (kind, name, contact_name, phone, city, quartier, address_hint, category, vehicle, latitude, longitude, plan, message, token_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    a.kind, a.name, a.contact_name || null, a.phone, a.city, a.quartier || null, a.address_hint || null, a.category || null,
    a.vehicle || null, a.latitude ?? null, a.longitude ?? null, a.plan, a.message, hashCode(token),
  ).lastInsertRowid);
  return { id, kind: a.kind, status: 'PENDING', token };
}

function byToken(db, token) {
  const row = typeof token === 'string' && TOKEN_RE.test(token)
    ? db.prepare('SELECT * FROM applications WHERE token_hash = ?').get(hashCode(token)) : null;
  if (!row) throw new ApiError(404, 'Candidature introuvable');
  return row;
}

// Nouveau code du compte créé à l'acceptation (l'ancien, jamais montré, ne sert plus).
function issueCode(db, app) {
  try {
    return app.kind === 'RESTAURANT'
      ? partners.resetPartnerCode(db, app.account_id).partner_code
      : couriers.resetCourierCode(db, app.account_id).courier_code;
  } catch { return null; }
}

// Ce que voit le candidat. Acceptée et code jamais remis : le code est créé et remis maintenant.
function applicantView(db, token) {
  const app = byToken(db, token);
  let code = null;
  if (app.status === 'APPROVED' && !app.code_given_at) {
    const claim = db.prepare("UPDATE applications SET code_given_at = datetime('now') WHERE id = ? AND code_given_at IS NULL").run(app.id);
    if (claim.changes === 1) code = issueCode(db, app);
  }
  return {
    id: app.id,
    kind: app.kind,
    status: app.status,
    name: app.name,
    phone: app.phone,
    city: app.city,
    created_at: app.created_at,
    decided_at: app.decided_at,
    reason: app.status === 'REJECTED' ? app.reason : null,
    code,
    code_given: Boolean(code || app.code_given_at),
  };
}

// Le candidat retire sa candidature (erreur de saisie, changement d'avis) tant qu'elle est en attente.
function withdraw(db, token) {
  const app = byToken(db, token);
  if (app.status !== 'PENDING') throw new ApiError(409, 'Candidature déjà traitée');
  db.prepare('DELETE FROM applications WHERE id = ?').run(app.id);
  return { withdrawn: true };
}

// ---------------------------------------------------------------------
// Administration
// ---------------------------------------------------------------------

function listApplications(db, status) {
  const filter = STATUSES.includes(status) ? status : null;
  const rows = db.prepare(`SELECT id, kind, status, name, contact_name, phone, city, quartier, address_hint, category, vehicle,
      latitude, longitude, plan, message, account_id, reason, code_given_at, created_at, decided_at
    FROM applications ${filter ? 'WHERE status = ?' : ''} ORDER BY id DESC LIMIT 200`).all(...(filter ? [filter] : []));
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of db.prepare('SELECT status, COUNT(*) AS n FROM applications GROUP BY status').all()) counts[r.status] = r.n;
  return { applications: rows, counts };
}

function pendingApplication(db, id) {
  const app = Number.isSafeInteger(id) ? db.prepare('SELECT * FROM applications WHERE id = ?').get(id) : null;
  if (!app) throw new ApiError(404, 'Candidature introuvable');
  if (app.status !== 'PENDING') throw new ApiError(409, 'Candidature déjà traitée');
  return app;
}

// Acceptation : création du compte (les champs envoyés par l'administrateur complètent ou corrigent
// la candidature : position du restaurant, catégorie…) et badges de départ.
function approve(db, id, body) {
  const app = pendingApplication(db, id);
  const b = body || {};
  const pick = (key) => (b[key] !== undefined ? b[key] : app[key]);
  db.exec('BEGIN');
  try {
    const accountId = app.kind === 'RESTAURANT'
      ? partners.createPartner(db, {
        name: pick('name'), category: pick('category'), quartier: pick('quartier'), address_hint: pick('address_hint'),
        latitude: pick('latitude'), longitude: pick('longitude'),
        opening_hours: b.opening_hours, prep_minutes: b.prep_minutes, delivery_enabled: b.delivery_enabled, pickup_enabled: b.pickup_enabled,
      }).id
      : couriers.createCourier(db, { name: pick('name'), phone: app.phone, vehicle: pick('vehicle') }).id;
    badges.setBadges(db, app.kind, accountId, { verified: b.verified === undefined ? false : b.verified, plan: pick('plan') });
    db.prepare("UPDATE applications SET status = 'APPROVED', account_id = ?, decided_at = datetime('now') WHERE id = ?").run(accountId, app.id);
    db.exec('COMMIT');
    return { id: app.id, status: 'APPROVED', account_id: accountId };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function reject(db, id, body) {
  const app = pendingApplication(db, id);
  const reason = optional((body || {}).reason, 'Motif', 2, 200);
  db.prepare("UPDATE applications SET status = 'REJECTED', reason = ?, decided_at = datetime('now') WHERE id = ?").run(reason, app.id);
  return { id: app.id, status: 'REJECTED' };
}

// « Nouveau code » donné par l'administrateur : le téléphone du candidat ne recevra plus de code.
function markCodeGiven(db, kind, accountId) {
  db.prepare("UPDATE applications SET code_given_at = datetime('now') WHERE kind = ? AND account_id = ? AND code_given_at IS NULL").run(kind, accountId);
}

module.exports = {
  createApplication, applicantView, withdraw, listApplications, approve, reject, markCodeGiven, KINDS, CITIES,
};
