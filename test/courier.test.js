'use strict';

// Livreurs Winged Eats : courses, suivi en direct du client, remise avec le code.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');

const HOME = { latitude: 12.3655, longitude: -1.5095 };
let server;
let base;
let db;
let rose;
let admin;

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const bearer = (code) => ({ Authorization: `Bearer ${code}` });

async function newCourier(name, vehicle) {
  const created = await call('POST', '/api/admin/couriers', { name, phone: '70 11 22 33', vehicle }, admin);
  assert.equal(created.status, 201);
  return { id: created.data.id, auth: bearer(created.data.courier_code), code: created.data.courier_code };
}

// Commande en livraison acceptée par le restaurant, prête à être prise par un livreur.
async function acceptedDelivery(phone = '76 55 44 33') {
  const partner = bearer(rose.partner_code);
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  const created = await call('POST', '/api/orders', {
    customer_name: 'Mariam', customer_phone: phone, repere: 'Portail jaune', ...HOME, restaurant_id: rose.id,
    items: [{ item_id: jus.id, quantity: 2, option_ids: [] }],
  });
  assert.equal(created.status, 201);
  assert.equal((await call('POST', `/api/partner/orders/${created.data.id}/status`, { status: 'ACCEPTED' }, partner)).status, 200);
  return created.data;
}

