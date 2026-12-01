'use strict';

// Client et livreur se joignent uniquement dans l'application : messages et appels (mise en relation
// WebRTC par le serveur), sans échanger leurs numéros. Et numéros burkinabè écrits de toutes les façons.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../server/db');
const { seedDemoData } = require('../server/seed');
const { createApp } = require('../server/app');
const { createCuration } = require('../server/services/curation');
const { createNotifier } = require('../server/services/notify');
const { createTalk, RING_MS } = require('../server/services/talk');
const { normalizePhone } = require('../server/services/orders');

const HOME = { latitude: 12.3655, longitude: -1.5095 };
const SDP = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n';
let server;
let base;
let db;
let rose;
let admin;
let clock = Date.parse('2026-12-02T10:00:00Z');
const pushed = [];

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const bearer = (code) => ({ Authorization: `Bearer ${code}` });

async function newCourier(name) {
  const created = await call('POST', '/api/admin/couriers', { name, phone: '70 11 22 33', vehicle: 'MOTO' }, admin);
  const auth = bearer(created.data.courier_code);
  await call('PATCH', '/api/courier/me', { is_online: true }, auth);
  await call('POST', '/api/courier/position', { latitude: 12.3690, longitude: -1.5150 }, auth);
  return { id: created.data.id, auth };
}

