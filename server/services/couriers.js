'use strict';

// Livreurs Winged Eats.
//
// Parcours d'une course :
// 1. le livreur se met « en ligne » dans son espace ; son téléphone envoie sa position GPS ;
// 2. il voit les livraisons acceptées par un restaurant à moins de 8 km, et en accepte une
//    (une seule course à la fois) : le client voit « Livreur trouvé » et suit sa position ;
// 3. au restaurant, la commande prête lui est remise (par le restaurant ou par lui-même) : IN_DELIVERY ;
// 4. chez le client, il saisit le code à 4 chiffres que le client lui donne : DELIVERED.
//
// Pendant la course, ses positions sont enregistrées : c'est le trajet affiché au client.

const { ApiError } = require('../errors');
const { hashCode, randomCode, testCode, isDemoName } = require('../seed');
const { distanceKm } = require('./geo');
const { partnerPresent } = require('./catalog');
const { normalizePhone, getOrderRow, COURIER_STATUSES, PHONE_HELP } = require('./orders');
const photos = require('./profile-photos');
const { badgesOf } = require('./badges');
const { courierRating } = require('./ratings');
const { SUPPORT_PHONE } = require('../config');

const VEHICLES = ['MOTO', 'CAR'];
const OPEN_FOR_COURIER = ['ACCEPTED', 'PREPARING', 'READY'];
const SEARCH_RADIUS_KM = 8;
const MAX_CODE_ATTEMPTS = 5;
const TRAIL_LIMIT = 400;
// Un point de trajet toutes les 4 s au plus, ou dès 15 m parcourus.
const TRAIL_MIN_MS = 4000;
const TRAIL_MIN_KM = 0.008; // un point tous les 8 m au moins : la trace suit chaque virage
// Livreur de test (démo) qui essaie l'application loin du Burkina, depuis l'Europe par exemple : sa
// position réelle est remplacée par une position de test à Ouagadougou, pour qu'il voie les courses.
const TEST_AREA_KM = 50;
// Livreur à moins de 100 m du point du client : le client est prévenu de son arrivée.
const ARRIVAL_KM = 0.1;
// Client injoignable : le livreur l'attend 10 minutes ; Winged Eats (assistance) est prévenu.
const WAIT_MINUTES = 10;
const TEST_SPOT = { latitude: 12.3700, longitude: -1.5200 }; // centre de Ouagadougou

const placeholders = (list) => list.map(() => '?').join(',');
const sqlTime = (s) => (s ? Date.parse(`${String(s).replace(' ', 'T')}Z`) : NaN);

function text(value, label, min, max) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) throw new ApiError(400, `${label} : texte invalide`);
  const clean = value.trim().replace(/\s+/g, ' ');
  if (clean.length < min || clean.length > max) throw new ApiError(400, `${label} : entre ${min} et ${max} caractères`);
  return clean;
}

// ---------------------------------------------------------------------
// Comptes (administration)
// ---------------------------------------------------------------------

function validateCourier(body) {
  const b = body || {};
  const phone = normalizePhone(b.phone);
  if (!phone) throw new ApiError(400, PHONE_HELP);
  if (!VEHICLES.includes(b.vehicle)) throw new ApiError(400, 'Véhicule : MOTO ou CAR');
  return { name: text(b.name, 'Nom du livreur', 2, 60), phone, vehicle: b.vehicle };
}

function createCourier(db, body) {
  const c = validateCourier(body);
  const code = randomCode();
  const id = Number(db.prepare('INSERT INTO couriers (name, phone, vehicle, code_hash) VALUES (?, ?, ?, ?)')
    .run(c.name, c.phone, c.vehicle, hashCode(code)).lastInsertRowid);
  return { id, name: c.name, courier_code: code };
}

const isOnline = (c) => c.is_online === 1 && partnerPresent(c.last_seen_at);

