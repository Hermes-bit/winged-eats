'use strict';

// Historique et bilans des restaurateurs et des livreurs :
// - l'historique : les commandes terminées (livrées, refusées, annulées), les plus récentes d'abord, page
//   par page, éventuellement limitées à une période ;
// - les bilans : nombre de commandes et montants par jour, par semaine, par mois ou par année, avec le
//   total de la période affichée et le total depuis le début.
// Ouagadougou est à l'heure UTC : les dates de la base (UTC) sont aussi les dates locales.
//
// Restaurant : une commande compte le jour où elle a été passée ; sa part (sous-total moins la
// commission) ne compte que si elle a été livrée ou retirée.
// Livreur : une course compte le jour de sa livraison ; ses gains sont les frais de livraison.

const { ApiError } = require('../errors');

const DONE = ['DELIVERED', 'REFUSED', 'CANCELLED'];
const GROUPS = ['day', 'week', 'month', 'year'];
const WINDOW = { day: 14, week: 12, month: 12 }; // nombre de barres affichées
const MAX_YEARS = 10;

const KINDS = {
  restaurant: {
    owner: 'restaurant_id',
    date: 'created_at',
    where: '',
    measures: `COUNT(*) AS orders,
      COALESCE(SUM(status = 'DELIVERED'), 0) AS delivered,
      COALESCE(SUM(status IN ('REFUSED', 'CANCELLED')), 0) AS cancelled,
      COALESCE(SUM(CASE WHEN status = 'DELIVERED' THEN subtotal - commission ELSE 0 END), 0) AS revenue,
      COALESCE(SUM(CASE WHEN status = 'DELIVERED' THEN subtotal ELSE 0 END), 0) AS sales`,
    empty: { orders: 0, delivered: 0, cancelled: 0, revenue: 0, sales: 0 },
  },
  courier: {
    owner: 'courier_id',
    date: 'COALESCE(delivered_at, updated_at)',
    where: "AND status = 'DELIVERED'",
    measures: `COUNT(*) AS deliveries,
      COALESCE(SUM(delivery_fee), 0) AS earnings,
      COALESCE(ROUND(SUM(distance_km), 1), 0) AS km`,
    empty: { deliveries: 0, earnings: 0, km: 0 },
  },
};

// Clé de regroupement d'une date SQL : le jour, le lundi de sa semaine, le mois ou l'année.
const KEY_SQL = {
  day: (c) => `date(${c})`,
  week: (c) => `date(${c}, '-' || ((CAST(strftime('%w', ${c}) AS INTEGER) + 6) % 7) || ' days')`,
  month: (c) => `strftime('%Y-%m', ${c})`,
  year: (c) => `strftime('%Y', ${c})`,
};

const iso = (d) => d.toISOString().slice(0, 10);
const utcDay = (y, m, d) => new Date(Date.UTC(y, m, d));
const addDays = (d, n) => utcDay(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n);
const addMonths = (d, n) => utcDay(d.getUTCFullYear(), d.getUTCMonth() + n, 1);
const mondayOf = (d) => addDays(d, -((d.getUTCDay() + 6) % 7));

