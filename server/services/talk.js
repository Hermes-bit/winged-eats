'use strict';

// Échanges entre le client et son livreur, uniquement dans l'application : aucun numéro de téléphone
// n'est transmis de l'un à l'autre.
// - Messages écrits, gardés avec la commande.
// - Appels audio de téléphone à téléphone (WebRTC). Le serveur ne fait que la mise en relation :
//   l'appelant dépose son offre, l'appelé la reçoit en interrogeant le serveur et dépose sa réponse.
//   La voix passe ensuite directement d'un téléphone à l'autre (ou par un relais TURN).
// Ouvert tant qu'un livreur Winged Eats a la commande en charge (de son acceptation à la livraison).

const crypto = require('crypto');
const { ApiError } = require('../errors');
const { COURIER_STATUSES } = require('./orders');
const photos = require('./profile-photos');

const PEER = { CUSTOMER: 'COURIER', COURIER: 'CUSTOMER' };
const MAX_BODY = 500;
const MAX_MESSAGES = 300;
const MAX_PER_MINUTE = 20;
const RING_MS = 45000; // sans réponse au bout de 45 s : appel manqué
const LOST_MS = 25000; // un des deux ne donne plus signe de vie : appel coupé
const KEEP_ENDED_MS = 60000; // l'appel terminé reste visible une minute (les deux côtés le voient finir)
const MAX_SDP = 30000;
const ONLINE_MS = 20000; // vu dans l'application il y a moins de 20 s : « en ligne »
const CLIENT_ID = /^[A-Za-z0-9_-]{8,64}$/;

const isOpen = (row) => Boolean(row.courier_id) && COURIER_STATUSES.includes(row.status);
const duration = (ms) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
};

