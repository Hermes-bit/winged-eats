'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');
const { distanceKm, deliveryFee } = require('../server/services/geo');
const { DELIVERY } = require('../server/config');

const ROSE_POINT = { latitude: 12.3655, longitude: -1.5095 };
const FAR_POINT = { latitude: 11.1771, longitude: -4.2979 }; // Bobo-Dioulasso, hors zone

let server;
let base;
let db;
let restaurants;

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  db = openDatabase(':memory:');
  restaurants = seedDemoData(db);
  // Les restaurateurs sont connectés (sinon leur restaurant apparaît fermé : voir le test de présence).
  db.exec("UPDATE restaurants SET last_seen_at = datetime('now')");
  server = createApp(db).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  db.close();
});

const rose = () => restaurants.find((r) => r.name.startsWith('Chez Maman Rose'));
const baobab = () => restaurants.find((r) => r.name.startsWith('Le Baobab'));

async function menuOf(restaurantId) {
  const { data } = await call('GET', `/api/restaurants/${restaurantId}`);
  return data;
}

function findItem(menu, name) {
  return menu.categories.flatMap((c) => c.items).find((i) => i.name === name);
}

const customer = { customer_name: 'Aminata', customer_phone: '70 12 34 56', repere: 'Portail bleu', ...ROSE_POINT };

test("l'adresse principale ouvre l'application client", async () => {
  const redirect = await fetch(base + '/', { redirect: 'manual' });
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('location'), '/client/');
  const client = await fetch(base + '/');
  assert.equal(client.status, 200);
  assert.match(await client.text(), /<title>Winged Eats<\/title>/);
});