// Commande en livraison prise par un livreur : renvoie la commande (avec la clé du client) et le livreur.
async function deliveryWithCourier(phone) {
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  const order = (await call('POST', '/api/orders', {
    customer_name: 'Mariam', customer_phone: phone, ...HOME, restaurant_id: rose.id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }],
  })).data;
  await call('POST', `/api/partner/orders/${order.id}/status`, { status: 'ACCEPTED' }, bearer(rose.partner_code));
  const courier = await newCourier(`Livreur ${order.id}`);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/accept`, undefined, courier.auth)).status, 200);
  return { order, courier, customer: bearer(order.customer_key) };
}

before(async () => {
  db = openDatabase(':memory:');
  [rose] = seedDemoData(db);
  db.exec("UPDATE restaurants SET last_seen_at = datetime('now')");
  const notifier = createNotifier({ publicKey: 'cle-publique', privateKey: 'cle-privee' }, { send: async (sub, payload) => { pushed.push({ endpoint: sub.endpoint, ...JSON.parse(payload) }); } });
  server = createApp(db, {
    curation: createCuration({ file: null, adminPassword: 'admin' }), places: { enabled: false }, notifier,
    talk: createTalk({ now: () => clock }), iceServers: [{ urls: ['stun:stun.example.org:3478'] }],
  }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = bearer((await call('POST', '/api/admin/login', { password: 'admin' })).data.access_token);
});
after(() => { server.close(); db.close(); });

test('numéros burkinabè : avec ou sans +226 / 00226 / 226, autres pays refusés', () => {
  for (const raw of ['70 12 34 56', '70123456', '+226 70 12 34 56', '+22670123456', '00226 70 12 34 56', '0022670123456', '226 70-12-34-56', '(+226) 70.12.34.56', '00 226 70 12 34 56']) {
    assert.equal(normalizePhone(raw), '+22670123456', raw);
  }
  for (const raw of ['+33 6 12 34 56 78', '0612345678', '7012345', '701234567', 'abc', '', '70+123456', '++22670123456', null, undefined]) {
    assert.equal(normalizePhone(raw), null, String(raw));
  }
});

test('commande : sans indicatif ou avec 00226, le numéro est compris ; la clé secrète n’est donnée qu’une fois', async () => {
  const menu = (await call('GET', `/api/restaurants/${rose.id}`)).data;
  const jus = menu.categories.flatMap((c) => c.items).find((i) => i.name.startsWith('Jus'));
  const body = { customer_name: 'Ali', ...HOME, fulfillment: 'PICKUP', restaurant_id: rose.id, items: [{ item_id: jus.id, quantity: 1, option_ids: [] }] };
  const created = await call('POST', '/api/orders', { ...body, customer_phone: '0022675010203' });
  assert.equal(created.status, 201);
  assert.match(created.data.customer_key, /^[A-Za-z0-9_-]{24}$/);
  const seen = (await call('GET', `/api/orders/${created.data.id}?phone=75010203`)).data;
  assert.equal(seen.customer_key, undefined, 'la clé n’est pas redonnée au suivi');
  assert.equal((await call('POST', '/api/orders', { ...body, customer_phone: '+33 6 12 34 56 78' })).status, 400);
});

test('messagerie : réservée au client (clé) et à son livreur, fermée après la livraison', async () => {
  const { order, courier, customer } = await deliveryWithCourier('76 11 11 11');
  assert.equal((await call('GET', `/api/orders/${order.id}/talk`)).status, 404, 'sans clé');
  assert.equal((await call('GET', `/api/orders/${order.id}/talk`, undefined, bearer('x'.repeat(24)))).status, 404, 'mauvaise clé');
  const intruder = await newCourier('Intrus');
  assert.equal((await call('GET', `/api/courier/deliveries/${order.id}/talk`, undefined, intruder.auth)).status, 404, 'autre livreur');

  const first = (await call('GET', `/api/orders/${order.id}/talk`, undefined, customer)).data;
  assert.equal(first.open, true);
  assert.equal(first.peer.name, `Livreur ${order.id}`);
  assert.deepEqual(first.ice_servers, [{ urls: ['stun:stun.example.org:3478'] }]);
  assert.equal((await call('POST', `/api/orders/${order.id}/talk/messages`, { body: '   ' }, customer)).status, 400);
  assert.equal((await call('POST', `/api/orders/${order.id}/talk/messages`, { body: 'x'.repeat(501) }, customer)).status, 400);

  const sent = await call('POST', `/api/orders/${order.id}/talk/messages`, { body: 'Portail bleu, je descends' }, customer);
  assert.equal(sent.status, 201);
  assert.equal(sent.data.mine, true);
  const side = (await call('GET', `/api/courier/deliveries/${order.id}/talk`, undefined, courier.auth)).data;
  assert.deepEqual(side.messages.map((m) => [m.body, m.mine]), [['Portail bleu, je descends', false]]);
  assert.equal(side.peer.name, 'Mariam');
  assert.equal(JSON.stringify(side).includes('76111111'), false, 'le livreur ne voit pas le numéro du client');
  await call('POST', `/api/courier/deliveries/${order.id}/talk/messages`, { body: 'J’arrive dans 5 min' }, courier.auth);
  const after = (await call('GET', `/api/orders/${order.id}/talk?after=${sent.data.id}`, undefined, customer)).data;
  assert.deepEqual(after.messages.map((m) => [m.body, m.mine]), [['J’arrive dans 5 min', false]], 'seulement les nouveaux messages');
  assert.equal(JSON.stringify(after).includes('70112233'), false, 'le client ne voit pas le numéro du livreur');

  // Livraison terminée : la conversation reste lisible mais fermée.
  const orderRow = db.prepare('SELECT pickup_code FROM orders WHERE id = ?').get(order.id);
  await call('POST', `/api/courier/deliveries/${order.id}/pickup`, undefined, courier.auth).catch(() => {});
  db.prepare("UPDATE orders SET status = 'IN_DELIVERY' WHERE id = ?").run(order.id);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/deliver`, { code: orderRow.pickup_code }, courier.auth)).status, 200);
  const closed = (await call('GET', `/api/orders/${order.id}/talk`, undefined, customer)).data;
  assert.equal(closed.open, false);
  assert.equal(closed.messages.length, 2);
  assert.equal((await call('POST', `/api/orders/${order.id}/talk/messages`, { body: 'Merci' }, customer)).status, 409);
  assert.equal((await call('POST', `/api/orders/${order.id}/talk/call`, { action: 'start', sdp: SDP }, customer)).status, 409);
});

