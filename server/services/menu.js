'use strict';

// Menu saisi par le restaurateur lui-même : rubriques, plats et choix (accompagnement, suppléments).
//
// Règles :
// - un restaurateur ne modifie que son propre menu (chaque requête vérifie le restaurant) ;
// - prix en francs CFA entiers ; tout est validé ici, jamais sur la foi de l'interface ;
// - retirer un plat ou une rubrique le cache (archived = 1) au lieu de l'effacer, car d'anciennes
//   commandes y font référence ;
// - modifier un plat remplace ses choix : les commandes passées gardent le libellé des options choisies.

const { ApiError } = require('../errors');

const LIMITS = {
  name: 100, description: 300, groupName: 60, optionName: 60,
  maxPrice: 500000, maxDelta: 100000, groups: 6, options: 12, categories: 30, items: 300,
};

function text(value, label, max, { required = true } = {}) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    if (required) throw new ApiError(400, `${label} : champ obligatoire`);
    return null;
  }
  if (typeof value !== 'string' || /[\u0000-\u0009\u000b-\u001f\u007f]/.test(value)) throw new ApiError(400, `${label} : texte invalide`);
  const clean = value.trim().replace(/[ \t]+/g, ' ');
  if (clean.length > max) throw new ApiError(400, `${label} : ${max} caractères au plus`);
  return clean;
}

function amount(value, label, max) {
  if (!Number.isInteger(value) || value < 0 || value > max) {
    throw new ApiError(400, `${label} : nombre entier de francs CFA entre 0 et ${max.toLocaleString('fr-FR')}`);
  }
  return value;
}

// Choix d'un plat : [{ name, required, max_choices, options: [{ name, price_delta }] }].
function validateGroups(groups) {
  if (groups === undefined || groups === null) return [];
  if (!Array.isArray(groups) || groups.length > LIMITS.groups) throw new ApiError(400, `Choix : ${LIMITS.groups} groupes au plus`);
  return groups.map((g, i) => {
    if (!g || typeof g !== 'object') throw new ApiError(400, `Choix n°${i + 1} invalide`);
    const name = text(g.name, `Nom du choix n°${i + 1}`, LIMITS.groupName);
    if (!Array.isArray(g.options) || g.options.length === 0 || g.options.length > LIMITS.options) {
      throw new ApiError(400, `${name} : entre 1 et ${LIMITS.options} options`);
    }
    const options = g.options.map((o, j) => ({
      name: text(o && o.name, `${name}, option n°${j + 1}`, LIMITS.optionName),
      price_delta: amount(o && o.price_delta === undefined ? 0 : o && o.price_delta, `${name}, supplément de l'option n°${j + 1}`, LIMITS.maxDelta),
    }));
    const required = g.required === undefined ? false : g.required;
    if (typeof required !== 'boolean') throw new ApiError(400, `${name} : « obligatoire » doit être oui ou non`);
    const maxChoices = g.max_choices === undefined ? 1 : g.max_choices;
    if (!Number.isInteger(maxChoices) || maxChoices < 1 || maxChoices > options.length) {
      throw new ApiError(400, `${name} : nombre de choix entre 1 et ${options.length}`);
    }
    return { name, required, max_choices: maxChoices, options };
  });
}

function validateItem(body) {
  const b = body || {};
  const available = b.available === undefined ? true : b.available;
  if (typeof available !== 'boolean') throw new ApiError(400, 'Disponibilité invalide');
  return {
    category_id: Number(b.category_id),
    name: text(b.name, 'Nom du plat', LIMITS.name),
    description: text(b.description, 'Description', LIMITS.description, { required: false }),
    price: amount(b.price, 'Prix', LIMITS.maxPrice),
    available,
    option_groups: validateGroups(b.option_groups),
  };
}

function ownCategory(db, restaurantId, categoryId) {
  const cat = Number.isSafeInteger(categoryId)
    ? db.prepare('SELECT * FROM menu_categories WHERE id = ? AND restaurant_id = ? AND archived = 0').get(categoryId, restaurantId)
    : null;
  if (!cat) throw new ApiError(404, 'Rubrique introuvable');
  return cat;
}

