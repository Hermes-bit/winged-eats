'use strict';

// Messagerie et appels entre le client et son livreur, dans l'application : aucun numéro de téléphone
// n'est échangé. Utilisé par l'écran de suivi du client (app.js) et par l'espace livreur (pro.js) ;
// watch() relève les messages du livreur quand le client est ailleurs dans l'application (app.js).
//
// Appels : audio de téléphone à téléphone (WebRTC). Le serveur ne fait que la mise en relation :
// l'appelant y dépose son offre, l'appelé la récupère en interrogeant le serveur et y dépose sa réponse.

(function attach(global) {
  const POLL_MS = 3000;
  const FAST_MS = 1000;
  const GATHER_MS = 3500;
  const QUICK = {
    CUSTOMER: ['Je descends', 'Je suis devant', 'Pouvez-vous m’appeler ?', 'Merci !'],
    COURIER: ['J’arrive dans 5 min', 'Je suis devant chez vous', 'Je ne trouve pas l’adresse', 'Je suis au restaurant'],
  };
  const END_TEXT = {
    declined: 'Appel refusé', missed: 'Pas de réponse', cancelled: 'Appel annulé', hangup: 'Appel terminé',
    lost: 'Connexion perdue', closed: 'Livraison terminée',
  };

  const I = (name) => global.WETrack.icon(name);
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k in node && typeof v !== 'string') node[k] = v;
      else node.setAttribute(k, v);
    }
    for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return node;
  }
  const put = (node, ...children) => { node.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false)); return node; };
  const clockOf = (at) => new Date(`${String(at).replace(' ', 'T')}Z`).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const shortName = (name) => String(name || '').replace(/\s*\(démo\)\s*$/i, '');
  const initials = (name) => (shortName(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?');
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  function flash(text) {
    const t = el('div', { class: 'talk-toast', role: 'status', text });
    document.body.append(t);
    setTimeout(() => t.remove(), 3200);
  }

  // Sonnerie de l'appel entrant : vibration et bip (si le navigateur l'autorise).
  function ringer() {
    let ctx = null;
    const beep = () => {
      try { if (navigator.vibrate) navigator.vibrate([400, 200, 400]); } catch { /* pas de vibreur */ }
      try {
        const Ctx = global.AudioContext || global.webkitAudioContext;
        if (!Ctx) return;
        ctx = ctx || new Ctx();
        [0, 0.45].forEach((t) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.frequency.value = 660;
          g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
          g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.38);
          o.connect(g).connect(ctx.destination);
          o.start(ctx.currentTime + t);
          o.stop(ctx.currentTime + t + 0.4);
        });
      } catch { /* son bloqué tant que l'écran n'a pas été touché */ }
    };
    beep();
    const timer = setInterval(beep, 2200);
    return () => { clearInterval(timer); try { if (navigator.vibrate) navigator.vibrate(0); } catch { /* rien */ } if (ctx) ctx.close().catch(() => {}); };
  }

  // Le téléphone a rassemblé ses adresses réseau (ou le délai est passé) : l'offre peut partir entière.
  function gathered(pc) {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === 'complete') { resolve(); return; }
      const done = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', done); resolve(); } };
      const timer = setTimeout(() => { pc.removeEventListener('icegatheringstatechange', done); resolve(); }, GATHER_MS);
      pc.addEventListener('icegatheringstatechange', done);
    });
  }

  function micError(err) {
    if (!navigator.mediaDevices || !global.RTCPeerConnection) return 'Les appels ne sont pas possibles avec ce navigateur. Écrivez un message.';
    if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) return 'Autorisez le micro pour appeler (réglages du navigateur), puis réessayez.';
    if (err && err.name === 'NotFoundError') return 'Aucun micro trouvé sur cet appareil.';
    return 'Appel impossible pour le moment. Écrivez un message.';
  }

  // role : 'CUSTOMER' (client) ou 'COURIER' (livreur). base : adresse de la commande ou de la course.
  // auth() : en-têtes d'accès. onChange({ unread, open }) : pour les pastilles des boutons.
  function create({ role, base, auth, onChange = () => {}, pushPath = null }) {
    const key = `we_talk_seen_${role}_${base.replace(/[^\w]/g, '_')}`;
    const read = () => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
    let seen = read();
    let messages = [];
    const ids = new Set();
    let lastId = 0;
    let open = true;
    let peer = null;
    let ice = [{ urls: ['stun:stun.l.google.com:19302'] }];
    let serverCall = null;
    let session = null; // appel affiché sur ce téléphone
    let chat = null; // conversation ouverte
    let timer = null;
    let busy = false;
    let stopped = false;
    let loaded = false;
    // Coupures de réseau : messages en attente d'envoi (gardés sur le téléphone), accusés de réception,
    // présence de l'autre, état de la connexion de ce téléphone.
    const outKey = `${key}_out`;
    let outbox = (() => { try { return JSON.parse(localStorage.getItem(outKey) || '[]') || []; } catch { return []; } })();
    const saveOutbox = () => { try { localStorage.setItem(outKey, JSON.stringify(outbox)); } catch { /* navigation privée */ } };
    let receipts = { delivered: 0, read: 0 };
    let presence = { online: false, seenAt: null, notified: false };
    let connected = true;
    let readSent = 0;
    let flushing = false;
    const newClientId = () => {
      const bytes = new Uint8Array(12);
      if (global.crypto && global.crypto.getRandomValues) global.crypto.getRandomValues(bytes);
      else bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
      return btoa(String.fromCharCode(...bytes)).replace(/[+]/g, '-').replace(/[/]/g, '_').replace(/=+$/, '');
    };

    async function req(method, path, body) {
      let res;
      try {
        res = await fetch(`${base}${path}`, { method, cache: 'no-store', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...auth() }, body: body ? JSON.stringify(body) : undefined });
      } catch { throw Object.assign(new Error('Pas de connexion. Réessayez dès le retour du réseau.'), { offline: true }); }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(data.error || 'Erreur, réessayez.'), { status: res.status });
      return data;
    }

    const unread = () => messages.filter((m) => !m.mine && m.id > seen).length;
    const changed = () => {
      try { onChange({ unread: unread(), open, peer, online: presence.online, seenAt: presence.seenAt, notified: presence.notified, connected }); } catch { /* écran déjà fermé */ }
    };
    // Conversation ouverte : les messages de l'autre sont lus (et l'autre voit « Lu »).
    function markRead() {
      if (chat) {
        const lastPeer = messages.reduce((n, m) => (!m.mine && m.kind === 'TEXT' ? Math.max(n, m.id) : n), 0);
        if (lastPeer > readSent) { readSent = lastPeer; req('POST', '/talk/read', { up_to: lastPeer }).catch(() => { readSent = 0; }); }
      }
      if (lastId <= seen) return;
      seen = lastId;
      try { localStorage.setItem(key, String(seen)); } catch { /* navigation privée */ }
      changed();
    }

    // Envoi des messages en attente, dans l'ordre ; arrêt à la première coupure.
    async function flushOutbox() {
      if (flushing || !outbox.length || stopped) return;
      flushing = true;
      try {
        while (outbox.length) {
          const item = outbox[0];
          try {
            const m = await req('POST', '/talk/messages', { body: item.body, client_id: item.client_id });
            outbox.shift();
            saveOutbox();
            add([m]);
          } catch (err) {
            if (err.offline) { connected = false; break; }
            outbox.shift(); // refusé (conversation fermée, message trop long…) : on ne le renvoie pas
            saveOutbox();
            flash(`Message non envoyé : ${err.message}`);
          }
        }
      } finally {
        flushing = false;
        if (chat) { paintHead(); paintList(); }
        changed();
      }
    }

    function add(list) {
      let added = false;
      for (const m of list) {
        if (ids.has(m.id)) continue;
        ids.add(m.id);
        messages.push(m);
        lastId = Math.max(lastId, m.id);
        added = true;
      }
      if (added) messages.sort((a, b) => a.id - b.id);
      return added;
    }

    function schedule() {
      clearTimeout(timer);
      if (stopped) return;
      const fast = session || (serverCall && serverCall.state !== 'ended');
      timer = setTimeout(poll, fast ? FAST_MS : POLL_MS);
    }

    async function poll() {
      if (stopped || busy) return;
      busy = true;
      try {
        const r = await req('GET', `/talk?after=${lastId}`);
        const wasOffline = !connected;
        connected = true;
        open = r.open;
        peer = r.peer || peer;
        if (Array.isArray(r.ice_servers) && r.ice_servers.length) ice = r.ice_servers;
        const fresh = add(r.messages || []);
        // Message déjà arrivé au serveur avant la coupure : il quitte la file d'attente.
        const known = new Set(messages.filter((m) => m.client_id).map((m) => m.client_id));
        if (outbox.some((o) => known.has(o.client_id))) { outbox = outbox.filter((o) => !known.has(o.client_id)); saveOutbox(); }
        const before = `${receipts.delivered}/${receipts.read}/${presence.online}/${presence.notified}`;
        receipts = r.receipts || receipts;
        presence = { online: Boolean(r.peer_online), seenAt: r.peer_seen_at || null, notified: Boolean(r.peer_notified) };
        const moved = before !== `${receipts.delivered}/${receipts.read}/${presence.online}/${presence.notified}`;
        // Premier chargement : l'historique n'est pas compté comme nouveau si la conversation est vide de lu.
        if (!loaded) { loaded = true; if (!seen && !messages.some((m) => !m.mine)) markRead(); }
        if (chat && (fresh || moved || wasOffline)) { paintList(); markRead(); }
        if (chat) { paintFoot(); paintHead(); }
        onCall(r.call);
        changed();
        flushOutbox();
      } catch (err) {
        if (err.status === 404) { stop(); return; }
        if (err.offline && connected) { connected = false; if (chat) { paintHead(); paintList(); } changed(); }
      } finally {
        busy = false;
        schedule();
      }
    }

    // ---------------------------------------------------------------
    // Conversation
    // ---------------------------------------------------------------
    let listEl = null;
    let footEl = null;
    let subEl = null;
    // Présence de l'autre, en clair : en ligne, ou depuis quand il n'est plus dans l'application.
    function presenceText() {
      const who = role === 'CUSTOMER' ? 'Votre livreur' : 'Votre client';
      if (!connected) return 'Pas de connexion sur votre téléphone';
      if (presence.online) return `${who} · en ligne`;
      const reach = presence.notified ? ' · prévenu par notification' : '';
      if (!presence.seenAt) return `${who} · pas encore dans l’application${reach}`;
      const min = Math.max(1, Math.round((Date.now() - Date.parse(presence.seenAt)) / 60000));
      return `${who} · hors de l’application depuis ${min} min${reach}`;
    }
    function paintHead() { if (subEl) { subEl.textContent = presenceText(); subEl.classList.toggle('on', connected && presence.online); } }

    function bubble(m, status) {
      if (m.kind === 'CALL') {
        return el('div', { class: 'tm call' }, el('span', null, I('phone'), `${m.mine ? 'Vous · ' : ''}${m.body}`, el('small', { text: clockOf(m.at) })));
      }
      if (m.kind === 'EVENT') {
        return el('div', { class: 'tm call event' }, el('span', null, I('pin'), m.body, el('small', { text: clockOf(m.at) })));
      }
      return el('div', { class: m.mine ? 'tm mine' : 'tm peer' }, el('p', { text: m.body }),
        el('small', null, m.at ? clockOf(m.at) : '', status ? el('b', { class: `tm-st ${status[0]}`, text: status[1] }) : null));
    }
    // Accusé du dernier message envoyé : Envoyé → Reçu → Lu.
    function statusOf(m) {
      if (m.id <= receipts.read) return ['read', 'Lu'];
      if (m.id <= receipts.delivered) return ['got', 'Reçu'];
      return ['sent', 'Envoyé'];
    }
    function paintList() {
      if (!listEl) return;
      const nearBottom = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 80;
      const lastMine = [...messages].reverse().find((m) => m.mine && m.kind === 'TEXT');
      const items = messages.map((m) => bubble(m, m === lastMine && !outbox.length ? statusOf(m) : null));
      const pending = outbox.map((o) => bubble({ mine: true, kind: 'TEXT', body: o.body, at: null }, ['wait', connected ? 'Envoi…' : 'En attente du réseau']));
      put(listEl,
        connected ? null : el('div', { class: 'talk-offline' }, I('info'), 'Pas de connexion : vos messages partiront dès le retour du réseau.'),
        items.length || pending.length ? [items, pending] : el('p', { class: 'talk-empty', text: role === 'CUSTOMER'
          ? 'Écrivez à votre livreur ou appelez-le ici. Vos numéros restent privés.'
          : 'Écrivez au client ou appelez-le ici. Vos numéros restent privés.' }));
      if (nearBottom || !listEl.dataset.ready) { listEl.scrollTop = listEl.scrollHeight; listEl.dataset.ready = '1'; }
    }
    // Le message part dans la file d'attente du téléphone, puis au serveur (tout de suite, ou au retour du réseau).
    function sendText(text, input) {
      const body = String(text || '').trim();
      if (!body) return;
      if (!open) { flash('La livraison est terminée : la conversation est fermée.'); return; }
      outbox.push({ client_id: newClientId(), body, at: new Date().toISOString() });
      saveOutbox();
      if (input) { input.value = ''; input.focus(); }
      paintList();
      if (listEl) listEl.scrollTop = listEl.scrollHeight;
      flushOutbox();
    }
    function paintFoot() {
      if (!footEl) return;
      if (!open) {
        put(footEl, el('p', { class: 'talk-closed', text: 'La livraison est terminée : la conversation est fermée.' }));
        return;
      }
      if (footEl.dataset.mode === 'open') return;
      footEl.dataset.mode = 'open';
      const input = el('input', { type: 'text', maxlength: 500, placeholder: 'Écrire un message…', 'aria-label': 'Votre message', enterkeyhint: 'send', autocomplete: 'off' });
      const send = el('button', { class: 'talk-send', type: 'submit', 'aria-label': 'Envoyer' }, I('send'));
      put(footEl,
        el('div', { class: 'talk-quick' }, QUICK[role].map((q) => el('button', { type: 'button', onclick: () => sendText(q, null) }, q))),
        el('form', { class: 'talk-form', onsubmit: (e) => { e.preventDefault(); sendText(input.value, input); } }, input, send));
    }

    function pushOffer() {
      if (role !== 'CUSTOMER' || !pushPath || !('Notification' in global) || !('serviceWorker' in navigator) || !('PushManager' in global)) return null;
      const flag = `we_talk_push_${base.replace(/[^\w]/g, '_')}`;
      try { if (localStorage.getItem(flag) === '1' && Notification.permission === 'granted') return null; } catch { return null; }
      if (Notification.permission === 'denied') return null;
      const box = el('div', { class: 'talk-push' }, I('bell'),
        el('span', { text: 'Soyez prévenu des messages et des appels du livreur, même application fermée.' }));
      const btn = el('button', { type: 'button', text: 'Activer' });
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          await subscribePush(true);
          try { localStorage.setItem(flag, '1'); } catch { /* rien */ }
          box.remove();
          flash('Notifications activées');
        } catch (err) { flash(err.message); btn.disabled = false; }
      };
      box.append(btn);
      return box;
    }

    // Abonnement du téléphone du client aux notifications de cette commande.
    async function subscribePush(ask) {
      const server = base.replace(/\/api\/.*$/, '');
      const k = await (await fetch(`${server}/api/push/key`)).json();
      if (!k.enabled) throw new Error('Les notifications ne sont pas encore activées sur le serveur.');
      if (ask && (await Notification.requestPermission()) !== 'granted') throw new Error('Notifications refusées : autorisez-les dans les réglages du navigateur.');
      if (Notification.permission !== 'granted') return;
      const raw = k.public_key.replace(/-/g, '+').replace(/_/g, '/');
      const keyBytes = Uint8Array.from(atob(raw + '='.repeat((4 - (raw.length % 4)) % 4)), (c) => c.charCodeAt(0));
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes });
      await req('POST', pushPath, { subscription: sub.toJSON() });
    }

    function avatar(cls) {
      const p = peer || {};
      if (p.photo_url) return el('span', { class: cls }, el('img', { src: `${base.replace(/\/api\/.*$/, '')}${p.photo_url}`, alt: '' }));
      if (role === 'CUSTOMER' && p.vehicle) return el('span', { class: cls }, global.WETrack.vehicleTop(p.vehicle));
      return el('span', { class: `${cls} ini`, text: initials(p.name) });
    }

    function openChat() {
      if (chat) return;
      const close = () => { document.removeEventListener('keydown', onKey); chat.remove(); chat = null; listEl = null; footEl = null; subEl = null; };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      listEl = el('div', { class: 'talk-list', 'aria-live': 'polite' });
      footEl = el('div', { class: 'talk-foot' });
      chat = el('div', { class: 'talk-bg', onclick: (e) => { if (e.target === chat) close(); } },
        el('section', { class: 'talk', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Conversation avec ${shortName(peer && peer.name)}` },
          // Poignée et en-tête : on tire vers le bas pour fermer la conversation.
          el('div', { class: 'talk-top' },
            el('div', { class: 'talk-grab', 'aria-hidden': 'true' }, el('span', { class: 'grab' })),
            el('header', { class: 'talk-head' },
              el('button', { class: 'talk-icon', type: 'button', 'aria-label': 'Fermer la conversation', onclick: close }, I('back')),
              avatar('talk-av'),
              el('div', { class: 'talk-who' }, el('b', { text: shortName(peer && peer.name) || (role === 'CUSTOMER' ? 'Votre livreur' : 'Votre client') }),
                subEl = el('small', { class: 'talk-pres' })),
              el('button', { class: 'talk-icon call', type: 'button', 'aria-label': 'Appeler', onclick: () => startCall() }, I('phone')))),
          pushOffer(),
          listEl, footEl));
      document.body.append(chat);
      const panel = chat.querySelector('.talk');
      if (global.WETrack && global.WETrack.sheet) global.WETrack.sheet(panel, panel.querySelector('.talk-top'), { onClose: close });
      document.addEventListener('keydown', onKey);
      paintHead();
      paintList();
      paintFoot();
      markRead();
      const input = footEl.querySelector('input');
      if (input && global.matchMedia('(min-width: 700px)').matches) input.focus();
    }

    // ---------------------------------------------------------------
    // Appels
    // ---------------------------------------------------------------
    function newSession(dir, id) {
      const statusEl = el('p', { class: 'tcall-st' });
      const actsEl = el('div', { class: 'tcall-acts' });
      const audio = el('audio', { autoplay: true, playsinline: true });
      const box = el('div', { class: 'tcall', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Appel' },
        el('div', { class: 'tcall-top' }, el('small', { text: 'Appel Winged Eats · numéros privés' })),
        el('div', { class: 'tcall-mid' }, avatar('tcall-av'), el('h2', { text: shortName(peer && peer.name) || 'Appel' }), statusEl),
        actsEl, audio);
      document.body.append(box);
      const s = {
        dir, id, pc: null, stream: null, answered: false, started: 0, ticker: null, stopRing: null, muted: false, ending: false,
        status(text) { statusEl.textContent = text; },
        acts(...buttons) { put(actsEl, buttons); },
        audio,
        box,
      };
      return s;
    }
    const roundBtn = (cls, icon, label, onclick) => el('button', { class: `tcall-btn ${cls}`, type: 'button', 'aria-label': label, onclick }, I(icon), el('span', { text: label }));

    function inCallButtons(s) {
      const mute = roundBtn('soft', 'mic', 'Micro', () => {
        s.muted = !s.muted;
        if (s.stream) s.stream.getAudioTracks().forEach((t) => { t.enabled = !s.muted; });
        put(mute, I(s.muted ? 'micoff' : 'mic'), el('span', { text: s.muted ? 'Coupé' : 'Micro' }));
        mute.classList.toggle('on', s.muted);
      });
      s.acts(mute, roundBtn('hang', 'phone', 'Raccrocher', () => hangup()));
    }

    function peerConnection(s) {
      const pc = new RTCPeerConnection({ iceServers: ice });
      s.stream.getTracks().forEach((t) => pc.addTrack(t, s.stream));
      pc.ontrack = (e) => { s.audio.srcObject = e.streams[0]; s.audio.play().catch(() => {}); };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected' && !s.started) {
          s.started = Date.now();
          s.status('00:00');
          s.ticker = setInterval(() => s.status(mmss(Math.round((Date.now() - s.started) / 1000))), 1000);
        } else if (pc.connectionState === 'disconnected') {
          s.status('Reconnexion…');
        } else if (pc.connectionState === 'failed') {
          hangup('Connexion impossible : réseau trop faible ou bloqué. Écrivez un message.');
        }
      };
      s.pc = pc;
      return pc;
    }

    async function startCall() {
      if (session) return;
      if (!open) { flash('La livraison est terminée : appel impossible.'); return; }
      if (serverCall && serverCall.state !== 'ended') { flash('Un appel est déjà en cours.'); return; }
      const s = newSession('out', null);
      session = s;
      s.status('Préparation de l’appel…');
      s.acts(roundBtn('hang', 'phone', 'Annuler', () => hangup()));
      try {
        s.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        if (session !== s) { s.stream.getTracks().forEach((t) => t.stop()); return; }
        const pc = peerConnection(s);
        await pc.setLocalDescription(await pc.createOffer({ offerToReceiveAudio: true }));
        await gathered(pc);
        if (session !== s) return;
        const r = await req('POST', '/talk/call', { action: 'start', sdp: pc.localDescription.sdp });
        s.id = r.call.id;
        serverCall = r.call;
        s.status(presence.online ? 'Ça sonne…'
          : presence.notified ? 'Pas dans l’application : prévenu par notification. Ça sonnera dès qu’il l’ouvre…'
            : 'Pas dans l’application pour le moment. Ça sonnera s’il l’ouvre ; sinon, écrivez un message.');
        inCallButtons(s);
        schedule();
      } catch (err) {
        closeSession(s, err.offline ? 'Pas de connexion : appel impossible. Écrivez un message, il partira au retour du réseau.' : err.status ? err.message : micError(err));
      }
    }

    function incoming(c) {
      const s = newSession('in', c.id);
      session = s;
      s.offer = c.offer;
      s.status(role === 'CUSTOMER' ? 'Votre livreur vous appelle…' : 'Votre client vous appelle…');
      s.stopRing = ringer();
      s.acts(
        roundBtn('hang', 'phone', 'Refuser', async () => {
          if (s.stopRing) s.stopRing();
          try { await req('POST', '/talk/call', { action: 'decline', id: s.id }); } catch { /* déjà terminé */ }
          closeSession(s, 'Appel refusé');
        }),
        roundBtn('accept', 'phone', 'Répondre', () => accept(s)));
      // Application en arrière-plan : une notification du téléphone (si autorisée).
      if (document.hidden && 'Notification' in global && Notification.permission === 'granted' && navigator.serviceWorker) {
        navigator.serviceWorker.ready.then((reg) => reg.showNotification(`${shortName(peer && peer.name) || 'Winged Eats'} vous appelle`, {
          body: 'Touchez pour répondre dans l’application.', tag: `call-${c.id}`, renotify: true, requireInteraction: true, icon: './icons/icon-192.png',
          data: { url: location.hash || '#/' },
        })).catch(() => {});
      }
    }

    async function accept(s) {
      if (s.stopRing) { s.stopRing(); s.stopRing = null; }
      s.status('Connexion…');
      s.acts(roundBtn('hang', 'phone', 'Raccrocher', () => hangup()));
      try {
        s.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const pc = peerConnection(s);
        await pc.setRemoteDescription({ type: 'offer', sdp: s.offer });
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered(pc);
        if (session !== s) return;
        await req('POST', '/talk/call', { action: 'answer', id: s.id, sdp: pc.localDescription.sdp });
        s.answered = true;
        inCallButtons(s);
        schedule();
      } catch (err) {
        try { await req('POST', '/talk/call', { action: 'decline', id: s.id }); } catch { /* déjà terminé */ }
        closeSession(s, err.status ? err.message : micError(err));
      }
    }

    function closeSession(s, text) {
      if (!s || s.closed) return;
      s.closed = true;
      if (s.stopRing) s.stopRing();
      clearInterval(s.ticker);
      if (s.pc) { try { s.pc.close(); } catch { /* déjà fermé */ } }
      if (s.stream) s.stream.getTracks().forEach((t) => t.stop());
      s.status(text || 'Appel terminé');
      s.acts();
      setTimeout(() => s.box.remove(), text && text.length > 30 ? 3500 : 1600);
      if (session === s) session = null;
    }

    async function hangup(text) {
      const s = session;
      if (!s) return;
      if (s.id) {
        try { await req('POST', '/talk/call', { action: s.dir === 'in' && !s.answered ? 'decline' : 'end', id: s.id }); } catch { /* déjà terminé */ }
      }
      closeSession(s, text || (s.started ? `Appel terminé · ${mmss(Math.round((Date.now() - s.started) / 1000))}` : 'Appel annulé'));
    }

    // État de l'appel vu par le serveur à chaque actualisation.
    function onCall(c) {
      serverCall = c;
      const s = session;
      if (!s) {
        if (c && c.from === 'peer' && c.state === 'ringing' && c.offer) incoming(c);
        return;
      }
      if (!s.id) return; // offre en préparation
      if (!c || c.id !== s.id) { closeSession(s, 'Appel terminé'); return; }
      if (c.state === 'ended') {
        const text = s.dir === 'in' && !s.answered ? 'Appel manqué'
          : c.reason === 'missed' && !presence.online ? 'Pas de réponse : écrivez un message, il le verra en revenant.' : END_TEXT[c.reason] || 'Appel terminé';
        closeSession(s, text);
        return;
      }
      if (s.dir === 'out' && c.state === 'active' && c.answer && !s.answered) {
        s.answered = true;
        s.status('Connexion…');
        s.pc.setRemoteDescription({ type: 'answer', sdp: c.answer }).catch(() => hangup('Appel impossible : réessayez.'));
      }
    }

    // Retour du réseau : on actualise et on envoie les messages en attente sans attendre.
    const onOnline = () => { clearTimeout(timer); poll(); };
    global.addEventListener('online', onOnline);

    function stop() {
      if (stopped) return;
      stopped = true;
      global.removeEventListener('online', onOnline);
      clearTimeout(timer);
      if (session) hangup();
      if (chat) { chat.remove(); chat = null; }
    }

    // Client : notifications déjà autorisées sur ce téléphone → abonnement discret pour cette commande.
    if (role === 'CUSTOMER' && pushPath && 'Notification' in global && Notification.permission === 'granted' && 'serviceWorker' in navigator && 'PushManager' in global) {
      subscribePush(false).catch(() => {});
    }
    poll();
    return {
      openChat, call: startCall, stop,
      get unread() { return unread(); },
      get open() { return open; },
    };
  }

  // Relève discrète, hors de l'écran de suivi (accueil, menus, commandes…) : les messages de l'autre
  // arrivent sur ce téléphone (l'autre voit « Reçu »), sans être marqués lus et sans appel ouvert ici.
  // onUpdate({ unread, fresh, peer, call, open, status }) : fresh = ses messages arrivés depuis la
  // relève précédente (à la première, ceux qui ne sont pas encore lus). onEnd() : commande terminée.
  function watch({ role, base, auth, onUpdate = () => {}, onEnd = () => {} }) {
    const key = `we_talk_seen_${role}_${base.replace(/[^\w]/g, '_')}`;
    const seen = () => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
    const peerIds = [];
    let lastId = 0;
    let timer = null;
    let stopped = false;
    async function poll() {
      if (stopped) return;
      let wait = POLL_MS;
      try {
        const res = await fetch(`${base}/talk?after=${lastId}`, { cache: 'no-store', headers: auth() });
        if (res.status === 404) { stopped = true; onEnd(); return; }
        const r = await res.json();
        if (res.ok && !stopped) {
          const first = lastId === 0;
          const fresh = [];
          for (const m of r.messages || []) {
            lastId = Math.max(lastId, m.id);
            if (m.mine) continue;
            peerIds.push(m.id);
            if (!first || m.id > seen()) fresh.push(m);
          }
          const read = seen();
          onUpdate({ unread: peerIds.filter((id) => id > read).length, fresh, peer: r.peer || null, call: r.call || null, open: r.open, status: r.status });
          if (['DELIVERED', 'REFUSED', 'CANCELLED'].includes(r.status)) { stopped = true; onEnd(); return; }
          if (!r.open) wait = 15000; // pas encore de livreur : relève plus espacée
        }
      } catch { wait = 6000; /* pas de réseau : on réessaie */ }
      if (!stopped) timer = setTimeout(poll, wait);
    }
    poll();
    return { stop() { stopped = true; clearTimeout(timer); } };
  }

  global.WETalk = { create, watch };
}(window));