test('appel : sonnerie, décroché, raccroché ; trace dans la conversation', async () => {
  const { order, courier, customer } = await deliveryWithCourier('76 22 22 22');
  const callPath = `/api/orders/${order.id}/talk/call`;
  assert.equal((await call('POST', callPath, { action: 'start', sdp: 'pas une offre' }, customer)).status, 400);
  const started = await call('POST', callPath, { action: 'start', sdp: SDP }, customer);
  assert.equal(started.status, 200);
  const id = started.data.call.id;
  assert.equal(started.data.call.state, 'ringing');
  assert.equal(started.data.call.offer, undefined, 'l’appelant ne reçoit pas sa propre offre');
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/talk/call`, { action: 'start', sdp: SDP }, courier.auth)).status, 409, 'un appel à la fois');

  const ringing = (await call('GET', `/api/courier/deliveries/${order.id}/talk`, undefined, courier.auth)).data.call;
  assert.deepEqual([ringing.from, ringing.state, ringing.offer], ['peer', 'ringing', SDP]);
  assert.equal((await call('POST', callPath, { action: 'answer', id, sdp: SDP }, customer)).status, 409, 'on ne décroche pas son propre appel');
  const answered = await call('POST', `/api/courier/deliveries/${order.id}/talk/call`, { action: 'answer', id, sdp: SDP.replace('1 2', '3 4') }, courier.auth);
  assert.equal(answered.data.call.state, 'active');
  const live = (await call('GET', `/api/orders/${order.id}/talk`, undefined, customer)).data.call;
  assert.deepEqual([live.state, live.answer], ['active', SDP.replace('1 2', '3 4')]);

  clock += 65000;
  await call('GET', `/api/courier/deliveries/${order.id}/talk`, undefined, courier.auth);
  assert.equal((await call('POST', callPath, { action: 'end', id }, customer)).data.call.state, 'ended');
  const log = (await call('GET', `/api/courier/deliveries/${order.id}/talk`, undefined, courier.auth)).data;
  assert.equal(log.call.state, 'ended');
  assert.deepEqual(log.messages.map((m) => [m.kind, m.body, m.mine]), [['CALL', 'Appel · 1 min 05', false]]);
});

test('appel sans réponse : manqué au bout de 45 s ; refusé : « Appel refusé »', async () => {
  const { order, courier, customer } = await deliveryWithCourier('76 33 33 33');
  const callPath = `/api/courier/deliveries/${order.id}/talk/call`;
  await call('POST', callPath, { action: 'start', sdp: SDP }, courier.auth);
  clock += RING_MS + 1000;
  const missed = (await call('GET', `/api/orders/${order.id}/talk`, undefined, customer)).data;
  assert.deepEqual([missed.call.state, missed.call.reason], ['ended', 'missed']);
  assert.deepEqual(missed.messages.map((m) => [m.body, m.mine]), [['Appel manqué', false]]);

  clock += 61000; // l'appel terminé disparaît
  const again = (await call('POST', callPath, { action: 'start', sdp: SDP }, courier.auth)).data.call;
  assert.equal((await call('POST', `/api/orders/${order.id}/talk/call`, { action: 'decline', id: again.id }, customer)).status, 200);
  const declined = (await call('GET', `/api/orders/${order.id}/talk`, undefined, customer)).data;
  assert.equal(declined.messages.at(-1).body, 'Appel refusé');
  assert.equal((await call('POST', `/api/orders/${order.id}/talk/call`, { action: 'end', id: 'inconnu' }, customer)).status, 404);
});

test('notifications : le livreur est prévenu des messages et appels du client, le client de ceux du livreur', async () => {
  const { order, courier, customer } = await deliveryWithCourier('76 44 44 44');
  const subscription = { endpoint: 'https://push.example.org/client-1', keys: { p256dh: 'BPclePubliqueClient00', auth: 'authClient00' } };
  assert.equal((await call('POST', `/api/orders/${order.id}/push`, { subscription })).status, 404, 'clé obligatoire');
  assert.equal((await call('POST', `/api/orders/${order.id}/push`, { subscription }, customer)).status, 200);
  await call('POST', '/api/courier/push', { subscription: { endpoint: 'https://push.example.org/livreur-1', keys: { p256dh: 'BPclePubliqueLivreur0', auth: 'authLivreur0' } } }, courier.auth);

  pushed.length = 0;
  await call('POST', `/api/courier/deliveries/${order.id}/talk/messages`, { body: 'Je suis devant le portail' }, courier.auth);
  await call('POST', `/api/orders/${order.id}/talk/messages`, { body: 'J’arrive' }, customer);
  await call('POST', `/api/orders/${order.id}/talk/call`, { action: 'start', sdp: SDP }, customer);
  await new Promise((r) => setTimeout(r, 50));
  const toClient = pushed.find((p) => p.endpoint.endsWith('client-1'));
  assert.equal(toClient.body, 'Je suis devant le portail');
  assert.equal(toClient.url, `#/order/${order.id}`);
  const toCourier = pushed.filter((p) => p.endpoint.endsWith('livreur-1'));
  assert.deepEqual(toCourier.map((p) => p.title), ['Message de Mariam', 'Appel de votre client']);
});

