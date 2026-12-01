'use strict';

// Plats : indisponibilité avec raison et heure de retour, photos envoyées par le restaurateur.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');

const HERE = { latitude: 12.3655, longitude: -1.5095 };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
let server;
let base;
let db;
let rose;
let baobab;

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => null), res };
}
const bearer = (code) => ({ Authorization: `Bearer ${code}` });
const dish = async (restaurantId, name) => (await call('GET', `/api/restaurants/${restaurantId}`)).data.categories.flatMap((c) => c.items).find((i) => i.name === name);

before(async () => {
  db = openDatabase(':memory:');
  [rose, baobab] = seedDemoData(db);
  db.exec("UPDATE restaurants SET last_seen_at = datetime('now')");
  server = createApp(db, { places: { enabled: false } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); db.close(); });

test('plat indisponible : raison, heure de retour, puis retour automatique', async () => {
  const auth = bearer(rose.partner_code);
  const poulet = await dish(rose.id, 'Poulet entier');
  const in2h = new Date(Date.now() + 2 * 3600000).toISOString();
  const off = await call('PATCH', `/api/partner/items/${poulet.id}`, { available: false, reason: 'En cuisson', available_at: in2h }, auth);
  assert.equal(off.status, 200);
  assert.equal(off.data.unavailable_reason, 'En cuisson');

  const seen = await dish(rose.id, 'Poulet entier');
  assert.deepEqual([seen.available, seen.unavailable_reason, seen.available_at], [false, 'En cuisson', in2h]);
  const order = (id) => call('POST', '/api/orders', {
    customer_name: 'Awa', customer_phone: '70000003', repere: 'Portail', ...HERE, restaurant_id: rose.id,
    items: [{ item_id: id, quantity: 1, option_ids: [seen.option_groups[0].options[0].id] }],
  });
  const refused = await order(poulet.id);
  assert.equal(refused.status, 409);
  assert.match(refused.data.error, /indisponible pour le moment/);

  // L'heure annoncée est passée : le plat revient tout seul, sans action du restaurateur.
  db.prepare('UPDATE menu_items SET available_at = ? WHERE id = ?').run(new Date(Date.now() - 60000).toISOString(), poulet.id);
  const back = await dish(rose.id, 'Poulet entier');
  assert.deepEqual([back.available, back.unavailable_reason, back.available_at], [true, null, null]);
  assert.equal((await order(poulet.id)).status, 201);

  // Sans heure de retour : indisponible jusqu'à nouvel ordre ; remis disponible : tout s'efface.
  await call('PATCH', `/api/partner/items/${poulet.id}`, { available: false, reason: 'Épuisé pour aujourd’hui' }, auth);
  assert.equal((await dish(rose.id, 'Poulet entier')).available_at, null);
  await call('PATCH', `/api/partner/items/${poulet.id}`, { available: true }, auth);
  assert.equal(db.prepare('SELECT unavailable_reason FROM menu_items WHERE id = ?').get(poulet.id).unavailable_reason, null);
});

test('indisponibilité : saisies refusées', async () => {
  const auth = bearer(rose.partner_code);
  const id = (await dish(rose.id, 'Poulet entier')).id;
  const patch = (body) => call('PATCH', `/api/partner/items/${id}`, body, auth);
  assert.equal((await patch({ available: false, available_at: new Date(Date.now() - 60000).toISOString() })).status, 400, 'heure passée');
  assert.equal((await patch({ available: false, available_at: new Date(Date.now() + 8 * 86400000).toISOString() })).status, 400, 'plus de 7 jours');
  assert.equal((await patch({ available: false, available_at: 'demain' })).status, 400);
  assert.equal((await patch({ available: false, reason: 'x'.repeat(101) })).status, 400);
  assert.equal((await patch({ available: 'non' })).status, 400);
  const baobabDish = await dish(baobab.id, 'Riz gras');
  assert.equal((await call('PATCH', `/api/partner/items/${baobabDish.id}`, { available: false }, auth)).status, 404, 'pas le plat d’un autre');
});

test('photo d’un plat : envoi, affichage, remplacement, retrait', async () => {
  const auth = bearer(rose.partner_code);
  const id = (await dish(rose.id, 'Brochettes de bœuf (x5)')).id;
  const put = (body, type = 'image/jpeg', headers = auth) => fetch(`${base}/api/partner/items/${id}/photo`, { method: 'PUT', headers: { 'Content-Type': type, ...headers }, body });

  assert.equal((await put(JPEG, 'image/jpeg', {})).status, 401);
  assert.equal((await put(Buffer.from('<svg></svg>'), 'image/jpeg')).status, 415, 'contenu qui n’est pas une image');
  assert.equal((await put(Buffer.concat([JPEG, Buffer.alloc(700 * 1024)]))).status, 413);
  const other = bearer(baobab.partner_code);
  assert.equal((await put(JPEG, 'image/jpeg', other)).status, 404, 'pas le plat d’un autre restaurant');

  assert.equal((await put(JPEG)).status, 200);
  const withPhoto = await dish(rose.id, 'Brochettes de bœuf (x5)');
  assert.match(withPhoto.photo_url, new RegExp(`^/api/photos/items/${id}\\?v=`));
  const img = await fetch(base + withPhoto.photo_url);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/jpeg');
  assert.match(img.headers.get('cache-control'), /max-age/);
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), JPEG);

  // Nouvelle photo : nouvelle adresse (le cache des téléphones ne garde pas l'ancienne).
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50, 1)]);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await put(png, 'image/png')).status, 200);
  const replaced = await dish(rose.id, 'Brochettes de bœuf (x5)');
  assert.notEqual(replaced.photo_url, withPhoto.photo_url);
  assert.equal((await fetch(base + replaced.photo_url)).headers.get('content-type'), 'image/png');

  assert.equal((await call('DELETE', `/api/partner/items/${id}/photo`, undefined, auth)).status, 200);
  assert.equal((await dish(rose.id, 'Brochettes de bœuf (x5)')).photo_url, null);
  assert.equal((await fetch(`${base}/api/photos/items/${id}`)).status, 404);
});