before(async () => {
  db = openDatabase(':memory:');
  [rose] = seedDemoData(db);
  db.exec("UPDATE restaurants SET last_seen_at = datetime('now')");
  server = createApp(db, { curation: createCuration({ file: null, adminPassword: 'admin' }), places: { enabled: false } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = bearer((await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token);
});
after(() => { server.close(); db.close(); });

test('comptes livreurs : création par l’admin, connexion par code', async () => {
  assert.equal((await call('POST', '/api/admin/couriers', { name: 'Issa', phone: '70112233', vehicle: 'MOTO' })).status, 401);
  assert.equal((await call('POST', '/api/admin/couriers', { name: 'Issa', phone: '123', vehicle: 'MOTO' }, admin)).status, 400);
  assert.equal((await call('POST', '/api/admin/couriers', { name: 'Issa', phone: '70112233', vehicle: 'VELO' }, admin)).status, 400);
  const issa = await newCourier('Issa', 'MOTO');
  assert.equal((await call('POST', '/api/courier/login', { code: issa.code })).data.vehicle, 'MOTO');
  assert.equal((await call('POST', '/api/courier/login', { code: 'FAUX0000' })).status, 401);
  const me = await call('GET', '/api/courier/me', undefined, issa.auth);
  assert.deepEqual([me.data.is_online, me.data.delivery], [false, null]);
  const list = (await call('GET', '/api/admin/couriers', undefined, admin)).data.couriers;
  assert.ok(list.some((c) => c.id === issa.id && c.vehicle === 'MOTO'));
  assert.equal(JSON.stringify(list).includes('code_hash'), false);
});

test('course complète : recherche, livreur trouvé, trajet suivi par le client, remise avec le code', async () => {
  const order = await acceptedDelivery();
  const track = async () => (await call('GET', `/api/orders/${order.id}?phone=76554433`)).data;
  let seen = await track();
  assert.equal(seen.searching_courier, true, 'le client voit « Recherche d’un livreur »');
  assert.equal(seen.courier, null);
  assert.equal(seen.restaurant.name, rose.name);

  const moto = await newCourier('Ibrahim', 'MOTO');
  const voiture = await newCourier('Awa', 'CAR');
  // Hors ligne ou sans position : aucune course proposée.
  assert.deepEqual((await call('GET', '/api/courier/deliveries', undefined, moto.auth)).data, { online: false, deliveries: [] });
  await call('PATCH', '/api/courier/me', { is_online: true }, moto.auth);
  assert.equal((await call('GET', '/api/courier/deliveries', undefined, moto.auth)).data.position_required, true);
  await call('POST', '/api/courier/position', { latitude: 12.3700, longitude: -1.5200 }, moto.auth);
  const offers = (await call('GET', '/api/courier/deliveries', undefined, moto.auth)).data.deliveries;
  const offer = offers.find((d) => d.id === order.id);
  assert.ok(offer, 'la course est proposée au livreur proche');
  assert.equal(offer.restaurant.name, rose.name);
  assert.ok(offer.pickup_km < 2);
  assert.equal(offer.earning, order.delivery_fee);
  assert.equal(JSON.stringify(offer).includes('76554433'), false, 'pas de téléphone client avant acceptation');

  // Deux livreurs acceptent : un seul obtient la course.
  await call('PATCH', '/api/courier/me', { is_online: true }, voiture.auth);
  await call('POST', '/api/courier/position', { latitude: 12.3690, longitude: -1.5150 }, voiture.auth);
  const accepted = await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, moto.auth);
  assert.equal(accepted.status, 200);
  // Aucun numéro entre le client et le livreur : ils échangent dans l'application.
  assert.equal(accepted.data.customer.name, 'Mariam');
  assert.equal(JSON.stringify(accepted.data).includes('76554433'), false, 'le livreur ne reçoit pas le numéro du client');
  assert.equal(accepted.data.to_collect, order.total);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, voiture.auth)).status, 409);
  assert.equal((await call('PATCH', '/api/courier/me', { is_online: false }, moto.auth)).status, 409, 'pas hors ligne en pleine course');

  seen = await track();
  assert.equal(seen.searching_courier, false);
  assert.deepEqual([seen.courier.name, seen.courier.vehicle], ['Ibrahim', 'MOTO']);
  assert.equal(seen.courier.phone, undefined, 'le client ne reçoit pas le numéro du livreur');
  assert.deepEqual([seen.courier.position.latitude, seen.courier.position.longitude], [12.37, -1.52]);

  // Le livreur roule vers le restaurant : chaque position (≥ 15 m) s'ajoute au trajet du client.
  for (const [lat, lon] of [[12.3690, -1.5170], [12.3675, -1.5140], [12.3660, -1.5110]]) {
    await call('POST', '/api/courier/position', { latitude: lat, longitude: lon, heading: 120 }, moto.auth);
  }
  seen = await track();
  assert.equal(seen.courier.trail.length, 3);
  assert.deepEqual(seen.courier.trail.at(-1), [12.366, -1.511]);
  assert.equal(seen.courier.position.heading, 120);
  const partnerView = (await call('GET', '/api/partner/orders', undefined, bearer(rose.partner_code))).data.find((o) => o.id === order.id);
  assert.equal(partnerView.courier.name, 'Ibrahim');
  assert.equal(partnerView.courier.trail, undefined, 'le restaurant voit le livreur, pas tout son trajet');

  // Le restaurant ne peut plus clore lui-même : il remet la commande au livreur.
  const partner = bearer(rose.partner_code);
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'PREPARING' }, partner);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/pickup`, undefined, moto.auth)).status, 409, 'pas encore prête');
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'READY' }, partner);
  assert.equal((await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'DELIVERED' }, partner)).status, 409);
  assert.equal((await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'IN_DELIVERY' }, partner)).status, 200);
  assert.equal((await track()).status, 'IN_DELIVERY');
  assert.equal((await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'DELIVERED' }, partner)).status, 409, 'le livreur confirme avec le code');

  // Chez le client : mauvais code, puis le bon.
  const wrong = await call('POST', `/api/courier/deliveries/${order.id}/deliver`, { code: order.pickup_code === '0000' ? '1111' : '0000' }, moto.auth);
  assert.equal(wrong.status, 422);
  assert.match(wrong.data.error, /Il reste 4 essais/);
  const done = await call('POST', `/api/courier/deliveries/${order.id}/deliver`, { code: order.pickup_code }, moto.auth);
  assert.equal(done.status, 200);
  assert.equal(done.data.collected, order.total);
  seen = await track();
  assert.equal(seen.status, 'DELIVERED');
  assert.equal(seen.courier.position, null, 'position plus partagée après la livraison');
  assert.deepEqual(seen.courier.trail, []);
  assert.equal((await call('GET', '/api/courier/me', undefined, moto.auth)).data.delivery, null);
});

test('abandon avant récupération, codes limités, retrait non proposé aux livreurs', async () => {
  const order = await acceptedDelivery('76 00 00 09');
  const courier = await newCourier('Seydou', 'MOTO');
  await call('PATCH', '/api/courier/me', { is_online: true }, courier.auth);
  await call('POST', '/api/courier/position', { latitude: 12.36, longitude: -1.51 }, courier.auth);
  await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, courier.auth);
  await call('POST', '/api/courier/position', { latitude: 12.3611, longitude: -1.5111 }, courier.auth);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/release`, undefined, courier.auth)).status, 200);
  const again = (await call('GET', `/api/orders/${order.id}?phone=76000009`)).data;
  assert.deepEqual([again.searching_courier, again.courier], [true, null]);
  assert.ok((await call('GET', '/api/courier/deliveries', undefined, courier.auth)).data.deliveries.some((d) => d.id === order.id));

  // Récupérée puis 5 mauvais codes : bloqué.
  await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, courier.auth);
  const partner = bearer(rose.partner_code);
  for (const s of ['PREPARING', 'READY']) await call('POST', `/api/partner/orders/${order.id}/status`, { status: s }, partner);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/pickup`, undefined, courier.auth)).status, 200);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/release`, undefined, courier.auth)).status, 409);
  const bad = order.pickup_code === '9999' ? '8888' : '9999';
  for (let i = 0; i < 5; i += 1) assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/deliver`, { code: bad }, courier.auth)).status, 422);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/deliver`, { code: order.pickup_code }, courier.auth)).status, 429);

  // Une commande à emporter n'est jamais proposée aux livreurs.
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  const pickup = await call('POST', '/api/orders', {
    customer_name: 'Ali', customer_phone: '70 33 33 33', ...HOME, fulfillment: 'PICKUP', restaurant_id: rose.id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  });
  await call('POST', `/api/partner/orders/${pickup.data.id}/status`, { status: 'ACCEPTED' }, partner);
  const other = await newCourier('Paul', 'CAR');
  await call('PATCH', '/api/courier/me', { is_online: true }, other.auth);
  await call('POST', '/api/courier/position', { latitude: 12.36, longitude: -1.51 }, other.auth);
  assert.ok(!(await call('GET', '/api/courier/deliveries', undefined, other.auth)).data.deliveries.some((d) => d.id === pickup.data.id));
  assert.equal((await call('POST', `/api/courier/deliveries/${pickup.data.id}/accept`, undefined, other.auth)).status, 409);
  assert.equal((await call('POST', '/api/courier/position', { latitude: 'nord', longitude: 2 }, other.auth)).status, 400);
});

