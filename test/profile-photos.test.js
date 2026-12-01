'use strict';

// Photo de profil du livreur (vue par le client avec sa commande) et logo du restaurant.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const HOME = { latitude: 12.3600, longitude: -1.5050 };
let server; let base; let db; let rose; let admin;

async function call(method, path, body, headers = {}) {
  const raw = Buffer.isBuffer(body);
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': raw ? 'image/png' : 'application/json', ...headers },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, type, data: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}
const bearer = (c) => ({ Authorization: `Bearer ${c}` });

before(async () => {
  db = openDatabase(':memory:');
  [rose] = seedDemoData(db);
  server = createApp(db, { curation: createCuration({ file: null, adminPassword: 'admin' }), places: { enabled: false } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = bearer((await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token);
});
after(() => { server.close(); db.close(); });

test('photo du livreur : envoi contrôlé, adresse à jeton, suppression', async () => {
  const created = await call('POST', '/api/admin/couriers', { name: 'Ibrahim', phone: '70 22 33 44', vehicle: 'MOTO' }, admin);
  const auth = bearer(created.data.courier_code);
  assert.equal((await call('PUT', '/api/courier/photo', PNG)).status, 401);
  assert.equal((await call('PUT', '/api/courier/photo', Buffer.from('pas une image'), auth)).status, 415);
  assert.equal((await call('PUT', '/api/courier/photo', Buffer.concat([PNG, Buffer.alloc(700 * 1024)]), auth)).status, 413);

  const saved = await call('PUT', '/api/courier/photo', PNG, auth);
  assert.equal(saved.status, 200);
  assert.match(saved.data.photo_url, /^\/api\/photos\/profiles\/[0-9a-f]{32}$/, 'jeton aléatoire, pas le numéro du livreur');
  assert.equal((await call('GET', '/api/courier/me', undefined, auth)).data.photo_url, saved.data.photo_url);
  const img = await call('GET', saved.data.photo_url);
  assert.equal(img.status, 200);
  assert.equal(img.type, 'image/png');
  assert.deepEqual(img.data, PNG);
  assert.equal((await call('GET', '/api/photos/profiles/1')).status, 404);

  // Nouvelle photo : nouvelle adresse ; l'ancienne ne fonctionne plus.
  const again = await call('PUT', '/api/courier/photo', PNG, auth);
  assert.notEqual(again.data.photo_url, saved.data.photo_url);
  assert.equal((await call('GET', saved.data.photo_url)).status, 404);

  // Le client voit la photo de son livreur avec sa commande.
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  db.exec("UPDATE restaurants SET last_seen_at = datetime('now')");
  const order = (await call('POST', '/api/orders', { customer_name: 'Awa', customer_phone: '70 00 00 21', ...HOME, restaurant_id: rose.id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }] })).data;
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'ACCEPTED' }, bearer(rose.partner_code));
  await call('PATCH', '/api/courier/me', { is_online: true }, auth);
  await call('POST', '/api/courier/position', { latitude: 12.366, longitude: -1.51 }, auth);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, auth)).status, 200);
  const followed = (await call('GET', `/api/orders/${order.id}?phone=70000021`)).data;
  assert.equal(followed.courier.photo_url, again.data.photo_url);

  assert.equal((await call('DELETE', '/api/courier/photo', undefined, auth)).data.photo_url, null);
  assert.equal((await call('GET', again.data.photo_url)).status, 404);
  assert.equal((await call('GET', `/api/orders/${order.id}?phone=70000021`)).data.courier.photo_url, null);
});

test('logo du restaurant : visible dans la liste, le menu et l’espace restaurateur', async () => {
  const auth = bearer(rose.partner_code);
  assert.equal((await call('PUT', '/api/partner/logo', PNG)).status, 401);
  const saved = await call('PUT', '/api/partner/logo', PNG, auth);
  assert.equal(saved.status, 200);
  const list = (await call('GET', `/api/restaurants?lat=${HOME.latitude}&lon=${HOME.longitude}`)).data;
  assert.equal(list.find((r) => r.id === rose.id).logo_url, saved.data.photo_url);
  assert.ok(list.filter((r) => r.id !== rose.id).every((r) => r.logo_url === null));
  assert.equal((await call('GET', `/api/restaurants/${rose.id}`)).data.logo_url, saved.data.photo_url);
  assert.equal((await call('GET', '/api/partner/menu', undefined, auth)).data.logo_url, saved.data.photo_url);
  assert.equal((await call('GET', saved.data.photo_url)).status, 200);
  assert.equal((await call('DELETE', '/api/partner/logo', undefined, auth)).data.photo_url, null);
  assert.equal((await call('GET', `/api/restaurants/${rose.id}`)).data.logo_url, null);
});

test('photo de couverture du restaurant : envoi, liste et page du restaurant', async () => {
  const auth = bearer(rose.partner_code);
  assert.equal((await call('PUT', '/api/partner/cover', PNG)).status, 401);
  const saved = await call('PUT', '/api/partner/cover', PNG, auth);
  assert.equal(saved.status, 200);
  const list = (await call('GET', `/api/restaurants?lat=${HOME.latitude}&lon=${HOME.longitude}`)).data;
  assert.equal(list.find((r) => r.id === rose.id).cover_url, saved.data.photo_url);
  assert.equal((await call('GET', `/api/restaurants/${rose.id}`)).data.cover_url, saved.data.photo_url);
  assert.equal((await call('GET', '/api/partner/menu', undefined, auth)).data.cover_url, saved.data.photo_url);
  assert.equal((await call('DELETE', '/api/partner/cover', undefined, auth)).data.photo_url, null);
  assert.equal((await call('GET', `/api/restaurants/${rose.id}`)).data.cover_url, null);
});

test('base créée en 0.10.0 : la table des photos accepte les couvertures, les photos sont gardées', () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const { DatabaseSync } = require('node:sqlite');
  const file = path.join(os.tmpdir(), `we-photos-${process.pid}-${Date.now()}.db`);
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE profile_photos (
    kind TEXT NOT NULL CHECK (kind IN ('COURIER', 'RESTAURANT')), owner_id INTEGER NOT NULL,
    mime TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')), data BLOB NOT NULL,
    token TEXT NOT NULL UNIQUE, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (kind, owner_id))`);
  old.prepare("INSERT INTO profile_photos (kind, owner_id, mime, data, token) VALUES ('COURIER', 7, 'image/png', ?, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')").run(PNG);
  old.close();
  const db2 = openDatabase(file);
  try {
    assert.equal(db2.prepare("SELECT COUNT(*) AS n FROM profile_photos WHERE kind = 'COURIER' AND owner_id = 7").get().n, 1, 'photo gardée');
    db2.prepare("INSERT INTO profile_photos (kind, owner_id, mime, data, token) VALUES ('COVER', 1, 'image/png', ?, 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')").run(PNG);
    assert.equal(db2.prepare("SELECT COUNT(*) AS n FROM profile_photos WHERE kind = 'COVER'").get().n, 1);
  } finally { db2.close(); fs.rmSync(file, { force: true }); }
});
