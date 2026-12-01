'use strict';

// Chantier C : inscriptions depuis l'application (restaurants et livreurs), validation par
// l'administrateur, code remis une seule fois au téléphone du candidat, badges Vérifié + abonnement.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openDatabase } = require('../server/db');
const { seedDemoData, seedDemoCouriers } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');

let server;
let base;
let db;
let admin;
let demo;

async function call(method, url, body, headers = {}) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json(), cache: res.headers.get('cache-control') };
}
const bearer = (code) => ({ Authorization: `Bearer ${code}` });

const COURIER = { kind: 'COURIER', name: 'Moussa Kaboré', phone: '70 44 55 66', city: 'ouaga', vehicle: 'MOTO', quartier: 'Gounghin', plan: 'PRO', documents: true, consent: true };
const RESTAURANT = {
  kind: 'RESTAURANT', name: 'Maquis Wend Kuni', contact_name: 'Awa Sawadogo', phone: '76 12 34 56', city: 'ouaga', category: 'Maquis',
  quartier: 'Dassasgho', address_hint: 'Face à la pharmacie, portail bleu', plan: 'ESSENTIEL', consent: true,
};

before(async () => {
  db = openDatabase(':memory:');
  [demo] = seedDemoData(db);
  seedDemoCouriers(db);
  server = createApp(db, { curation: createCuration({ file: null, adminPassword: 'admin' }), places: { enabled: false } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = bearer((await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token);
});
after(() => { server.close(); db.close(); });

test('candidature : champs contrôlés, un seul dossier en cours par numéro', async () => {
  assert.equal((await call('POST', '/api/applications', { ...COURIER, phone: '123' })).status, 400);
  assert.equal((await call('POST', '/api/applications', { ...COURIER, consent: false })).status, 400);
  assert.equal((await call('POST', '/api/applications', { ...COURIER, documents: false })).status, 400);
  assert.equal((await call('POST', '/api/applications', { ...COURIER, vehicle: 'VELO' })).status, 400);
  assert.equal((await call('POST', '/api/applications', { ...COURIER, plan: 'PREMIUM' })).status, 400, 'Premium : abonnement restaurant');
  assert.equal((await call('POST', '/api/applications', { ...COURIER, name: 'Faux (démo)' })).status, 400);
  assert.equal((await call('POST', '/api/applications', { ...RESTAURANT, category: 'Garage' })).status, 400);
  assert.equal((await call('POST', '/api/applications', { ...RESTAURANT, latitude: 48.85, longitude: 2.35 })).status, 400, 'position hors du Burkina');

  const sent = await call('POST', '/api/applications', { ...COURIER, phone: '+226 70 99 88 77' });
  assert.equal(sent.status, 201);
  assert.equal(sent.cache, 'no-store');
  assert.match(sent.data.token, /^[A-Za-z0-9_-]{32}$/);
  assert.equal((await call('POST', '/api/applications', { ...COURIER, phone: '70998877' })).status, 409);

  const seen = await call('POST', '/api/applications/status', { token: sent.data.token });
  assert.equal(seen.status, 200);
  assert.equal(seen.data.status, 'PENDING');
  assert.equal(seen.data.phone, '+22670998877');
  assert.equal(seen.data.code, null);
  assert.equal((await call('POST', '/api/applications/status', { token: 'x'.repeat(32) })).status, 404);
  assert.equal((await call('POST', '/api/applications/status', {})).status, 404);

  // Retrait par le candidat : le numéro peut ensuite renvoyer une candidature.
  assert.equal((await call('POST', '/api/applications/withdraw', { token: sent.data.token })).status, 200);
  assert.equal((await call('POST', '/api/applications/status', { token: sent.data.token })).status, 404);
  assert.equal((await call('POST', '/api/applications', { ...COURIER, phone: '70998877' })).status, 201);
});

test('livreur accepté : compte créé avec ses badges, code remis une seule fois au candidat', async () => {
  const sent = (await call('POST', '/api/applications', COURIER)).data;
  assert.equal((await call('GET', '/api/admin/applications')).status, 401);
  const list = (await call('GET', '/api/admin/applications?status=PENDING', undefined, admin)).data;
  const mine = list.applications.find((a) => a.id === sent.id);
  assert.equal(mine.name, 'Moussa Kaboré');
  assert.equal(mine.token_hash, undefined, 'le jeton reste secret, même pour l’admin');
  assert.ok(list.counts.PENDING >= 1);
  assert.deepEqual(list.plans.COURIER, ['STANDARD', 'PRO']);

  const ok = await call('POST', `/api/admin/applications/${sent.id}/approve`, { verified: true }, admin);
  assert.equal(ok.status, 200);
  assert.equal((await call('POST', `/api/admin/applications/${sent.id}/approve`, {}, admin)).status, 409, 'déjà traitée');
  const courier = (await call('GET', '/api/admin/couriers', undefined, admin)).data.couriers.find((c) => c.id === ok.data.account_id);
  assert.deepEqual(courier.badges, { verified: true, plan: 'PRO' });
  assert.equal(courier.phone, '+22670445566');
  assert.equal(courier.signup, 'waiting');

  const first = (await call('POST', '/api/applications/status', { token: sent.token })).data;
  assert.equal(first.status, 'APPROVED');
  assert.match(first.code, /^[0-9A-F]{8}$/);
  const login = await call('POST', '/api/courier/login', { code: first.code });
  assert.equal(login.status, 200);
  assert.equal(login.data.name, 'Moussa Kaboré');
  const me = (await call('GET', '/api/courier/me', undefined, bearer(first.code))).data;
  assert.deepEqual(me.badges, { verified: true, plan: 'PRO' });

  const again = (await call('POST', '/api/applications/status', { token: sent.token })).data;
  assert.equal(again.code, null, 'le code n’est remis qu’une fois');
  assert.equal(again.code_given, true);
  assert.equal((await call('POST', '/api/courier/login', { code: first.code })).status, 200, 'le code remis reste valable');
  assert.equal((await call('GET', '/api/admin/couriers', undefined, admin)).data.couriers.find((c) => c.id === ok.data.account_id).signup, 'given');
});

test('restaurant accepté : position exigée, compte fermé au départ, badges sur la fiche client', async () => {
  const sent = (await call('POST', '/api/applications', RESTAURANT)).data;
  const missing = await call('POST', `/api/admin/applications/${sent.id}/approve`, {}, admin);
  assert.equal(missing.status, 400, 'sans position, le restaurant ne peut pas être créé');
  assert.equal((await call('POST', '/api/applications/status', { token: sent.token })).data.status, 'PENDING', 'rien n’a été créé');

  const ok = await call('POST', `/api/admin/applications/${sent.id}/approve`, { latitude: 12.3712, longitude: -1.4987, verified: true, plan: 'PRO' }, admin);
  assert.equal(ok.status, 200);
  const view = (await call('POST', '/api/applications/status', { token: sent.token })).data;
  assert.match(view.code, /^[0-9A-F]{8}$/);
  const login = await call('POST', '/api/partner/login', { code: view.code });
  assert.equal(login.data.name, 'Maquis Wend Kuni');
  const menu = (await call('GET', `/api/restaurants/${ok.data.account_id}`)).data;
  assert.deepEqual(menu.badges, { verified: true, plan: 'PRO' }, 'l’abonnement choisi par l’admin remplace celui demandé');
  assert.equal(menu.is_open, false, 'le restaurant ouvre lui-même quand il est prêt');
  const listed = (await call('GET', '/api/restaurants')).data.find((r) => r.id === ok.data.account_id);
  assert.deepEqual(listed.badges, { verified: true, plan: 'PRO' });
});

test('candidature refusée : motif montré au candidat', async () => {
  const sent = (await call('POST', '/api/applications', { ...COURIER, phone: '75 00 11 22' })).data;
  assert.equal((await call('POST', `/api/admin/applications/${sent.id}/reject`, { reason: 'Permis expiré' }, admin)).status, 200);
  const view = (await call('POST', '/api/applications/status', { token: sent.token })).data;
  assert.equal(view.status, 'REJECTED');
  assert.equal(view.reason, 'Permis expiré');
  assert.equal(view.code, null);
  assert.equal((await call('POST', '/api/applications/withdraw', { token: sent.token })).status, 409);
});

test('« Nouveau code » de l’admin : le téléphone du candidat ne reçoit plus de code', async () => {
  const sent = (await call('POST', '/api/applications', { ...COURIER, phone: '78 12 12 12' })).data;
  const ok = (await call('POST', `/api/admin/applications/${sent.id}/approve`, {}, admin)).data;
  const given = (await call('POST', `/api/admin/couriers/${ok.account_id}/code`, undefined, admin)).data.courier_code;
  const view = (await call('POST', '/api/applications/status', { token: sent.token })).data;
  assert.equal(view.code, null);
  assert.equal(view.code_given, true);
  assert.equal((await call('POST', '/api/courier/login', { code: given })).status, 200, 'le code donné par l’admin reste valable');
});

test('badges : attribués par l’admin, visibles des clients et sur la carte du livreur', async () => {
  const demoBadges = (await call('GET', `/api/restaurants/${demo.id}`)).data.badges;
  assert.deepEqual(demoBadges, { verified: true, plan: 'PREMIUM' }, 'compte de démonstration');
  assert.equal((await call('PATCH', `/api/admin/partners/${demo.id}/badges`, { plan: 'PRO' })).status, 401);
  assert.equal((await call('PATCH', `/api/admin/partners/${demo.id}/badges`, { plan: 'STANDARD' }, admin)).status, 400);
  assert.equal((await call('PATCH', `/api/admin/partners/${demo.id}/badges`, { verified: 'oui' }, admin)).status, 400);
  assert.equal((await call('PATCH', '/api/admin/partners/9999/badges', { plan: null }, admin)).status, 404);
  const changed = await call('PATCH', `/api/admin/partners/${demo.id}/badges`, { verified: false, plan: null }, admin);
  assert.deepEqual(changed.data.badges, { verified: false, plan: null });
  assert.deepEqual((await call('GET', `/api/restaurants/${demo.id}`)).data.badges, { verified: false, plan: null });
  const partner = (await call('GET', '/api/admin/partners', undefined, admin)).data.partners.find((p) => p.id === demo.id);
  assert.deepEqual(partner.badges, { verified: false, plan: null });

  const issa = (await call('GET', '/api/admin/couriers', undefined, admin)).data.couriers.find((c) => c.name === 'Issa (démo)');
  assert.deepEqual(issa.badges, { verified: true, plan: 'PRO' });
  const set = await call('PATCH', `/api/admin/couriers/${issa.id}/badges`, { plan: 'STANDARD' }, admin);
  assert.deepEqual(set.data.badges, { verified: true, plan: 'STANDARD' }, 'champ absent : inchangé');

  // Carte du livreur vue par le client pendant la livraison.
  db.prepare("UPDATE restaurants SET last_seen_at = datetime('now')").run();
  const menu = (await call('GET', `/api/restaurants/${demo.id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  const order = (await call('POST', '/api/orders', {
    customer_name: 'Mariam', customer_phone: '76 55 44 33', repere: 'Portail jaune', latitude: 12.3655, longitude: -1.5095,
    restaurant_id: demo.id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  })).data;
  db.prepare("UPDATE orders SET status = 'ACCEPTED', courier_id = ?, courier_assigned_at = datetime('now') WHERE id = ?").run(issa.id, order.id);
  const seen = (await call('GET', `/api/orders/${order.id}?phone=76554433`)).data;
  assert.deepEqual(seen.courier.badges, { verified: true, plan: 'STANDARD' });
});

test('mise à niveau : une base sans badges reçoit les colonnes, sans perdre ses données', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'we-badges-')), 'old.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE restaurants (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL, quartier TEXT NOT NULL,
    address_hint TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, opening_hours TEXT, prep_minutes INTEGER NOT NULL DEFAULT 20,
    commission_rate REAL NOT NULL DEFAULT 0.15, is_open INTEGER NOT NULL DEFAULT 1, partner_code_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE couriers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL, vehicle TEXT NOT NULL,
    code_hash TEXT NOT NULL UNIQUE, is_online INTEGER NOT NULL DEFAULT 0, latitude REAL, longitude REAL, heading REAL, position_at TEXT,
    last_seen_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO restaurants (name, category, quartier, address_hint, latitude, longitude, partner_code_hash) VALUES ('Ancien', 'Maquis', 'Zogona', 'Repère', 12.37, -1.52, 'h');
    INSERT INTO couriers (name, phone, vehicle, code_hash) VALUES ('Ali', '+22670000000', 'MOTO', 'c');`);
  old.close();
  const upgraded = openDatabase(file);
  try {
    assert.deepEqual({ ...upgraded.prepare('SELECT name, verified, plan FROM restaurants').get() }, { name: 'Ancien', verified: 0, plan: null });
    assert.deepEqual({ ...upgraded.prepare('SELECT name, verified, plan FROM couriers').get() }, { name: 'Ali', verified: 0, plan: null });
    assert.equal(upgraded.prepare('SELECT COUNT(*) AS n FROM applications').get().n, 0);
  } finally { upgraded.close(); }
});
