'use strict';

// Menu saisi par le restaurateur, indicateur Ouvert/Fermé fondé sur sa présence, comptes créés par l'admin.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData, applyDemoSettings } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');
const { partnerPresent } = require('../server/services/catalog');

const HERE = { latitude: 12.3655, longitude: -1.5095 };
let server;
let base;
let db;
let demo;

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const bearer = (code) => ({ Authorization: `Bearer ${code}` });
const restaurantsHere = async () => (await call('GET', `/api/restaurants?lat=${HERE.latitude}&lon=${HERE.longitude}`)).data;

before(async () => {
  db = openDatabase(':memory:');
  demo = seedDemoData(db);
  const curation = createCuration({ file: null, adminPassword: 'mot-de-passe-test' });
  server = createApp(db, { curation, places: { enabled: false } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); db.close(); });

test('présence : calcul du délai', () => {
  const now = Date.parse('2026-12-01T12:00:00Z');
  assert.equal(partnerPresent('2026-12-01 11:50:00', 15, now), true);
  assert.equal(partnerPresent('2026-12-01 11:40:00', 15, now), false);
  assert.equal(partnerPresent(null, 15, now), false);
  assert.equal(partnerPresent(null, 0, now), true, '0 désactive la vérification');
});

test('ouvert = interrupteur sur Ouvert ET restaurateur connecté récemment', async () => {
  const manguier = demo.find((r) => r.name.startsWith('Maquis Le Manguier'));
  const id = manguier.id;
  const isOpen = async () => (await restaurantsHere()).find((r) => r.id === id).is_open;
  const menu = (await call('GET', `/api/restaurants/${id}`)).data;
  const plat = menu.categories.flatMap((c) => c.items).find((i) => i.name === 'Alloco-poulet');
  const order = () => call('POST', '/api/orders', {
    customer_name: 'Awa', customer_phone: '70000002', repere: 'Portail', ...HERE, restaurant_id: id, items: [{ item_id: plat.id, quantity: 1, option_ids: [] }],
  });

  assert.equal(await isOpen(), false, 'personne ne s’est encore connecté');
  assert.equal((await order()).status, 409);

  // Le restaurateur ouvre son espace : son restaurant devient ouvert.
  assert.equal((await call('GET', '/api/partner/orders', undefined, bearer(manguier.partner_code))).status, 200);
  assert.equal(await isOpen(), true);
  assert.equal((await order()).status, 201);

  // Espace fermé depuis 20 minutes : le restaurant repasse fermé, même interrupteur sur « Ouvert ».
  db.prepare("UPDATE restaurants SET last_seen_at = datetime('now', '-20 minutes') WHERE id = ?").run(id);
  assert.equal(await isOpen(), false);
  assert.equal((await call('GET', `/api/restaurants/${id}`)).data.is_open, false);
  assert.equal((await order()).status, 409);
  // Côté restaurateur, l'interrupteur reste visible tel qu'il l'a laissé.
  const own = await call('GET', '/api/partner/menu', undefined, bearer(manguier.partner_code));
  assert.equal(own.data.is_open, true);
  assert.equal(own.data.always_open, false);
  assert.equal(own.data.presence_minutes, 15);
  assert.equal(await isOpen(), true, 'sa nouvelle visite le rend de nouveau ouvert');
});

test('Chez Maman Rose (démo) : ouvert 24h/24 pour les tests, sans restaurateur connecté', async () => {
  const rose = demo.find((r) => r.name.startsWith('Chez Maman Rose'));
  const id = rose.id;
  const auth = bearer(rose.partner_code);
  const isOpen = async () => (await restaurantsHere()).find((r) => r.id === id).is_open;
  const menu = (await call('GET', `/api/restaurants/${id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  const order = () => call('POST', '/api/orders', {
    customer_name: 'Awa', customer_phone: '70000003', repere: 'Portail', ...HERE, restaurant_id: id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  });

  // Personne ne s'est connecté (ou plus depuis longtemps) : il reste ouvert et commandable.
  db.prepare('UPDATE restaurants SET last_seen_at = NULL WHERE id = ?').run(id);
  assert.equal(menu.opening_hours, '24h/24');
  assert.equal(menu.is_open, true);
  assert.equal(await isOpen(), true);
  assert.equal((await order()).status, 201);
  db.prepare("UPDATE restaurants SET last_seen_at = datetime('now', '-3 days') WHERE id = ?").run(id);
  assert.equal(await isOpen(), true);

  // Son interrupteur reste respecté : on peut aussi tester « Fermé ».
  assert.equal((await call('PATCH', '/api/partner/restaurant', { is_open: false }, auth)).status, 200);
  assert.equal(await isOpen(), false);
  assert.equal((await order()).status, 409);
  assert.equal((await call('PATCH', '/api/partner/restaurant', { is_open: true }, auth)).status, 200);
  assert.equal(await isOpen(), true);

  // L'espace restaurateur et l'admin le signalent ; les autres restaurants gardent la règle normale.
  assert.equal((await call('GET', '/api/partner/menu', undefined, auth)).data.always_open, true);
  const token = (await call('POST', '/api/admin/login', { password: 'mot-de-passe-test' })).data.access_token;
  const partners = (await call('GET', '/api/admin/partners', undefined, bearer(token))).data.partners;
  assert.deepEqual(partners.filter((p) => p.always_open).map((p) => p.name), ['Chez Maman Rose (démo)']);
});

test('réglages démo appliqués à une base créée avant le 24h/24', () => {
  const old = openDatabase(':memory:');
  seedDemoData(old);
  old.exec("UPDATE restaurants SET always_open = 0, opening_hours = '10h - 23h'");
  applyDemoSettings(old);
  const rows = old.prepare('SELECT name, always_open, opening_hours FROM restaurants ORDER BY name').all();
  assert.deepEqual(rows.map((r) => [r.name, r.always_open, r.opening_hours]), [
    ['Chez Maman Rose (démo)', 1, '24h/24'],
    ['Le Baobab (démo)', 0, '11h - 22h30'],
    ['Maquis Le Manguier (démo)', 0, '08h - 00h'],
  ]);
  old.close();
});

test('le restaurateur saisit son menu, avec des choix payants', async () => {
  const baobab = demo.find((r) => r.name.startsWith('Le Baobab'));
  const auth = bearer(baobab.partner_code);
  const cat = await call('POST', '/api/partner/categories', { name: '  Grillades   du soir ' }, auth);
  assert.equal(cat.status, 201);
  assert.equal(cat.data.name, 'Grillades du soir');

  const created = await call('POST', '/api/partner/items', {
    category_id: cat.data.id, name: 'Poulet bicyclette', description: 'Braisé au feu de bois', price: 4000,
    option_groups: [
      { name: 'Accompagnement', required: true, max_choices: 1, options: [{ name: 'Attiéké', price_delta: 0 }, { name: 'Alloco', price_delta: 500 }] },
      { name: 'Suppléments', required: false, max_choices: 2, options: [{ name: 'Piment', price_delta: 0 }, { name: 'Oignons', price_delta: 200 }] },
    ],
  }, auth);
  assert.equal(created.status, 201);

  // Le client voit le plat et le commande : le prix des choix est recalculé par le serveur.
  const menu = (await call('GET', `/api/restaurants/${baobab.id}`)).data;
  const poulet = menu.categories.find((c) => c.id === cat.data.id).items.find((i) => i.id === created.data.id);
  assert.equal(poulet.option_groups.length, 2);
  const alloco = poulet.option_groups[0].options.find((o) => o.name === 'Alloco');
  const oignons = poulet.option_groups[1].options.find((o) => o.name === 'Oignons');
  await call('GET', '/api/partner/orders', undefined, auth); // restaurateur connecté
  const order = await call('POST', '/api/orders', {
    customer_name: 'Issa', customer_phone: '76000001', ...HERE, fulfillment: 'PICKUP', restaurant_id: baobab.id,
    items: [{ item_id: poulet.id, quantity: 2, option_ids: [alloco.id, oignons.id] }],
  });
  assert.equal(order.status, 201);
  assert.equal(order.data.subtotal, 2 * (4000 + 500 + 200));
  assert.equal(order.data.items[0].options_label, 'Alloco + Oignons');

  // Modification : nouveau prix, plus de suppléments. L'ancienne option n'est plus acceptée.
  const updated = await call('PUT', `/api/partner/items/${poulet.id}`, {
    category_id: cat.data.id, name: 'Poulet bicyclette entier', price: 4500,
    option_groups: [{ name: 'Accompagnement', required: true, options: [{ name: 'Attiéké' }, { name: 'Alloco', price_delta: 500 }] }],
  }, auth);
  assert.equal(updated.status, 200);
  const after = (await call('GET', `/api/restaurants/${baobab.id}`)).data.categories.find((c) => c.id === cat.data.id).items[0];
  assert.equal(after.price, 4500);
  assert.equal(after.option_groups.length, 1);
  const stale = await call('POST', '/api/orders', {
    customer_name: 'Issa', customer_phone: '76000001', ...HERE, fulfillment: 'PICKUP', restaurant_id: baobab.id,
    items: [{ item_id: poulet.id, quantity: 1, option_ids: [alloco.id] }],
  });
  assert.equal(stale.status, 400, 'l’identifiant d’option a changé : le client doit recharger le menu');

  // Retrait du plat : il disparaît du menu client, l'ancienne commande reste lisible.
  assert.equal((await call('DELETE', `/api/partner/items/${poulet.id}`, undefined, auth)).status, 200);
  const menuAfter = (await call('GET', `/api/restaurants/${baobab.id}`)).data;
  assert.ok(!menuAfter.categories.some((c) => c.id === cat.data.id), 'rubrique vide masquée au client');
  const partnerMenu = (await call('GET', '/api/partner/menu', undefined, auth)).data;
  assert.ok(partnerMenu.categories.some((c) => c.id === cat.data.id), 'le restaurateur garde sa rubrique vide');
  const old = await call('GET', `/api/orders/${order.data.id}?phone=76000001`);
  assert.equal(old.data.items[0].item_name, 'Poulet bicyclette');
  const gone = await call('POST', '/api/orders', {
    customer_name: 'Issa', customer_phone: '76000001', ...HERE, fulfillment: 'PICKUP', restaurant_id: baobab.id,
    items: [{ item_id: poulet.id, quantity: 1, option_ids: [] }],
  });
  assert.equal(gone.status, 400);

  // Renommer puis retirer la rubrique.
  assert.equal((await call('PATCH', `/api/partner/categories/${cat.data.id}`, { name: 'Le soir' }, auth)).data.name, 'Le soir');
  assert.equal((await call('DELETE', `/api/partner/categories/${cat.data.id}`, undefined, auth)).status, 200);
  assert.ok(!(await call('GET', '/api/partner/menu', undefined, auth)).data.categories.some((c) => c.id === cat.data.id));
});

test('menu : saisies invalides refusées, et chacun ne touche qu’à son menu', async () => {
  const [rose, baobab] = [demo[0], demo[1]];
  const roseMenu = (await call('GET', '/api/partner/menu', undefined, bearer(rose.partner_code))).data;
  const roseCat = roseMenu.categories[0];
  const roseItem = roseCat.items[0];
  const auth = bearer(baobab.partner_code);
  const baobabCat = (await call('GET', '/api/partner/menu', undefined, auth)).data.categories[0];

  assert.equal((await call('PUT', `/api/partner/items/${roseItem.id}`, { category_id: baobabCat.id, name: 'Piraté', price: 1 }, auth)).status, 404);
  assert.equal((await call('DELETE', `/api/partner/items/${roseItem.id}`, undefined, auth)).status, 404);
  assert.equal((await call('DELETE', `/api/partner/categories/${roseCat.id}`, undefined, auth)).status, 404);
  assert.equal((await call('POST', '/api/partner/items', { category_id: roseCat.id, name: 'Intrus', price: 100 }, auth)).status, 404);
  assert.equal((await call('POST', '/api/partner/items', { category_id: baobabCat.id, name: 'Intrus', price: 100 })).status, 401);

  const bad = (body) => call('POST', '/api/partner/items', { category_id: baobabCat.id, name: 'Plat', price: 1000, ...body }, auth);
  assert.equal((await bad({ price: -5 })).status, 400);
  assert.equal((await bad({ price: 1500.5 })).status, 400);
  assert.equal((await bad({ price: '1500' })).status, 400);
  assert.equal((await bad({ name: '   ' })).status, 400);
  assert.equal((await bad({ name: 'x'.repeat(101) })).status, 400);
  assert.equal((await bad({ option_groups: [{ name: 'Choix', max_choices: 3, options: [{ name: 'A' }] }] })).status, 400);
  assert.equal((await bad({ option_groups: [{ name: 'Choix', options: [] }] })).status, 400);
  assert.equal((await bad({ option_groups: [{ name: 'Choix', options: [{ name: 'A', price_delta: -100 }] }] })).status, 400);
  assert.equal((await call('POST', '/api/partner/categories', { name: '' }, auth)).status, 400);
});

test('admin : création d’un restaurant partenaire et de son code', async () => {
  const login = await call('POST', '/api/admin/login', { password: 'mot-de-passe-test' });
  const admin = bearer(login.data.access_token);
  const valid = {
    name: 'Maquis Wend Kuni', category: 'Maquis', quartier: 'Gounghin', address_hint: 'Face à la station, portail vert',
    latitude: 12.3601, longitude: -1.5402, opening_hours: '11h - 23h', prep_minutes: 25,
  };
  assert.equal((await call('POST', '/api/admin/partners', valid)).status, 401, 'réservé à l’administrateur');
  assert.equal((await call('POST', '/api/admin/partners', { ...valid, latitude: -1.54, longitude: 12.36 }, admin)).status, 400, 'position inversée');
  assert.equal((await call('POST', '/api/admin/partners', { ...valid, category: 'Boîte de nuit' }, admin)).status, 400);
  assert.equal((await call('POST', '/api/admin/partners', { ...valid, delivery_enabled: false, pickup_enabled: false }, admin)).status, 400);

  const created = await call('POST', '/api/admin/partners', valid, admin);
  assert.equal(created.status, 201);
  assert.match(created.data.partner_code, /^[0-9A-F]{8}$/);
  const code = created.data.partner_code;

  // Nouveau restaurant : fermé et sans menu jusqu'à ce que le restaurateur s'en occupe.
  let mine = (await restaurantsHere()).find((r) => r.id === created.data.id);
  assert.equal(mine.is_open, false);
  const auth = bearer(code);
  assert.equal((await call('POST', '/api/partner/login', { code })).status, 200);
  const cat = await call('POST', '/api/partner/categories', { name: 'Grillades' }, auth);
  await call('POST', '/api/partner/items', { category_id: cat.data.id, name: 'Brochettes de mouton', price: 1500 }, auth);
  await call('PATCH', '/api/partner/restaurant', { is_open: true }, auth);
  mine = (await restaurantsHere()).find((r) => r.id === created.data.id);
  assert.equal(mine.is_open, true);
  assert.equal(mine.category, 'Maquis');

  const list = await call('GET', '/api/admin/partners', undefined, admin);
  const row = list.data.partners.find((p) => p.id === created.data.id);
  assert.deepEqual([row.dishes, row.online, row.is_open], [1, true, true]);
  assert.ok(list.data.categories.includes('Cuisine africaine'));
  assert.equal(JSON.stringify(list.data).includes('partner_code_hash'), false);

  // Nouveau code : l'ancien ne fonctionne plus.
  const reset = await call('POST', `/api/admin/partners/${created.data.id}/code`, undefined, admin);
  assert.notEqual(reset.data.partner_code, code);
  assert.equal((await call('POST', '/api/partner/login', { code })).status, 401);
  assert.equal((await call('POST', '/api/partner/login', { code: reset.data.partner_code })).status, 200);
  assert.equal((await call('POST', '/api/admin/partners/99999/code', undefined, admin)).status, 404);
});