function ownItem(db, restaurantId, itemId) {
  const item = Number.isSafeInteger(itemId)
    ? db.prepare('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ? AND archived = 0').get(itemId, restaurantId)
    : null;
  if (!item) throw new ApiError(404, 'Plat introuvable');
  return item;
}

function transaction(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function insertGroups(db, itemId, groups) {
  const insertGroup = db.prepare('INSERT INTO option_groups (item_id, name, required, max_choices) VALUES (?, ?, ?, ?)');
  const insertOption = db.prepare('INSERT INTO options (group_id, name, price_delta) VALUES (?, ?, ?)');
  for (const g of groups) {
    const groupId = Number(insertGroup.run(itemId, g.name, g.required ? 1 : 0, g.max_choices).lastInsertRowid);
    for (const o of g.options) insertOption.run(groupId, o.name, o.price_delta);
  }
}

// ---------------------------------------------------------------------
// Rubriques
// ---------------------------------------------------------------------

function createCategory(db, restaurantId, body) {
  const name = text((body || {}).name, 'Nom de la rubrique', LIMITS.name);
  const { n, last } = db.prepare('SELECT COUNT(*) AS n, MAX(position) AS last FROM menu_categories WHERE restaurant_id = ? AND archived = 0').get(restaurantId);
  if (n >= LIMITS.categories) throw new ApiError(409, `${LIMITS.categories} rubriques au plus`);
  const id = Number(db.prepare('INSERT INTO menu_categories (restaurant_id, name, position) VALUES (?, ?, ?)')
    .run(restaurantId, name, (last ?? -1) + 1).lastInsertRowid);
  return { id, name };
}

function renameCategory(db, restaurantId, categoryId, body) {
  ownCategory(db, restaurantId, categoryId);
  const name = text((body || {}).name, 'Nom de la rubrique', LIMITS.name);
  db.prepare('UPDATE menu_categories SET name = ? WHERE id = ?').run(name, categoryId);
  return { id: categoryId, name };
}

// Retirer une rubrique retire aussi ses plats.
function archiveCategory(db, restaurantId, categoryId) {
  ownCategory(db, restaurantId, categoryId);
  transaction(db, () => {
    db.prepare('UPDATE menu_items SET archived = 1 WHERE category_id = ? AND restaurant_id = ?').run(categoryId, restaurantId);
    db.prepare('UPDATE menu_categories SET archived = 1 WHERE id = ?').run(categoryId);
  });
  return { id: categoryId, archived: true };
}

// ---------------------------------------------------------------------
// Plats
// ---------------------------------------------------------------------

function createItem(db, restaurantId, body) {
  const item = validateItem(body);
  ownCategory(db, restaurantId, item.category_id);
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM menu_items WHERE restaurant_id = ? AND archived = 0').get(restaurantId);
  if (n >= LIMITS.items) throw new ApiError(409, `${LIMITS.items} plats au plus`);
  return transaction(db, () => {
    const id = Number(db.prepare(`INSERT INTO menu_items (restaurant_id, category_id, name, description, price, available)
      VALUES (?, ?, ?, ?, ?, ?)`).run(restaurantId, item.category_id, item.name, item.description, item.price, item.available ? 1 : 0).lastInsertRowid);
    insertGroups(db, id, item.option_groups);
    return { id };
  });
}

function updateItem(db, restaurantId, itemId, body) {
  ownItem(db, restaurantId, itemId);
  const item = validateItem(body);
  ownCategory(db, restaurantId, item.category_id);
  return transaction(db, () => {
    db.prepare('UPDATE menu_items SET category_id = ?, name = ?, description = ?, price = ?, available = ? WHERE id = ?')
      .run(item.category_id, item.name, item.description, item.price, item.available ? 1 : 0, itemId);
    // Plat remis disponible depuis l'éditeur : la raison et l'heure de retour n'ont plus lieu d'être.
    if (item.available) db.prepare('UPDATE menu_items SET unavailable_reason = NULL, available_at = NULL WHERE id = ?').run(itemId);
    // Les options sont supprimées avec leur groupe (ON DELETE CASCADE).
    db.prepare('DELETE FROM option_groups WHERE item_id = ?').run(itemId);
    insertGroups(db, itemId, item.option_groups);
    return { id: itemId };
  });
}

// Disponibilité : { available, reason?, available_at? }. Un plat indisponible peut annoncer une raison
// (« Épuisé », « En cuisson »…) et une heure de retour : il redevient disponible tout seul à cette heure.
const MAX_RETURN_MS = 7 * 24 * 60 * 60 * 1000;
function setItemAvailability(db, restaurantId, itemId, body, now = Date.now()) {
  const b = body && typeof body === 'object' ? body : {};
  if (typeof b.available !== 'boolean') throw new ApiError(400, 'available doit être un booléen');
  ownItem(db, restaurantId, itemId);
  if (b.available) {
    db.prepare('UPDATE menu_items SET available = 1, unavailable_reason = NULL, available_at = NULL WHERE id = ?').run(itemId);
    return { id: itemId, available: true, unavailable_reason: null, available_at: null };
  }
  const reason = text(b.reason, 'Raison', 100, { required: false });
  let availableAt = null;
  if (b.available_at !== undefined && b.available_at !== null && b.available_at !== '') {
    const t = typeof b.available_at === 'string' ? Date.parse(b.available_at) : NaN;
    if (!Number.isFinite(t) || t <= now || t > now + MAX_RETURN_MS) {
      throw new ApiError(400, 'Heure de retour invalide : dans le futur, et dans les 7 jours');
    }
    availableAt = new Date(t).toISOString();
  }
  db.prepare('UPDATE menu_items SET available = 0, unavailable_reason = ?, available_at = ? WHERE id = ?').run(reason, availableAt, itemId);
  return { id: itemId, available: false, unavailable_reason: reason, available_at: availableAt };
}

// ---------------------------------------------------------------------
// Photos des plats
// ---------------------------------------------------------------------

const MAX_PHOTO_BYTES = 600 * 1024;
// On vérifie le contenu réel du fichier, pas seulement le type annoncé.
function photoType(buffer) {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function savePhoto(db, restaurantId, itemId, buffer) {
  ownItem(db, restaurantId, itemId);
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new ApiError(400, 'Photo manquante');
  if (buffer.length > MAX_PHOTO_BYTES) throw new ApiError(413, 'Photo trop lourde (600 Ko au plus)');
  const mime = photoType(buffer);
  if (!mime) throw new ApiError(415, 'Format de photo non pris en charge (JPEG, PNG ou WebP)');
  db.prepare(`INSERT INTO item_photos (item_id, mime, data, updated_at) VALUES (?, ?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now'))
    ON CONFLICT(item_id) DO UPDATE SET mime = excluded.mime, data = excluded.data, updated_at = excluded.updated_at`).run(itemId, mime, buffer);
  return { id: itemId, photo: true };
}

function deletePhoto(db, restaurantId, itemId) {
  ownItem(db, restaurantId, itemId);
  db.prepare('DELETE FROM item_photos WHERE item_id = ?').run(itemId);
  return { id: itemId, photo: false };
}

// Photo publique d'un plat encore au menu.
function getPhoto(db, itemId) {
  if (!Number.isSafeInteger(itemId)) return null;
  return db.prepare(`SELECT p.mime, p.data FROM item_photos p JOIN menu_items i ON i.id = p.item_id
    WHERE p.item_id = ? AND i.archived = 0`).get(itemId) || null;
}

function archiveItem(db, restaurantId, itemId) {
  ownItem(db, restaurantId, itemId);
  db.prepare('UPDATE menu_items SET archived = 1 WHERE id = ?').run(itemId);
  return { id: itemId, archived: true };
}

module.exports = {
  createCategory, renameCategory, archiveCategory, createItem, updateItem, setItemAvailability, archiveItem, validateGroups, LIMITS,
  savePhoto, deletePhoto, getPhoto, photoType, MAX_PHOTO_BYTES,
};
