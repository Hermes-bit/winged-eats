'use strict';

// Zones qui commandent (espace livreur) : chiffres par quartier, seuil d'affichage, livreurs disponibles,
// calcul partagé une fois par minute, aucune information de client.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');
const { createZones, zoneOf } = require('../server/services/zones');
const QUARTIERS = require('../server/services/quartiers');

const HOME = { latitude: 12.3655, longitude: -1.5095 };
let server;
let base;
let db;
let rose;
let admin;
let clock = 1_000_000;

async function call(method, url, body, headers = {}) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const bearer = (code) => ({ Authorization: `Bearer ${code}` });

async function waitingOrder(phone, fulfillment = 'DELIVERY') {
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const item = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  const order = (await call('POST', '/api/orders', { customer_name: 'Mariam', customer_phone: phone, ...HOME, fulfillment, restaurant_id: rose.id, items: [{ item_id: item.id, quantity: 1, option_ids: [] }] })).data;
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'ACCEPTED' }, bearer(rose.partner_code));
  return order;
}
async function onlineCourier(name, latitude, longitude) {
  const created = (await call('POST', '/api/admin/couriers', { name, phone: '70 11 22 33', vehicle: 'MOTO' }, admin)).data;
  const auth = bearer(created.courier_code);
  await call('PATCH', '/api/courier/me', { is_online: true }, auth);
  await call('POST', '/api/courier/position', { latitude, longitude }, auth);
  return { id: created.id, auth };
}

before(async () => {
  db = openDatabase(':memory:');
  [rose] = seedDemoData(db);
  db.exec("UPDATE restaurants SET last_seen_at = datetime('now')");
  server = createApp(db, { curation: createCuration({ file: null, adminPassword: 'admin' }), places: { enabled: false }, zones: createZones({ now: () => clock }) }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = bearer((await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token);
});
after(() => { server.close(); db.close(); });

test('les quartiers du serveur sont ceux de l’application', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'client', 'app.js'), 'utf8');
  const a = src.indexOf('const CITIES = {');
  const b = src.indexOf('\n};', a);
  const cities = new Function(`return ${src.slice(a + 'const CITIES = '.length, b + 2)}`)();
  for (const [key, city] of Object.entries(cities)) {
    assert.deepEqual(QUARTIERS[key], city.zones.map((z) => ({ name: z.name, latitude: z.latitude, longitude: z.longitude })), key);
  }
  assert.deepEqual(Object.keys(QUARTIERS), Object.keys(cities));
});

test('zones : commandes de l’heure (moins de 3 non chiffrées), commandes en attente, livreurs disponibles', async () => {
  const roseRow = db.prepare('SELECT latitude, longitude FROM restaurants WHERE id = ?').get(rose.id);
  const zone = zoneOf(roseRow.latitude, roseRow.longitude);
  assert.ok(zone, 'le restaurant est dans un quartier connu');
  await waitingOrder('76 10 10 10');
  await waitingOrder('76 20 20 20');
  await waitingOrder('76 30 30 30', 'PICKUP'); // à emporter : pas de livreur, pas comptée
  const viewer = await onlineCourier('Livreur qui regarde', zone.latitude + 0.001, zone.longitude);
  const helper = await onlineCourier('Autre livreur', zone.latitude, zone.longitude);

  assert.equal((await call('GET', '/api/courier/zones')).status, 401);
  const r = (await call('GET', '/api/courier/zones', undefined, viewer.auth)).data;
  assert.equal(r.refresh_seconds, 60);
  const z = r.zones.find((x) => x.name === zone.name);
  assert.ok(z, 'quartier du restaurant présent');
  assert.equal(z.orders_hour, null, 'moins de 3 : pas de nombre exact');
  assert.equal(z.orders_hour_low, true);
  assert.equal(z.waiting, 2);
  assert.equal(z.couriers_free, 1, 'les autres livreurs disponibles, sans celui qui regarde');
  assert.equal(z.short, true, '2 commandes attendent pour 1 livreur');
  assert.equal(z.distance_km, 0.1, 'distance du livreur au centre du quartier');
  assert.deepEqual(Object.keys(z).sort(), ['city', 'couriers_free', 'distance_km', 'latitude', 'level', 'longitude', 'name', 'orders_hour', 'orders_hour_low', 'short', 'waiting'].sort(), 'aucune information de client ni de livreur');
  assert.deepEqual([z.latitude, z.longitude], [zone.latitude, zone.longitude], 'le centre du quartier, pas un point de livraison');

  // Calcul partagé : rien ne bouge avant une minute, puis les nouvelles commandes apparaissent.
  await waitingOrder('76 40 40 40');
  await waitingOrder('76 50 50 50');
  const same = (await call('GET', '/api/courier/zones', undefined, viewer.auth)).data.zones.find((x) => x.name === zone.name);
  assert.equal(same.waiting, 2, 'chiffres de la minute précédente');
  clock += 60_000;
  const fresh = (await call('GET', '/api/courier/zones', undefined, viewer.auth)).data.zones.find((x) => x.name === zone.name);
  assert.equal(fresh.orders_hour, 4, 'à partir de 3, le nombre exact');
  assert.equal(fresh.waiting, 4);
  assert.equal(fresh.level, 3);

  // Le livreur qui prend une course n'est plus disponible.
  const order = await waitingOrder('76 60 60 60');
  await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, helper.auth);
  clock += 60_000;
  const after = (await call('GET', '/api/courier/zones', undefined, viewer.auth)).data.zones.find((x) => x.name === zone.name);
  assert.equal(after.couriers_free, 0);
  const seenByHelper = (await call('GET', '/api/courier/zones', undefined, helper.auth)).data.zones.find((x) => x.name === zone.name);
  assert.equal(seenByHelper.couriers_free, 1, 'le livreur qui regarde est compté pour les autres');

  // Commande ancienne : hors de l'heure, mais toujours « en attente » si personne ne l'a prise.
  db.prepare("UPDATE orders SET created_at = datetime('now', '-2 hours')").run();
  clock += 60_000;
  const later = (await call('GET', '/api/courier/zones', undefined, viewer.auth)).data.zones.find((x) => x.name === zone.name);
  assert.equal(later.orders_hour_low, false);
  assert.equal(later.orders_hour, null);
  assert.equal(later.waiting, 4);
});
