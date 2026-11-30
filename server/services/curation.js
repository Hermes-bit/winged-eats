'use strict';

// Décisions de tri des fiches Google, prises par l'administrateur Winged Eats.
//
// Stockage : un fichier JSON versionné avec le code (server/curation.json). Il ne contient que
// l'identifiant Google de chaque fiche et les choix de Winged Eats (validée, masquée, catégorie,
// quartier, photos masquées, note) : aucune donnée Google (nom, adresse, photo), conformément aux
// conditions de Google Maps Platform.
//
// L'administration se fait en local (ADMIN_PASSWORD dans .env) ; le fichier est ensuite publié
// avec le code. Sans ADMIN_PASSWORD (cas du serveur en ligne), les décisions sont lues mais
// l'administration est fermée.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ApiError } = require('../errors');
const { categoryInfo } = require('./categories');

const PLACE_ID_RE = /^[A-Za-z0-9_-]{8,300}$/;
const OSM_ID_RE = /^(node|way|relation)\/[1-9]\d*$/;
const STATUSES = ['verified', 'hidden'];
const SESSION_MS = 8 * 60 * 60 * 1000;
const PAGE = 100;
const EMPTY = { places: {}, excluded_osm_ids: [] };

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest();
const isText = (v, max) => v === null || (typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max && !/[\u0000-\u001f\u007f]/.test(v));

// Vérifie et normalise une décision. Renvoie null quand il n'y a plus rien à retenir.
function validateDecision(input) {
  if (!input || typeof input !== 'object') throw new ApiError(400, 'Décision invalide.');
  const status = input.status ?? null;
  const category = input.category ?? null;
  const quartier = input.quartier ?? null;
  const note = input.note ?? null;
  const photosHidden = input.photos_hidden ?? false;
  if (status !== null && !STATUSES.includes(status)) throw new ApiError(400, 'Statut invalide (verified, hidden ou null).');
  if (category !== null && (typeof category !== 'string' || !categoryInfo(category))) throw new ApiError(400, 'Catégorie inconnue.');
  if (!isText(quartier, 60)) throw new ApiError(400, 'Quartier invalide (60 caractères au plus).');
  if (!isText(note, 200)) throw new ApiError(400, 'Note invalide (200 caractères au plus).');
  if (typeof photosHidden !== 'boolean') throw new ApiError(400, 'photos_hidden doit être un booléen.');
  const decision = {
    status, category, quartier: quartier && quartier.trim(), photos_hidden: photosHidden, note: note && note.trim(),
  };
  const empty = !status && !category && !decision.quartier && !photosHidden && !decision.note;
  return empty ? null : decision;
}

function readFile(file) {
  if (!fs.existsSync(file)) return structuredClone(EMPTY);
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new Error(`Fichier de tri illisible : ${file}`); }
  const places = data.places || {};
  const osm = data.excluded_osm_ids || [];
  if (typeof places !== 'object' || Array.isArray(places)) throw new Error('Fichier de tri invalide : « places » doit être un objet');
  if (!Array.isArray(osm) || !osm.every((id) => typeof id === 'string' && OSM_ID_RE.test(id))) {
    throw new Error('Fichier de tri invalide : identifiants OpenStreetMap incorrects');
  }
  const clean = {};
  for (const [id, raw] of Object.entries(places)) {
    if (!PLACE_ID_RE.test(id)) throw new Error(`Fichier de tri invalide : identifiant Google incorrect (${id})`);
    let decision;
    try { decision = validateDecision(raw); } catch (e) { throw new Error(`Fichier de tri invalide pour ${id} : ${e.message}`); }
    if (decision) clean[id] = { ...decision, updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : null };
  }
  return { places: clean, excluded_osm_ids: osm };
}

function createCuration({ file, adminPassword = null, now = () => Date.now() } = {}) {
  const state = file ? readFile(file) : structuredClone(EMPTY);
  const secret = adminPassword ? sha256(adminPassword) : null;
  const sessions = new Map();

  function persist() {
    if (!file) return;
    const body = {
      _lisez_moi: 'Décisions de tri des fiches Google Maps (identifiant Google + choix Winged Eats). '
        + 'Modifiées depuis /admin/ en local, puis publiées avec le code. Aucune donnée Google n’est stockée ici.',
      places: Object.fromEntries(Object.entries(state.places).sort(([a], [b]) => a.localeCompare(b))),
      excluded_osm_ids: state.excluded_osm_ids,
    };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(body, null, 2)}\n`);
    fs.renameSync(tmp, file);
  }

  function ensureConfigured() {
    if (!secret) throw new ApiError(503, 'Administration fermée sur ce serveur. Elle se fait en local : ajoutez ADMIN_PASSWORD dans le fichier .env.');
  }

  return {
    configured: Boolean(secret),
    excludedOsmIds: () => [...state.excluded_osm_ids],

    async login(password) {
      ensureConfigured();
      if (typeof password !== 'string' || !password || password.length > 1024) throw new ApiError(400, 'Mot de passe invalide.');
      if (!crypto.timingSafeEqual(sha256(password), secret)) throw new ApiError(401, 'Mot de passe incorrect.');
      for (const [t, exp] of sessions) if (exp <= now()) sessions.delete(t);
      const token = crypto.randomBytes(32).toString('base64url');
      sessions.set(token, now() + SESSION_MS);
      return { access_token: token };
    },

    async authenticate(token) {
      ensureConfigured();
      const exp = typeof token === 'string' ? sessions.get(token) : undefined;
      if (!exp) throw new ApiError(401, 'Connexion administrateur requise.');
      if (exp <= now()) { sessions.delete(token); throw new ApiError(401, 'Session expirée. Reconnectez-vous.'); }
    },

    async decisions(ids) {
      if (!ids.every((id) => typeof id === 'string' && PLACE_ID_RE.test(id))) throw new ApiError(400, 'Identifiant Google invalide.');
      return new Map(ids.filter((id) => state.places[id]).map((id) => [id, state.places[id]]));
    },

    async list(offset = 0) {
      if (!Number.isInteger(offset) || offset < 0 || offset > 100000) throw new ApiError(400, 'Page invalide.');
      return Object.entries(state.places)
        .map(([placeId, d]) => ({ place_id: placeId, ...d }))
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
        .slice(offset, offset + PAGE);
    },

    async save(id, input) {
      ensureConfigured();
      if (typeof id !== 'string' || !PLACE_ID_RE.test(id)) throw new ApiError(400, 'Identifiant Google invalide.');
      const decision = validateDecision(input);
      if (decision) state.places[id] = { ...decision, updated_at: new Date(now()).toISOString() };
      else delete state.places[id];
      try { persist(); } catch { throw new ApiError(500, 'Enregistrement du fichier de tri impossible.'); }
      return state.places[id] || null;
    },

    stats() {
      const values = Object.values(state.places);
      return {
        total: values.length,
        verified: values.filter((d) => d.status === 'verified').length,
        hidden: values.filter((d) => d.status === 'hidden').length,
      };
    },
  };
}

module.exports = { createCuration, validateDecision, PAGE };
