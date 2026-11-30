'use strict';

// Décisions de tri (server/curation.json) et administration locale.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createCuration } = require('../server/services/curation');
const { createApp } = require('../server/app');
const { openDatabase } = require('../server/db');

const ID = 'ChIJ_test_place_0001';
const HOTEL = 'ChIJ_test_hotel_0002';
const DOUBT = 'ChIJ_test_doubt_0003';
const PHOTO = `places/${ID}/photos/photo_000000`;

const tempFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'we-curation-')), 'curation.json');
const quality = (status, reasons = []) => ({ status, reasons });

test('fichier de tri : lecture, écriture atomique, aucune donnée Google', async () => {
  const file = tempFile();
  const store = createCuration({ file, adminPassword: 'secret-local', now: () => Date.parse('2026-11-30T12:00:00Z') });
  await store.save(ID, { status: 'verified', category: 'grillades', quartier: 'Gounghin', note: 'Vérifié sur place' });
  await store.save(HOTEL, { status: 'hidden' });
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(Object.keys(saved.places), [HOTEL, ID]);
  assert.deepEqual(saved.places[ID], {
    status: 'verified', category: 'grillades', quartier: 'Gounghin', photos_hidden: false, note: 'Vérifié sur place', updated_at: '2026-11-30T12:00:00.000Z',
  });
  const reread = createCuration({ file });
  assert.equal((await reread.decisions([ID, DOUBT])).get(ID).quartier, 'Gounghin');
  assert.equal((await reread.decisions([DOUBT])).size, 0);
  assert.deepEqual(reread.stats(), { total: 2, verified: 1, hidden: 1 });

  await store.save(HOTEL, { status: null });
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).places[HOTEL], undefined, 'décision vide : entrée retirée');
  await assert.rejects(store.save(ID, { status: 'peut-être' }), (e) => e.status === 400);
  await assert.rejects(store.save(ID, { category: 'sushi-bar' }), (e) => e.status === 400);
  await assert.rejects(store.save('../etc', { status: 'hidden' }), (e) => e.status === 400);
  assert.ok(!fs.readdirSync(path.dirname(file)).some((f) => f.endsWith('.tmp')));
});

test('fichier de tri corrompu : le serveur refuse de démarrer plutôt que d’ignorer les décisions', () => {
  const file = tempFile();
  fs.writeFileSync(file, JSON.stringify({ places: { '../x': { status: 'hidden' } } }));
  assert.throws(() => createCuration({ file }), /identifiant Google incorrect/);
  fs.writeFileSync(file, '{ pas du json');
  assert.throws(() => createCuration({ file }), /illisible/);
});

test('administration : fermée sans mot de passe, sessions qui expirent', async () => {
  const closed = createCuration({ file: null });
  await assert.rejects(closed.login('x'), (e) => e.status === 503);
  await assert.rejects(closed.save(ID, { status: 'hidden' }), (e) => e.status === 503);
  let t = 0;
  const store = createCuration({ file: null, adminPassword: 'bon', now: () => t });
  await assert.rejects(store.login('mauvais'), (e) => e.status === 401);
  const { access_token: token } = await store.login('bon');
  await store.authenticate(token);
  t = 9 * 60 * 60 * 1000;
  await assert.rejects(store.authenticate(token), (e) => e.status === 401);
});

test('public et admin : décisions et tri automatique appliqués partout', async () => {
  const curation = createCuration({ file: tempFile(), adminPassword: 'admin-test' });
  const list = () => [
    { id: ID, name: 'Grill du Coin', address: 'rue 8.32', category: 'restaurant', category_label: 'Restaurant', photo: { name: PHOTO }, photos: [{ name: PHOTO }], raw: { name: 'GRILL DU COIN' }, quality: quality('ok') },
    { id: HOTEL, name: 'Hôtel', address: null, category: 'restaurant', category_label: 'Restaurant', photo: null, raw: {}, quality: quality('reject', [{ code: 'not_food', label: 'Pas un restaurant (Hôtel)' }]) },
    { id: DOUBT, name: 'Escale', address: null, category: 'restaurant', category_label: 'Restaurant', photo: null, raw: {}, quality: quality('review', [{ code: 'default_position', label: 'Position imprécise' }]) },
  ];
  const places = {
    enabled: true,
    nearby: async () => list(),
    search: async () => list(),
    neighborhood: async () => ({ places: list(), nextPageToken: null }),
    mapSearch: async () => ({ places: list(), nextPageToken: null }),
    details: async (id) => list().find((p) => p.id === id),
    photoUri: async () => 'https://images.example.test/photo',
  };
  const db = openDatabase(':memory:');
  const server = createApp(db, { places, curation, google: {} }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const get = async (p, headers) => (await fetch(base + p, { headers })).json();
  try {
    assert.deepEqual((await get('/places/nearby?lat=12&lon=-1')).map((p) => p.id), [ID], 'hôtel et fiche douteuse masqués');
    assert.equal((await fetch(`${base}/places/${HOTEL}`)).status, 404);

    assert.equal((await fetch(`${base}/admin/restaurants?name=Zogona`)).status, 401);
    const bad = await fetch(`${base}/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'non' }) });
    assert.equal(bad.status, 401);
    const { access_token: token } = await (await fetch(`${base}/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'admin-test' }) })).json();
    const auth = { Authorization: `Bearer ${token}` };
    const put = (id, body) => fetch(`${base}/admin/restaurants/${id}`, { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

    const admin = await get('/admin/restaurants?name=Zogona', auth);
    assert.deepEqual(admin.places.map((p) => [p.id, p.visible, p.quality.status]), [[ID, true, 'ok'], [HOTEL, false, 'reject'], [DOUBT, false, 'review']]);
    assert.equal(admin.places[0].raw.name, 'GRILL DU COIN', 'l’admin voit le nom d’origine');

    assert.equal((await put(DOUBT, { status: 'verified', quartier: 'Dapoya', category: 'maquis' })).status, 200);
    assert.equal((await put(ID, { photos_hidden: true, category: 'grillades' })).status, 200);
    const nearby = await get('/places/nearby?lat=12&lon=-1');
    assert.deepEqual(nearby.map((p) => p.id), [DOUBT, ID], 'fiche validée affichée en premier');
    assert.equal(nearby[0].verified, true);
    assert.equal(nearby[0].category, 'maquis');
    assert.equal(nearby[0].address, 'Dapoya');
    assert.equal(nearby[1].photo, null);
    assert.equal(nearby[1].category_label, 'Grillades');
    assert.equal(nearby[0].quality, undefined);
    assert.deepEqual((await get(`/places/${ID}`)).photos, []);
    assert.equal((await fetch(`${base}/places/photo?name=${encodeURIComponent(PHOTO)}`, { redirect: 'manual' })).status, 404);

    assert.equal((await put(ID, { status: 'hidden' })).status, 200);
    assert.deepEqual((await get('/places/map?lat=12&lon=-1')).places.map((p) => p.id), [DOUBT]);
    assert.deepEqual((await get('/places/neighborhood?name=Zogona')).places.map((p) => p.id), [DOUBT]);
    assert.equal((await fetch(`${base}/places/${ID}`)).status, 404);

    const decisions = await get('/admin/decisions', auth);
    assert.deepEqual(decisions.rows.map((r) => r.place_id).sort(), [DOUBT, ID].sort());
    assert.deepEqual((await get('/admin/summary', auth)).decisions, { total: 2, verified: 1, hidden: 1 });
    assert.equal((await put(ID, { status: 'invalide' })).status, 400);
  } finally { server.close(); db.close(); }
});