test('le restaurant garde le numéro du livreur (échange entre professionnels)', async () => {
  const { order } = await deliveryWithCourier('76 55 55 55');
  const list = (await call('GET', '/api/partner/orders', undefined, bearer(rose.partner_code))).data;
  assert.equal(list.find((o) => o.id === order.id).courier.phone, '+22670112233');
});

// ---------------------------------------------------------------------
// Coupures de réseau : présence, messages renvoyés sans doublon, « Reçu » / « Lu », arrivée, client injoignable
// ---------------------------------------------------------------------

test('présence et accusés : en ligne, reçu, lu ; un message renvoyé après une coupure n’est enregistré qu’une fois', async () => {
  const { order, courier, customer } = await deliveryWithCourier('76 66 66 66');
  const base = `/api/orders/${order.id}/talk`;
  const courierBase = `/api/courier/deliveries/${order.id}/talk`;
  let mine = (await call('GET', base, undefined, customer)).data;
  assert.equal(mine.peer_online, false, 'le livreur n’a pas encore ouvert la conversation');
  assert.equal(mine.peer_seen_at, null);
  assert.equal(mine.peer_notified, false);

  const first = await call('POST', `${base}/messages`, { body: 'Je suis au 2e étage', client_id: 'tel-client-0001' }, customer);
  assert.equal(first.status, 201);
  assert.equal(first.data.client_id, 'tel-client-0001');
  const again = await call('POST', `${base}/messages`, { body: 'Je suis au 2e étage', client_id: 'tel-client-0001' }, customer);
  assert.equal(again.data.id, first.data.id, 'renvoi après coupure : même message');
  mine = (await call('GET', base, undefined, customer)).data;
  assert.equal(mine.messages.filter((m) => m.kind === 'TEXT').length, 1);
  assert.deepEqual(mine.receipts, { delivered: 0, read: 0 }, 'pas encore reçu');

  // Le livreur ouvre l'application : le message est reçu, puis lu.
  await call('POST', '/api/courier/push', { subscription: { endpoint: 'https://push.example.org/livreur-p', keys: { p256dh: 'BPclePubliqueLivreurP', auth: 'authLivreurP' } } }, courier.auth);
  await call('GET', courierBase, undefined, courier.auth);
  mine = (await call('GET', base, undefined, customer)).data;
  assert.equal(mine.peer_online, true);
  assert.equal(mine.peer_notified, true);
  assert.deepEqual(mine.receipts, { delivered: first.data.id, read: 0 });
  assert.equal((await call('POST', `${courierBase}/read`, { up_to: 'x' }, courier.auth)).status, 400);
  await call('POST', `${courierBase}/read`, { up_to: first.data.id }, courier.auth);
  mine = (await call('GET', base, undefined, customer)).data;
  assert.deepEqual(mine.receipts, { delivered: first.data.id, read: first.data.id });

  // Le livreur perd le réseau : au bout de 20 s, il n'est plus « en ligne ».
  clock += 25000;
  mine = (await call('GET', base, undefined, customer)).data;
  assert.equal(mine.peer_online, false);
  assert.ok(mine.peer_seen_at);
});