// Les barres d'un bilan : les N dernières périodes (reculées de `offset` fois N), ou toutes les années.
function periods(group, offset, firstYear, now) {
  const today = utcDay(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const list = [];
  if (group === 'day') {
    const last = addDays(today, -WINDOW.day * offset);
    for (let i = WINDOW.day - 1; i >= 0; i -= 1) { const d = addDays(last, -i); list.push({ key: iso(d), start: iso(d), end: iso(d) }); }
  } else if (group === 'week') {
    const last = addDays(mondayOf(today), -7 * WINDOW.week * offset);
    for (let i = WINDOW.week - 1; i >= 0; i -= 1) { const d = addDays(last, -7 * i); list.push({ key: iso(d), start: iso(d), end: iso(addDays(d, 6)) }); }
  } else if (group === 'month') {
    const last = addMonths(utcDay(today.getUTCFullYear(), today.getUTCMonth(), 1), -WINDOW.month * offset);
    for (let i = WINDOW.month - 1; i >= 0; i -= 1) { const d = addMonths(last, -i); list.push({ key: iso(d).slice(0, 7), start: iso(d), end: iso(addDays(addMonths(d, 1), -1)) }); }
  } else {
    const last = today.getUTCFullYear();
    const first = Math.max(Math.min(firstYear || last, last), last - MAX_YEARS + 1);
    for (let y = first; y <= last; y += 1) list.push({ key: String(y), start: `${y}-01-01`, end: `${y}-12-31` });
  }
  return list;
}

function parseGroup(value) {
  const group = value === undefined ? 'day' : String(value);
  if (!GROUPS.includes(group)) throw new ApiError(400, 'Période : jour, semaine, mois ou année');
  return group;
}
function parseInt0(value, max, label) {
  if (value === undefined || value === '') return 0;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > max) throw new ApiError(400, `${label} invalide`);
  return n;
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function parseDate(value, label) {
  if (value === undefined || value === '') return null;
  const s = String(value);
  if (!DATE_RE.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) throw new ApiError(400, `${label} invalide`);
  return s;
}

// Bilan : { group, offset, periods: [{ key, start, end, …mesures }], totals, all_time, first_at, has_older }.
function stats(db, kind, ownerId, query = {}, now = new Date()) {
  const k = KINDS[kind];
  const group = parseGroup(query.group);
  const offset = group === 'year' ? 0 : parseInt0(query.offset, 520, 'Décalage');
  const first = db.prepare(`SELECT MIN(${k.date}) AS first FROM orders WHERE ${k.owner} = ? ${k.where}`).get(ownerId).first;
  const list = periods(group, offset, first ? Number(String(first).slice(0, 4)) : null, now);
  const from = list[0].start;
  const to = list[list.length - 1].end;
  const rows = db.prepare(`SELECT ${KEY_SQL[group](k.date)} AS key, ${k.measures} FROM orders
    WHERE ${k.owner} = ? ${k.where} AND date(${k.date}) BETWEEN ? AND ? GROUP BY key`).all(ownerId, from, to);
  const byKey = new Map(rows.map(({ key, ...m }) => [key, m]));
  const filled = list.map((p) => ({ ...p, ...k.empty, ...(byKey.get(p.key) || {}) }));
  const sum = (items) => Object.fromEntries(Object.keys(k.empty).map((m) => [m, Math.round(items.reduce((s, x) => s + Number(x[m] || 0), 0) * 10) / 10]));
  const all = db.prepare(`SELECT ${k.measures} FROM orders WHERE ${k.owner} = ? ${k.where}`).get(ownerId);
  return {
    group,
    offset,
    from,
    to,
    periods: filled,
    totals: sum(filled),
    all_time: { ...k.empty, ...all },
    first_at: first || null,
    has_older: Boolean(first) && String(first).slice(0, 10) < from,
  };
}

// Historique : commandes terminées, page par page (`before` : numéro de la dernière commande reçue).
function history(db, kind, ownerId, query = {}) {
  const k = KINDS[kind];
  const before = parseInt0(query.before, Number.MAX_SAFE_INTEGER, 'Page');
  const from = parseDate(query.from, 'Date de début');
  const to = parseDate(query.to, 'Date de fin');
  const limit = Math.min(50, Math.max(1, parseInt0(query.limit, 50, 'Nombre') || 20));
  const statusSql = kind === 'courier' ? "status = 'DELIVERED'" : `status IN (${DONE.map(() => '?').join(', ')})`;
  const params = [ownerId, ...(kind === 'courier' ? [] : DONE)];
  let sql = `SELECT * FROM orders WHERE ${k.owner} = ? AND ${statusSql}`;
  if (before) { sql += ' AND id < ?'; params.push(before); }
  if (from) { sql += ` AND date(${k.date}) >= ?`; params.push(from); }
  if (to) { sql += ` AND date(${k.date}) <= ?`; params.push(to); }
  sql += ' ORDER BY id DESC LIMIT ?';
  params.push(limit);
  const rows = db.prepare(sql).all(...params);
  const items = db.prepare('SELECT item_name AS name, quantity, options_label FROM order_items WHERE order_id = ? ORDER BY id');
  const list = rows.map((o) => (kind === 'courier' ? courierEntry(db, o) : restaurantEntry(db, o, items)));
  return { orders: list, next_before: rows.length === limit ? rows[rows.length - 1].id : null };
}

// Ce que le restaurateur revoit d'une commande passée : pas le numéro du client (inutile après coup).
function restaurantEntry(db, o, items) {
  const courier = o.courier_id ? db.prepare('SELECT name FROM couriers WHERE id = ?').get(o.courier_id) : null;
  return {
    id: o.id,
    status: o.status,
    fulfillment: o.fulfillment,
    created_at: o.created_at,
    done_at: o.delivered_at || o.updated_at,
    customer_name: o.customer_name,
    items: items.all(o.id),
    subtotal: o.subtotal,
    commission: o.commission,
    net_to_restaurant: o.status === 'DELIVERED' ? o.subtotal - o.commission : 0,
    delivery_fee: o.delivery_fee,
    total: o.total,
    courier_name: courier ? courier.name : null,
  };
}

// Ce que le livreur revoit d'une course : le restaurant, la distance, ses gains (pas le client).
function courierEntry(db, o) {
  const r = db.prepare('SELECT name, quartier FROM restaurants WHERE id = ?').get(o.restaurant_id) || {};
  return {
    id: o.id,
    created_at: o.created_at,
    delivered_at: o.delivered_at || o.updated_at,
    restaurant: { name: r.name || null, quartier: r.quartier || null },
    distance_km: o.distance_km,
    earning: o.delivery_fee,
  };
}

module.exports = { stats, history, periods, GROUPS, WINDOW };