// `codeSecret` : les comptes de test (démo) montrent leur code fixe, tant qu'il fonctionne.
function listCouriers(db, { codeSecret = null } = {}) {
  return db.prepare(`SELECT c.id, c.name, c.phone, c.vehicle, c.is_online, c.last_seen_at, c.created_at, c.code_hash, c.verified, c.plan,
      (SELECT o.id FROM orders o WHERE o.courier_id = c.id AND o.status IN (${placeholders(COURIER_STATUSES)}) ORDER BY o.id DESC LIMIT 1) AS active_order,
      (SELECT COUNT(*) FROM orders o WHERE o.courier_id = c.id AND o.status = 'DELIVERED') AS delivered,
      (SELECT CASE WHEN a.code_given_at IS NULL THEN 'waiting' ELSE 'given' END FROM applications a
        WHERE a.kind = 'COURIER' AND a.account_id = c.id) AS signup
    FROM couriers c ORDER BY c.name`).all(...COURIER_STATUSES)
    .map(({ is_online: online, code_hash: hash, verified, plan, ...c }) => ({
      ...c,
      badges: badgesOf({ verified, plan }),
      rating: courierRating(db, c.id),
      online: isOnline({ is_online: online, last_seen_at: c.last_seen_at }),
      test_code: testCode(codeSecret, 'courier', c.name, hash),
    }));
}

function resetCourierCode(db, id) {
  const row = Number.isSafeInteger(id) ? db.prepare('SELECT id, name FROM couriers WHERE id = ?').get(id) : null;
  if (!row) throw new ApiError(404, 'Livreur introuvable');
  const code = randomCode();
  db.prepare('UPDATE couriers SET code_hash = ? WHERE id = ?').run(hashCode(code), id);
  return { id: row.id, name: row.name, courier_code: code };
}

// ---------------------------------------------------------------------
// Session du livreur
// ---------------------------------------------------------------------

function findByCode(db, code) {
  if (typeof code !== 'string' || !code.trim()) return null;
  return db.prepare('SELECT * FROM couriers WHERE code_hash = ?').get(hashCode(code.trim())) || null;
}

// Chaque requête prouve que le livreur est là ; on n'écrit qu'une fois toutes les 30 s.
function markSeen(db, courier) {
  if (!partnerPresent(courier.last_seen_at, 0.5)) {
    db.prepare("UPDATE couriers SET last_seen_at = datetime('now') WHERE id = ?").run(courier.id);
  }
}

const activeOrderRow = (db, courierId) => db.prepare(`SELECT * FROM orders WHERE courier_id = ? AND status IN (${placeholders(COURIER_STATUSES)})
  ORDER BY id DESC LIMIT 1`).get(courierId, ...COURIER_STATUSES) || null;

// Ce que voit le livreur pendant sa course : où aller, qui appeler, combien encaisser.
function deliveryView(db, row) {
  const r = db.prepare('SELECT name, quartier, address_hint, latitude, longitude, prep_minutes FROM restaurants WHERE id = ?').get(row.restaurant_id);
  const items = db.prepare('SELECT item_name, quantity, options_label FROM order_items WHERE order_id = ? ORDER BY id').all(row.id);
  return {
    id: row.id,
    status: row.status,
    restaurant: r,
    // Pas de numéro : le livreur joint le client par la messagerie et les appels de l'application.
    customer: { name: row.customer_name, repere: row.repere, latitude: row.latitude, longitude: row.longitude },
    items,
    note: row.note,
    to_collect: row.total,
    delivery_fee: row.delivery_fee,
    trip_km: row.distance_km,
    picked_up_at: row.picked_up_at,
    accepted_at: row.accepted_at,
    arrived_at: row.arrived_at,
    unreachable_at: row.unreachable_at,
    wait_minutes: WAIT_MINUTES,
    support_phone: SUPPORT_PHONE || null,
    code_attempts_left: Math.max(0, MAX_CODE_ATTEMPTS - row.code_attempts),
  };
}

