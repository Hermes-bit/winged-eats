'use strict';

// Notes du client : le livreur juste après la livraison, le repas du restaurant une fois goûté (message
// 45 min après la livraison). Moyennes visibles des clients, des pros et de l'admin.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');
const { createNotifier } = require('../server/services/notify');
const { askFoodRatings } = require('../server/services/ratings');

const HOME = { latitude: 12.3655, longitude: -1.5095 };
let server;
let base;
let db;
let rose;
let admin;
let notifier;
const pushed = [];

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const bearer = (code) => ({ Authorization: `Bearer ${code}` });

async function jus() {
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  return menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
}

// Commande livrée par un livreur (code du client saisi) : commande, clé du client, livreur.
async function delivered(phone) {
  const item = await jus();
  const order = (await call('POST', '/api/orders', { customer_name: 'Mariam', customer_phone: phone, ...HOME, restaurant_id: rose.id, items: [{ item_id: item.id, quantity: 1, option_ids: [] }] })).data;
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
  return { order, customer: bearer(order.customer_key), courier, courierId: created.id };
}

before(async () => {
  db = openDatabase(':memory:');
  [rose] = seedDemoData(db);
  db.exec("UPDATE restaurants SET last_seen_at = datetime('now')");
  notifier = createNotifier({ publicKey: 'cle-publique', privateKey: 'cle-privee' }, { send: async (sub, payload) => { pushed.push({ endpoint: sub.endpoint, ...JSON.parse(payload) }); } });
  server = createApp(db, { curation: createCuration({ file: null, adminPassword: 'admin' }), places: { enabled: false }, notifier }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = bearer((await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token);
});
after(() => { server.close(); db.close(); });

test('noter le livreur : après la livraison seulement, règles des étoiles, mots-clés et commentaire', async () => {
  const item = await jus();
  const early = (await call('POST', '/api/orders', { customer_name: 'Ali', customer_phone: '76 10 10 10', ...HOME, restaurant_id: rose.id, items: [{ item_id: item.id, quantity: 1, option_ids: [] }] })).data;
  assert.equal((await call('POST', `/api/orders/${early.id}/rating`, { target: 'COURIER', stars: 5 }, bearer(early.customer_key))).status, 409, 'pas encore livrée');

  const { order, customer } = await delivered('76 20 20 20');
  const path = `/api/orders/${order.id}/rating`;
  assert.equal((await call('POST', path, { target: 'COURIER', stars: 5 })).status, 404, 'clé du client obligatoire');
  for (const stars of [0, 6, 4.5, 'cinq']) assert.equal((await call('POST', path, { target: 'COURIER', stars }, customer)).status, 400, String(stars));
  assert.equal((await call('POST', path, { target: 'COURIER', stars: 5, tags: ['Excellent'] }, customer)).status, 400, 'mot-clé inconnu');
  assert.equal((await call('POST', path, { target: 'COURIER', stars: 5, comment: 'x'.repeat(301) }, customer)).status, 400);
  assert.equal((await call('POST', path, { target: 'AUTRE', stars: 5 }, customer)).status, 400);

  const rated = await call('POST', path, { target: 'COURIER', stars: 4, tags: ['Rapide', 'Aimable'], comment: '  Très gentil  ' }, customer);
  assert.equal(rated.status, 200);
  assert.deepEqual(rated.data.courier, { stars: 4, tags: ['Rapide', 'Aimable'], comment: 'Très gentil' });
  assert.equal(rated.data.food, null);
  const changed = (await call('POST', path, { target: 'COURIER', stars: 5 }, customer)).data;
  assert.equal(changed.courier.stars, 5, 'la note peut être changée');

  const seen = (await call('GET', `/api/orders/${order.id}?phone=76202020`)).data;
  assert.equal(seen.ratings.courier.stars, 5);
  assert.equal(seen.ratings.can_rate_courier, true);
  const openAt = Date.parse(seen.ratings.food_open_at);
  assert.ok(openAt - Date.now() > 25 * 60000 && openAt - Date.now() <= 31 * 60000, 'repas notable 30 min après la livraison');
});

test('à emporter : pas de livreur à noter, le repas oui ; moyennes visibles partout', async () => {
  const item = await jus();
  const order = (await call('POST', '/api/orders', { customer_name: 'Awa', customer_phone: '76 30 30 30', ...HOME, fulfillment: 'PICKUP', restaurant_id: rose.id, items: [{ item_id: item.id, quantity: 1, option_ids: [] }] })).data;
  const partner = bearer(rose.partner_code);
  for (const status of ['ACCEPTED', 'PREPARING', 'READY', 'DELIVERED']) await call('POST', `/api/partner/orders/${order.id}/status`, { status }, partner);
  const customer = bearer(order.customer_key);
  assert.equal((await call('POST', `/api/orders/${order.id}/rating`, { target: 'COURIER', stars: 5 }, customer)).status, 409);
  assert.equal((await call('POST', `/api/orders/${order.id}/rating`, { target: 'FOOD', stars: 4, tags: ['Délicieux'] }, customer)).status, 200);

  const second = await delivered('76 40 40 40');
  await call('POST', `/api/orders/${second.order.id}/rating`, { target: 'FOOD', stars: 5 }, second.customer);
  await call('POST', `/api/orders/${second.order.id}/rating`, { target: 'COURIER', stars: 3 }, second.customer);

  const listed = (await call('GET', '/api/restaurants')).data.find((r) => r.id === rose.id);
  assert.deepEqual(listed.rating, { avg: 4.5, count: 2 });
  assert.deepEqual((await call('GET', `/api/restaurants/${rose.id}`)).data.rating, { avg: 4.5, count: 2 });
  assert.deepEqual((await call('GET', '/api/admin/partners', undefined, admin)).data.partners.find((p) => p.id === rose.id).rating, { avg: 4.5, count: 2 });
  assert.deepEqual((await call('GET', '/api/courier/me', undefined, second.courier)).data.rating, { avg: 3, count: 1 });
  assert.deepEqual((await call('GET', '/api/admin/couriers', undefined, admin)).data.couriers.find((c) => c.id === second.courierId).rating, { avg: 3, count: 1 });
  const tracked = (await call('GET', `/api/orders/${second.order.id}?phone=76404040`)).data;
  assert.deepEqual(tracked.courier.rating, { avg: 3, count: 1 }, 'note du livreur sur sa carte');
});

test('message « Comment était votre repas ? » : 45 min après la livraison, une seule fois, pas s’il est déjà noté', async () => {
  const late = await delivered('76 50 50 50');
  const recent = await delivered('76 60 60 60');
  const old = await delivered('76 70 70 70');
  const alreadyRated = await delivered('76 80 80 80');
  for (const o of [late, recent, old, alreadyRated]) {
    await call('POST', `/api/orders/${o.order.id}/push`, { subscription: { endpoint: `https://push.example.org/c-${o.order.id}`, keys: { p256dh: 'BPclePubliqueClient00', auth: 'authClient00' } } }, o.customer);
  }
  await call('POST', `/api/orders/${alreadyRated.order.id}/rating`, { target: 'FOOD', stars: 5 }, alreadyRated.customer);
  db.prepare("UPDATE orders SET delivered_at = datetime('now', '-50 minutes') WHERE id IN (?, ?)").run(late.order.id, alreadyRated.order.id);
  db.prepare("UPDATE orders SET delivered_at = datetime('now', '-10 minutes') WHERE id = ?").run(recent.order.id);
  db.prepare("UPDATE orders SET delivered_at = datetime('now', '-30 hours') WHERE id = ?").run(old.order.id);

  pushed.length = 0;
  assert.equal(askFoodRatings(db, notifier), 1);
  assert.equal(askFoodRatings(db, notifier), 0, 'une seule fois');
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(pushed.map((p) => [p.endpoint, p.title, p.url]), [[`https://push.example.org/c-${late.order.id}`, 'Comment était votre repas ?', `#/order/${late.order.id}`]]);
  assert.match(pushed[0].body, /Chez Maman Rose : votre avis/);
});
