'use strict';

// Historique et bilans des restaurateurs et des livreurs : commandes passées, page par page ; bilans par
// jour, semaine, mois et année ; chacun ne voit que ses propres commandes.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');
const { periods } = require('../server/services/history');

const HOME = { latitude: 12.3655, longitude: -1.5095 };
let server;
let base;
let db;
let rose;
let other;
let admin;

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const bearer = (code) => ({ Authorization: `Bearer ${code}` });

async function newOrder(phone, extra = {}) {
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const item = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  return (await call('POST', '/api/orders', { customer_name: 'Mariam', customer_phone: phone, ...HOME, restaurant_id: rose.id, items: [{ item_id: item.id, quantity: 2, option_ids: [] }], ...extra })).data;
}
async function pickedUp(phone) {
  const order = await newOrder(phone, { fulfillment: 'PICKUP' });
  for (const status of ['ACCEPTED', 'PREPARING', 'READY', 'DELIVERED']) await call('POST', `/api/partner/orders/${order.id}/status`, { status }, bearer(rose.partner_code));
  return order;
}
async function deliveredByCourier(phone) {
  const order = await newOrder(phone);
  const partner = bearer(rose.partner_code);
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'ACCEPTED' }, partner);
  const created = (await call('POST', '/api/admin/couriers', { name: `Livreur ${order.id}`, phone: '70 11 22 33', vehicle: 'MOTO' }, admin)).data;
  const courier = bearer(created.courier_code);
  await call('PATCH', '/api/courier/me', { is_online: true }, courier);
  await call('POST', '/api/courier/position', { latitude: 12.3690, longitude: -1.5150 }, courier);
  await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, courier);
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'PREPARING' }, partner);
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'READY' }, partner);
  await call('POST', `/api/courier/deliveries/${order.id}/pickup`, undefined, courier);
  const done = await call('POST', `/api/courier/deliveries/${order.id}/deliver`, { code: order.pickup_code }, courier);
  assert.equal(done.status, 200);
  return { order, courier };
}