// Gains du livreur : frais de livraison de ses courses terminées (aujourd'hui, 7 jours, depuis le début).
// Ouagadougou est à l'heure UTC : « aujourd'hui » se compte en UTC.
function earnings(db, courierId) {
  const sum = (since) => {
    const r = db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(delivery_fee), 0) AS f FROM orders
      WHERE courier_id = ? AND status = 'DELIVERED' ${since ? 'AND updated_at >= ' + since : ''}`).get(courierId);
    return { deliveries: r.n, earnings: r.f };
  };
  return { today: sum("date('now')"), week: sum("datetime('now', '-7 days')"), total: sum(null) };
}

function profile(db, courier) {
  const active = activeOrderRow(db, courier.id);
  return {
    id: courier.id,
    name: courier.name,
    phone: courier.phone,
    vehicle: courier.vehicle,
    badges: badgesOf(courier),
    rating: courierRating(db, courier.id),
    stats: earnings(db, courier.id),
    photo_url: photos.photoUrl(db, photos.KINDS.COURIER, courier.id),
    is_online: courier.is_online === 1,
    position: courier.latitude !== null ? { latitude: courier.latitude, longitude: courier.longitude, at: courier.position_at } : null,
    delivery: active ? deliveryView(db, active) : null,
  };
}

function setOnline(db, courier, online) {
  if (typeof online !== 'boolean') throw new ApiError(400, 'is_online doit être un booléen');
  if (!online && activeOrderRow(db, courier.id)) throw new ApiError(409, 'Terminez votre course avant de vous mettre hors ligne');
  db.prepare('UPDATE couriers SET is_online = ? WHERE id = ?').run(online ? 1 : 0, courier.id);
  return { is_online: online };
}

// À moins de TEST_AREA_KM d'un restaurant partenaire (ou aucun restaurant enregistré).
function nearService(db, latitude, longitude) {
  const rows = db.prepare('SELECT latitude, longitude FROM restaurants').all();
  return !rows.length || rows.some((r) => distanceKm(latitude, longitude, r.latitude, r.longitude) <= TEST_AREA_KM);
}

// Position de test : celle qu'il a déjà à Ouaga (après « Simuler le trajet » par exemple), sinon le
// centre-ville, décalé de quelques centaines de mètres par livreur pour ne pas les superposer.
function testPosition(db, courier) {
  if (courier.latitude !== null && nearService(db, courier.latitude, courier.longitude)) {
    return { latitude: courier.latitude, longitude: courier.longitude };
  }
  return { latitude: TEST_SPOT.latitude + 0.003 * (courier.id % 3), longitude: TEST_SPOT.longitude + 0.003 * (courier.id % 2) };
}

function updatePosition(db, courier, body, now = Date.now()) {
  const b = body || {};
  let latitude = Number(b.latitude);
  let longitude = Number(b.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    throw new ApiError(400, 'Position GPS invalide');
  }
  let heading = Number.isFinite(Number(b.heading)) && b.heading !== null ? ((Number(b.heading) % 360) + 360) % 360 : null;
  const substituted = isDemoName(courier.name) && !nearService(db, latitude, longitude);
  if (substituted) {
    ({ latitude, longitude } = testPosition(db, courier));
    heading = null;
  }
  db.prepare("UPDATE couriers SET latitude = ?, longitude = ?, heading = ?, position_at = datetime('now') WHERE id = ?")
    .run(latitude, longitude, heading, courier.id);

  const active = activeOrderRow(db, courier.id);
  let arrived = null;
  if (active && active.status === 'IN_DELIVERY' && !active.arrived_at
    && distanceKm(latitude, longitude, active.latitude, active.longitude) <= ARRIVAL_KM) {
    arrived = setArrived(db, active.id) ? active.id : null;
  }
  if (active) {
    const last = db.prepare('SELECT latitude, longitude, recorded_at FROM courier_positions WHERE order_id = ? ORDER BY id DESC LIMIT 1').get(active.id);
    const moved = !last || distanceKm(last.latitude, last.longitude, latitude, longitude) >= TRAIL_MIN_KM;
    const late = !last || now - sqlTime(last.recorded_at) >= TRAIL_MIN_MS;
    if (moved || late) {
      db.prepare('INSERT INTO courier_positions (order_id, courier_id, latitude, longitude) VALUES (?, ?, ?, ?)').run(active.id, courier.id, latitude, longitude);
      db.prepare(`DELETE FROM courier_positions WHERE order_id = ? AND id NOT IN
        (SELECT id FROM courier_positions WHERE order_id = ? ORDER BY id DESC LIMIT ${TRAIL_LIMIT})`).run(active.id, active.id);
    }
  }
  // `test_position` : l'application du livreur de test arrête son GPS et affiche cette position.
  return { ok: true, tracking: Boolean(active), ...(arrived ? { arrived } : {}), ...(substituted ? { test_position: { latitude, longitude } } : {}) };
}

// Une seule écriture : l'arrivée n'est annoncée qu'une fois.
const setArrived = (db, orderId) => db.prepare("UPDATE orders SET arrived_at = datetime('now') WHERE id = ? AND arrived_at IS NULL").run(orderId).changes === 1;

// « Je suis arrivé » (si la position GPS ne l'a pas déjà détecté).
function markArrived(db, courier, orderId) {
  const row = ownDelivery(db, courier, orderId);
  if (row.status !== 'IN_DELIVERY') throw new ApiError(409, 'Récupérez d’abord la commande au restaurant');
  return { arrived: setArrived(db, row.id), order_id: row.id };
}

// « Client injoignable » : le livreur attend ; le client est relancé, l'assistance prévenue.
function markUnreachable(db, courier, orderId) {
  const row = ownDelivery(db, courier, orderId);
  if (row.status !== 'IN_DELIVERY') throw new ApiError(409, 'Récupérez d’abord la commande au restaurant');
  const first = db.prepare("UPDATE orders SET unreachable_at = datetime('now') WHERE id = ? AND unreachable_at IS NULL").run(row.id).changes === 1;
  return { first, ...deliveryView(db, getOrderRow(db, row.id)) };
}

// ---------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------

function availableDeliveries(db, courier) {
  if (!isOnline(courier)) return { online: false, deliveries: [] };
  if (activeOrderRow(db, courier.id)) return { online: true, busy: true, deliveries: [] };
  if (courier.latitude === null) return { online: true, position_required: true, deliveries: [] };
  const rows = db.prepare(`SELECT o.id, o.status, o.distance_km, o.delivery_fee, o.total, o.created_at,
      r.name AS r_name, r.quartier AS r_quartier, r.address_hint AS r_hint, r.latitude AS r_lat, r.longitude AS r_lon,
      (SELECT SUM(quantity) FROM order_items WHERE order_id = o.id) AS items_count
    FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
    WHERE o.fulfillment = 'DELIVERY' AND o.courier_id IS NULL AND o.status IN (${placeholders(OPEN_FOR_COURIER)})
      AND NOT EXISTS (SELECT 1 FROM courier_declines d WHERE d.order_id = o.id AND d.courier_id = ?)
    ORDER BY o.id`).all(...OPEN_FOR_COURIER, courier.id);
  const deliveries = rows.map((o) => ({
    id: o.id,
    status: o.status,
    restaurant: { name: o.r_name, quartier: o.r_quartier, address_hint: o.r_hint, latitude: o.r_lat, longitude: o.r_lon },
    pickup_km: Math.round(distanceKm(courier.latitude, courier.longitude, o.r_lat, o.r_lon) * 10) / 10,
    trip_km: o.distance_km,
    earning: o.delivery_fee,
    to_collect: o.total,
    items_count: o.items_count || 0,
    created_at: o.created_at,
  })).filter((d) => d.pickup_km <= SEARCH_RADIUS_KM).sort((a, b) => a.pickup_km - b.pickup_km);
  return { online: true, deliveries };
}

function ownDelivery(db, courier, orderId) {
  const row = Number.isSafeInteger(orderId) ? getOrderRow(db, orderId) : null;
  if (!row || row.courier_id !== courier.id) throw new ApiError(404, 'Course introuvable');
  return row;
}

function acceptDelivery(db, courier, orderId) {
  if (!isOnline(courier)) throw new ApiError(409, 'Mettez-vous en ligne pour accepter une course');
  if (activeOrderRow(db, courier.id)) throw new ApiError(409, 'Terminez votre course en cours avant d’en accepter une autre');
  if (!Number.isSafeInteger(orderId)) throw new ApiError(404, 'Course introuvable');
  // Une seule écriture conditionnelle : si deux livreurs acceptent en même temps, un seul l'obtient.
  const info = db.prepare(`UPDATE orders SET courier_id = ?, courier_assigned_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ? AND courier_id IS NULL AND fulfillment = 'DELIVERY' AND status IN (${placeholders(OPEN_FOR_COURIER)})`)
    .run(courier.id, orderId, ...OPEN_FOR_COURIER);
  if (info.changes !== 1) throw new ApiError(409, 'Course déjà prise par un autre livreur, ou annulée');
  return deliveryView(db, getOrderRow(db, orderId));
}

// Abandon avant d'avoir récupéré la commande : elle redevient disponible pour les autres livreurs.
function releaseDelivery(db, courier, orderId) {
  const row = ownDelivery(db, courier, orderId);
  if (!OPEN_FOR_COURIER.includes(row.status)) throw new ApiError(409, 'Commande déjà récupérée : terminez la livraison');
  db.prepare("UPDATE orders SET courier_id = NULL, courier_assigned_at = NULL, updated_at = datetime('now') WHERE id = ?").run(orderId);
  db.prepare('DELETE FROM courier_positions WHERE order_id = ?').run(orderId);
  return { released: true };
}

// « Pas intéressé » : la course n'est plus proposée à ce livreur (les autres la voient toujours).
function declineDelivery(db, courier, orderId) {
  const row = Number.isSafeInteger(orderId) ? getOrderRow(db, orderId) : null;
  if (!row || row.fulfillment !== 'DELIVERY') throw new ApiError(404, 'Course introuvable');
  if (row.courier_id === courier.id) throw new ApiError(409, 'Vous avez accepté cette course : utilisez « Abandonner la course »');
  db.prepare('INSERT OR IGNORE INTO courier_declines (order_id, courier_id) VALUES (?, ?)').run(orderId, courier.id);
  return { declined: true };
}

function markPickedUp(db, courier, orderId) {
  const row = ownDelivery(db, courier, orderId);
  if (row.status !== 'READY') throw new ApiError(409, row.status === 'IN_DELIVERY' ? 'Commande déjà récupérée' : 'La commande n’est pas encore prête');
  db.prepare("UPDATE orders SET status = 'IN_DELIVERY', picked_up_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(orderId);
  return deliveryView(db, getOrderRow(db, orderId));
}

function completeDelivery(db, courier, orderId, code) {
  const row = ownDelivery(db, courier, orderId);
  if (row.status !== 'IN_DELIVERY') throw new ApiError(409, 'Récupérez d’abord la commande au restaurant');
  if (row.code_attempts >= MAX_CODE_ATTEMPTS) throw new ApiError(429, 'Trop de codes incorrects : appelez le client ou Winged Eats');
  if (typeof code !== 'string' || code.trim() !== row.pickup_code) {
    db.prepare('UPDATE orders SET code_attempts = code_attempts + 1 WHERE id = ?').run(orderId);
    const left = MAX_CODE_ATTEMPTS - row.code_attempts - 1;
    throw new ApiError(422, left > 0 ? `Code incorrect. Il reste ${left} essai${left > 1 ? 's' : ''}.` : 'Code incorrect. Plus aucun essai : appelez le client.');
  }
  db.prepare("UPDATE orders SET status = 'DELIVERED', delivered_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(orderId);
  return { delivered: true, collected: row.total };
}

// Assistance : livraisons où le livreur n'arrive pas à joindre le client (numéros visibles de l'admin).
function assistanceList(db) {
  return db.prepare(`SELECT o.id, o.status, o.unreachable_at, o.arrived_at, o.customer_name, o.customer_phone, o.total,
      r.name AS restaurant, c.name AS courier_name, c.phone AS courier_phone
    FROM orders o JOIN restaurants r ON r.id = o.restaurant_id LEFT JOIN couriers c ON c.id = o.courier_id
    WHERE o.unreachable_at IS NOT NULL AND o.status IN (${placeholders(COURIER_STATUSES)}) ORDER BY o.unreachable_at`).all(...COURIER_STATUSES);
}
function resolveAssistance(db, orderId) {
  const row = Number.isSafeInteger(orderId) ? getOrderRow(db, orderId) : null;
  if (!row || !row.unreachable_at) throw new ApiError(404, 'Aucune difficulté signalée pour cette commande');
  db.prepare('UPDATE orders SET unreachable_at = NULL WHERE id = ?').run(orderId);
  return row;
}

module.exports = {
  assistanceList, resolveAssistance,
  createCourier, listCouriers, resetCourierCode, findByCode, markSeen, profile, setOnline, updatePosition, markArrived, markUnreachable,
  availableDeliveries, acceptDelivery, releaseDelivery, declineDelivery, markPickedUp, completeDelivery,
  VEHICLES, SEARCH_RADIUS_KM, MAX_CODE_ATTEMPTS, ARRIVAL_KM, WAIT_MINUTES,
};