function createTalk({ now = () => Date.now() } = {}) {
  const calls = new Map(); // id de commande → appel le plus récent
  const presence = new Map(); // id de commande → dernière visite de chacun dans la conversation

  function addMessage(db, orderId, sender, kind, body, clientId = null) {
    const id = Number(db.prepare('INSERT INTO order_messages (order_id, sender, kind, body, client_id) VALUES (?, ?, ?, ?, ?)')
      .run(orderId, sender, kind, body, clientId).lastInsertRowid);
    return id;
  }
  const messageView = (m, role) => ({
    id: m.id, mine: m.sender === role, kind: m.kind, body: m.body, at: m.created_at,
    ...(m.sender === role && m.client_id ? { client_id: m.client_id } : {}),
  });

  // L'autre peut-il être prévenu (notifications activées sur son téléphone) ?
  function notifiable(db, row, peerRole) {
    if (peerRole === 'CUSTOMER') return Boolean(db.prepare('SELECT 1 FROM order_push WHERE order_id = ?').get(row.id));
    return Boolean(row.courier_id && db.prepare("SELECT 1 FROM push_subscriptions WHERE role = 'COURIER' AND owner_id = ?").get(row.courier_id));
  }

  // Fin d'un appel : trace dans la conversation (sauf si elle a déjà été écrite).
  function finish(db, call, reason) {
    if (call.state === 'ended') return;
    const t = now();
    if (call.state === 'active') {
      addMessage(db, call.orderId, call.from, 'CALL', `Appel · ${duration(t - call.answeredAt)}`);
    } else {
      addMessage(db, call.orderId, call.from, 'CALL', reason === 'declined' ? 'Appel refusé' : 'Appel manqué');
    }
    Object.assign(call, { state: 'ended', reason, endedAt: t, offer: null, answer: null });
  }

  // Sonnerie trop longue, interlocuteur disparu, commande terminée : l'appel se termine tout seul.
  function current(db, row) {
    const call = calls.get(row.id);
    if (!call) return null;
    const t = now();
    if (call.state === 'ringing' && t - call.createdAt > RING_MS) finish(db, call, 'missed');
    if (call.state !== 'ended' && !isOpen(row)) finish(db, call, 'closed');
    if (call.state === 'active' && Object.values(call.seen).some((s) => t - s > LOST_MS)) finish(db, call, 'lost');
    if (call.state === 'ended' && t - call.endedAt > KEEP_ENDED_MS) { calls.delete(row.id); return null; }
    return call;
  }

  function callView(call, role) {
    if (!call) return null;
    const mine = call.from === role;
    return {
      id: call.id,
      from: mine ? 'me' : 'peer',
      state: call.state,
      reason: call.reason || null,
      // L'appelé reçoit l'offre tant que ça sonne ; l'appelant reçoit la réponse une fois décroché.
      offer: !mine && call.state === 'ringing' ? call.offer : undefined,
      answer: mine && call.state === 'active' ? call.answer : undefined,
      answered_at: call.answeredAt ? new Date(call.answeredAt).toISOString() : null,
    };
  }

  function peerOf(db, row, role) {
    if (role === 'CUSTOMER') {
      const c = row.courier_id ? db.prepare('SELECT name, vehicle FROM couriers WHERE id = ?').get(row.courier_id) : null;
      return c ? { name: c.name, vehicle: c.vehicle, photo_url: photos.photoUrl(db, photos.KINDS.COURIER, row.courier_id) } : null;
    }
    return { name: row.customer_name };
  }

  // Ce que voit l'un des deux : messages depuis `after`, accusés de réception de ses propres messages,
  // présence de l'autre (« en ligne », ou depuis quand il n'est plus dans l'application), appel en cours.
  function view(db, row, role, after = 0) {
    const t = now();
    const call = current(db, row);
    if (call && call.state !== 'ended') call.seen[role] = t;
    const seen = presence.get(row.id) || {};
    seen[role] = t;
    presence.set(row.id, seen);
    const peerRole = PEER[role];
    // Les messages de l'autre arrivent sur ce téléphone : ils sont « reçus ».
    db.prepare("UPDATE order_messages SET delivered_at = datetime('now') WHERE order_id = ? AND sender = ? AND delivered_at IS NULL").run(row.id, peerRole);
    const since = Number.isSafeInteger(Number(after)) && Number(after) > 0 ? Number(after) : 0;
    const messages = db.prepare('SELECT id, sender, kind, body, client_id, created_at FROM order_messages WHERE order_id = ? AND id > ? ORDER BY id LIMIT 200')
      .all(row.id, since).map((m) => messageView(m, role));
    const receipts = db.prepare(`SELECT MAX(CASE WHEN delivered_at IS NOT NULL THEN id END) AS delivered, MAX(CASE WHEN read_at IS NOT NULL THEN id END) AS read
      FROM order_messages WHERE order_id = ? AND sender = ? AND kind = 'TEXT'`).get(row.id, role);
    const peerSeen = seen[peerRole] || null;
    return {
      open: isOpen(row),
      status: row.status,
      peer: peerOf(db, row, role),
      peer_online: Boolean(peerSeen && t - peerSeen < ONLINE_MS),
      peer_seen_at: peerSeen ? new Date(peerSeen).toISOString() : null,
      peer_notified: notifiable(db, row, peerRole),
      receipts: { delivered: receipts.delivered || 0, read: receipts.read || 0 },
      messages,
      call: callView(call, role),
    };
  }

  // Messages de l'autre lus jusqu'à `upTo` (conversation ouverte sur ce téléphone).
  function markRead(db, row, role, upTo) {
    const id = Number(upTo);
    if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, 'Message invalide');
    db.prepare(`UPDATE order_messages SET read_at = datetime('now'), delivered_at = COALESCE(delivered_at, datetime('now'))
      WHERE order_id = ? AND sender = ? AND id <= ? AND read_at IS NULL`).run(row.id, PEER[role], id);
    return { read: id };
  }

  // Événement de la livraison, visible des deux dans la conversation (arrivée, client injoignable…).
  function event(db, row, body) {
    const id = addMessage(db, row.id, 'COURIER', 'EVENT', body);
    return { id };
  }

  function send(db, row, role, rawBody, rawClientId = null) {
    // Message renvoyé après une coupure de réseau (même identifiant) : déjà enregistré, on le redonne.
    const clientId = typeof rawClientId === 'string' && CLIENT_ID.test(rawClientId) ? rawClientId : null;
    if (clientId) {
      const known = db.prepare('SELECT id, sender, kind, body, client_id, created_at FROM order_messages WHERE order_id = ? AND client_id = ? AND sender = ?').get(row.id, clientId, role);
      if (known) return { ...messageView(known, role), duplicate: true };
    }
    if (!isOpen(row)) throw new ApiError(409, 'La conversation est fermée : la livraison est terminée');
    const body = typeof rawBody === 'string' ? rawBody.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '';
    if (!body) throw new ApiError(400, 'Message vide');
    if (body.length > MAX_BODY) throw new ApiError(400, `Message trop long (${MAX_BODY} caractères au plus)`);
    const counts = db.prepare(`SELECT COUNT(*) AS total,
        SUM(CASE WHEN sender = ? AND created_at >= datetime('now', '-60 seconds') THEN 1 ELSE 0 END) AS recent
      FROM order_messages WHERE order_id = ?`).get(role, row.id);
    if (counts.total >= MAX_MESSAGES) throw new ApiError(429, 'Trop de messages pour cette commande');
    if ((counts.recent || 0) >= MAX_PER_MINUTE) throw new ApiError(429, 'Trop de messages d’affilée : patientez un instant');
    const id = addMessage(db, row.id, role, 'TEXT', body, clientId);
    return messageView(db.prepare('SELECT id, sender, kind, body, client_id, created_at FROM order_messages WHERE id = ?').get(id), role);
  }

  const sdp = (value) => {
    if (typeof value !== 'string' || !value.startsWith('v=0') || value.length > MAX_SDP) throw new ApiError(400, 'Description d’appel invalide');
    return value;
  };

  // { action: 'start', sdp } | { action: 'answer', id, sdp } | { action: 'decline', id } | { action: 'end', id }
  function callAction(db, row, role, body) {
    const b = body || {};
    let call = current(db, row);
    const t = now();
    if (b.action === 'start') {
      if (!isOpen(row)) throw new ApiError(409, 'Appel impossible : la livraison est terminée');
      if (call && call.state !== 'ended') throw new ApiError(409, 'Un appel est déjà en cours');
      call = {
        id: crypto.randomUUID(), orderId: row.id, from: role, state: 'ringing', offer: sdp(b.sdp), answer: null,
        createdAt: t, answeredAt: null, endedAt: null, reason: null, seen: { [role]: t, [PEER[role]]: t },
      };
      calls.set(row.id, call);
      return { call: callView(call, role), started: true };
    }
    if (!call || call.id !== b.id) throw new ApiError(404, 'Appel introuvable ou terminé');
    if (b.action === 'answer') {
      if (call.from === role || call.state !== 'ringing') throw new ApiError(409, 'Cet appel ne peut plus être décroché');
      Object.assign(call, { state: 'active', answer: sdp(b.sdp), answeredAt: t, offer: null });
      call.seen = { CUSTOMER: t, COURIER: t };
    } else if (b.action === 'decline') {
      if (call.from === role || call.state !== 'ringing') throw new ApiError(409, 'Cet appel ne sonne plus');
      finish(db, call, 'declined');
    } else if (b.action === 'end') {
      finish(db, call, call.state === 'ringing' ? 'cancelled' : 'hangup');
    } else {
      throw new ApiError(400, 'Action d’appel inconnue');
    }
    return { call: callView(call, role) };
  }

  return { view, send, markRead, event, callAction, isOpen, PEER };
}

module.exports = { createTalk, RING_MS, LOST_MS, ONLINE_MS, MAX_BODY };