test('arrivée : le client est prévenu une seule fois, par la position (moins de 100 m) ou « Je suis arrivé »', async () => {
  const { order, courier, customer } = await deliveryWithCourier('76 77 77 77');
  await call('POST', `/api/orders/${order.id}/push`, { subscription: { endpoint: 'https://push.example.org/client-a', keys: { p256dh: 'BPclePubliqueClientA', auth: 'authClientA0' } } }, customer);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/arrived`, undefined, courier.auth)).status, 409, 'commande pas encore récupérée');
  db.prepare("UPDATE orders SET status = 'IN_DELIVERY' WHERE id = ?").run(order.id);
  pushed.length = 0;
  await call('POST', '/api/courier/position', { latitude: HOME.latitude + 0.003, longitude: HOME.longitude }, courier.auth);
  assert.equal((await call('GET', `/api/orders/${order.id}?phone=76777777`)).data.courier.arrived_at, null, 'à 330 m : pas encore arrivé');
  const near = await call('POST', '/api/courier/position', { latitude: HOME.latitude + 0.0005, longitude: HOME.longitude }, courier.auth);
  assert.equal(near.data.arrived, order.id);
  await call('POST', '/api/courier/position', { latitude: HOME.latitude, longitude: HOME.longitude }, courier.auth);
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/arrived`, undefined, courier.auth)).data.arrived, false, 'déjà annoncé');
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(pushed.filter((p) => p.endpoint.endsWith('client-a')).map((p) => p.title), ['Votre livreur est arrivé']);
  const seen = (await call('GET', `/api/orders/${order.id}?phone=76777777`)).data;
  assert.ok(seen.courier.arrived_at);
  const talk = (await call('GET', `/api/orders/${order.id}/talk`, undefined, customer)).data;
  assert.deepEqual(talk.messages.filter((m) => m.kind === 'EVENT').map((m) => m.body), ['Livreur arrivé au point de livraison']);
});

test('client injoignable : il est relancé, l’assistance voit les deux numéros, puis règle la situation', async () => {
  const { order, courier, customer } = await deliveryWithCourier('76 88 88 88');
  assert.equal((await call('POST', `/api/courier/deliveries/${order.id}/unreachable`, undefined, courier.auth)).status, 409);
  db.prepare("UPDATE orders SET status = 'IN_DELIVERY' WHERE id = ?").run(order.id);
  const flagged = await call('POST', `/api/courier/deliveries/${order.id}/unreachable`, undefined, courier.auth);
  assert.equal(flagged.status, 200);
  assert.ok(flagged.data.unreachable_at);
  assert.equal(flagged.data.wait_minutes, 10);
  await call('POST', `/api/courier/deliveries/${order.id}/unreachable`, undefined, courier.auth);
  const talk = (await call('GET', `/api/orders/${order.id}/talk`, undefined, customer)).data;
  assert.equal(talk.messages.filter((m) => m.kind === 'EVENT').length, 1, 'un seul signalement');
  assert.ok((await call('GET', `/api/orders/${order.id}?phone=76888888`)).data.courier.unreachable_at);

  assert.equal((await call('GET', '/api/admin/assistance')).status, 401);
  const help = (await call('GET', '/api/admin/assistance', undefined, admin)).data;
  const row = help.orders.find((o) => o.id === order.id);
  assert.equal(row.customer_phone, '+22676888888');
  assert.equal(row.courier_phone, '+22670112233');
  assert.equal((await call('POST', `/api/admin/assistance/${order.id}/resolve`, undefined, admin)).status, 200);
  assert.equal((await call('GET', '/api/admin/assistance', undefined, admin)).data.orders.some((o) => o.id === order.id), false);
  assert.equal((await call('POST', `/api/admin/assistance/${order.id}/resolve`, undefined, admin)).status, 404);
  const after = (await call('GET', `/api/orders/${order.id}/talk`, undefined, customer)).data;
  assert.equal(after.messages.at(-1).body, 'Winged Eats a pris le relais : la situation est réglée');
});
