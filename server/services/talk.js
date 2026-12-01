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

const isOpen = (row) => Boolean(row.courier_id) && COURIER_STATUSES.includes(row.status);
const duration = (ms) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
};

function createTalk({ now = () => Date.now() } = {}) {
  const calls = new Map(); // id de commande → appel le plus récent

  function addMessage(db, orderId, sender, kind, body) {
    const id = Number(db.prepare('INSERT INTO order_messages (order_id, sender, kind, body) VALUES (?, ?, ?, ?)')
      .run(orderId, sender, kind, body).lastInsertRowid);
    return id;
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

  // Ce que voit l'un des deux : messages depuis `after`, appel en cours, interlocuteur.
  function view(db, row, role, after = 0) {
    const call = current(db, row);
    if (call && call.state !== 'ended') call.seen[role] = now();
    const since = Number.isSafeInteger(Number(after)) && Number(after) > 0 ? Number(after) : 0;
    const messages = db.prepare('SELECT id, sender, kind, body, created_at FROM order_messages WHERE order_id = ? AND id > ? ORDER BY id LIMIT 200')
      .all(row.id, since)
      .map((m) => ({ id: m.id, mine: m.sender === role, kind: m.kind, body: m.body, at: m.created_at }));
    return { open: isOpen(row), status: row.status, peer: peerOf(db, row, role), messages, call: callView(call, role) };
  }

  function send(db, row, role, rawBody) {
    if (!isOpen(row)) throw new ApiError(409, 'La conversation est fermée : la livraison est terminée');
    const body = typeof rawBody === 'string' ? rawBody.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : '';
    if (!body) throw new ApiError(400, 'Message vide');
    if (body.length > MAX_BODY) throw new ApiError(400, `Message trop long (${MAX_BODY} caractères au plus)`);
    const counts = db.prepare(`SELECT COUNT(*) AS total,
        SUM(CASE WHEN sender = ? AND created_at >= datetime('now', '-60 seconds') THEN 1 ELSE 0 END) AS recent
      FROM order_messages WHERE order_id = ?`).get(role, row.id);
    if (counts.total >= MAX_MESSAGES) throw new ApiError(429, 'Trop de messages pour cette commande');
    if ((counts.recent || 0) >= MAX_PER_MINUTE) throw new ApiError(429, 'Trop de messages d’affilée : patientez un instant');
    const id = addMessage(db, row.id, role, 'TEXT', body);
    return { id, mine: true, kind: 'TEXT', body, at: db.prepare('SELECT created_at FROM order_messages WHERE id = ?').get(id).created_at };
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

  return { view, send, callAction, isOpen, PEER };
}

module.exports = { createTalk, RING_MS, LOST_MS, MAX_BODY };
