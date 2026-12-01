'use strict';

const express = require('express');
const { ApiError } = require('../errors');
const { publicCategories, categoryInfo } = require('../services/categories');
const { dedupe } = require('../services/place-quality');
const { version: APP_VERSION } = require('../../package.json');

// Express 4 ne transmet pas les erreurs des fonctions async : on les redirige vers le gestionnaire commun.
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

function readOrigin(query, required) {
  if (query.lat === undefined && query.lon === undefined && !required) return null;
  const latitude = Number(query.lat);
  const longitude = Number(query.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    throw new ApiError(400, 'Paramètres lat et lon invalides');
  }
  return { latitude, longitude };
}

// Une fiche est publique si l'administrateur l'a validée, ou si le tri automatique n'a rien à lui
// reprocher. Une fiche masquée ou fermée définitivement ne l'est jamais.
function isPublic(place, decision) {
  if (decision?.status === 'hidden') return false;
  if (place.quality.reasons.some((r) => r.code === 'closed')) return false;
  return decision?.status === 'verified' || place.quality.status === 'ok';
}

// Applique les choix de l'administrateur (catégorie, quartier, photos) et retire les champs internes.
function applyDecision(place, decision) {
  const { raw, quality, ...pub } = place;
  if (!decision) return pub;
  const out = { ...pub, verified: decision.status === 'verified' };
  const cat = decision.category && categoryInfo(decision.category);
  if (cat) Object.assign(out, { category: cat.key, category_label: cat.label });
  if (decision.quartier) out.address = out.address ? `${decision.quartier} · ${out.address}` : decision.quartier;
  if (decision.photos_hidden) Object.assign(out, { photo: null }, out.photos ? { photos: [] } : {});
  return out;
}

async function present(list, curation) {
  const decisions = await curation.decisions(list.map((p) => p.id));
  const visible = list
    .filter((p) => isPublic(p, decisions.get(p.id)))
    .map((p) => applyDecision(p, decisions.get(p.id)));
  // Les fiches validées passent en premier, dans l'ordre de Google.
  return dedupe([...visible.filter((p) => p.verified), ...visible.filter((p) => !p.verified)]);
}

function createPlacesRouter(places, google, curation) {
  const router = express.Router();

  // Configuration publique de l'interface. La clé navigateur est faite pour être visible :
  // elle doit être restreinte au domaine du site dans Google Cloud.
  router.get('/config', (req, res) => {
    res.json({
      google: {
        places: places.enabled,
        maps_key: google.browserKey,
        map_id: google.mapId,
      },
      categories: publicCategories(),
      moderation: { excluded_osm_ids: curation.excludedOsmIds() },
      version: APP_VERSION,
    });
  });

  router.get('/places/nearby', wrap(async (req, res) => {
    res.json(await present(await places.nearby(readOrigin(req.query, true)), curation));
  }));

  router.get('/places/search', wrap(async (req, res) => {
    const origin = readOrigin(req.query, true);
    res.json(await present(await places.search(origin, {
      text: typeof req.query.q === 'string' ? req.query.q : '',
      category: typeof req.query.cat === 'string' && req.query.cat ? req.query.cat : null,
    }), curation));
  }));

  router.get('/places/neighborhood', wrap(async (req, res) => {
    const data = await places.neighborhood(readOrigin(req.query, false), {
      name: req.query.name,
      pageToken: req.query.pageToken,
    });
    res.json({ ...data, places: await present(data.places, curation) });
  }));

  router.get('/places/map', wrap(async (req, res) => {
    const data = await places.mapSearch(readOrigin(req.query, true), { pageToken: req.query.pageToken });
    res.json({ ...data, places: await present(data.places, curation) });
  }));

  // Redirige vers l'image hébergée par Google : toujours la photo actuelle de l'établissement.
  router.get('/places/photo', wrap(async (req, res) => {
    const id = typeof req.query.name === 'string' ? req.query.name.split('/')[1] : '';
    const decisions = await curation.decisions(id && /^[A-Za-z0-9_-]{8,300}$/.test(id) ? [id] : []);
    if (decisions.get(id)?.status === 'hidden' || decisions.get(id)?.photos_hidden) throw new ApiError(404, 'Photo indisponible sur Winged Eats');
    const uri = await places.photoUri(req.query.name, req.query.w);
    res.set('Cache-Control', 'no-store');
    res.redirect(302, uri);
  }));

  router.get('/places/:id', wrap(async (req, res) => {
    if (!/^[A-Za-z0-9_-]{8,300}$/.test(req.params.id)) throw new ApiError(400, 'Identifiant Google invalide');
    const decisions = await curation.decisions([req.params.id]);
    const decision = decisions.get(req.params.id);
    if (decision?.status === 'hidden') throw new ApiError(404, 'Établissement indisponible sur Winged Eats');
    const place = await places.details(req.params.id, readOrigin(req.query, false));
    if (!isPublic(place, decision)) throw new ApiError(404, 'Établissement indisponible sur Winged Eats');
    res.json(applyDecision(place, decision));
  }));

  return router;
}

module.exports = { createPlacesRouter, isPublic, applyDecision, present };
