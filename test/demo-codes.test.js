'use strict';

// Comptes de test (démo) : avec DEMO_CODE_SECRET, leurs codes sont identiques à chaque démarrage,
// même si la base repart de zéro (serveur gratuit), et l'admin les affiche.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData, seedDemoCouriers, demoCode } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');
const { createNotifier } = require('../server/services/notify');

const SECRET = 'secret-de-test';

async function start(codeSecret) {
  const db = openDatabase(':memory:');
  const restaurants = seedDemoData(db, { codeSecret });
  const couriers = seedDemoCouriers(db, { codeSecret });
  const server = createApp(db, {
    demoCodeSecret: codeSecret,
    notifier: createNotifier({}),
    curation: createCuration({ file: null, adminPassword: 'admin' }),
    places: { enabled: false },
  }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };
  const admin = (await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token;
  return { db, server, call, admin, restaurants, couriers, stop: () => { server.close(); db.close(); } };
}

test('code fixe : même secret et même nom donnent le même code, au format habituel', () => {
  const a = demoCode(SECRET, 'restaurant', 'Chez Maman Rose (démo)');
  assert.match(a, /^[0-9A-F]{8}$/);
  assert.equal(demoCode(SECRET, 'restaurant', 'Chez Maman Rose (démo)'), a);
  assert.notEqual(demoCode(SECRET, 'restaurant', 'Le Baobab (démo)'), a);
  assert.notEqual(demoCode('autre-secret', 'restaurant', 'Chez Maman Rose (démo)'), a);
  assert.notEqual(demoCode(null, 'restaurant', 'Chez Maman Rose (démo)'), demoCode(null, 'restaurant', 'Chez Maman Rose (démo)'), 'sans secret : au hasard');
});

test('redémarrage sur une base vide : les codes de test restent valables', async () => {
  const first = await start(SECRET);
  const codes = [...first.restaurants.map((r) => r.partner_code), ...first.couriers.map((c) => c.courier_code)];
  first.stop();

  const again = await start(SECRET);
  try {
    assert.deepEqual([...again.restaurants.map((r) => r.partner_code), ...again.couriers.map((c) => c.courier_code)], codes);
    assert.equal((await again.call('POST', '/api/partner/login', { code: again.restaurants[0].partner_code })).status, 200);
    assert.equal((await again.call('POST', '/api/courier/login', { code: again.couriers[1].courier_code })).status, 200);
  } finally { again.stop(); }
});

test('admin : le code de test est affiché, sauf après « Nouveau code » et pour les vrais comptes', async () => {
  const app = await start(SECRET);
  try {
    const partners = (await app.call('GET', '/api/admin/partners', undefined, app.admin)).data.partners;
    assert.equal(partners.find((p) => p.id === app.restaurants[0].id).test_code, app.restaurants[0].partner_code);
    assert.ok(partners.every((p) => !('partner_code_hash' in p)), 'l’empreinte du code n’est jamais envoyée');

    await app.call('POST', `/api/admin/partners/${app.restaurants[0].id}/code`, undefined, app.admin);
    const after = (await app.call('GET', '/api/admin/partners', undefined, app.admin)).data.partners;
    assert.equal(after.find((p) => p.id === app.restaurants[0].id).test_code, null, 'l’ancien code ne marche plus : il n’est plus montré');

    await app.call('POST', '/api/admin/couriers', { name: 'Moussa', phone: '70 11 22 33', vehicle: 'MOTO' }, app.admin);
    const riders = (await app.call('GET', '/api/admin/couriers', undefined, app.admin)).data.couriers;
    assert.equal(riders.find((c) => c.name === 'Issa (démo)').test_code, app.couriers[0].courier_code);
    assert.equal(riders.find((c) => c.name === 'Moussa').test_code, null, 'un vrai livreur n’a pas de code de test');
    assert.ok(riders.every((c) => !('code_hash' in c)));
  } finally { app.stop(); }

  const random = await start(null);
  try {
    const partners = (await random.call('GET', '/api/admin/partners', undefined, random.admin)).data.partners;
    assert.ok(partners.every((p) => p.test_code === null), 'sans secret : rien à afficher');
  } finally { random.stop(); }
});

test('base créée avant les codes fixes : au démarrage, les comptes de test retrouvent leur code fixe', () => {
  const db = openDatabase(':memory:');
  const [rose] = seedDemoData(db);
  const [issa] = seedDemoCouriers(db);
  const { applyDemoSettings, hashCode } = require('../server/seed');
  applyDemoSettings(db, { codeSecret: SECRET });
  const fixedRose = demoCode(SECRET, 'restaurant', 'Chez Maman Rose (démo)');
  const fixedIssa = demoCode(SECRET, 'courier', 'Issa (démo)');
  assert.equal(db.prepare('SELECT partner_code_hash AS h FROM restaurants WHERE id = ?').get(rose.id).h, hashCode(fixedRose));
  assert.equal(db.prepare('SELECT code_hash AS h FROM couriers WHERE id = ?').get(issa.id).h, hashCode(fixedIssa));
  assert.notEqual(hashCode(rose.partner_code), hashCode(fixedRose), 'l’ancien code tiré au hasard ne marche plus');
  db.close();
});