test('mode réel : masque les données de démonstration sans effacer les autres restaurants', async () => {
  const isolated = openDatabase(':memory:');
  const demos = seedDemoData(isolated);
  isolated.prepare('UPDATE restaurants SET name = ? WHERE id = ?').run('Restaurant réel', demos[1].id);
  const app = createApp(isolated, { hideDemo: true }).listen(0);
  await new Promise((resolve) => app.once('listening', resolve));
  const url = `http://127.0.0.1:${app.address().port}`;
  try {
    const list = await (await fetch(`${url}/api/restaurants`)).json();
    assert.deepEqual(list.map((r) => r.name), ['Restaurant réel']);
    assert.equal((await fetch(`${url}/api/restaurants/${demos[0].id}`)).status, 404);
    assert.equal((await fetch(`${url}/api/restaurants/${demos[1].id}`)).status, 200);
    const order = await fetch(`${url}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ restaurant_id: demos[0].id }) });
    assert.equal(order.status, 404);
    const login = await fetch(`${url}/api/partner/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: demos[0].partner_code }) });
    assert.equal(login.status, 401);
    const menu = await fetch(`${url}/api/partner/menu`, { headers: { Authorization: `Bearer ${demos[0].partner_code}` } });
    assert.equal(menu.status, 401);
    const realLogin = await fetch(`${url}/api/partner/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: demos[1].partner_code }) });
    assert.equal(realLogin.status, 200);
    assert.equal(isolated.prepare('SELECT COUNT(*) AS n FROM restaurants').get().n, 3);
  } finally { app.close(); isolated.close(); }
});

test('calcul de distance et frais de livraison', () => {
  assert.equal(distanceKm(12.3, -1.5, 12.3, -1.5), 0);
  const km = distanceKm(12.0, -1.0, 12.1, -1.0);
  assert.ok(Math.abs(km - 11.12) < 0.05, `distance attendue ~11,1 km, obtenue ${km}`);
  assert.equal(deliveryFee(0, DELIVERY), 300);
  assert.equal(deliveryFee(2.1, DELIVERY), 850);
  assert.equal(deliveryFee(2.0, DELIVERY), 800);
});

test('liste triée par distance avec zone de livraison', async () => {
  const { data } = await call('GET', `/api/restaurants?lat=${ROSE_POINT.latitude}&lon=${ROSE_POINT.longitude}`);
  assert.equal(data.length, 3);
  assert.equal(data[0].name, 'Chez Maman Rose (démo)');
  assert.ok(data.every((r, i) => i === 0 || data[i - 1].distance_km <= r.distance_km));
  assert.ok(data.every((r) => r.in_delivery_zone === true));
});

test('hors zone : restaurants signalés hors livraison', async () => {
  const { data } = await call('GET', `/api/restaurants?lat=${FAR_POINT.latitude}&lon=${FAR_POINT.longitude}`);
  assert.ok(data.every((r) => r.in_delivery_zone === false));
});

test('commande : les prix sont recalculés côté serveur', async () => {
  const menu = await menuOf(rose().id);
  const demi = findItem(menu, 'Demi-poulet braisé');
  const attieke = demi.option_groups[0].options.find((o) => o.name === 'Attiéké');
  const alloco = demi.option_groups[1].options.find((o) => o.name === 'Œuf');

  const { status, data } = await call('POST', '/api/orders', {
    ...customer,
    restaurant_id: rose().id,
    items: [{ item_id: demi.id, quantity: 2, option_ids: [attieke.id, alloco.id], price: 1 }],
  });
  assert.equal(status, 201);
  // 2 × (3 500 + 0 + 300) = 7 600, quel que soit le prix envoyé par le client
  assert.equal(data.subtotal, 7600);
  assert.equal(data.items[0].options_label, 'Attiéké + Œuf');
  assert.equal(data.total, data.subtotal + data.delivery_fee);
  assert.equal(data.status, 'PENDING');
  assert.equal(data.pickup_code.length, 4);
  assert.equal(data.commission, undefined, 'la commission ne doit pas être visible du client');
});

test('commande refusée : variante obligatoire manquante', async () => {
  const menu = await menuOf(rose().id);
  const brochettes = findItem(menu, 'Brochettes de bœuf (x5)');
  const { status, data } = await call('POST', '/api/orders', {
    ...customer,
    restaurant_id: rose().id,
    items: [{ item_id: brochettes.id, quantity: 1, option_ids: [] }],
  });
  assert.equal(status, 400);
  assert.match(data.error, /Choix obligatoire/);
});

test('commande refusée : option d\'un autre article', async () => {
  const menu = await menuOf(rose().id);
  const brochettes = findItem(menu, 'Brochettes de bœuf (x5)');
  const demi = findItem(menu, 'Demi-poulet braisé');
  const { status } = await call('POST', '/api/orders', {
    ...customer,
    restaurant_id: rose().id,
    items: [{ item_id: brochettes.id, quantity: 1, option_ids: [demi.option_groups[0].options[0].id] }],
  });
  assert.equal(status, 400);
});

test('commande refusée : hors zone et quantité invalide', async () => {
  const menu = await menuOf(rose().id);
  const jus = findItem(menu, 'Jus de bissap 50 cl');
  const far = await call('POST', '/api/orders', {
    ...customer, latitude: FAR_POINT.latitude, longitude: FAR_POINT.longitude,
    restaurant_id: rose().id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  });
  assert.equal(far.status, 422);

  const badQty = await call('POST', '/api/orders', {
    ...customer, restaurant_id: rose().id, items: [{ item_id: jus.id, quantity: 0, option_ids: [] }],
  });
  assert.equal(badQty.status, 400);
});

test('téléphone invalide refusé', async () => {
  const menu = await menuOf(baobab().id);
  const tô = findItem(menu, 'Tô et sauce gombo');
  const { status } = await call('POST', '/api/orders', {
    ...customer, customer_phone: '123', restaurant_id: baobab().id,
    items: [{ item_id: tô.id, quantity: 1, option_ids: [] }],
  });
  assert.equal(status, 400);
});

test('suivi client protégé par le numéro de téléphone', async () => {
  const menu = await menuOf(baobab().id);
  const tô = findItem(menu, 'Tô et sauce gombo');
  const created = await call('POST', '/api/orders', {
    ...customer, restaurant_id: baobab().id, items: [{ item_id: tô.id, quantity: 1, option_ids: [] }],
  });
  const id = created.data.id;

  const ok = await call('GET', `/api/orders/${id}?phone=70123456`);
  assert.equal(ok.status, 200);
  const wrong = await call('GET', `/api/orders/${id}?phone=76000000`);
  assert.equal(wrong.status, 404);
});

test('partenaire : authentification et cycle de statuts', async () => {
  const bad = await call('POST', '/api/partner/login', { code: 'FAUX' });
  assert.equal(bad.status, 401);

  const auth = { Authorization: `Bearer ${rose().partner_code}` };
  const menu = await menuOf(rose().id);
  const jus = findItem(menu, 'Jus de bissap 50 cl');
  const created = await call('POST', '/api/orders', {
    ...customer, restaurant_id: rose().id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  });
  const id = created.data.id;

  const list = await call('GET', '/api/partner/orders', undefined, auth);
  assert.equal(list.status, 200);
  assert.ok(list.data.some((o) => o.id === id && o.commission >= 0));

  const skip = await call('POST', `/api/partner/orders/${id}/status`, { status: 'READY' }, auth);
  assert.equal(skip.status, 409, 'on ne peut pas sauter une étape');

  for (const step of ['ACCEPTED', 'PREPARING', 'READY']) {
    const r = await call('POST', `/api/partner/orders/${id}/status`, { status: step }, auth);
    assert.equal(r.status, 200);
    assert.equal(r.data.status, step);
  }

  const other = await call('POST', `/api/partner/orders/${id}/status`, { status: 'ACCEPTED' },
    { Authorization: `Bearer ${baobab().partner_code}` });
  assert.equal(other.status, 404, 'un restaurant ne voit pas les commandes d\'un autre');
});

test('client : annulation possible uniquement avant acceptation', async () => {
  const menu = await menuOf(baobab().id);
  const tô = findItem(menu, 'Tô et sauce gombo');
  const created = await call('POST', '/api/orders', {
    ...customer, restaurant_id: baobab().id, items: [{ item_id: tô.id, quantity: 1, option_ids: [] }],
  });
  const cancel = await call('POST', `/api/orders/${created.data.id}/cancel`, { phone: customer.customer_phone });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.data.status, 'CANCELLED');
});

test('partenaire : rupture et fermeture', async () => {
  const auth = { Authorization: `Bearer ${baobab().partner_code}` };
  const menu = await menuOf(baobab().id);
  const poisson = findItem(menu, 'Poisson braisé');

  const off = await call('PATCH', `/api/partner/items/${poisson.id}`, { available: false }, auth);
  assert.equal(off.status, 200);
  const order = await call('POST', '/api/orders', {
    ...customer, restaurant_id: baobab().id, items: [{ item_id: poisson.id, quantity: 1, option_ids: [] }],
  });
  assert.equal(order.status, 409, 'un article en rupture ne peut pas être commandé');

  await call('PATCH', `/api/partner/items/${poisson.id}`, { available: true }, auth);
  await call('PATCH', '/api/partner/restaurant', { is_open: false }, auth);
  const closed = await call('POST', '/api/orders', {
    ...customer, restaurant_id: baobab().id, items: [{ item_id: poisson.id, quantity: 1, option_ids: [] }],
  });
  assert.equal(closed.status, 409, 'restaurant fermé : commande refusée');
  await call('PATCH', '/api/partner/restaurant', { is_open: true }, auth);
});

// ---------------------------------------------------------------------
// Retrait sur place (PICKUP) à côté de la livraison à domicile (DELIVERY)
// ---------------------------------------------------------------------

// À 15 km du restaurant : hors zone de livraison (6 km) mais acceptable pour un retrait (30 km).
const KOUBRI_POINT = { latitude: 12.2300, longitude: -1.5100 };

test('livraison par défaut : mode et position enregistrés ; repère facultatif', async () => {
  const menu = await menuOf(rose().id);
  const jus = findItem(menu, 'Jus de bissap 50 cl');
  const { status, data } = await call('POST', '/api/orders', {
    ...customer, restaurant_id: rose().id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  });
  assert.equal(status, 201);
  assert.equal(data.fulfillment, 'DELIVERY');
  assert.equal(data.latitude, ROSE_POINT.latitude);
  assert.equal(data.longitude, ROSE_POINT.longitude);
  assert.equal(data.repere, 'Portail bleu');
  assert.ok(data.delivery_fee > 0);

  // Le livreur a le point exact sur la carte : le repère n'est plus demandé (gardé s'il est envoyé).
  const noRepere = await call('POST', '/api/orders', {
    ...customer, repere: undefined, restaurant_id: rose().id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  });
  assert.equal(noRepere.status, 201);
  assert.equal(noRepere.data.repere, '');
});

test('retrait sur place : sans frais ni repère, possible hors zone de livraison', async () => {
  const menu = await menuOf(rose().id);
  const jus = findItem(menu, 'Jus de bissap 50 cl');
  const items = [{ item_id: jus.id, quantity: 2, option_ids: [] }];
  const pickupCustomer = { customer_name: 'Ousmane', customer_phone: '76 11 22 33', ...KOUBRI_POINT };

  const delivery = await call('POST', '/api/orders', { ...pickupCustomer, repere: 'Portail rouge', restaurant_id: rose().id, items });
  assert.equal(delivery.status, 422, 'trop loin pour une livraison');
  assert.match(delivery.data.error, /retrait sur place reste possible/);

  const { status, data } = await call('POST', '/api/orders', { ...pickupCustomer, fulfillment: 'PICKUP', restaurant_id: rose().id, items });
  assert.equal(status, 201);
  assert.equal(data.fulfillment, 'PICKUP');
  assert.equal(data.delivery_fee, 0);
  assert.equal(data.total, data.subtotal);
  assert.equal(data.subtotal, 1000);
  assert.equal(data.repere, '');
  assert.equal(data.pickup_code.length, 4);

  const tooFar = await call('POST', '/api/orders', {
    ...pickupCustomer, ...FAR_POINT, fulfillment: 'PICKUP', restaurant_id: rose().id, items,
  });
  assert.equal(tooFar.status, 422, 'Bobo-Dioulasso est trop loin, même pour un retrait');

  const invalid = await call('POST', '/api/orders', { ...pickupCustomer, fulfillment: 'DRONE', restaurant_id: rose().id, items });
  assert.equal(invalid.status, 400);
});

test('retrait : le restaurant suit le même cycle et voit le mode de la commande', async () => {
  const auth = { Authorization: `Bearer ${rose().partner_code}` };
  const menu = await menuOf(rose().id);
  const jus = findItem(menu, 'Jus de bissap 50 cl');
  const created = await call('POST', '/api/orders', {
    customer_name: 'Awa', customer_phone: '70 00 00 01', ...ROSE_POINT, fulfillment: 'PICKUP',
    restaurant_id: rose().id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  });
  const id = created.data.id;
  const list = await call('GET', '/api/partner/orders', undefined, auth);
  assert.equal(list.data.find((o) => o.id === id).fulfillment, 'PICKUP');
  for (const step of ['ACCEPTED', 'PREPARING', 'READY', 'DELIVERED']) {
    const r = await call('POST', `/api/partner/orders/${id}/status`, { status: step }, auth);
    assert.equal(r.status, 200);
  }
  const tracked = await call('GET', `/api/orders/${id}?phone=70000001`);
  assert.equal(tracked.data.status, 'DELIVERED');
  assert.equal(tracked.data.fulfillment, 'PICKUP');
});

test('partenaire : choix des modes livraison / retrait', async () => {
  const auth = { Authorization: `Bearer ${baobab().partner_code}` };
  const menu = await menuOf(baobab().id);
  const to = findItem(menu, 'Tô et sauce gombo');
  const items = [{ item_id: to.id, quantity: 1, option_ids: [] }];

  const bothOff = await call('PATCH', '/api/partner/restaurant', { delivery_enabled: false, pickup_enabled: false }, auth);
  assert.equal(bothOff.status, 409, 'au moins un mode doit rester actif');

  const noPickup = await call('PATCH', '/api/partner/restaurant', { pickup_enabled: false }, auth);
  assert.equal(noPickup.status, 200);
  assert.deepEqual([noPickup.data.delivery_enabled, noPickup.data.pickup_enabled, noPickup.data.is_open], [true, false, true]);
  const refused = await call('POST', '/api/orders', { ...customer, fulfillment: 'PICKUP', restaurant_id: baobab().id, items });
  assert.equal(refused.status, 409);
  const listed = await call('GET', `/api/restaurants?lat=${ROSE_POINT.latitude}&lon=${ROSE_POINT.longitude}`);
  const b = listed.data.find((r) => r.id === baobab().id);
  assert.equal(b.pickup_enabled, false);
  assert.equal(b.pickup_available, false);
  assert.equal(b.in_delivery_zone, true);

  await call('PATCH', '/api/partner/restaurant', { delivery_enabled: false, pickup_enabled: true }, auth);
  const noDelivery = await call('POST', '/api/orders', { ...customer, restaurant_id: baobab().id, items });
  assert.equal(noDelivery.status, 409, 'livraison désactivée par le restaurant');
  const menuNow = await menuOf(baobab().id);
  assert.equal(menuNow.delivery_enabled, false);
  assert.equal(menuNow.pickup_enabled, true);

  const typed = await call('PATCH', '/api/partner/restaurant', { pickup_enabled: 'oui' }, auth);
  assert.equal(typed.status, 400);
  await call('PATCH', '/api/partner/restaurant', { delivery_enabled: true, pickup_enabled: true }, auth);
});

test('migration : une base existante reçoit les colonnes de retrait sans perte', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { DatabaseSync } = require('node:sqlite');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'we-migration-'));
  const file = path.join(dir, 'ancienne.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE restaurants (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL,
      quartier TEXT NOT NULL, address_hint TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, opening_hours TEXT,
      prep_minutes INTEGER NOT NULL DEFAULT 20, commission_rate REAL NOT NULL DEFAULT 0.15, is_open INTEGER NOT NULL DEFAULT 1,
      partner_code_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, restaurant_id INTEGER NOT NULL, customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, repere TEXT NOT NULL, note TEXT,
      distance_km REAL NOT NULL, subtotal INTEGER NOT NULL, delivery_fee INTEGER NOT NULL, total INTEGER NOT NULL,
      commission INTEGER NOT NULL, payment_method TEXT NOT NULL DEFAULT 'CASH', status TEXT NOT NULL DEFAULT 'PENDING',
      pickup_code TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO restaurants (name, category, quartier, address_hint, latitude, longitude, partner_code_hash)
      VALUES ('Ancien', 'Maquis', 'Gounghin', 'Face au marché', 12.36, -1.53, 'x');
    INSERT INTO orders (restaurant_id, customer_name, customer_phone, latitude, longitude, repere, distance_km,
      subtotal, delivery_fee, total, commission, pickup_code)
      VALUES (1, 'Ali', '+22670000000', 12.36, -1.53, 'Portail', 0.1, 1000, 300, 1300, 150, '1234');`);
  old.close();
  const migrated = openDatabase(file);
  try {
    assert.equal(migrated.prepare('SELECT fulfillment FROM orders WHERE id = 1').get().fulfillment, 'DELIVERY');
    const r = migrated.prepare('SELECT delivery_enabled, pickup_enabled FROM restaurants WHERE id = 1').get();
    assert.deepEqual([r.delivery_enabled, r.pickup_enabled], [1, 1]);
    assert.equal(migrated.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 1);
  } finally {
    migrated.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
