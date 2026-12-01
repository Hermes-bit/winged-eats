'use strict';

// Photos de profil des livreurs et logos des restaurants.
//
// Même contrôle que les photos de plats (JPEG, PNG ou WebP vérifiés sur le contenu, 600 Ko au plus).
// L'adresse publique contient un jeton aléatoire, renouvelé à chaque envoi : on ne peut pas parcourir
// les photos des livreurs en devinant des numéros, et le téléphone peut garder l'image en cache.
// Le client ne reçoit l'adresse de la photo de son livreur qu'avec sa commande.

const crypto = require('crypto');
const { ApiError } = require('../errors');
const { photoType, MAX_PHOTO_BYTES } = require('./menu');

const KINDS = { COURIER: 'COURIER', RESTAURANT: 'RESTAURANT', COVER: 'COVER' };
const TOKEN = /^[0-9a-f]{32}$/;

function savePhoto(db, kind, ownerId, buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new ApiError(400, 'Photo manquante');
  if (buffer.length > MAX_PHOTO_BYTES) throw new ApiError(413, 'Photo trop lourde (600 Ko au plus)');
  const mime = photoType(buffer);
  if (!mime) throw new ApiError(415, 'Format de photo non pris en charge (JPEG, PNG ou WebP)');
  const token = crypto.randomBytes(16).toString('hex');
  db.prepare(`INSERT INTO profile_photos (kind, owner_id, mime, data, token, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(kind, owner_id) DO UPDATE SET mime = excluded.mime, data = excluded.data, token = excluded.token, updated_at = excluded.updated_at`)
    .run(kind, ownerId, mime, buffer, token);
  return { photo_url: urlOf(token) };
}

function deletePhoto(db, kind, ownerId) {
  db.prepare('DELETE FROM profile_photos WHERE kind = ? AND owner_id = ?').run(kind, ownerId);
  return { photo_url: null };
}

const urlOf = (token) => (token ? `/api/photos/profiles/${token}` : null);

// Adresse de la photo (ou du logo), ou null.
function photoUrl(db, kind, ownerId) {
  const row = db.prepare('SELECT token FROM profile_photos WHERE kind = ? AND owner_id = ?').get(kind, ownerId);
  return urlOf(row && row.token);
}

function getByToken(db, token) {
  if (typeof token !== 'string' || !TOKEN.test(token)) return null;
  return db.prepare('SELECT mime, data FROM profile_photos WHERE token = ?').get(token) || null;
}

module.exports = { KINDS, savePhoto, deletePhoto, photoUrl, getByToken };
