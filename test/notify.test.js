'use strict';

// Notifications : restaurant prévenu à chaque commande, livreurs proches prévenus quand une livraison
// est acceptée (et de nouveau en cas de désistement), « Pas intéressé ».

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');
const { createNotifier, validSubscription } = require('../server/services/notify');

const HOME = { latitude: 12.3655, longitude: -1.5095 };
const sent = [];
let failNext = null;
let server; let base; let db; let rose; let admin;

const sub = (n) => ({ endpoint: `https://push.example.test/abonnement-${n}`, keys: { p256dh: `BClePubliqueTest${n}xxxxxxxx`, auth: `secretAuth${n}xx` } });
async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const bearer = (c) => ({ Authorization: `Bearer ${c}` });
const settle = () => new Promise((r) => setTimeout(r, 30));

async function courierAt(name, lat, lon, n) {
  const created = await call('POST', '/api/admin/couriers', { name, phone: '70 11 22 33', vehicle: 'MOTO' }, admin);
  const auth = bearer(created.data.courier_code);
  await call('PATCH', '/api/courier/me', { is_online: true }, auth);
  await call('POST', '/api/courier/position', { latitude: lat, longitude: lon }, auth);
  assert.equal((await call('POST', '/api/courier/push', { subscription: sub(n) }, auth)).status, 200);
  return { id: created.data.id, auth };
}

before(async () => {
  db = openDatabase(':memory:');
  [rose] = seedDemoData(db);
  db.exec("UPDATE restaurants SET last_seen_at = datetime('now')");
  const notifier = createNotifier({ publicKey: 'cle-publique', privateKey: 'cle-privee' }, {
    send: async (s, payload) => {
      if (failNext) { const err = Object.assign(new Error('expiré'), { statusCode: failNext }); failNext = null; throw err; }
      sent.push({ endpoint: s.endpoint, message: JSON.parse(payload) });
    },
  });
  server = createApp(db, { notifier, curation: createCuration({ file: null, adminPassword: 'admin' }), places: { enabled: false } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = bearer((await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token);
});
after(() => { server.close(); db.close(); });

test('abonnement : validé, réservé au restaurateur connecté', async () => {
  assert.equal(validSubscription({ endpoint: 'http://non-securise.test/x', keys: { p256dh: 'abcdefghij', auth: 'abcdefghij' } }), null);
  assert.equal(validSubscription(sub(9)).endpoint, sub(9).endpoint);
  assert.deepEqual((await call('GET', '/api/push/key')).data, { enabled: true, public_key: 'cle-publique' });
  assert.equal((await call('POST', '/api/partner/push', { subscription: sub(1) })).status, 401);
  assert.equal((await call('POST', '/api/partner/push', { subscription: { endpoint: 'pas une adresse' } }, bearer(rose.partner_code))).status, 400);
  assert.equal((await call('POST', '/api/partner/push', { subscription: sub(1) }, bearer(rose.partner_code))).status, 200);
});

test('commande passée : le restaurant reçoit une notification ; acceptée : les livreurs proches aussi', async () => {
  const near = await courierAt('Proche', 12.3660, -1.5100, 2);
  await courierAt('Loin', 11.1771, -4.2979, 3);
  sent.length = 0;
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  const order = (await call('POST', '/api/orders', {
    customer_name: 'Awa', customer_phone: '70000004', repere: 'Portail', ...HOME, restaurant_id: rose.id, items: [{ item_id: jus.id, quantity: 2, option_ids: [] }],
  })).data;
  await settle();
  assert.deepEqual(sent.map((s) => s.endpoint), [sub(1).endpoint], 'seul le restaurant est prévenu');
  assert.equal(sent[0].message.title, `Nouvelle commande n°${order.id}`);
  assert.match(sent[0].message.body, /2 articles · .* F · Livraison/);
  assert.equal(sent[0].message.url, '#/pro/restaurant');

  sent.length = 0;
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'ACCEPTED' }, bearer(rose.partner_code));
  await settle();
  assert.deepEqual(sent.map((s) => s.endpoint), [sub(2).endpoint], 'seul le livreur à moins de 8 km est prévenu');
  assert.equal(sent[0].message.title, 'Nouvelle course près de vous');

  // Il accepte puis se désiste : les autres livreurs proches sont prévenus, pas lui.
  const other = await courierAt('Autre', 12.3650, -1.5090, 4);
  await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, near.auth);
  sent.length = 0;
  await call('POST', `/api/courier/deliveries/${order.id}/release`, undefined, near.auth);
  await settle();
  assert.deepEqual(sent.map((s) => s.endpoint), [sub(4).endpoint]);

  // « Pas intéressé » : la course disparaît pour ce livreur, et il n'est plus prévenu pour elle.
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/decline`, undefined, other.auth)).status, 200);
  assert.ok(!(await call('GET', '/api/courier/deliveries', undefined, other.auth)).data.deliveries.some((d) => d.id === order.id));
  assert.ok((await call('GET', '/api/courier/deliveries', undefined, near.auth)).data.deliveries.some((d) => d.id === order.id), 'les autres la voient toujours');
  sent.length = 0;
  await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, near.auth);
  await call('POST', `/api/courier/deliveries/${order.id}/release`, undefined, near.auth);
  await settle();
  assert.deepEqual(sent, [], 'personne d’autre à prévenir : le seul proche a dit « Pas intéressé »');
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, other.auth)).status, 200, 'il peut encore la prendre s’il change d’avis');
});

test('abonnement expiré : oublié ; sans clés : notifications désactivées sans erreur', async () => {
  failNext = 410;
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  await call('POST', '/api/orders', { customer_name: 'Ali', customer_phone: '70000005', repere: 'Portail', ...HOME, restaurant_id: rose.id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }] });
  await settle();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM push_subscriptions WHERE role = 'RESTAURANT'").get().n, 0);

  const off = createNotifier({});
  assert.equal(off.enabled, false);
  assert.throws(() => off.subscribe(db, 'RESTAURANT', 1, sub(5)), (e) => e.status === 503);
  assert.equal(await off.newOrder(db, { restaurant_id: 1, id: 1, total: 1, fulfillment: 'DELIVERY', items: [] }), 0);
});