before(async () => {
  db = openDatabase(':memory:');
  [rose, other] = seedDemoData(db);
  db.exec("UPDATE restaurants SET last_seen_at = datetime('now')");
  server = createApp(db, { curation: createCuration({ file: null, adminPassword: 'admin' }), places: { enabled: false } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = bearer((await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token);
});
after(() => { server.close(); db.close(); });

test('périodes des bilans : 14 jours, 12 semaines du lundi au dimanche, 12 mois, toutes les années', () => {
  const now = new Date(Date.UTC(2026, 11, 2, 10)); // mercredi 2 décembre 2026
  const days = periods('day', 0, null, now);
  assert.equal(days.length, 14);
  assert.equal(days[13].key, '2026-12-02');
  assert.equal(periods('day', 1, null, now)[13].key, '2026-11-18', 'reculer de 14 jours');
  const weeks = periods('week', 0, null, now);
  assert.equal(weeks.length, 12);
  assert.deepEqual([weeks[11].start, weeks[11].end], ['2026-11-30', '2026-12-06'], 'semaine du lundi au dimanche');
  const months = periods('month', 0, null, now);
  assert.deepEqual([months[0].key, months[11].key, months[11].end], ['2026-01', '2026-12', '2026-12-31']);
  assert.deepEqual(periods('year', 0, 2023, now).map((p) => p.key), ['2023', '2024', '2025', '2026']);
  assert.equal(periods('year', 0, 2001, now).length, 10, 'dix ans au plus');
});

test('restaurateur : historique des commandes terminées (sans le numéro du client), page par page, par période', async () => {
  const delivered = await pickedUp('76 10 10 10');
  const cancelled = await newOrder('76 20 20 20');
  await call('POST', `/api/orders/${cancelled.id}/cancel`, { phone: '76202020' });
  const active = await newOrder('76 30 30 30');
  const partner = bearer(rose.partner_code);

  assert.equal((await call('GET', '/api/partner/history')).status, 401, 'code obligatoire');
  const page = (await call('GET', '/api/partner/history', undefined, partner)).data;
  const ids = page.orders.map((o) => o.id);
  assert.ok(ids.includes(delivered.id) && ids.includes(cancelled.id), 'livrée et annulée');
  assert.ok(!ids.includes(active.id), 'pas les commandes en cours');
  const d = page.orders.find((o) => o.id === delivered.id);
  assert.equal(d.status, 'DELIVERED');
  assert.equal(d.net_to_restaurant, d.subtotal - d.commission);
  assert.equal(d.items[0].quantity, 2);
  assert.equal(d.customer_phone, undefined, 'pas de numéro du client');
  assert.equal(page.orders.find((o) => o.id === cancelled.id).net_to_restaurant, 0);

  const first = (await call('GET', '/api/partner/history?limit=1', undefined, partner)).data;
  assert.equal(first.orders.length, 1);
  const second = (await call('GET', `/api/partner/history?limit=1&before=${first.next_before}`, undefined, partner)).data;
  assert.ok(second.orders[0].id < first.orders[0].id, 'page suivante : plus ancienne');

  db.prepare("UPDATE orders SET created_at = datetime('now', '-40 days') WHERE id = ?").run(cancelled.id);
  const today = new Date().toISOString().slice(0, 10);
  const todayOnly = (await call('GET', `/api/partner/history?from=${today}&to=${today}`, undefined, partner)).data.orders.map((o) => o.id);
  assert.ok(todayOnly.includes(delivered.id) && !todayOnly.includes(cancelled.id), 'limitée à la période');

  for (const bad of ['?from=2026-13-40', '?limit=abc', '?before=-1']) {
    assert.equal((await call('GET', `/api/partner/history${bad}`, undefined, partner)).status, 400, bad);
  }
  const others = (await call('GET', '/api/partner/history', undefined, bearer(other.partner_code))).data.orders;
  assert.ok(!others.some((o) => ids.includes(o.id)), 'un autre restaurant ne voit pas ces commandes');
});

test('restaurateur : bilans par jour, mois et année, total de la période et depuis le début', async () => {
  const partner = bearer(rose.partner_code);
  const days = (await call('GET', '/api/partner/stats?group=day', undefined, partner)).data;
  assert.equal(days.periods.length, 14);
  const today = days.periods[13];
  assert.ok(today.orders >= 2, 'commandes du jour (en cours comprises)');
  assert.ok(today.delivered >= 1);
  assert.ok(today.revenue > 0 && today.sales >= today.revenue);
  assert.equal(days.totals.orders, days.periods.reduce((s, p) => s + p.orders, 0));
  assert.ok(days.all_time.orders > days.totals.orders, 'la commande de -40 jours est dans le total, hors de la fenêtre');
  assert.ok(days.all_time.cancelled >= 1);
  assert.equal(days.has_older, true);

  const older = (await call('GET', '/api/partner/stats?group=day&offset=2', undefined, partner)).data;
  assert.ok(older.periods.some((p) => p.cancelled >= 1), 'la commande annulée il y a 40 jours');

  const months = (await call('GET', '/api/partner/stats?group=month', undefined, partner)).data;
  assert.equal(months.periods.length, 12);
  const years = (await call('GET', '/api/partner/stats?group=year', undefined, partner)).data;
  assert.equal(years.periods[years.periods.length - 1].key, String(new Date().getUTCFullYear()));
  assert.equal(years.totals.orders, years.all_time.orders);
  assert.equal((await call('GET', '/api/partner/stats?group=siecle', undefined, partner)).status, 400);
  assert.equal((await call('GET', '/api/partner/stats?group=day&offset=x', undefined, partner)).status, 400);
});

test('livreur : courses livrées, gains par période (jour de la livraison), sans informations du client', async () => {
  const { order, courier } = await deliveredByCourier('76 40 40 40');
  const page = (await call('GET', '/api/courier/history', undefined, courier)).data;
  assert.equal(page.orders.length, 1);
  const c = page.orders[0];
  assert.equal(c.id, order.id);
  assert.equal(c.earning, order.delivery_fee);
  assert.ok(c.restaurant.name.startsWith('Chez Maman Rose'));
  assert.equal(c.customer_name, undefined);

  const days = (await call('GET', '/api/courier/stats?group=day', undefined, courier)).data;
  assert.deepEqual([days.periods[13].deliveries, days.periods[13].earnings], [1, order.delivery_fee]);
  assert.equal(days.all_time.earnings, order.delivery_fee);

  db.prepare("UPDATE orders SET delivered_at = datetime('now', '-400 days') WHERE id = ?").run(order.id);
  const years = (await call('GET', '/api/courier/stats?group=year', undefined, courier)).data;
  assert.equal(years.periods.length, 2, 'année dernière et cette année');
  assert.equal(years.periods[0].deliveries, 1);
  assert.equal(years.periods[1].deliveries, 0);
  assert.equal((await call('GET', '/api/courier/stats')).status, 401);
});