test('livreur de test loin de Ouaga (Europe) : placé à Ouaga pour voir les courses ; vrai livreur inchangé', async () => {
  const PARIS = { latitude: 48.8566, longitude: 2.3522 };
  const testeur = await newCourier('Testeur (démo)', 'MOTO');
  const vrai = await newCourier('Paul', 'CAR');
  for (const c of [testeur, vrai]) assert.equal((await call('PATCH', '/api/courier/me', { is_online: true }, c.auth)).status, 200);
  const order = await acceptedDelivery('76 00 11 22');

  // Le livreur de test envoie sa vraie position (Paris) : il est placé au centre de Ouaga.
  const sent = (await call('POST', '/api/courier/position', PARIS, testeur.auth)).data;
  assert.ok(sent.test_position, 'le serveur signale la position de test');
  assert.ok(Math.abs(sent.test_position.latitude - 12.37) < 0.01 && Math.abs(sent.test_position.longitude + 1.52) < 0.01);
  const seen = (await call('GET', '/api/courier/deliveries', undefined, testeur.auth)).data;
  assert.ok(seen.deliveries.some((d) => d.id === order.id), 'il voit la course de Chez Maman Rose');
  assert.ok(seen.deliveries.find((d) => d.id === order.id).pickup_km < 8);

  // Un vrai livreur garde sa vraie position : trop loin, il ne voit rien.
  const real = (await call('POST', '/api/courier/position', PARIS, vrai.auth)).data;
  assert.equal(real.test_position, undefined);
  assert.equal((await call('GET', '/api/courier/me', undefined, vrai.auth)).data.position.latitude, PARIS.latitude);
  assert.deepEqual((await call('GET', '/api/courier/deliveries', undefined, vrai.auth)).data.deliveries, []);

  // « Simuler le trajet » le fait rouler dans Ouaga ; un nouveau point GPS de Paris ne le renvoie pas au départ.
  const moved = (await call('POST', '/api/courier/position', { latitude: 12.3662, longitude: -1.5112 }, testeur.auth)).data;
  assert.equal(moved.test_position, undefined);
  assert.deepEqual((await call('POST', '/api/courier/position', PARIS, testeur.auth)).data.test_position, { latitude: 12.3662, longitude: -1.5112 });
  const me = (await call('GET', '/api/courier/me', undefined, testeur.auth)).data;
  assert.deepEqual([me.position.latitude, me.position.longitude], [12.3662, -1.5112]);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, testeur.auth)).status, 200);
});

test('gains du livreur : frais des courses terminées, aujourd’hui et depuis le début', async () => {
  const gain = await newCourier('Salif', 'MOTO');
  await call('PATCH', '/api/courier/me', { is_online: true }, gain.auth);
  await call('POST', '/api/courier/position', { latitude: 12.3660, longitude: -1.5100 }, gain.auth);
  let me = (await call('GET', '/api/courier/me', undefined, gain.auth)).data;
  assert.deepEqual(me.stats.today, { deliveries: 0, earnings: 0 });
  assert.equal(me.phone, '+22670112233');

  const order = await acceptedDelivery('76 00 00 31');
  const partner = bearer(rose.partner_code);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, gain.auth)).status, 200);
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'PREPARING' }, partner);
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'READY' }, partner);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/pickup`, undefined, gain.auth)).status, 200);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/deliver`, { code: String(order.pickup_code) }, gain.auth)).status, 200);

  me = (await call('GET', '/api/courier/me', undefined, gain.auth)).data;
  assert.deepEqual(me.stats.today, { deliveries: 1, earnings: order.delivery_fee });
  assert.deepEqual(me.stats.week, me.stats.today);
  assert.deepEqual(me.stats.total, me.stats.today);
});
