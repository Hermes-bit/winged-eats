'use strict';

// Suivi : itinéraire par les rues (service OSRM simulé), heure d'arrivée, repère facultatif.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');
const { createRouting } = require('../server/services/routing');
const { tracking, HANDOFF_S, DOORSTEP_S, SEARCH_S } = require('../server/services/tracking');
const { createCuration } = require('../server/services/curation');
const config = require('../server/config');

const HOME = { latitude: 12.3600, longitude: -1.5050 };

// Faux serveur OSRM : un trajet en « L » (par les rues), 600 s, et la trace des demandes reçues.
function fakeOsrm({ fail = false } = {}) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (fail) throw new Error('réseau');
    const [a, b] = url.split('/driving/')[1].split('?')[0].split(';').map((p) => p.split(',').map(Number));
    return { ok: true, json: async () => ({ code: 'Ok', routes: [{ distance: 2694, duration: 600, geometry: { coordinates: [a, [a[0], b[1]], b] } }] }) };
  };
  return { calls, fetchImpl };
}

let server; let base; let db; let rose; let admin;
async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const bearer = (c) => ({ Authorization: `Bearer ${c}` });

before(async () => {
  db = openDatabase(':memory:');
  [rose] = seedDemoData(db);
  let clock = 0;
  // Horloge du service avancée de 2 s à chaque lecture : le délai minimal entre deux demandes est respecté.
  const routing = createRouting({ url: 'https://osrm.test/routed-car/', fetchImpl: fakeOsrm().fetchImpl, now: () => (clock += 2000) });
  server = createApp(db, { routing, curation: createCuration({ file: null, adminPassword: 'admin' }), places: { enabled: false } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = bearer((await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token);
});
after(() => { server.close(); db.close(); });

test('tests : aucun appel au vrai service d’itinéraires', () => {
  assert.equal(config.ROUTING.url, null);
  assert.equal(config.ROUTING.fallbackUrl, null);
});

test('service d’itinéraires : trajet par les rues, livreur suivi sur son tracé, file d’attente, panne', async () => {
  const fake = fakeOsrm();
  const waits = [];
  let t = 5000;
  const r = createRouting({ url: 'https://osrm.test', fetchImpl: fake.fetchImpl, now: () => t, sleep: async (ms) => { waits.push(ms); } });
  const a = { latitude: 12.36521, longitude: -1.51003 };
  const b = { latitude: 12.358, longitude: -1.504 };
  const first = await r.route(a, b);
  assert.equal(first.duration_s, 600);
  assert.equal(first.coordinates.length, 3, 'le trajet suit les rues (plusieurs points)');
  assert.match(fake.calls[0], /\/route\/v1\/driving\/-1\.51003,12\.36521;-1\.504,12\.358\?overview=full&geometries=geojson/, 'départ exact (à ~1 m)');

  // Le livreur avance sur son itinéraire : le reste repart du point de la rue où il se trouve,
  // durée au prorata, aucune demande.
  const onRoute = await r.route({ latitude: 12.3615, longitude: -1.51005 }, b);
  assert.equal(fake.calls.length, 1);
  assert.deepEqual(onRoute.coordinates[0], [-1.51003, 12.3615], 'projeté sur la rue');
  assert.deepEqual(onRoute.coordinates[1], [-1.51003, 12.358], 'puis le virage, sans le couper');
  assert.deepEqual(onRoute.coordinates.at(-1), [-1.504, 12.358]);
  assert.ok(onRoute.duration_s > 0 && onRoute.duration_s < 600);

  // Il quitte l'itinéraire : nouvelle demande, qui attend son tour (une par seconde au plus).
  t = 5500;
  assert.ok(await r.route({ latitude: 12.37, longitude: -1.52 }, b));
  assert.equal(fake.calls.length, 2);
  assert.deepEqual(waits, [0, 600]);
  // File trop longue (plus de 2,5 s d'attente) et pas de service de secours : pas de demande, mais le
  // dernier itinéraire par les rues vers cette destination, repris du point le plus proche (pas de ligne droite).
  assert.ok(await r.route({ latitude: 12.38, longitude: -1.53 }, b));
  const stale = await r.route({ latitude: 12.39, longitude: -1.54 }, b);
  assert.equal(fake.calls.length, 3);
  assert.equal(stale.stale, true);
  assert.ok(stale.coordinates.length >= 2, 'tracé par les rues');
  assert.deepEqual(stale.coordinates.at(-1), [-1.504, 12.358]);

  assert.equal(await createRouting({ url: null }).route(a, b), null, 'désactivé');
  assert.equal(await createRouting({ url: 'https://osrm.test', fetchImpl: fakeOsrm({ fail: true }).fetchImpl }).route(a, b), null, 'panne, rien de connu : pas d’erreur, pas de tracé');
});

test('service d’itinéraires : panne du service principal → service de secours ; tous en panne → dernier trajet connu', async () => {
  const calls = [];
  let primaryDown = false;
  let allDown = false;
  const fetchImpl = async (url) => {
    calls.push(url.split('/route/')[0]);
    if (allDown || (primaryDown && url.startsWith('https://principal.test'))) throw new Error('panne');
    const [a, b] = url.split('/driving/')[1].split('?')[0].split(';').map((p) => p.split(',').map(Number));
    return { ok: true, json: async () => ({ code: 'Ok', routes: [{ distance: 1500, duration: 300, geometry: { coordinates: [a, [a[0], b[1]], b] } }] }) };
  };
  let t = 0;
  const r = createRouting({ url: 'https://principal.test/routed-car', fallbackUrl: 'https://secours.test', fetchImpl, now: () => (t += 2000), sleep: async () => {} });
  const b = { latitude: 12.358, longitude: -1.504 };
  assert.ok(await r.route({ latitude: 12.3652, longitude: -1.5100 }, b));
  assert.deepEqual(calls, ['https://principal.test/routed-car']);
  primaryDown = true;
  const viaBackup = await r.route({ latitude: 12.3700, longitude: -1.5300 }, b);
  assert.deepEqual(calls.slice(1), ['https://principal.test/routed-car', 'https://secours.test']);
  assert.equal(viaBackup.coordinates.length, 3, 'tracé par les rues du service de secours');
  allDown = true;
  const known = await r.route({ latitude: 12.3800, longitude: -1.5400 }, b);
  assert.equal(known.stale, true, 'dernier trajet connu vers cette destination');
  assert.deepEqual(known.coordinates.at(-1), [-1.504, 12.358]);
});

test('heure d’arrivée : à chaque étape, et estimation sans itinéraire', async () => {
  const now = Date.parse('2026-12-01T12:00:00Z');
  const order = {
    status: 'PREPARING', fulfillment: 'DELIVERY', accepted_at: '2026-12-01 11:55:00', updated_at: '2026-12-01 11:55:00',
    latitude: HOME.latitude, longitude: HOME.longitude, restaurant: { latitude: 12.365, longitude: -1.51, prep_minutes: 20 }, courier: null,
  };
  const fixed = { route: async (a, b) => ({ coordinates: [[a.longitude, a.latitude], [b.longitude, b.latitude]], distance_m: 1000, duration_s: 300 }) };

  // Pas encore de livreur : préparation restante (15 min) + remise + trajet + arrivée.
  let t = await tracking(fixed, order, now);
  assert.equal(t.eta.seconds, 15 * 60 + HANDOFF_S + 300 + DOORSTEP_S);
  assert.equal(t.next_route.leg, 'TO_CUSTOMER');
  assert.equal(t.route, null);

  // Livreur en route vers le restaurant : il arrive avant la fin de la préparation.
  t = await tracking(fixed, { ...order, courier: { position: { latitude: 12.37, longitude: -1.52 } } }, now);
  assert.equal(t.route.leg, 'TO_RESTAURANT');
  assert.equal(t.route.source, 'streets');
  assert.equal(t.eta.seconds, 15 * 60 + HANDOFF_S + 300 + DOORSTEP_S);

  // Commande prête, livreur loin : c'est son trajet qui compte.
  const slow = { route: async () => ({ coordinates: [[0, 0], [1, 1]], distance_m: 9000, duration_s: 1200 }) };
  t = await tracking(slow, { ...order, status: 'READY', courier: { position: { latitude: 12.37, longitude: -1.52 } } }, now);
  assert.equal(t.eta.seconds, 1200 + HANDOFF_S + 1200 + DOORSTEP_S);

  // Commande récupérée : trajet jusqu'au client.
  t = await tracking(fixed, { ...order, status: 'IN_DELIVERY', courier: { position: { latitude: 12.362, longitude: -1.507 } } }, now);
  assert.equal(t.route.leg, 'TO_CUSTOMER');
  assert.equal(t.eta.seconds, 300 + DOORSTEP_S);
  assert.equal(t.eta.at, new Date(now + (300 + DOORSTEP_S) * 1000).toISOString());

  // Recherche d'un livreur plus longue que la préparation restante.
  t = await tracking(fixed, { ...order, accepted_at: '2026-12-01 11:30:00' }, now);
  assert.equal(t.eta.seconds, SEARCH_S + HANDOFF_S + 300 + DOORSTEP_S);

  // Aucun itinéraire connu : durée estimée (pour l'heure d'arrivée), mais aucun tracé : jamais de ligne droite.
  t = await tracking(null, { ...order, status: 'IN_DELIVERY', courier: { position: { latitude: 12.365, longitude: -1.51 } } }, now);
  assert.equal(t.route.source, 'estimate');
  assert.deepEqual(t.route.coordinates, []);
  assert.ok(t.eta.seconds > DOORSTEP_S);

  // À emporter : heure à laquelle ce sera prêt ; en attente ou terminée : rien.
  assert.equal((await tracking(fixed, { ...order, fulfillment: 'PICKUP' }, now)).eta.kind, 'READY');
  assert.deepEqual(await tracking(fixed, { ...order, status: 'PENDING' }, now), { route: null, next_route: null, eta: null });
  assert.equal((await tracking(fixed, { ...order, status: 'DELIVERED' }, now)).eta, null);
});

test('commande sans repère, puis suivi client et livreur avec trajet et heure d’arrivée', async () => {
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  const created = await call('POST', '/api/orders', {
    customer_name: 'Awa', customer_phone: '70 00 00 09', ...HOME, restaurant_id: rose.id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  });
  assert.equal(created.status, 201, 'le repère n’est plus obligatoire');
  const id = created.data.id;
  const follow = async () => (await call('GET', `/api/orders/${id}?phone=70000009`)).data;

  assert.equal((await follow()).eta, null, 'en attente du restaurant : pas encore d’heure');
  await call('POST', `/api/partner/orders/${id}/status`, { status: 'ACCEPTED' }, bearer(rose.partner_code));
  let o = await follow();
  assert.ok(o.accepted_at, 'heure d’acceptation enregistrée');
  assert.equal(o.eta.kind, 'ARRIVAL');
  assert.ok(o.eta.seconds >= SEARCH_S);
  assert.equal(o.next_route.coordinates.length, 3, 'trajet restaurant → client par les rues');

  const created2 = await call('POST', '/api/admin/couriers', { name: 'Ibrahim', phone: '70 22 33 44', vehicle: 'MOTO' }, admin);
  const auth = bearer(created2.data.courier_code);
  await call('PATCH', '/api/courier/me', { is_online: true }, auth);
  await call('POST', '/api/courier/position', { latitude: 12.3700, longitude: -1.5200 }, auth);
  assert.equal((await call('POST', `/api/courier/deliveries/${id}/accept`, undefined, auth)).status, 200);

  o = await follow();
  assert.equal(o.route.leg, 'TO_RESTAURANT');
  assert.deepEqual(o.route.coordinates[0], [-1.52, 12.37]);
  const me = (await call('GET', '/api/courier/me', undefined, auth)).data;
  assert.equal(me.delivery.route.leg, 'TO_RESTAURANT');
  assert.equal(me.delivery.next_route.leg, 'TO_CUSTOMER');
  assert.equal(me.delivery.eta.kind, 'ARRIVAL');
});
