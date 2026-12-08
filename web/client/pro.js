'use strict';

// Espaces professionnels de l'application Winged Eats : restaurateur et livreur.
// Chargé seulement quand on ouvre « Compte → Mon restaurant » ou « Compte → Livrer avec Winged Eats »
// (#/pro/restaurant, #/pro/livreur). Chaque espace s'affiche dans un conteneur aux styles isolés
// (pro.css : .pro-r pour le restaurateur, .pro-c pour le livreur).

(function attach(global) {
  // Sonnerie et vibration quand l'application est ouverte : nouvelle commande ou nouvelle course.
  // Téléphone réglé sur « moins d'animations » : tout s'affiche directement.
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function ring() {
    try { if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 300]); } catch { /* pas de vibreur */ }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = ring.ctx || (ring.ctx = new Ctx());
      [0, 0.35, 0.7].forEach((t) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.28);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + t);
        o.stop(ctx.currentTime + t + 0.3);
      });
    } catch { /* son indisponible */ }
  }

  // Notifications du téléphone, même application fermée (Web Push). Renvoie l'abonnement à enregistrer.
  const urlB64 = (v) => Uint8Array.from(atob((v + '='.repeat((4 - (v.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function pushSubscription(server) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      throw new Error('Ce navigateur ne permet pas les notifications. Sur iPhone, ajoutez d’abord l’application à l’écran d’accueil.');
    }
    const key = await (await fetch(`${server}/api/push/key`)).json();
    if (!key.enabled) throw new Error('Les notifications ne sont pas encore activées sur le serveur Winged Eats.');
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications refusées : autorisez-les dans les réglages du navigateur.');
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(key.public_key) });
    return sub.toJSON();
  }
  const pushOn = (flag) => { try { return localStorage.getItem(flag) === '1' && 'Notification' in window && Notification.permission === 'granted'; } catch { return false; } };

  // ===================================================================
  // Bilans et historique (restaurateur et livreur)
  // ===================================================================
  // Bilans par jour (14 derniers jours), par semaine (12), par mois (12) ou par année (toutes) : une seule
  // mesure à la fois dans les barres (le montant, ou le nombre de commandes), les totaux de la période
  // affichée et depuis le début ; on remonte dans le temps avec ‹. Sous les barres, les commandes passées
  // de la période (ou de la barre touchée), page par page.
  const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const GROUPS = [['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année']];
  const dayOf = (s) => new Date(`${String(s).slice(0, 10)}T00:00:00Z`);
  const shortDay = (s) => { const d = dayOf(s); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
  const longDay = (s) => { const d = dayOf(s); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  // Date et heure d'une commande (la base est en UTC, l'heure de Ouagadougou).
  const whenOf = (s) => { const d = new Date(String(s).replace(' ', 'T') + 'Z'); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} · ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
  function periodName(p, group) {
    const d = dayOf(p.start);
    if (group === 'day') return longDay(p.start);
    if (group === 'week') return `Semaine du ${shortDay(p.start)} au ${shortDay(p.end)}`;
    if (group === 'month') return `${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    return `Année ${p.key}`;
  }
  function tickName(p, group) {
    const d = dayOf(p.start);
    if (group === 'day') return String(d.getUTCDate());
    if (group === 'week') return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
    if (group === 'month') return MONTHS[d.getUTCMonth()].replace('.', '');
    return p.key;
  }
  function windowName(data) {
    const a = data.periods[0];
    const b = data.periods[data.periods.length - 1];
    if (data.group === 'year') return a.key === b.key ? `Année ${a.key}` : `${a.key} – ${b.key}`;
    if (data.group === 'month') { const x = dayOf(a.start); const y = dayOf(b.start); return `${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()} – ${MONTHS[y.getUTCMonth()]} ${y.getUTCFullYear()}`; }
    return `${shortDay(a.start)} – ${longDay(b.end)}`;
  }
  // Haut de l'échelle : un nombre rond (1, 2, 2,5 ou 5 × 10ⁿ) au-dessus de la plus grande barre.
  function niceMax(v) {
    if (!(v > 0)) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= v);
  }
  function mk(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return node;
  }
  // put(élément, …enfants) : défini plus bas (candidatures), partagé.

  // api(chemin) : requête de l'espace (restaurateur ou livreur). measures : [{ key, label, format }]
  // (la première est affichée d'abord). tiles(totaux) : [[libellé, valeur], …]. row(commande) : une ligne
  // de l'historique. Renvoie l'élément, avec refresh() pour le recharger.
  function statsPanel({ api, title, measures, tiles, row, allTime, listTitle, empty }) {
    const state = { group: 'day', offset: 0, measure: measures[0].key, picked: null, data: null, list: [], next: null, seq: 0 };
    const head = mk('div', { class: 'stx-head' });
    const nav = mk('div', { class: 'stx-nav' });
    const tilesBox = mk('div', { class: 'stx-tiles' });
    const switchBox = mk('div', { class: 'stx-measure', role: 'group', 'aria-label': 'Mesure affichée' });
    const chart = mk('div', { class: 'stx-chart' });
    const since = mk('p', { class: 'stx-since' });
    const listHead = mk('div', { class: 'stx-list-head' });
    const listBox = mk('ul', { class: 'stx-list' });
    const more = mk('div', { class: 'stx-more' });
    const root = mk('section', { class: 'stx', 'aria-label': title },
      mk('h2', { class: 'stx-title', text: title }), head, nav, tilesBox, switchBox, chart, since, listHead, listBox, more);

    function paintHead() {
      put(head, mk('div', { class: 'stx-groups', role: 'group', 'aria-label': 'Période' }, GROUPS.map(([g, label]) => mk('button', {
        type: 'button', class: state.group === g ? 'on' : '', 'aria-pressed': String(state.group === g),
        onclick: () => { if (state.group !== g) { state.group = g; state.offset = 0; state.picked = null; load(); } },
      }, label))));
      put(switchBox, measures.map((m) => mk('button', {
        type: 'button', class: state.measure === m.key ? 'on' : '', 'aria-pressed': String(state.measure === m.key),
        onclick: () => { state.measure = m.key; paintHead(); paintChart(); },
      }, m.label)));
    }
    function paintNav() {
      const d = state.data;
      if (!d || d.group === 'year') { put(nav); return; }
      put(nav,
        mk('button', { type: 'button', class: 'stx-arrow', 'aria-label': 'Période précédente', disabled: !d.has_older, onclick: () => { state.offset += 1; state.picked = null; load(); } }, '‹'),
        mk('span', { class: 'stx-window', text: windowName(d) }),
        mk('button', { type: 'button', class: 'stx-arrow', 'aria-label': 'Période suivante', disabled: state.offset === 0, onclick: () => { state.offset -= 1; state.picked = null; load(); } }, '›'));
    }
    function paintTiles() {
      const d = state.data;
      const p = state.picked === null ? null : d.periods[state.picked];
      const list = tiles(p || d.totals);
      tilesBox.className = `stx-tiles n${list.length}`;
      put(tilesBox, list.map(([label, value]) => mk('div', { class: 'stx-tile' }, mk('small', { text: label }), mk('b', { text: value }))));
      put(since, allTime(d.all_time), d.first_at ? ` · depuis le ${longDay(d.first_at)}` : '');
    }
    function paintChart() {
      const d = state.data;
      if (!d) return;
      const m = measures.find((x) => x.key === state.measure);
      const values = d.periods.map((p) => Number(p[m.key]) || 0);
      const top = niceMax(Math.max(...values));
      const hot = state.picked !== null ? state.picked : values.some((v) => v > 0) ? values.indexOf(Math.max(...values)) : -1;
      const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      put(chart,
        mk('div', { class: 'stx-axis', 'aria-hidden': 'true' }, mk('span', { text: m.format(top) }), mk('span', { text: '0' })),
        mk('div', { class: `stx-bars g-${d.group}${state.picked !== null ? ' picking' : ''}` },
          d.periods.map((p, i) => {
            const v = values[i];
            const h = v > 0 ? Math.max(2, (v / top) * 100) : 0;
            return mk('button', {
              type: 'button', class: i === state.picked ? 'stx-col on' : 'stx-col',
              'aria-pressed': String(i === state.picked), 'aria-label': `${periodName(p, d.group)} : ${m.format(v)}`,
              onclick: () => { state.picked = state.picked === i ? null : i; paintTiles(); paintChart(); loadList(true); },
            },
            mk('span', { class: 'stx-slot' },
              i === hot && v > 0 ? mk('span', { class: `stx-val${i < 2 ? ' l' : i > d.periods.length - 3 ? ' r' : ''}`, style: `bottom:${h}%`, text: m.format(v) }) : null,
              mk('span', { class: 'stx-bar', style: `height:${h}%;${animate ? `--i:${i}` : 'animation:none'}` })),
            mk('span', { class: 'stx-x', text: tickName(p, d.group) }));
          })),
        values.every((v) => v === 0) ? mk('p', { class: 'stx-empty', text: empty }) : null);
    }
    function paintList() {
      const d = state.data;
      const p = state.picked === null ? null : d.periods[state.picked];
      put(listHead, mk('h3', { text: listTitle }), mk('span', { text: p ? periodName(p, d.group) : windowName(d) }));
      put(listBox, state.list.length ? state.list.map(row) : mk('li', { class: 'stx-none', text: 'Aucune commande terminée sur cette période.' }));
      put(more, state.next ? mk('button', { type: 'button', class: 'stx-more-btn', onclick: () => loadList(false) }, 'Voir plus') : null);
    }
    async function loadList(reset) {
      const seq = ++state.seq;
      const d = state.data;
      const p = state.picked === null ? null : d.periods[state.picked];
      const q = new URLSearchParams({ from: p ? p.start : d.from, to: p ? p.end : d.to, limit: '20' });
      if (!reset && state.next) q.set('before', String(state.next));
      if (reset) { state.list = []; state.next = null; put(listBox, mk('li', { class: 'stx-none', text: 'Chargement…' })); put(more); }
      try {
        const r = await api(`/history?${q}`);
        if (seq !== state.seq) return;
        state.list = reset ? r.orders : state.list.concat(r.orders);
        state.next = r.next_before;
        paintList();
      } catch (err) {
        if (seq !== state.seq) return;
        put(listBox, mk('li', { class: 'stx-none', text: err.message }));
      }
    }
    async function load() {
      const seq = ++state.seq;
      paintHead();
      put(chart, mk('div', { class: 'stx-loading', text: 'Chargement du bilan…' }));
      try {
        const data = await api(`/stats?group=${state.group}&offset=${state.offset}`);
        if (seq !== state.seq) return;
        state.data = data;
        paintNav();
        paintTiles();
        paintChart();
        loadList(true);
      } catch (err) {
        if (seq !== state.seq) return;
        put(chart, mk('div', { class: 'stx-loading' }, err.message, ' ', mk('button', { type: 'button', class: 'stx-more-btn', onclick: () => load() }, 'Réessayer')));
      }
    }
    root.refresh = () => load();
    paintHead();
    load();
    return root;
  }

  // ===================================================================
  // Candidature envoyée depuis ce téléphone (« Inscrire mon restaurant », « Devenir livreur »)
  // ===================================================================
  // Sa réponse s'affiche sur l'écran de connexion de l'espace. Acceptée : le code de connexion arrive
  // ici, une seule fois, et ouvre l'espace.
  const JOIN_SERVER = location.hostname.endsWith('github.io') ? 'https://winged-eats-1.onrender.com' : '';
  const joinGet = () => { try { return JSON.parse(localStorage.getItem('we_join') || '{}') || {}; } catch { return {}; } };
  function joinForget(kind) {
    const all = joinGet();
    delete all[kind];
    try { localStorage.setItem('we_join', JSON.stringify(all)); } catch { /* navigation privée */ }
  }
  async function joinCall(path, token) {
    let res;
    try {
      res = await fetch(`${JOIN_SERVER}/api/applications${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
    } catch { throw new Error('Connexion impossible. Vérifiez votre réseau.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Erreur, réessayez.'), { status: res.status });
    return data;
  }
  const joinDate = (s) => new Date(`${String(s).replace(' ', 'T')}Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const joinTel = (p) => { const m = /^\+226(\d{8})$/.exec(String(p || '')); return m ? `+226 ${m[1].match(/\d{2}/g).join(' ')}` : String(p || ''); };
  const put = (node, ...children) => { node.replaceChildren(...children.flat(Infinity).filter(Boolean)); return node; };

  // Sans candidature : invitation à s'inscrire. Avec : son état. h fabrique les éléments de l'espace,
  // I ses icônes ; onCode(code) reçoit le code du compte accepté ; rerender redessine l'écran.
  function joinPanel({ kind, h, I, onCode, rerender }) {
    const r = kind === 'RESTAURANT';
    const formHash = r ? '#/inscription/restaurant' : '#/inscription/livreur';
    const saved = joinGet()[kind];
    if (!saved) {
      return h('div', { class: 'join-cta' },
        h('span', { class: 'join-cta-ic' }, I(r ? 'store' : 'moto')),
        h('span', { class: 'grow' }, h('b', { text: r ? 'Pas encore partenaire ?' : 'Pas encore livreur ?' }),
          h('small', { text: r ? 'Inscrivez votre restaurant en 2 minutes.' : 'Envoyez votre candidature en 2 minutes.' })),
        h('a', { class: 'join-cta-btn', href: formHash }, r ? 'Inscrire mon restaurant' : 'Devenir livreur'));
    }
    const box = h('div', { class: 'join-status', 'aria-live': 'polite' }, h('p', { class: 'join-st-load', text: 'Vérification de votre candidature…' }));
    const restart = () => { joinForget(kind); location.hash = formHash; };
    const forget = () => { joinForget(kind); rerender(); };
    const card = (tone, icon, title, text, ...actions) => h('div', { class: `join-st ${tone}` },
      h('div', { class: 'join-st-head' }, h('span', { class: 'join-st-ic' }, I(icon)), h('b', { text: title })),
      text ? h('p', { text }) : null,
      actions.length ? h('div', { class: 'join-st-acts' }, actions) : null);
    const btn = (label, onclick, cls = 'join-st-btn') => h('button', { type: 'button', class: cls, onclick }, label);
    joinCall('/status', saved.token).then((a) => {
      if (a.code) { onCode(a.code, a); return; }
      if (a.status === 'PENDING') {
        put(box, card('wait', 'clock', 'Candidature en cours d’examen',
          `Envoyée le ${joinDate(a.created_at)}. Winged Eats vous appelle au ${joinTel(a.phone)} pour vérifier vos informations. Revenez ici : votre code de connexion apparaîtra tout seul.`,
          btn('Actualiser', rerender),
          btn('Retirer ma candidature', async (e) => {
            if (!window.confirm('Retirer votre candidature ? Vous pourrez en envoyer une nouvelle.')) return;
            const b = e.currentTarget;
            b.disabled = true;
            try { await joinCall('/withdraw', saved.token); } catch (err) { if (err.status !== 404) { window.alert(err.message); b.disabled = false; return; } }
            forget();
          }, 'join-st-link')));
      } else if (a.status === 'APPROVED') {
        put(box, card('ok', 'check', 'Candidature acceptée', 'Votre code de connexion vous a déjà été remis. Saisissez-le pour ouvrir votre espace.',
          btn('Ne plus afficher', forget, 'join-st-link')));
      } else {
        put(box, card('no', 'x', 'Candidature non retenue', a.reason ? `Motif : ${a.reason}` : 'Winged Eats ne peut pas donner suite pour le moment.',
          btn('Nouvelle candidature', restart), btn('Fermer', forget, 'join-st-link')));
      }
    }).catch((err) => {
      if (err.status === 404) {
        put(box, card('no', 'info', 'Candidature introuvable',
          'Elle n’existe plus sur le serveur : elle a été retirée, ou le serveur de test a été remis à zéro. Renvoyez-la.',
          btn('Renvoyer ma candidature', restart), btn('Fermer', forget, 'join-st-link')));
        return;
      }
      put(box, card('wait', 'info', 'Candidature envoyée', err.message, btn('Réessayer', rerender)));
    });
    return box;
  }

  // Compte accepté : le code est déjà enregistré sur ce téléphone ; on le montre une fois pour qu'il
  // soit noté (connexion sur un autre téléphone).
  function joinWelcome({ kind, h, I, code, name, onOpen }) {
    const r = kind === 'RESTAURANT';
    return h('div', { class: 'join-welcome' },
      h('span', { class: 'jw-burst', 'aria-hidden': 'true' }, I('check')),
      h('h1', { text: 'Bienvenue chez Winged Eats !' }),
      h('p', { text: r ? `Le compte de « ${name} » est prêt.` : `Votre compte livreur est prêt, ${name}.` }),
      h('div', { class: 'jw-code' }, h('small', { text: 'Votre code de connexion' }), h('b', { text: code })),
      h('p', { class: 'jw-note', text: 'Notez-le dans un endroit sûr : il sert à vous connecter sur un autre téléphone. Il ne sera plus affiché. Ne le partagez pas.' }),
      h('button', { type: 'button', class: 'jw-open', onclick: onOpen }, r ? 'Ouvrir mon restaurant' : 'Ouvrir mon espace livreur'));
  }

  // ===================================================================
  // Espace restaurateur
  // ===================================================================
  const restaurantSpace = (() => {
    // Les messages s'affichent dans l'espace pro, avec ses propres styles.
    const toastHost = () => root.querySelector(':scope > .toasts') || root.appendChild(Object.assign(document.createElement('div'), { className: 'toasts' }));


    // =====================================================================
    // Winged Eats · espace restaurateur
    // =====================================================================

    let root = null;
    const KEY = 'we_partner_code';
    const POLL_MS = 5000;

    // Transitions proposées au restaurateur (le serveur reste seul juge : 409 si invalide).
    const ACTIONS = {
      PENDING: [['REFUSED', 'Refuser', 'danger', true], ['ACCEPTED', 'Accepter', 'main', false]],
      ACCEPTED: [['CANCELLED', 'Annuler', 'danger', true], ['PREPARING', 'Lancer la préparation', 'main', false]],
      PREPARING: [['READY', 'Marquer comme prête', 'main', false]],
      READY: [['DELIVERED', 'Remise au livreur / client', 'main', false]],
    };
    // Libellé de la remise selon le mode : au livreur (livraison) ou au client au comptoir (retrait).
    const HANDOVER = { DELIVERY: 'Remise au livreur', PICKUP: 'Remise au client (comptoir)' };
    const isPickup = (o) => o.fulfillment === 'PICKUP';
    const STATUS_LABEL = {
      PENDING: ['Nouvelle', 'warn'],
      ACCEPTED: ['Acceptée', 'ok'],
      PREPARING: ['En préparation', 'ok'],
      READY: ['Prête', 'ok'],
      IN_DELIVERY: ['En livraison', 'ok'],
      DELIVERED: ['Remise', 'ok'],
      REFUSED: ['Refusée', 'bad'],
      CANCELLED: ['Annulée', 'bad'],
    };
    const CONFIRM = {
      REFUSED: ['Refuser cette commande ?', 'Le client verra que sa commande a été refusée.', 'Refuser la commande'],
      CANCELLED: ['Annuler cette commande ?', 'La commande déjà acceptée sera annulée pour le client.', 'Annuler la commande'],
    };

    const ICONS = {
      phone: '<path d="M5.5 4h3.2l1.8 4.6-2.2 1.4a11 11 0 0 0 5.7 5.7l1.4-2.2 4.6 1.8v3.2a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3.5 6.2a2 2 0 0 1 2-2.2z"/>',
      pin: '<path d="M12 21s-6.5-5.8-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
      note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4M8.5 9h7M8.5 12.5h4"/>',
      logout: '<path d="M14.5 4.5h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3M10 16.5 5.5 12 10 7.5M5.5 12H15"/>',
      refresh: '<path d="M19.5 11A7.5 7.5 0 0 0 6 6.5L4 8.5M4 4v4.5h4.5"/><path d="M4.5 13A7.5 7.5 0 0 0 18 17.5l2-2M20 20v-4.5h-4.5"/>',
      bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>',
      flame: '<path d="M12 21c-3.9 0-6.8-2.6-6.8-6.3 0-3.4 2.5-5.4 3.9-8.3.5 1.9 1.5 2.9 2.5 3.4.4-2.6 1.4-5 3.9-6.3-.5 2.9 3.3 5.4 3.3 11.2 0 3.7-2.9 6.3-6.8 6.3z"/>',
      bag: '<path d="M5 8h14l-1.1 11.6a1.5 1.5 0 0 1-1.5 1.4H7.6a1.5 1.5 0 0 1-1.5-1.4L5 8z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
      cash: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/>',
      lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
      alert: '<path d="M12 3.5 2.5 20h19L12 3.5z"/><path d="M12 10v4.5M12 17.5v.01"/>',
      moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
      check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
      arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
      trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
      chart: '<path d="M5 20v-8M11 20V5M17 20v-5M3 20h18"/>',
    };

    let timer = null;
    let tab = 'orders';
    let restaurant = null;
    let shell = null;
    let showAllDone = false;
    let loadOrders = () => {};

    // ---------------------------------------------------------------------
    // Utilitaires
    // ---------------------------------------------------------------------

    const NBSP = ' ';
    const fmt = (n) => `${Number(n).toLocaleString('fr-FR').replace(/\s/g, NBSP)}${NBSP}FCFA`;
    const displayName = (name) => String(name || '').replace(/\s*\(démo\)\s*$/i, '');
    const isDemo = (name) => /\(démo\)\s*$/i.test(String(name || ''));
    const orderDate = (s) => new Date(String(s).replace(' ', 'T') + 'Z');
    const prettyPhone = (p) => {
      const m = /^\+226(\d{8})$/.exec(String(p || '').replace(/\s/g, ''));
      return m ? `+226 ${m[1].match(/\d{2}/g).join(' ')}` : String(p || '');
    };

    function ago(s) {
      const min = Math.max(0, Math.round((Date.now() - orderDate(s).getTime()) / 60000));
      if (min < 1) return "à l'instant";
      if (min < 60) return `il y a ${min} min`;
      return `à ${orderDate(s).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    }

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
      for (const c of children.flat(Infinity)) {
        if (c === null || c === undefined || c === false) continue;
        node.append(c instanceof Node ? c : document.createTextNode(String(c)));
      }
      return node;
    }

    // replaceChildren n'aplatit pas les tableaux et écrirait « null » : on passe par fill().
    function fill(node, ...children) {
      node.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
      return node;
    }

    function svg(viewBox, markup, cls) {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', viewBox);
      s.setAttribute('aria-hidden', 'true');
      if (cls) s.setAttribute('class', cls);
      s.innerHTML = markup; // contenu statique uniquement
      return s;
    }
    const icon = (name) => svg('0 0 24 24', ICONS[name] || '', 'i');
    // Logo de la maquette : carré or, aile rouge.
    const logoMark = () => svg('0 0 64 64', `<rect width="64" height="64" rx="18" fill="#F6B21B"/><path d="M10 38c8-15 24-25 44-26-7 4-12 8-15 12 7-3 13-3 18-2-8 4-14 8-17 13 5-1 10 0 13 3-12 5-27 8-36 6-4-1-7-3-7-6z" fill="#E0362A"/><path d="M10 38c10 1 22-1 32-6" stroke="#B8231A" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="17" cy="45" r="3.2" fill="#2A1712"/>`);
    function initials(name) {
      const stop = ['chez', 'maquis', 'restaurant', 'resto'];
      const w = displayName(name).split(/[\s'’-]+/).filter((x) => x && !stop.includes(x.toLowerCase()));
      return (w.slice(0, 2).map((x) => x[0]).join('') || 'WE').toUpperCase();
    }

    const alertBox = (message) => el('div', { class: 'alert', role: 'alert' }, icon('alert'), el('span', { text: message }));

    function toast(message, ic = 'check') {
      const t = el('div', { class: 'toast', role: 'status' }, icon(ic), el('span', { text: message }));
      toastHost().append(t);
      setTimeout(() => t.remove(), 2800);
    }

    function confirmModal(title, text, okLabel) {
      return new Promise((resolve) => {
        const prev = document.activeElement;
        let bg = null;
        const onKey = (e) => { if (e.key === 'Escape') done(false); };
        function done(v) {
          bg.remove();
          document.removeEventListener('keydown', onKey);
          if (prev && prev.isConnected) prev.focus();
          resolve(v);
        }
        const okBtn = el('button', { class: 'btn block lg dark', type: 'button', onclick: () => done(true) }, okLabel);
        bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) done(false); } },
          el('div', { class: 'modal', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title },
            el('h2', { text: title }),
            el('p', { text }),
            el('div', { class: 'acts' }, okBtn,
              el('button', { class: 'btn block lg ghost', type: 'button', onclick: () => done(false) }, 'Retour'))));
        document.addEventListener('keydown', onKey);
        root.append(bg);
        okBtn.focus();
      });
    }

    function stopTimer() {
      if (timer) clearInterval(timer);
      timer = null;
    }

    // Même serveur que l'application client : le site lui-même, ou le serveur Render depuis GitHub Pages.
    const API_SERVER = location.hostname.endsWith('github.io') ? 'https://winged-eats-1.onrender.com' : '';

    async function api(path, options = {}) {
      const code = localStorage.getItem(KEY);
      let res;
      try {
        res = await fetch(`${API_SERVER}/api/partner${path}`, {
          ...options,
          headers: {
            'Content-Type': 'application/json',
            ...(code ? { Authorization: `Bearer ${code}` } : {}),
          },
          body: options.body ? JSON.stringify(options.body) : undefined,
        });
      } catch {
        throw new Error('Connexion impossible. Vérifiez votre réseau.');
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && path !== '/login') {
        logout();
        throw new Error('Session expirée, reconnectez-vous.');
      }
      if (!res.ok) throw new Error(data.error || 'Erreur réseau, réessayez');
      return data;
    }

    // ---------------------------------------------------------------------
    // Connexion
    // ---------------------------------------------------------------------

    function logout() {
      stopTimer();
      localStorage.removeItem(KEY);
      restaurant = null;
      shell = null;
      document.title = 'Winged Eats · Restaurateur';
      renderLogin();
    }

    function renderLogin(message) {
      stopTimer();
      const input = el('input', {
        id: 'code', name: 'code', class: 'code-input', required: true, autocomplete: 'off', autocapitalize: 'characters',
        spellcheck: 'false', maxlength: 16, placeholder: 'XXXXXXXX', 'aria-describedby': 'code-help',
      });
      const errorSlot = el('div', null, message ? alertBox(message) : null);
      const submit = el('button', { class: 'btn block lg', type: 'submit', style: 'margin-top:14px' }, 'Se connecter', icon('arrowRight'));
      const form = el('form', {
        onsubmit: async (e) => {
          e.preventDefault();
          submit.disabled = true;
          try {
            const code = input.value.trim();
            localStorage.setItem(KEY, code);
            restaurant = await api('/login', { method: 'POST', body: { code } });
            joinForget('RESTAURANT');
            start();
          } catch (err) {
            localStorage.removeItem(KEY);
            fill(errorSlot, alertBox(err.message));
            submit.disabled = false;
            input.select();
          }
        },
      },
        el('label', { class: 'lbl', for: 'code' }, 'Code partenaire'),
        input,
        errorSlot,
        submit);
      // Candidature envoyée depuis ce téléphone : son état d'abord. Sinon, invitation à s'inscrire.
      const pending = Boolean(joinGet().RESTAURANT);
      const join = joinPanel({ kind: 'RESTAURANT', h: el, I: window.WETrack.icon, onCode: welcome, rerender: () => renderLogin() });

      fill(root, el('div', { class: 'login' },
        el('section', { class: 'login-hero' },
          el('div', { class: 'logo' }, logoMark(), el('b', null, 'Winged ', el('span', { style: 'color:var(--gold-500)', text: 'Eats' }))),
          el('div', null, el('span', { class: 'eyebrow', text: 'Espace restaurateur' })),
          el('p', { text: 'Recevez les commandes, suivez la préparation et gérez vos ruptures en temps réel.' })),
        el('section', { class: 'login-card' },
          el('a', { class: 'sublink', href: '#/account', style: 'display:inline-block;margin-bottom:10px' }, '← Retour au compte'),
          pending ? join : null,
          el('h1', { text: 'Connexion' }),
          el('p', { id: 'code-help', text: 'Saisissez le code à 8 caractères remis lors de votre inscription.' }),
          form,
          pending ? null : join,
          el('div', { class: 'login-foot' }, icon('lock'), el('span', { text: 'Le code reste sur ce téléphone jusqu’à la déconnexion. Ne le partagez pas.' })))));
      if (!pending) input.focus();
    }

    // Candidature acceptée : le code arrive sur ce téléphone, il ouvre l'espace.
    function welcome(code, application) {
      try { localStorage.setItem(KEY, code); } catch { /* navigation privée : le code reste affiché */ }
      joinForget('RESTAURANT');
      fill(root, el('div', { class: 'login' }, el('section', { class: 'login-card join-card' }, joinWelcome({
        kind: 'RESTAURANT', h: el, I: window.WETrack.icon, code, name: application.name,
        onOpen: async (e) => {
          e.currentTarget.disabled = true;
          try { restaurant = await api('/login', { method: 'POST', body: { code } }); start(); }
          catch (err) { renderLogin(err.message); }
        },
      }))));
    }

    // ---------------------------------------------------------------------
    // Tableau de bord
    // ---------------------------------------------------------------------

    // Application du restaurateur : barre du haut (logo, nom, Ouvert / Fermé), onglets Commandes, Menu,
    // Restaurant ; en bas sur téléphone, à gauche sur tablette.
    const AI = window.WETrack.icon;
    function start() {
      showAllDone = false;
      const name = displayName(restaurant.name);
      const openSwitch = el('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': 'true', disabled: true },
        el('span', { class: 'track' }), el('span', { class: 'lbl', text: '…' }));
      const tabs = el('nav', { class: 'rx-tabs', 'aria-label': 'Espace restaurateur' });
      const content = el('main', { class: 'wrap rx-main' });
      const mark = el('span', { class: 'lsq rx-logo', 'aria-hidden': 'true', text: initials(restaurant.name) });
      shell = { openSwitch, tabs, content, mark, isOpen: null, pending: 0, loadedOnce: false };

      fill(root, el('div', { class: 'rx' },
        el('header', { class: 'topbar rx-top' },
          el('div', { class: 'topbar-row' },
            mark,
            el('div', { class: 'who' },
              el('small', { text: 'Espace restaurateur' }),
              el('b', null, name, isDemo(restaurant.name) ? el('span', { class: 'demo-chip', text: 'Démo' }) : null)),
            openSwitch)),
        content,
        tabs));

      openSwitch.addEventListener('click', async () => {
        if (shell.isOpen === null) return;
        const next = !shell.isOpen;
        if (!next) {
          const ok = await confirmModal('Fermer le restaurant ?', 'Les clients ne pourront plus commander tant que vous ne rouvrez pas.', 'Fermer le restaurant');
          if (!ok) return;
        }
        openSwitch.disabled = true;
        try {
          await api('/restaurant', { method: 'PATCH', body: { is_open: next } });
          paintOpen(next);
          toast(next ? 'Restaurant ouvert : les commandes arrivent' : 'Restaurant fermé aux commandes', next ? 'check' : 'moon');
          if (tab === 'orders') loadOrders();
        } catch (err) {
          toast(err.message, 'alert');
        } finally {
          if (shell) openSwitch.disabled = false;
        }
      });

      // Tablette : la barre latérale se place juste sous la barre du haut, quelle que soit sa hauteur
      // (zone de l'heure et de la batterie sur iPad, texte agrandi…).
      const head = root.querySelector('.rx-top');
      const measure = () => root.querySelector('.rx')?.style.setProperty('--rx-head', `${head.offsetHeight}px`);
      measure();
      if (window.ResizeObserver) { shell.headObserver = new ResizeObserver(measure); shell.headObserver.observe(head, { box: 'border-box' }); }
      window.addEventListener('resize', measure);
      shell.unmeasure = () => window.removeEventListener('resize', measure);

      paintLogo();
      renderTabs();
      showTab(tab);
    }

    // Logo du restaurant dans la barre du haut (sinon ses initiales).
    async function paintLogo(url) {
      if (url === undefined) { try { url = (await api('/menu')).logo_url; } catch { return; } }
      if (!shell) return;
      fill(shell.mark, url ? el('img', { src: `${API_SERVER}${url}`, alt: '' }) : document.createTextNode(initials(restaurant.name)));
      shell.mark.classList.toggle('has-img', Boolean(url));
    }

    // Tant que le restaurant est ouvert, l'écran reste allumé : si la page s'endort, les commandes ne sont
    // plus vues, et au bout de PARTNER_PRESENCE_MINUTES le restaurant apparaît fermé aux clients.
    let wakeLock = null;
    async function keepAwake(on) {
      try {
        if (on && !wakeLock && 'wakeLock' in navigator && document.visibilityState === 'visible') {
          wakeLock = await navigator.wakeLock.request('screen');
          wakeLock.addEventListener('release', () => { wakeLock = null; });
        } else if (!on && wakeLock) {
          await wakeLock.release();
          wakeLock = null;
        }
      } catch { /* navigateur sans cette fonction, ou économie d'énergie */ }
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && shell && shell.isOpen) keepAwake(true); });

    function paintOpen(isOpen) {
      if (!shell) return;
      keepAwake(isOpen);
      shell.isOpen = isOpen;
      shell.openSwitch.disabled = false;
      shell.openSwitch.setAttribute('aria-checked', String(isOpen));
      shell.openSwitch.setAttribute('aria-label', isOpen ? 'Restaurant ouvert. Fermer aux commandes' : 'Restaurant fermé. Ouvrir aux commandes');
      fill(shell.openSwitch, el('span', { class: 'track' }), el('span', { class: 'lbl', text: isOpen ? 'Ouvert' : 'Fermé' }));
    }

    function renderTabs() {
      if (!shell) return;
      const tabBtn = (key, label, count, ic) => el('button', {
        class: tab === key ? 'on' : '', type: 'button', 'aria-current': tab === key ? 'page' : null,
        onclick: () => { if (tab !== key) { tab = key; renderTabs(); showTab(key); } },
      }, ic, el('span', { text: label }), count ? el('span', { class: 'cnt', text: String(count) }) : null);
      fill(shell.tabs, tabBtn('orders', 'Commandes', shell.pending, icon('bag')), tabBtn('menu', 'Menu', 0, icon('note')), tabBtn('history', 'Historique', 0, icon('chart')), tabBtn('restaurant', 'Restaurant', 0, AI('store')));
    }

    function showTab(key) {
      stopTimer();
      window.scrollTo({ top: 0 });
      if (key === 'menu') return renderMenu();
      if (key === 'history') return renderHistory();
      if (key === 'restaurant') return renderRestaurantTab();
      return renderOrders();
    }

    // ---------------------------------------------------------------------
    // Historique et bilans : commandes passées, chiffres par jour, semaine, mois, année
    // ---------------------------------------------------------------------

    const DONE_TEXT = { DELIVERED: 'Livrée', REFUSED: 'Refusée', CANCELLED: 'Annulée' };
    function renderHistory() {
      const n = (x) => Number(x).toLocaleString('fr-FR').replace(/\s/g, NBSP);
      fill(shell.content, statsPanel({
        api,
        title: 'Historique et bilans',
        measures: [{ key: 'revenue', label: 'Votre part', format: fmt }, { key: 'orders', label: 'Commandes', format: n }],
        tiles: (t) => [['Votre part', fmt(t.revenue)], ['Ventes livrées', fmt(t.sales)], ['Commandes', n(t.orders)], ['Refusées ou annulées', n(t.cancelled)]],
        allTime: (a) => `Depuis le début : ${fmt(a.revenue)} · ${n(a.orders)} commande${a.orders > 1 ? 's' : ''}`,
        listTitle: 'Commandes passées',
        empty: 'Aucune commande sur cette période.',
        row: (o) => el('li', { class: 'stx-row' },
          el('div', { class: 'grow' },
            el('b', { text: `n°${o.id} · ${o.customer_name}` }),
            el('small', { text: `${whenOf(o.created_at)} · ${o.items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}` })),
          el('div', { class: 'stx-amt' },
            el('b', { text: o.net_to_restaurant ? fmt(o.net_to_restaurant) : '—' }),
            el('span', { class: `stx-st s-${o.status}`, text: o.status === 'DELIVERED' && o.fulfillment === 'PICKUP' ? 'Retirée' : DONE_TEXT[o.status] || o.status }))),
      }));
    }

    // ---------------------------------------------------------------------
    // Commandes
    // ---------------------------------------------------------------------

    // Commande prête : remise au comptoir (retrait), au livreur Winged Eats qui l'a prise, ou au livreur du restaurant.
    function actionsFor(o) {
      if (o.status !== 'READY') return ACTIONS[o.status] || [];
      if (isPickup(o)) return [['DELIVERED', HANDOVER.PICKUP, 'main', false]];
      if (o.courier) return [['IN_DELIVERY', `Remettre à ${displayName(o.courier.name)}`, 'main', false]];
      return [['DELIVERED', 'Remise à votre livreur', 'main', false]];
    }

    const VEHICLE = { MOTO: 'moto', CAR: 'voiture' };
    function courierLine(o) {
      if (isPickup(o) || ['DELIVERED', 'REFUSED', 'CANCELLED', 'PENDING'].includes(o.status)) return null;
      const c = o.courier;
      if (c) {
        return el('div', { class: 'courier-line' }, icon('bag'),
          el('span', null, el('b', { text: `Livreur : ${displayName(c.name)}` }), ` · ${VEHICLE[c.vehicle] || ''} · `,
            el('a', { href: `tel:${String(c.phone).replace(/[^\d+]/g, '')}`, text: prettyPhone(c.phone) }),
            o.status === 'IN_DELIVERY' ? ' · en route vers le client' : ' · en route vers vous'));
      }
      if (o.searching_courier) {
        return el('div', { class: 'courier-line searching' }, icon('bell'),
          el('span', { text: 'Recherche d’un livreur Winged Eats… Vous pouvez aussi la confier à votre propre livreur.' }));
      }
      return null;
    }

    function orderCard(o, onChange) {
      const [label, cls] = STATUS_LABEL[o.status] || [o.status, ''];
      const pickup = isPickup(o);
      const actions = actionsFor(o).map(([next, text, variant, needsConfirm]) => el('button', {
        class: variant === 'main' ? 'btn lg main' : 'btn lg danger', type: 'button',
        onclick: async (e) => {
          const btn = e.currentTarget;
          if (needsConfirm) {
            const [t, txt, ok] = CONFIRM[next];
            if (!(await confirmModal(t, txt, ok))) return;
          }
          btn.disabled = true;
          try {
            await api(`/orders/${o.id}/status`, { method: 'POST', body: { status: next } });
            toast(`Commande n°${o.id} : ${STATUS_LABEL[next][0].toLowerCase()}`);
            onChange();
          } catch (err) {
            toast(err.message, 'alert');
            btn.disabled = false;
          }
        },
      }, text));
      const showPin = ['ACCEPTED', 'PREPARING', 'READY'].includes(o.status);
      const count = o.items.reduce((n, it) => n + it.quantity, 0);
      const tel = String(o.customer_phone || '').replace(/[^\d+]/g, '');

      return el('article', { class: `ocard s-${o.status}`, 'data-id': String(o.id), 'aria-label': `Commande ${o.id}, ${label}` },
        el('div', { class: 'in' },
          el('div', { class: 'o-head' },
            el('div', null,
              el('div', { class: 'num' }, el('span', { text: 'n°' }), String(o.id), ` · ${o.customer_name}`),
              el('small', { text: `${ago(o.created_at)} · ${count} article${count > 1 ? 's' : ''}${pickup ? '' : ` · ${String(o.distance_km).replace('.', ',')} km`}` })),
            el('div', { class: 'badges' },
              el('span', { class: pickup ? 'badge mode pickup' : 'badge mode delivery', text: pickup ? 'À emporter' : 'Livraison' }),
              el('span', { class: `badge ${cls}`, text: label }))),
          el('div', { class: 'contact' },
            el('a', { href: `tel:${tel}` }, icon('phone'), prettyPhone(o.customer_phone)),
            pickup
              ? el('div', null, icon('bag'), el('span', { text: 'Le client vient chercher sa commande au comptoir' }))
              : el('div', null, icon('pin'), el('span', { text: o.repere || 'Livraison au point exact du client (carte du livreur)' }))),
          courierLine(o),
          o.note ? el('div', { class: 'note' }, icon('note'), el('span', { text: `Remarque : ${o.note}` })) : null,
          el('ul', { class: 'items' }, o.items.map((it) => el('li', null,
            el('span', { class: 'q', text: `${it.quantity}×` }),
            el('div', null, el('span', { text: it.item_name }), it.options_label ? el('small', { text: it.options_label }) : null)))),
          el('div', { class: 'money' },
            el('div', { class: 'part' }, el('small', { text: 'Votre part' }), el('b', { text: fmt(o.net_to_restaurant) })),
            el('div', { class: 'right' },
              el('div', { text: `Total client ${fmt(o.total)}` }),
              el('small', { text: `Commission ${fmt(o.commission)} · espèces` }))),
          showPin ? el('div', { class: 'pin' },
            el('small', { text: pickup ? 'Code à vérifier au comptoir' : 'Code de remise (donné par le client au livreur)' }),
            el('div', { class: 'digits', 'aria-label': `Code ${String(o.pickup_code).split('').join(' ')}` },
              String(o.pickup_code).split('').map((d) => el('span', { text: d })))) : null,
          actions.length ? el('div', { class: 'actions' }, actions) : null));
    }

    function kpi(cls, ic, label, value) {
      return el('div', { class: `kpi ${cls}` }, el('small', null, icon(ic), label), el('b', { text: value }));
    }

    function column(title, orders, { cls = '', emptyText = null, reload }) {
      if (!orders.length && !emptyText) return null;
      return el('section', null,
        el('div', { class: `col-title ${cls}` }, el('h2', { text: title }), el('span', { class: 'n', text: String(orders.length) })),
        orders.length
          ? el('div', { class: 'grid' }, orders.map((o) => orderCard(o, reload)))
          : el('div', { class: 'empty' }, el('div', { class: 'e', text: '🍽️' }), el('b', { text: emptyText.title }), el('p', { text: emptyText.text })));
    }

    // Notifications du téléphone pour ce restaurant (nouvelle commande, même écran verrouillé).
    function pushCard() {
      if (pushOn('we_push_r')) return null;
      const btn = el('button', { class: 'btn sm', type: 'button' }, icon('bell'), 'Activer');
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          await api('/push', { method: 'POST', body: { subscription: await pushSubscription(API_SERVER) } });
          localStorage.setItem('we_push_r', '1');
          toast('Notifications activées : votre téléphone sonnera à chaque commande', 'bell');
          loadOrders();
        } catch (err) { toast(err.message, 'alert'); btn.disabled = false; }
      };
      return el('div', { class: 'presence-note warn' }, icon('bell'),
        el('span', { class: 'grow' }, el('b', { text: 'Soyez prévenu de chaque commande. ' }), 'Activez les notifications : le téléphone sonne même écran verrouillé.'), btn);
    }

    // Tableau des commandes redessiné : chaque carte glisse de son ancienne place à la nouvelle (changement
    // d'étape), une nouvelle commande entre en montant, les compteurs qui changent défilent.
    function animateBoard(content, beforeCards, beforeKpis, wasLoaded) {
      if (calm() || !wasLoaded) return;
      for (const n of content.querySelectorAll('.ocard[data-id]')) {
        const r0 = beforeCards.get(n.dataset.id);
        if (!r0) { if (n.classList.contains('s-PENDING')) n.classList.add('is-new'); continue; }
        const r1 = n.getBoundingClientRect();
        const dx = r0.left - r1.left;
        const dy = r0.top - r1.top;
        if (Math.abs(dx) + Math.abs(dy) > 2) n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      }
      content.querySelectorAll('.kpi b').forEach((b, i) => {
        if (beforeKpis[i] !== undefined && beforeKpis[i] !== b.textContent) b.classList.add('roll');
      });
    }

    function renderOrders() {
      const content = shell.content;
      fill(content,
        el('div', { class: 'kpis', 'aria-busy': 'true' }, [0, 1, 2, 3].map(() => el('div', { class: 'skel', style: 'height:84px' }))),
        el('div', { class: 'skel', style: 'height:220px;margin-top:26px' }));

      const load = async () => {
        try {
          const [orders, info] = await Promise.all([api('/orders'), api('/menu')]);
          if (tab !== 'orders' || !shell) return;
          paintOpen(info.is_open);
          const by = (...st) => orders.filter((o) => st.includes(o.status));
          const pending = by('PENDING');
          const cooking = by('ACCEPTED', 'PREPARING');
          const ready = by('READY');
          const onTheWay = by('IN_DELIVERY');
          const done = by('DELIVERED', 'REFUSED', 'CANCELLED');
          const today = new Date().toDateString();
          const earned = by('DELIVERED').filter((o) => orderDate(o.created_at).toDateString() === today)
            .reduce((s, o) => s + o.net_to_restaurant, 0);
          const wasLoaded = shell.loadedOnce;
          const beforeCards = new Map([...content.querySelectorAll('.ocard[data-id]')].map((n) => [n.dataset.id, n.getBoundingClientRect()]));
          const beforeKpis = [...content.querySelectorAll('.kpi b')].map((n) => n.textContent);
          if (shell.loadedOnce && pending.length > shell.pending) { toast('Nouvelle commande à accepter', 'bell'); ring(); }
          shell.pending = pending.length;
          shell.loadedOnce = true;
          renderTabs();
          document.title = pending.length ? `(${pending.length}) Winged Eats · Restaurateur` : 'Winged Eats · Restaurateur';

          const doneShown = showAllDone ? done : done.slice(0, 4);
          fill(content,
            !info.is_open ? el('div', { class: 'closed-banner' },
              icon('moon'),
              el('div', { class: 'grow' }, el('b', { text: 'Restaurant fermé' }), el('span', { text: 'Les clients ne peuvent pas commander. Rouvrez avec l’interrupteur en haut.' })))
              : info.always_open ? el('div', { class: 'presence-note' }, icon('info'),
                el('span', null, el('b', { text: 'Restaurant de test ouvert 24h/24. ' }),
                  'Les clients peuvent commander même quand cette page est fermée : revenez ici pour accepter leurs commandes.'))
              : el('div', { class: 'presence-note' }, icon('info'),
                el('span', null, el('b', { text: 'Votre restaurant apparaît « Ouvert » aux clients tant que cette page reste ouverte. ' }),
                  `Si elle reste fermée plus de ${info.presence_minutes || 15} minutes, il apparaît fermé pour éviter des commandes que personne ne verrait.`)),
            pushCard(),
            !countItems(info) ? el('div', { class: 'presence-note warn' }, icon('alert'),
              el('span', null, el('b', { text: 'Votre menu est vide. ' }), 'Ajoutez vos plats dans l’onglet « Mon menu » pour recevoir des commandes.')) : null,
            el('div', { class: 'kpis' },
              kpi(pending.length ? 'gold' : '', 'bell', 'À accepter', String(pending.length)),
              kpi('', 'flame', 'En cuisine', String(cooking.length)),
              kpi('', 'bag', 'Prêtes', String(ready.length)),
              kpi('cashbox', 'cash', 'Votre part du jour', fmt(earned))),
            el('div', { class: 'bar-line' },
              el('span', { class: 'live-dot', text: `Actualisé à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · automatique` }),
              el('button', { class: 'btn ghost sm', type: 'button', onclick: () => load() }, icon('refresh'), 'Actualiser')),
            column('À accepter', pending, {
              cls: 'new', reload: load,
              emptyText: { title: 'Aucune nouvelle commande', text: info.is_open ? 'Les nouvelles commandes apparaîtront ici automatiquement.' : 'Ouvrez le restaurant pour recevoir des commandes.' },
            }),
            column('En cuisine', cooking, { reload: load }),
            column('Prêtes à remettre', ready, { reload: load }),
            column('En livraison', onTheWay, { reload: load }),
            done.length ? el('section', null,
              el('div', { class: 'col-title' }, el('h2', { text: 'Terminées récemment' }), el('span', { class: 'n', text: String(done.length) })),
              el('div', { class: 'grid' }, doneShown.map((o) => orderCard(o, load))),
              done.length > doneShown.length ? el('button', {
                class: 'btn ghost block more', type: 'button',
                onclick: () => { showAllDone = true; load(); },
              }, `Voir les ${done.length - doneShown.length} autres`) : null) : null);
          animateBoard(content, beforeCards, beforeKpis, wasLoaded);
        } catch (err) {
          if (tab !== 'orders' || !shell) return;
          fill(content, alertBox(err.message), el('button', { class: 'btn block', type: 'button', style: 'margin-top:12px', onclick: () => load() }, icon('refresh'), 'Réessayer'));
        }
      };
      loadOrders = load;
      load();
      if (tab === 'orders' && restaurant) timer = setInterval(load, POLL_MS);
    }

    // ---------------------------------------------------------------------
    // Menu et stock
    // ---------------------------------------------------------------------

    // Modes proposés aux clients : livraison à domicile et/ou retrait sur place (au moins un actif).
    function modesPanel(menu) {
      const row = (key, title, sub) => {
        const on = Boolean(menu[key]);
        const sw = el('button', {
          class: 'tgl', type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': `${title} : ${on ? 'activé' : 'désactivé'}`,
        }, el('span', { class: 't', text: on ? 'Activé' : 'Désactivé' }), el('span', { class: 'track' }));
        sw.addEventListener('click', async () => {
          sw.disabled = true;
          try {
            await api('/restaurant', { method: 'PATCH', body: { [key]: !on } });
            toast(`${title} : ${on ? 'désactivé' : 'activé'}`, 'check');
            renderMenu();
          } catch (err) {
            toast(err.message, 'alert');
            sw.disabled = false;
          }
        });
        return el('div', { class: on ? 'row' : 'row out' }, el('div', { class: 'grow' }, el('b', { text: title }), el('small', { text: sub })), sw);
      };
      return el('section', { class: 'menu-cat' },
        el('header', null, el('h3', { text: 'Modes de commande' })),
        row('delivery_enabled', 'Livraison à domicile', 'Un livreur apporte la commande au client'),
        row('pickup_enabled', 'Retrait sur place', 'Le client vient chercher sa commande, sans frais de livraison'));
    }

    const countItems = (menu) => (menu && menu.categories ? menu.categories.reduce((n, c) => n + c.items.length, 0) : 0);

    // Fenêtre de saisie : le formulaire reste ouvert tant que l'enregistrement échoue (message affiché).
    function formModal({ title, intro = null, fields, okLabel, onSubmit, extra = null, wide = false }) {
      const prev = document.activeElement;
      const error = el('div', { role: 'alert' });
      const okBtn = el('button', { class: 'btn block lg dark', type: 'submit' }, okLabel);
      let bg = null;
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      function close() {
        bg.remove();
        document.removeEventListener('keydown', onKey);
        if (prev && prev.isConnected) prev.focus();
      }
      const form = el('form', {
        class: wide ? 'modal wide' : 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, novalidate: true,
        onsubmit: async (e) => {
          e.preventDefault();
          okBtn.disabled = true;
          fill(error);
          try {
            await onSubmit();
            close();
          } catch (err) {
            fill(error, alertBox(err.message));
            error.scrollIntoView({ block: 'nearest' });
          } finally { okBtn.disabled = false; }
        },
      },
      el('h2', { text: title }), intro ? el('p', { text: intro }) : null,
      fields, error,
      el('div', { class: 'acts' }, okBtn, el('button', { class: 'btn block lg ghost', type: 'button', onclick: () => close() }, 'Annuler'), extra ? extra(close) : null));
      bg = el('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) close(); } }, form);
      document.addEventListener('keydown', onKey);
      root.append(bg);
      const first = form.querySelector('input, textarea, select');
      if (first) first.focus();
    }

    const field = (label, input, hint = null) => el('label', { class: 'fld' }, el('span', { text: label }), input, hint ? el('small', { text: hint }) : null);
    const toInt = (value) => (String(value).trim() === '' ? NaN : Number(String(value).replace(/\s/g, '')));

    function categoryModal(cat) {
      const name = el('input', { type: 'text', maxlength: 100, value: cat ? cat.name : '', placeholder: 'Ex. Grillades, Plats du jour, Boissons' });
      formModal({
        title: cat ? 'Renommer la rubrique' : 'Nouvelle rubrique',
        intro: cat ? null : 'Une rubrique regroupe des plats sur votre menu.',
        fields: field('Nom de la rubrique', name),
        okLabel: cat ? 'Enregistrer' : 'Ajouter la rubrique',
        onSubmit: async () => {
          if (cat) await api(`/categories/${cat.id}`, { method: 'PATCH', body: { name: name.value } });
          else await api('/categories', { method: 'POST', body: { name: name.value } });
          toast(cat ? 'Rubrique renommée' : 'Rubrique ajoutée');
          renderMenu();
        },
      });
    }

    // Éditeur d'un groupe de choix (ex. Accompagnement : Attiéké, Frites, Alloco +500).
    function groupEditor(group, onRemove) {
      const name = el('input', { type: 'text', maxlength: 60, value: group.name || '', placeholder: 'Ex. Accompagnement' });
      const required = el('input', { type: 'checkbox', checked: group.required !== false });
      const max = el('input', { type: 'number', min: 1, max: 12, step: 1, inputmode: 'numeric', value: group.max_choices || 1 });
      const list = el('div', { class: 'opt-list' });
      const addOption = (o = {}) => {
        const oname = el('input', { type: 'text', maxlength: 60, value: o.name || '', placeholder: 'Ex. Alloco', 'aria-label': 'Option' });
        const delta = el('input', { type: 'number', min: 0, step: 50, inputmode: 'numeric', value: o.price_delta || 0, 'aria-label': 'Supplément en FCFA' });
        const row = el('div', { class: 'opt-row' }, oname, el('span', { class: 'plus-f', text: '+' }), delta, el('span', { class: 'cur', text: 'F' }),
          el('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Retirer cette option', onclick: () => row.remove() }, icon('trash')));
        row.read = () => ({ name: oname.value, price_delta: toInt(delta.value || 0) });
        list.append(row);
      };
      (group.options && group.options.length ? group.options : [{}, {}]).forEach(addOption);
      const box = el('fieldset', { class: 'group-box' },
        el('div', { class: 'group-head' }, field('Nom du choix', name),
          el('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Retirer ce choix', onclick: () => { box.remove(); onRemove(); } }, icon('trash'))),
        el('div', { class: 'group-flags' },
          el('label', { class: 'chk' }, required, el('span', { text: 'Obligatoire' })),
          el('label', { class: 'chk' }, el('span', { text: 'Choix possibles :' }), max)),
        list,
        el('button', { class: 'btn sm ghost', type: 'button', onclick: () => addOption() }, icon('plus'), 'Ajouter une option'));
      box.read = () => ({
        name: name.value,
        required: required.checked,
        max_choices: toInt(max.value),
        options: [...list.children].map((r) => r.read()).filter((o) => o.name.trim() !== ''),
      });
      return box;
    }

    function itemModal(item, categoryId, menu) {
      const name = el('input', { type: 'text', maxlength: 100, value: item ? item.name : '', placeholder: 'Ex. Poulet braisé' });
      const description = el('textarea', { rows: 2, maxlength: 300, placeholder: 'Ex. Braisé au charbon, sauce piment (facultatif)' });
      description.value = item && item.description ? item.description : '';
      const price = el('input', { type: 'number', min: 0, step: 50, inputmode: 'numeric', value: item ? item.price : '', placeholder: 'Ex. 3500' });
      const category = el('select', null, menu.categories.map((c) => el('option', { value: String(c.id), text: c.name })));
      category.value = String(item ? categoryId : categoryId);
      const groupsBox = el('div', { class: 'groups' });
      const groups = [];
      const addGroup = (g = {}) => {
        const editor = groupEditor(g, () => groups.splice(groups.indexOf(editor), 1));
        groups.push(editor);
        groupsBox.append(editor);
      };
      (item ? item.option_groups : []).forEach(addGroup);

      // Photo : choisie ou prise avec le téléphone, réduite ici, envoyée après l'enregistrement du plat.
      const photo = { blob: null, remove: false };
      const preview = el('div', { class: 'photo-preview' });
      const paintPreview = (src) => fill(preview, src ? el('img', { src, alt: 'Photo du plat' }) : el('span', null, icon('plus'), 'Aucune photo'));
      paintPreview(item && item.photo_url ? `${API_SERVER}${item.photo_url}` : null);
      const fileInput = el('input', {
        type: 'file', accept: 'image/*', class: 'visually-hidden',
        onchange: async (e) => {
          const file = e.target.files[0];
          e.target.value = '';
          if (!file) return;
          try {
            photo.blob = await shrinkPhoto(file);
            photo.remove = false;
            paintPreview(URL.createObjectURL(photo.blob));
          } catch (err) { toast(err.message, 'alert'); }
        },
      });
      const photoField = el('div', { class: 'photo-field' },
        preview,
        el('div', { class: 'photo-actions' },
          el('label', { class: 'btn sm ghost' }, icon('plus'), item && item.photo_url ? 'Changer la photo' : 'Ajouter une photo', fileInput),
          item && item.photo_url ? el('button', {
            class: 'btn sm danger', type: 'button',
            onclick: () => { photo.blob = null; photo.remove = true; paintPreview(null); },
          }, icon('trash'), 'Retirer') : null,
          el('small', { text: 'Photo prise avec le téléphone ou choisie dans la galerie. Elle est réduite automatiquement.' })));

      formModal({
        title: item ? 'Modifier le plat' : 'Nouveau plat',
        wide: true,
        fields: [
          photoField,
          field('Nom du plat', name),
          field('Description', description),
          el('div', { class: 'fld-row' }, field('Prix (FCFA)', price), field('Rubrique', category)),
          el('div', { class: 'groups-title' }, el('b', { text: 'Choix proposés au client' }),
            el('small', { text: 'Accompagnement, cuisson, suppléments… Le supplément s’ajoute au prix du plat.' })),
          groupsBox,
          el('button', { class: 'btn sm ghost', type: 'button', onclick: () => addGroup({ required: true }) }, icon('plus'), 'Ajouter un choix'),
        ],
        okLabel: item ? 'Enregistrer le plat' : 'Ajouter le plat',
        extra: item ? (close) => el('button', {
          class: 'btn block lg danger', type: 'button',
          onclick: async () => {
            if (!(await confirmModal('Retirer ce plat ?', `« ${item.name} » disparaîtra de votre menu. Les commandes déjà passées restent dans l’historique.`, 'Retirer le plat'))) return;
            try {
              await api(`/items/${item.id}`, { method: 'DELETE' });
              close();
              toast('Plat retiré du menu');
              renderMenu();
            } catch (err) { toast(err.message, 'alert'); }
          },
        }, icon('trash'), 'Retirer ce plat') : null,
        onSubmit: async () => {
          const body = {
            category_id: Number(category.value),
            name: name.value,
            description: description.value,
            price: toInt(price.value),
            available: item ? item.available : true,
            option_groups: groups.map((g) => g.read()),
          };
          const saved = item ? await api(`/items/${item.id}`, { method: 'PUT', body }) : await api('/items', { method: 'POST', body });
          const itemId = item ? item.id : saved.id;
          if (photo.blob) await uploadPhoto(itemId, photo.blob);
          else if (photo.remove) await api(`/items/${itemId}/photo`, { method: 'DELETE' });
          toast(item ? 'Plat enregistré' : 'Plat ajouté au menu');
          renderMenu();
        },
      });
    }

    // « retour à 18 h 00 » / « retour demain à 9 h 00 ».
    function backAt(iso) {
      const t = iso ? new Date(iso) : null;
      if (!t || Number.isNaN(t.getTime())) return null;
      const hour = t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');
      return t.toDateString() === new Date().toDateString() ? `retour à ${hour}` : `retour le ${t.toLocaleDateString('fr-FR', { weekday: 'long' })} à ${hour}`;
    }
    // Heure « HH:MM » choisie → prochaine occurrence (aujourd'hui, ou demain si elle est passée).
    function nextTimeIso(hhmm) {
      if (!/^\d{2}:\d{2}$/.test(hhmm || '')) return null;
      const [h, m] = hhmm.split(':').map(Number);
      const d = new Date();
      d.setHours(h, m, 0, 0);
      if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
      return d.toISOString();
    }

    const REASONS = ['Épuisé pour aujourd’hui', 'En cours de préparation', 'Ingrédient manquant', 'Plus servi à cette heure'];
    function unavailableModal(item) {
      const reason = el('input', { type: 'text', maxlength: 100, placeholder: 'Ex. Épuisé, en cuisson… (facultatif)' });
      const time = el('input', { type: 'time', step: 300 });
      formModal({
        title: `« ${item.name} » indisponible`,
        intro: 'Le plat reste visible mais ne peut plus être commandé. Les clients voient la raison et l’heure de retour.',
        fields: [
          field('Raison', reason),
          el('div', { class: 'reason-chips' }, REASONS.map((r) => el('button', { type: 'button', class: 'chip-btn', onclick: () => { reason.value = r; } }, r))),
          field('De retour à', time, 'Facultatif. Le plat redevient disponible tout seul à cette heure (aujourd’hui, ou demain si l’heure est passée).'),
        ],
        okLabel: 'Rendre indisponible',
        onSubmit: async () => {
          await api(`/items/${item.id}`, { method: 'PATCH', body: { available: false, reason: reason.value.trim() || null, available_at: nextTimeIso(time.value) } });
          toast(`${item.name} : indisponible`, 'check');
          renderMenu();
        },
      });
    }

    // Photo choisie ou prise avec le téléphone : réduite (900 px, JPEG) pour rester légère en 3G.
    async function shrinkPhoto(file, max = 900) {
      if (!file || !/^image\//.test(file.type)) throw new Error('Choisissez une image (photo du plat).');
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise((resolve, reject) => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.onerror = () => reject(new Error('Image illisible : essayez une autre photo.'));
          i.src = url;
        });
        const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.82, 0.7, 0.55]) {
          const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
          if (blob && blob.size <= 550 * 1024) return blob;
        }
        throw new Error('Photo trop lourde : choisissez-en une autre.');
      } finally { URL.revokeObjectURL(url); }
    }

    async function uploadPhoto(itemId, blob) {
      let res;
      try {
        res = await fetch(`${API_SERVER}/api/partner/items/${itemId}/photo`, {
          method: 'PUT', headers: { 'Content-Type': blob.type, Authorization: `Bearer ${localStorage.getItem(KEY)}` }, body: blob,
        });
      } catch { throw new Error('Plat enregistré, mais la photo n’a pas pu être envoyée. Vérifiez votre réseau.'); }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(`Plat enregistré, mais photo refusée : ${data.error || 'réessayez'}`);
      }
    }

    const thumb = (item) => (item.photo_url
      ? el('img', { class: 'thumb', src: `${API_SERVER}${item.photo_url}`, alt: '', loading: 'lazy' })
      : el('div', { class: 'thumb empty', 'aria-hidden': 'true' }, icon('plus')));

    function availabilitySwitch(item) {
      const sw = el('button', {
        class: 'tgl', type: 'button', role: 'switch', 'aria-checked': String(item.available),
        'aria-label': `${item.name} : ${item.available ? 'disponible' : 'en rupture'}`,
      }, el('span', { class: 't', text: item.available ? 'Disponible' : 'Indisponible' }), el('span', { class: 'track' }));
      // Disponible → fenêtre (raison, heure de retour) ; indisponible → remis disponible tout de suite.
      sw.addEventListener('click', async () => {
        if (item.available) { unavailableModal(item); return; }
        sw.disabled = true;
        try {
          await api(`/items/${item.id}`, { method: 'PATCH', body: { available: true } });
          toast(`${item.name} : de nouveau disponible`, 'check');
          renderMenu();
        } catch (err) {
          toast(err.message, 'alert');
          sw.disabled = false;
        }
      });
      return sw;
    }

    function categorySection(cat, menu) {
      const avail = cat.items.filter((i) => i.available).length;
      const remove = async () => {
        const text = cat.items.length
          ? `La rubrique et ses ${cat.items.length} plat(s) disparaîtront de votre menu. Les commandes déjà passées restent dans l’historique.`
          : 'La rubrique disparaîtra de votre menu.';
        if (!(await confirmModal(`Retirer « ${cat.name} » ?`, text, 'Retirer la rubrique'))) return;
        try {
          await api(`/categories/${cat.id}`, { method: 'DELETE' });
          toast('Rubrique retirée');
          renderMenu();
        } catch (err) { toast(err.message, 'alert'); }
      };
      return el('section', { class: 'menu-cat' },
        el('header', null,
          el('h3', { text: cat.name }),
          el('div', { class: 'cat-tools' },
            cat.items.length ? el('span', { class: avail === cat.items.length ? 'badge ok' : 'badge warn', text: `${avail}/${cat.items.length} disponibles` }) : null,
            el('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Renommer ${cat.name}`, title: 'Renommer', onclick: () => categoryModal(cat) }, icon('edit')),
            el('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Retirer ${cat.name}`, title: 'Retirer', onclick: remove }, icon('trash')))),
        cat.items.map((item) => {
          const choices = item.option_groups.length ? ` · ${item.option_groups.map((g) => g.name).join(', ')}` : '';
          const off = !item.available ? ['Indisponible', item.unavailable_reason, backAt(item.available_at)].filter(Boolean).join(' · ') : null;
          return el('div', { class: item.available ? 'row' : 'row out' },
            thumb(item),
            el('div', { class: 'grow' }, el('b', { text: item.name }), el('small', { text: `${fmt(item.price)}${choices}` }),
              off ? el('small', { class: 'off', text: off }) : null,
              item.description ? el('small', { class: 'desc', text: item.description }) : null),
            el('button', { class: 'btn sm ghost', type: 'button', onclick: () => itemModal(item, cat.id, menu) }, icon('edit'), 'Modifier'),
            availabilitySwitch(item));
        }),
        el('button', { class: 'add-item', type: 'button', onclick: () => itemModal(null, cat.id, menu) }, icon('plus'), `Ajouter un plat dans « ${cat.name} »`));
    }

    async function renderMenu() {
      const content = shell.content;
      const intro = [
        el('div', { class: 'col-title' }, el('h2', { text: 'Mon menu' })),
        el('p', { class: 'muted', style: 'margin:-4px 0 16px', text: 'Ajoutez vos rubriques et vos plats : ils apparaissent aussitôt dans l’application. Un plat en rupture reste visible mais ne peut plus être commandé.' }),
      ];
      fill(content, intro, el('div', { class: 'skel', style: 'height:260px' }));
      try {
        const menu = await api('/menu');
        if (tab !== 'menu' || !shell) return;
        paintOpen(menu.is_open);
        fill(content, intro,
          el('div', { class: 'menu-toolbar' },
            el('h3', { text: 'Rubriques et plats' }),
            el('button', { class: 'btn sm', type: 'button', onclick: () => categoryModal(null) }, icon('plus'), 'Ajouter une rubrique')),
          menu.categories.length
            ? menu.categories.map((cat) => categorySection(cat, menu))
            : el('div', { class: 'empty' }, el('div', { class: 'e', text: '🍽️' }), el('b', { text: 'Votre menu est vide' }),
              el('p', { text: 'Commencez par une rubrique (ex. Grillades, Boissons), puis ajoutez vos plats avec leurs prix.' })));
      } catch (err) {
        if (tab !== 'menu' || !shell) return;
        fill(content, intro, alertBox(err.message));
      }
    }

    // ---------------------------------------------------------------------
    // Démarrage
    // ---------------------------------------------------------------------

    // ---------------------------------------------------------------------
    // Onglet Restaurant : photo de couverture, logo, modes de commande, notifications, compte
    // ---------------------------------------------------------------------

    // Logo : recadré en carré de 512 px ; couverture : réduite à 1400 px de large au plus.
    function squareLogo(file, size = 512) {
      return new Promise((resolve, reject) => {
        if (!file || !/^image\//.test(file.type)) { reject(new Error('Choisissez une image.')); return; }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          const side = Math.min(img.naturalWidth, img.naturalHeight);
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          canvas.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
          URL.revokeObjectURL(url);
          canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image illisible.'))), 'image/jpeg', 0.86);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible : essayez une autre photo.')); };
        img.src = url;
      });
    }
    async function sendImage(kind, blob) {
      let res;
      try {
        res = await fetch(`${API_SERVER}/api/partner/${kind}`, {
          method: blob ? 'PUT' : 'DELETE',
          headers: { ...(blob ? { 'Content-Type': blob.type || 'image/jpeg' } : {}), Authorization: `Bearer ${localStorage.getItem(KEY)}` },
          body: blob || undefined,
        });
      } catch { throw new Error('Connexion impossible. Vérifiez votre réseau.'); }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Envoi impossible, réessayez.');
      return data;
    }
    function imagePicker(onFile) {
      return el('input', {
        type: 'file', accept: 'image/*', hidden: true,
        onchange: (e) => { const file = e.currentTarget.files && e.currentTarget.files[0]; e.currentTarget.value = ''; if (file) onFile(file); },
      });
    }

    // Badges montrés aux clients sur la page du restaurant : « Vérifié » et abonnement.
    function badgesPanel(b, rating = null) {
      const plan = b.plan ? window.WETrack.planLabel[b.plan] : null;
      const line = (on, ic, title, text, action) => el('div', { class: on ? 'rx-badge on' : 'rx-badge' },
        el('span', { class: 'rx-badge-ic' }, AI(ic)),
        el('span', { class: 'grow' }, el('b', { text: title }), el('small', { text })),
        action || null);
      return el('section', { class: 'rx-badges' },
        el('h2', { text: 'Vos badges' }),
        line(b.verified, 'seal', b.verified ? 'Vérifié' : 'Pas encore vérifié', b.verified
          ? 'Les clients voient ce badge sur votre page.'
          : 'Winged Eats passe contrôler vos informations, puis active ce badge.'),
        line(Boolean(plan), b.plan === 'PREMIUM' ? 'crown' : 'star', plan ? `Abonnement ${plan}` : 'Sans abonnement', plan
          ? 'Affiché sur votre page, avec ses avantages.'
          : 'Commission de 15 % par commande.',
        el('a', { class: 'rx-link', href: '#/abonnement/r' }, 'Les offres')),
        line(Boolean(rating), 'star', rating ? `Note des clients : ${String(rating.avg.toFixed(1)).replace('.', ',')} sur 5` : 'Pas encore de note',
          rating ? `${rating.count} avis sur vos repas, donnés 30 min à 1 h après la livraison.` : 'Les clients notent votre repas 30 min à 1 h après la livraison.'));
    }

    async function renderRestaurantTab() {
      const content = shell.content;
      fill(content, el('div', { class: 'skel', style: 'height:260px;margin-top:14px' }));
      let menu;
      try { menu = await api('/menu'); } catch (err) { if (shell && tab === 'restaurant') fill(content, alertBox(err.message)); return; }
      if (!shell || tab !== 'restaurant') return;
      paintOpen(menu.is_open);
      const save = async (kind, task, done) => {
        try { const r = await task(); toast(done); if (kind === 'logo') paintLogo(r.photo_url); } catch (err) { toast(err.message, 'alert'); }
        if (shell && tab === 'restaurant') renderRestaurantTab();
      };
      const coverPick = imagePicker((file) => save('cover', async () => sendImage('cover', await shrinkPhoto(file, 1400)), 'Photo de couverture enregistrée'));
      const logoPick = imagePicker((file) => save('logo', async () => sendImage('logo', await squareLogo(file)), 'Logo enregistré'));
      const row = (ic, title, sub, onclick) => el('button', { class: 'rx-row', type: 'button', onclick }, ic,
        el('span', null, title, sub ? el('small', { text: sub }) : null), AI('right'));
      fill(content,
        el('h1', { class: 'rx-h', text: 'Votre restaurant' }),
        el('section', { class: 'rx-identity' },
          el('div', { class: 'rx-cover' },
            menu.cover_url
              ? el('img', { src: `${API_SERVER}${menu.cover_url}`, alt: 'Photo de couverture' })
              : el('button', { class: 'rx-cover-empty', type: 'button', onclick: () => coverPick.click() }, icon('plus'), el('b', { text: 'Ajoutez une photo de couverture' }),
                el('small', { text: 'Votre salle, votre façade ou votre plat vedette' })),
            menu.cover_url ? el('div', { class: 'rx-cover-actions' },
              el('button', { class: 'btn sm', type: 'button', onclick: () => coverPick.click() }, icon('edit'), 'Changer'),
              el('button', { class: 'btn sm ghost', type: 'button', onclick: () => save('cover', () => sendImage('cover', null), 'Photo de couverture retirée') }, icon('trash'), 'Retirer')) : null),
          el('div', { class: 'rx-id-row' },
            el('button', { class: 'rx-logo-btn', type: 'button', 'aria-label': menu.logo_url ? 'Changer le logo' : 'Ajouter un logo', onclick: () => logoPick.click() },
              menu.logo_url ? el('img', { src: `${API_SERVER}${menu.logo_url}`, alt: '' }) : el('span', { text: initials(menu.name) }),
              el('span', { class: 'cam', 'aria-hidden': 'true', text: '+' })),
            el('div', { class: 'grow' },
              el('h2', { text: displayName(menu.name) }),
              el('p', { class: 'muted', text: [menu.category, menu.quartier].filter(Boolean).join(' · ') }),
              menu.logo_url
                ? el('button', { class: 'rx-link', type: 'button', onclick: () => save('logo', () => sendImage('logo', null), 'Logo retiré') }, 'Retirer le logo')
                : el('p', { class: 'small muted', text: 'Touchez le rond pour ajouter votre logo.' }))),
          coverPick, logoPick,
          el('p', { class: 'small muted rx-hint', text: 'Dans l’application, la photo de couverture s’affiche en haut de votre page et sur votre carte ; le logo, dans un rond.' })),
        badgesPanel(menu.badges || {}, menu.rating),
        modesPanel(menu),
        pushCard(),
        el('div', { class: 'rx-list' },
          row(AI('help'), 'Aide et informations', 'Aide, confidentialité, conditions d’utilisation', () => { location.hash = '#/infos'; }),
          row(AI('home'), 'Mode client', 'Voir l’application comme vos clients', () => { location.hash = '#/'; }),
          row(icon('logout'), 'Se déconnecter', 'Le code sera redemandé', async () => {
            if (await confirmModal('Se déconnecter ?', 'Les commandes ne seront plus reçues sur cet appareil.', 'Se déconnecter')) logout();
          })));
    }

    async function init() {
      const code = localStorage.getItem(KEY);
      if (!code) return renderLogin();
      try {
        restaurant = await api('/login', { method: 'POST', body: { code } });
        start();
      } catch (err) {
        logout();
        renderLogin(err.message);
      }
    }

    return {
      mount(container) { root = container; tab = 'orders'; init(); },
      stop() { stopTimer(); keepAwake(false); if (shell && shell.headObserver) shell.headObserver.disconnect(); if (shell && shell.unmeasure) shell.unmeasure(); shell = null; document.title = 'Winged Eats'; },
    };
  })();

  // ===================================================================
  // Espace livreur
  // ===================================================================
  const courierSpace = (() => {
    // Les messages s'affichent dans l'espace pro, avec ses propres styles.
    const toastHost = () => root.querySelector(':scope > .toasts') || root.appendChild(Object.assign(document.createElement('div'), { className: 'toasts' }));


    // Espace livreur Winged Eats : en ligne, position GPS, courses proches, course en cours
    // (restaurant → client), remise avec le code du client.

    const API_SERVER = location.hostname.endsWith('github.io') ? 'https://winged-eats-1.onrender.com' : '';
    const KEY = 'we_courier_code';
    const POLL_MS = 5000;
    const SEND_EVERY_MS = 5000;
    let root = null;

    const VEHICLE_LABEL = { MOTO: 'moto', CAR: 'voiture' };

    let me = null;
    let timer = null;
    let watchId = null;
    let lastSent = 0;
    let lastPos = null;
    // Livreur de test loin de Ouagadougou : le serveur l'a placé à Ouaga, le vrai GPS est arrêté.
    let testMode = false;
    let simulation = null;
    let map = null;
    let mapDeliveryId = null;
    let screenKey = '';
    let offersSeen = null;
    let headObserver = null;
    let remeasure = () => {};
    // Sans réseau : la course reste affichée (dernière version gardée sur le téléphone) ; le code du
    // client saisi hors connexion est vérifié par le serveur dès le retour du réseau.
    let offline = false;
    const ME_KEY = 'we_courier_me';
    const PENDING_KEY = 'we_courier_pending';
    const saveMe = (m) => { try { const d = m.delivery ? { ...m.delivery, route: null, next_route: null } : null; localStorage.setItem(ME_KEY, JSON.stringify({ ...m, delivery: d })); } catch { /* plein */ } };
    const cachedMe = () => { try { return JSON.parse(localStorage.getItem(ME_KEY) || 'null'); } catch { return null; } };
    const pendingDeliver = () => { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || 'null'); } catch { return null; } };
    async function flushPending() {
      const p = pendingDeliver();
      if (!p) return;
      try {
        const r = await api(`/deliveries/${p.id}/deliver`, { method: 'POST', body: { code: p.code } });
        localStorage.removeItem(PENDING_KEY);
        toast(`Livraison confirmée · ${fmt(r.collected)} encaissés`);
      } catch (err) {
        if (err.offline) return;
        localStorage.removeItem(PENDING_KEY);
        window.alert(`Le code saisi sans connexion n’a pas été accepté : ${err.message} Redemandez le code au client.`);
      }
      screenKey = '';
    }
    // Attente du client injoignable : minutes restantes (affichage mis à jour à chaque actualisation).
    function waitLeft(d) {
      if (!d || !d.unreachable_at) return null;
      const end = Date.parse(`${String(d.unreachable_at).replace(' ', 'T')}Z`) + (d.wait_minutes || 10) * 60000;
      return Math.max(0, Math.ceil((end - Date.now()) / 60000));
    }

    // Messagerie et appels avec le client de la course en cours (aucun numéro échangé).
    let talk = null;
    let talkFor = null;
    function syncTalk(d) {
      if (d && talkFor === d.id) return;
      if (talk) talk.stop();
      talk = null;
      talkFor = null;
      if (!d || !window.WETalk) return;
      talkFor = d.id;
      talk = window.WETalk.create({
        role: 'COURIER', base: `${API_SERVER}/api/courier/deliveries/${d.id}`,
        auth: () => ({ Authorization: `Bearer ${localStorage.getItem(KEY)}` }),
        onChange: ({ unread }) => {
          const dot = root && root.querySelector('[data-unread]');
          if (dot) { dot.textContent = String(unread); dot.hidden = !unread; }
        },
      });
    }
    // Rotation de la tablette : la zone réservée en haut de l'écran change, la barre du haut aussi.
    window.addEventListener('resize', () => remeasure());

    // ---------------------------------------------------------------------
    // Outils
    // ---------------------------------------------------------------------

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
    const fill = (node, ...children) => { node.replaceChildren(); for (const c of children.flat(Infinity)) if (c) node.append(c); };
    const fmt = (n) => `${Number(n).toLocaleString('fr-FR').replace(/\s/g, ' ')} F`;
    const km = (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')} km`;
    const displayName = (s) => String(s || '').replace(/\s*\(démo\)\s*$/i, '');
    const isDemo = () => me && /\(démo\)\s*$/i.test(me.name || '');
    const directions = (lat, lon) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
    function toast(text) {
      const t = el('div', { class: 'toast', role: 'status', text });
      toastHost().append(t);
      setTimeout(() => t.remove(), 3200);
    }

    async function api(path, { method = 'GET', body } = {}) {
      const code = localStorage.getItem(KEY);
      let res;
      try {
        res = await fetch(`${API_SERVER}/api/courier${path}`, {
          method, headers: { 'Content-Type': 'application/json', ...(code ? { Authorization: `Bearer ${code}` } : {}) },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch { throw Object.assign(new Error('Pas de connexion.'), { offline: true }); }
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && path !== '/login') { logout(); throw new Error('Session expirée : reconnectez-vous.'); }
      if (!res.ok) throw new Error(data.error || 'Erreur réseau, réessayez.');
      return data;
    }

    // ---------------------------------------------------------------------
    // Position GPS (et simulation pour les comptes de démonstration)
    // ---------------------------------------------------------------------

    async function sendPosition(latitude, longitude, heading = null, force = false) {
      lastPos = { latitude, longitude };
      updateMap();
      if (!force && Date.now() - lastSent < SEND_EVERY_MS) return;
      lastSent = Date.now();
      let r;
      try { r = await api('/position', { method: 'POST', body: { latitude, longitude, heading } }); } catch { return; /* réessai à la prochaine position */ }
      if (r && r.test_position) {
        if (!testMode) toast('Vous êtes loin de Ouagadougou : votre véhicule est placé à Ouaga pour les tests');
        testMode = true;
        stopGps();
        lastPos = r.test_position;
        updateMap();
      }
    }

    function startGps() {
      if (testMode || watchId !== null || simulation || !('geolocation' in navigator)) return;
      watchId = navigator.geolocation.watchPosition(
        (p) => { document.body.dataset.gps = 'ok'; sendPosition(p.coords.latitude, p.coords.longitude, p.coords.heading); },
        () => { document.body.dataset.gps = 'denied'; },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
      );
    }
    function stopGps() {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }

    // Calculs sur les rues et logo du livreur : partagés avec le suivi client (app.js).
    const T = window.WETrack;
    // Itinéraire à partir de la position actuelle : on repart du point de la rue où l'on est.
    const trimPath = (coords, pos) => T.trimRoute(coords, pos);

    // Démonstration : le véhicule suit l'itinéraire par les rues (ligne droite à défaut). Il passe par
    // chaque virage et envoie une position par seconde, tous les ~40 m : la trace suit exactement la rue.
    function simulateTo(target, route) {
      stopSimulation();
      stopGps();
      const start = lastPos || { latitude: target.latitude + 0.012, longitude: target.longitude - 0.01 };
      const from = [start.longitude, start.latitude];
      const end = [target.longitude, target.latitude];
      const pts = route && route.length > 1 ? [...trimPath(route, from), end] : [from, end];
      const seq = [];
      for (let k = 1; k < pts.length; k += 1) {
        const n = Math.max(1, Math.ceil(T.metersBetween(pts[k - 1], pts[k]) / 40));
        for (let j = 1; j <= n; j += 1) {
          seq.push([pts[k - 1][0] + ((pts[k][0] - pts[k - 1][0]) * j) / n, pts[k - 1][1] + ((pts[k][1] - pts[k - 1][1]) * j) / n, T.bearingOf(pts[k - 1], pts[k])]);
        }
      }
      let i = 0;
      simulation = setInterval(() => {
        const [lon, lat, cap] = seq[i];
        sendPosition(lat, lon, cap, true);
        i += 1;
        if (i >= seq.length) { stopSimulation(); toast('Arrivé à destination (simulation)'); refresh(); }
      }, 1000);
      toast('Simulation lancée : le véhicule suit les rues, regardez la carte du client');
    }
    function stopSimulation() { if (simulation) clearInterval(simulation); simulation = null; }

    // ---------------------------------------------------------------------
    // Écrans : application du livreur (onglets Courses, Gains, Profil), téléphone et tablette
    // ---------------------------------------------------------------------

    const I = T.icon;
    let tab = (() => { try { return sessionStorage.getItem('we_courier_tab') || 'courses'; } catch { return 'courses'; } })();
    function setTab(next) {
      tab = next;
      try { sessionStorage.setItem('we_courier_tab', next); } catch { /* navigation privée */ }
      refresh(true);
      window.scrollTo(0, 0);
    }
    function dropMap() { if (map) { map.map.remove(); map = null; mapDeliveryId = null; } }

    function logout() {
      syncTalk(null);
      localStorage.removeItem(KEY);
      stopGps();
      stopSimulation();
      testMode = false;
      if (timer) clearInterval(timer);
      timer = null;
      dropMap();
      me = null;
      renderLogin();
    }

    function renderLogin(message) {
      const input = el('input', { class: 'code-input', autocomplete: 'off', maxlength: 12, placeholder: 'CODE', 'aria-label': 'Code livreur' });
      const error = el('div');
      if (message) fill(error, el('div', { class: 'alert', text: message }));
      // Candidature envoyée depuis ce téléphone : son état d'abord. Sinon, invitation à s'inscrire.
      const pending = Boolean(joinGet().COURIER);
      const join = joinPanel({ kind: 'COURIER', h: el, I, onCode: welcome, rerender: () => renderLogin() });
      fill(root, el('div', { class: 'cx-login' },
        el('a', { class: 'cx-back', href: '#/account' }, I('back'), 'Compte'),
        el('div', { class: 'cx-radar' }, T.vehicleTop('MOTO')),
        el('h1', { text: 'Espace livreur' }),
        pending ? join : null,
        el('p', { class: 'muted', text: 'Saisissez le code à 8 caractères remis par Winged Eats.' }),
        el('form', {
          class: 'cx-card',
          onsubmit: async (e) => {
            e.preventDefault();
            fill(error);
            try {
              localStorage.setItem(KEY, input.value.trim().toUpperCase());
              await api('/login', { method: 'POST', body: { code: input.value.trim().toUpperCase() } });
              joinForget('COURIER');
              start();
            } catch (err) { localStorage.removeItem(KEY); fill(error, el('div', { class: 'alert', text: err.message })); }
          },
        }, input, error, el('button', { class: 'btn dark cx-primary', type: 'submit' }, 'Se connecter')),
        pending ? null : join,
        el('p', { class: 'small muted', text: 'Le code reste sur ce téléphone jusqu’à la déconnexion. Ne le partagez pas.' })));
      if (!pending) input.focus();
    }

    // Candidature acceptée : le code arrive sur ce téléphone, il ouvre l'espace.
    function welcome(code, application) {
      try { localStorage.setItem(KEY, code); } catch { /* navigation privée : le code reste affiché */ }
      joinForget('COURIER');
      fill(root, el('div', { class: 'cx-login' }, el('div', { class: 'cx-card join-card' }, joinWelcome({
        kind: 'COURIER', h: el, I, code, name: displayName(application.name), onOpen: () => start(),
      }))));
    }

    // Photo du livreur (vue par le client pendant la livraison), sinon le logo de son véhicule.
    const avatar = (cls = 'cx-av') => el('span', { class: cls },
      me.photo_url ? el('img', { src: `${API_SERVER}${me.photo_url}`, alt: '' }) : T.vehicleTop(me.vehicle));

    // Passage en ligne : le bouton s'allume avec une onde verte.
    let wentOnline = false;
    async function setOnline(online, button) {
      if (button) button.disabled = true;
      try { await api('/me', { method: 'PATCH', body: { is_online: online } }); wentOnline = online && !calm(); await refresh(true); }
      catch (err) { toast(err.message); if (button) button.disabled = false; }
    }

    function topBar() {
      const sw = el('button', {
        class: me.is_online ? (wentOnline ? 'cx-online on wave' : 'cx-online on') : 'cx-online', type: 'button', role: 'switch', 'aria-checked': String(me.is_online),
        onclick: (e) => setOnline(!me.is_online, e.currentTarget),
      }, el('span', { class: 'dot' }), el('span', { text: me.is_online ? 'En ligne' : 'Hors ligne' }));
      wentOnline = false;
      return el('header', { class: 'cx-top' }, avatar(),
        el('div', { class: 'cx-who' }, el('b', null, displayName(me.name), me.badges && me.badges.verified ? T.seal('Livreur vérifié') : null),
          el('small', { text: `Livreur · ${VEHICLE_LABEL[me.vehicle]}${isDemo() ? ' · compte de test' : ''}` })),
        sw);
    }

    function tabBar() {
      const items = [['courses', me.delivery ? 'Course' : 'Courses', 'moto'], ['gains', 'Gains', 'wallet'], ['profil', 'Profil', 'user']];
      return el('nav', { class: 'cx-tabs', 'aria-label': 'Espace livreur' }, items.map(([key, label, ic]) => el('button', {
        type: 'button', class: tab === key ? 'on' : '', 'aria-current': tab === key ? 'page' : null, onclick: () => setTab(key),
      }, I(ic), el('span', { text: label }), key === 'courses' && me.delivery ? el('i', { class: 'cx-live', 'aria-hidden': 'true' }) : null)));
    }

    function positionHelp() {
      return el('div', { class: 'cx-card' },
        el('h2', { text: document.body.dataset.gps === 'denied' ? 'Localisation refusée' : 'Recherche de votre position…' }),
        el('p', { class: 'muted', text: document.body.dataset.gps === 'denied'
          ? 'Autorisez la localisation dans votre navigateur pour recevoir des courses et être suivi par le client.'
          : 'Votre position sert à vous proposer les courses proches.' }),
        isDemo() ? el('button', {
          class: 'btn ghost cx-primary', type: 'button',
          onclick: async () => { stopGps(); await sendPosition(12.3700, -1.5200, null, true); toast('Position de test : centre de Ouaga'); refresh(true); },
        }, 'Utiliser une position de test') : null);
    }

    async function activatePush(button) {
      if (button) button.disabled = true;
      try {
        await api('/push', { method: 'POST', body: { subscription: await pushSubscription(API_SERVER) } });
        localStorage.setItem('we_push_c', '1');
        toast('Notifications activées');
      } catch (err) { toast(err.message); }
      refresh(true);
    }

    // Notifications du téléphone pour les courses proches (même application fermée).
    function pushNote() {
      if (pushOn('we_push_c')) return null;
      return el('div', { class: 'note cx-note' }, I('bell'),
        el('span', null, el('b', { text: 'Soyez prévenu des courses près de vous. ' }), 'Votre téléphone sonnera même écran verrouillé.'),
        el('button', { class: 'btn ghost', type: 'button', onclick: (e) => activatePush(e.currentTarget) }, 'Activer'));
    }

    function renderOffline(body) {
      fill(body, el('section', { class: 'cx-empty' },
        el('div', { class: 'cx-illu' }, T.vehicleTop(me.vehicle)),
        el('h2', { text: 'Vous êtes hors ligne' }),
        el('p', { class: 'muted', text: 'Passez en ligne pour recevoir les courses proches. Votre position n’est partagée que lorsque vous êtes en ligne ou en course.' }),
        el('button', { class: 'btn cx-primary', type: 'button', onclick: (e) => setOnline(true, e.currentTarget) }, 'Passer en ligne')));
    }

    async function renderOffers(body) {
      let data;
      try { data = await api('/deliveries'); } catch (err) { fill(body, el('div', { class: 'alert', text: err.message })); return; }
      if (!me || me.delivery || tab !== 'courses') return;
      if (data.position_required) { fill(body, positionHelp()); return; }
      const ids = data.deliveries.map((d) => d.id);
      // Nouvelle course : sa fiche monte, entourée d'un halo qui pulse.
      const freshIds = new Set(offersSeen && !calm() ? ids.filter((i) => !offersSeen.has(i)) : []);
      if (offersSeen && ids.some((i) => !offersSeen.has(i))) { ring(); toast('Nouvelle course près de vous'); }
      offersSeen = new Set(ids);
      fill(body,
        testMode ? el('div', { class: 'note cx-note' }, I('info'), el('span', null, el('b', { text: 'Position de test. ' }),
          'Vous êtes loin de Ouagadougou : votre véhicule est placé à Ouaga pour voir les courses. « Simuler » le fait rouler.')) : null,
        pushNote(),
        data.deliveries.length
          ? [el('h1', { class: 'cx-h', text: `Courses disponibles · ${data.deliveries.length}` }),
            zonesButton('link'),
            el('div', { class: 'cx-offers' }, data.deliveries.map((d) => el('article', { class: freshIds.has(d.id) ? 'cx-card cx-offer cx-new' : 'cx-card cx-offer' },
              el('div', { class: 'cx-offer-head' },
                el('div', { class: 'grow' }, el('b', { text: displayName(d.restaurant.name) }),
                  el('div', { class: 'small muted', text: [d.restaurant.quartier, d.restaurant.address_hint].filter(Boolean).join(' · ') })),
                el('div', { class: 'gain' }, fmt(d.earning), el('small', { text: 'à gagner' }))),
              el('div', { class: 'cx-chips' },
                el('span', { text: `Restaurant à ${km(d.pickup_km)}` }),
                el('span', { text: `Livraison ${km(d.trip_km)}` }),
                el('span', { class: d.status === 'READY' ? 'ready' : '', text: d.status === 'READY' ? 'Prête' : 'En préparation' })),
              el('button', {
                class: 'btn cx-primary', type: 'button',
                onclick: async (e) => {
                  e.currentTarget.disabled = true;
                  try { await api(`/deliveries/${d.id}/accept`, { method: 'POST' }); toast('Course acceptée : direction le restaurant'); await refresh(true); }
                  catch (err) { toast(err.message); refresh(true); }
                },
              }, 'Accepter la course'),
              el('button', {
                class: 'btn link', type: 'button',
                onclick: async (e) => {
                  e.currentTarget.disabled = true;
                  try { await api(`/deliveries/${d.id}/decline`, { method: 'POST' }); toast('Course écartée : elle reste proposée aux autres livreurs'); }
                  catch (err) { toast(err.message); }
                  refresh(true);
                },
              }, 'Pas intéressé'))))]
          : el('section', { class: 'cx-wait' },
            el('div', { class: 'cx-radar' }, T.vehicleTop(me.vehicle)),
            el('h2', { text: 'En attente de courses…' }),
            el('p', { class: 'muted', text: 'Les livraisons acceptées par un restaurant à moins de 8 km apparaîtront ici. Gardez l’application ouverte.' }),
            zonesButton()));
    }

    // ---------------------------------------------------------------------
    // Zones qui commandent : où ça commande, où il manque des livreurs (chiffres par quartier)
    // ---------------------------------------------------------------------
    // Carte des quartiers actifs (pastille plus grande et plus foncée quand ça commande plus ; anneau
    // rouge et « ! » quand il manque des livreurs) et les 3 plus actifs près du livreur, avec « Y aller ».
    // Chiffres recalculés chaque minute par le serveur ; la fenêtre se met à jour toute seule.
    const zonesButton = (cls = '') => el('button', { class: `cx-zones-btn ${cls}`.trim(), type: 'button', onclick: () => openZones() },
      I('pin'), el('span', { text: 'Voir les zones qui commandent' }));
    const several = (n, one, many) => (n > 1 ? many : one);
    function zoneDetails(z) {
      return [
        z.orders_hour ? `${z.orders_hour} commandes en 1 h` : z.orders_hour_low ? 'moins de 3 commandes en 1 h' : null,
        z.waiting ? `${z.waiting} ${several(z.waiting, 'attend', 'attendent')} un livreur` : null,
        z.couriers_free ? `${z.couriers_free} ${several(z.couriers_free, 'autre livreur disponible', 'autres livreurs disponibles')}` : 'aucun autre livreur disponible',
        z.distance_km !== null ? `à ${km(z.distance_km)}` : null,
      ].filter(Boolean).join(' · ');
    }
    let zonesOpen = null;
    function openZones() {
      if (zonesOpen || !root) return;
      let timer = null;
      let zmap = null;
      let markers = [];
      let showAll = false;
      let fitted = false;
      let last = null;
      const host = el('div', { class: 'cx-zmap' });
      const statusEl = el('p', { class: 'cx-zstatus', role: 'status', text: 'Chargement des zones…' });
      const listEl = el('div', { class: 'cx-zlist' });
      const closeBtn = el('button', { class: 'cx-zclose', type: 'button', 'aria-label': 'Fermer les zones' }, I('x'));
      const panel = el('section', { class: 'cx-zones', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Zones qui commandent' },
        el('div', { class: 'cx-ztop' }, el('span', { class: 'cx-zgrab', 'aria-hidden': 'true' }),
          el('div', { class: 'cx-zhead' },
            el('div', null, el('h2', { text: 'Zones qui commandent' }), el('small', { text: 'Où ça commande, où il manque des livreurs' })),
            closeBtn)),
        el('div', { class: 'cx-zscroll' }, host, statusEl, listEl,
          el('p', { class: 'cx-znote', text: 'Chiffres par quartier, mis à jour chaque minute : commandes à livrer de la dernière heure (comptées au quartier du restaurant) et commandes qui attendent un livreur. Aucune adresse de client, aucune position d’un autre livreur.' })));
      const bg = el('div', { class: 'cx-zbg', onclick: (e) => { if (e.target === bg) close(); } }, panel);
      // Hors de l'écran des courses (redessiné à chaque actualisation), avec les styles de l'espace livreur.
      const layer = el('div', { class: 'pro pro-c cx-zlayer' }, bg);
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      function close() {
        clearInterval(timer);
        document.removeEventListener('keydown', onKey);
        if (zmap) { try { zmap.map.remove(); } catch { /* déjà retirée */ } zmap = null; }
        layer.remove();
        zonesOpen = null;
      }
      closeBtn.onclick = close;
      document.body.append(layer);
      document.addEventListener('keydown', onKey);
      if (T.sheet) T.sheet(panel, panel.querySelector('.cx-ztop'), { onClose: close });
      closeBtn.focus();
      zonesOpen = { close };

      const selfPos = () => (lastPos ? [lastPos.longitude, lastPos.latitude] : me && me.position ? [me.position.longitude, me.position.latitude] : null);
      function paintList() {
        const zones = last ? last.zones : [];
        if (last) {
          const at = new Date(last.updated_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
          statusEl.textContent = `Mis à jour à ${at} · ${zones.length ? `${zones.length} ${several(zones.length, 'quartier actif', 'quartiers actifs')}` : 'aucun quartier actif'}`;
        }
        if (!zones.length) {
          fill(listEl, el('div', { class: 'cx-zempty' }, el('b', { text: 'Pas de commande en cours dans les quartiers.' }),
            el('span', { text: 'Restez en ligne : les courses arrivent dans l’onglet Courses.' })));
          return;
        }
        const near = zones.filter((z) => z.distance_km !== null && z.distance_km <= 8);
        const top = (near.length ? near : zones).slice(0, 3);
        fill(listEl,
          el('h3', { class: 'cx-zsub', text: showAll ? 'Tous les quartiers actifs' : near.length ? 'Près de vous' : 'Les plus actifs' }),
          (showAll ? zones : top).map((z) => el('article', { class: 'cx-zitem', 'data-zone': z.name },
            el('span', { class: `cx-zdot l${z.level}`, 'aria-hidden': 'true' }),
            el('div', { class: 'grow' },
              el('b', { text: z.name }),
              el('small', { text: zoneDetails(z) }),
              z.short ? el('span', { class: 'cx-zshort', text: 'Il manque des livreurs' }) : null),
            el('a', { class: 'cx-zgo', href: directions(z.latitude, z.longitude), target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Y aller : ${z.name}` }, 'Y aller'))),
          zones.length > top.length ? el('button', { class: 'cx-zmore', type: 'button', onclick: () => { showAll = !showAll; paintList(); } },
            showAll ? 'Voir seulement les plus proches' : `Voir les ${zones.length} quartiers actifs`) : null);
      }
      function paintMap() {
        if (!zmap) return;
        const { map: m, lib } = zmap;
        markers.forEach((x) => x.remove());
        markers = [];
        const self = selfPos();
        if (self) markers.push(new lib.Marker({ element: el('div', { class: 'tcourier self' }, T.vehicleTop(me.vehicle)), anchor: 'center' }).setLngLat(self).addTo(m));
        const zones = last ? last.zones : [];
        for (const z of [...zones].reverse()) {
          const pin = el('button', {
            class: `cx-zpin l${z.level}${z.short ? ' short' : ''}`, type: 'button', 'aria-label': `${z.name} : ${zoneDetails(z)}`,
            onclick: () => {
              showAll = true;
              paintList();
              const item = listEl.querySelector(`[data-zone="${CSS.escape(z.name)}"]`);
              if (item) item.scrollIntoView({ block: 'center', behavior: 'smooth' });
            },
          }, el('span', { class: 'dot' }, z.short ? el('i', { text: '!' }) : null), el('span', { class: 'lbl', text: z.name }));
          markers.push(new lib.Marker({ element: pin, anchor: 'top', offset: [0, -24] }).setLngLat([z.longitude, z.latitude]).addTo(m));
        }
        // Premier affichage : le livreur et les quartiers actifs les plus proches.
        if (!fitted && last) {
          fitted = true;
          const pts = [self, ...zones.filter((z) => z.distance_km === null || z.distance_km <= 10).slice(0, 6).map((z) => [z.longitude, z.latitude])].filter(Boolean);
          if (pts.length > 1) m.fitBounds(pts.reduce((b, p) => b.extend(p), new lib.LngLatBounds(pts[0], pts[0])), { padding: { top: 50, right: 60, bottom: 90, left: 60 }, maxZoom: 14, duration: 0 });
          else if (pts.length === 1) m.jumpTo({ center: pts[0], zoom: 13 });
        }
      }
      async function load() {
        if (!bg.isConnected) { close(); return; }
        try {
          last = await api('/zones');
          if (!bg.isConnected) return;
          paintList();
          paintMap();
        } catch (err) { statusEl.textContent = err.message; }
      }
      async function makeMap() {
        try {
          const made = await window.WEMap.create(host, selfPos() || [-1.5197, 12.3714], { compact: true });
          if (!bg.isConnected) { made.map.remove(); return; }
          zmap = made;
          // Mentions de la carte repliées derrière (i) : elles ne cachent pas les quartiers du bas.
          const fold = () => host.querySelectorAll('.maplibregl-ctrl-attrib').forEach((d) => { d.classList.remove('maplibregl-compact-show'); d.removeAttribute('open'); });
          fold();
          made.map.once('idle', fold);
          paintMap();
        } catch {
          window.WEMap.unavailable(host, () => { host.replaceChildren(); makeMap(); }, 'Carte indisponible pour le moment : la liste ci-dessous reste à jour.');
        }
      }
      makeMap();
      load();
      timer = setInterval(load, 60000);
    }

    // Itinéraire par les rues sur la carte du livreur : étape en cours en trait plein, suivante en pointillé.
    const lineData = (coords) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords || [] } });
    let streetRoute = { id: null, leg: null, coords: null };
    function drawRoutes(d) {
      if (!map || !d) return;
      const m = map.map;
      if (!m.getSource('ahead')) {
        m.addSource('next', { type: 'geojson', data: lineData([]) });
        m.addLayer({ id: 'next-line', type: 'line', source: 'next', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#30231D', 'line-width': 3, 'line-opacity': 0.45, 'line-dasharray': [1.2, 1.6] } });
        m.addSource('ahead', { type: 'geojson', data: lineData([]) });
        m.addLayer({ id: 'ahead-casing', type: 'line', source: 'ahead', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 9 } });
        m.addLayer({ id: 'ahead-line', type: 'line', source: 'ahead', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#30231D', 'line-width': 5 } });
      }
      const pos = lastPos ? [lastPos.longitude, lastPos.latitude] : null;
      // Jamais de ligne droite : sans nouveau tracé, on garde le dernier trajet par les rues de l'étape.
      const fresh = d.route && d.route.coordinates && d.route.coordinates.length > 1 ? d.route.coordinates : null;
      if (fresh) streetRoute = { id: d.id, leg: d.route.leg, coords: fresh };
      const ahead = fresh || (d.route && streetRoute.id === d.id && streetRoute.leg === d.route.leg ? streetRoute.coords : null);
      m.getSource('ahead').setData(lineData(ahead ? trimPath(ahead, pos) : []));
      if (d.next_route && d.next_route.coordinates && d.next_route.coordinates.length > 1) m.getSource('next').setData(lineData(d.next_route.coordinates));
      else if (!d.next_route) m.getSource('next').setData(lineData([]));
    }

    async function showMap(host, d) {
      if (map && mapDeliveryId === d.id) { host.replaceWith(map.host); map.map.resize(); updateMap(); drawRoutes(d); return; }
      dropMap();
      mapDeliveryId = d.id;
      try {
        const center = lastPos ? [lastPos.longitude, lastPos.latitude] : [d.restaurant.longitude, d.restaurant.latitude];
        const { map: m, lib } = await window.WEMap.create(host, center, {
          attribution: 'Itinéraires OSRM · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Corriger la carte</a>',
        });
        new lib.Marker({ element: el('div', { class: 'store-pin' }) }).setLngLat([d.restaurant.longitude, d.restaurant.latitude]).addTo(m);
        new lib.Marker({ color: '#D74331' }).setLngLat([d.customer.longitude, d.customer.latitude]).addTo(m);
        const self = new lib.Marker({ element: el('div', { class: 'tcourier self' }, T.vehicleTop(me.vehicle)), anchor: 'center', rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(center).addTo(m);
        const route = (d.route && d.route.coordinates) || [];
        const pts = [center, [d.restaurant.longitude, d.restaurant.latitude], [d.customer.longitude, d.customer.latitude], ...route];
        m.fitBounds(pts.reduce((b, p) => b.extend(p), new lib.LngLatBounds(pts[0], pts[0])), { padding: 50, maxZoom: 16, duration: 0 });
        map = { map: m, self, host };
        shownPos = center;
        // Orienté dès le départ dans le sens de l'itinéraire.
        const cap = T.startBearing(route);
        if (cap !== null) self.setRotation(cap - 90);
        drawRoutes(d);
      } catch (err) {
        // Carte lente à venir : « Réessayer » (et réessai tout seul au retour du réseau).
        mapDeliveryId = null;
        window.WEMap.unavailable(host, () => { if (me && me.delivery) showMap(host, me.delivery); });
      }
    }
    // Le logo du livreur suit sa position et se tourne dans sa direction (dès qu'il a bougé de 3 m).
    let shownPos = null;
    function updateMap() {
      if (!map || !lastPos) return;
      const p = [lastPos.longitude, lastPos.latitude];
      if (shownPos && T.metersBetween(shownPos, p) > 3) map.self.setRotation(T.bearingOf(shownPos, p) - 90);
      if (!shownPos || T.metersBetween(shownPos, p) > 3) shownPos = p;
      map.self.setLngLat(p);
    }

    // Au point du client : « Je suis arrivé » (si la position ne l'a pas détecté), « Client injoignable »
    // (attente de 10 minutes, client relancé, assistance Winged Eats prévenue).
    function arrivalBlock(d) {
      const left = waitLeft(d);
      const act = (label, path, done, confirmText) => el('button', {
        class: 'btn ghost cx-primary', type: 'button',
        onclick: async (e) => {
          if (confirmText && !window.confirm(confirmText)) return;
          const b = e.currentTarget;
          b.disabled = true;
          try { await api(`/deliveries/${d.id}/${path}`, { method: 'POST' }); toast(done); screenKey = ''; await refresh(true); }
          catch (err) { toast(err.offline ? 'Pas de connexion : réessayez dans un instant' : err.message); b.disabled = false; }
        },
      }, label);
      return el('div', { class: 'cx-arrive' },
        d.arrived_at
          ? el('div', { class: 'note ok' }, I('check'), el('span', { text: 'Le client est prévenu de votre arrivée.' }))
          : act('Je suis arrivé : prévenir le client', 'arrived', 'Client prévenu de votre arrivée'),
        left === null
          ? act('Client injoignable', 'unreachable', 'Client relancé · Winged Eats est prévenu',
            `Le client ne répond pas ? Il sera relancé, et Winged Eats prévenu. Attendez-le ${d.wait_minutes || 10} minutes à son point de livraison.`)
          : el('div', { class: left > 0 ? 'note warn' : 'note' }, I('clock'), el('span', null,
            el('span', { 'data-wait': '', text: waitText(left) }),
            d.support_phone ? [' ', el('a', { href: `tel:${d.support_phone}`, text: 'Appeler Winged Eats' })] : null)));
    }
    const waitText = (left) => (left > 0
      ? `Attente du client : encore ${left} min. Il a été relancé et Winged Eats est prévenu.`
      : 'Attente terminée. Winged Eats va vous contacter pour la suite.');

    // Course en cours : carte en grand, fiche dessous (à côté sur tablette).
    function renderDelivery(body, d) {
      const picked = d.status === 'IN_DELIVERY';
      const ready = d.status === 'READY';
      const target = picked ? d.customer : d.restaurant;
      const mapHost = el('div', { class: 'cx-map', 'aria-label': 'Carte de la course' });
      const code = el('input', { class: 'code-input', inputmode: 'numeric', maxlength: 4, placeholder: '• • • •', 'aria-label': 'Code donné par le client' });
      const error = el('div');
      const leg = d.route ? `${Math.max(1, Math.round(d.route.duration_s / 60))} min · ${km(d.route.distance_m / 1000)}` : null;
      fill(body, el('div', { class: 'cx-run' }, mapHost, el('section', { class: 'cx-sheet' },
        el('div', { class: 'sheet-handle' }, el('span', { class: 'grab' }),
          el('button', { class: 'sheet-toggle', type: 'button', 'data-sheet-toggle': '', 'aria-label': 'Réduire ou agrandir la fiche' }, I('down'))),
        el('div', { class: 'cx-step' }, el('span', { class: 'chip', text: picked ? 'Étape 2 sur 2 · livraison' : 'Étape 1 sur 2 · récupération' }),
          leg ? el('span', { class: 'cx-eta', text: leg }) : null),
        el('h2', { text: picked ? `Livrez ${d.customer.name}` : displayName(d.restaurant.name) }),
        el('p', { class: 'muted', text: picked ? (d.customer.repere || 'Point exact du client sur la carte') : [d.restaurant.quartier, d.restaurant.address_hint].filter(Boolean).join(' · ') }),
        picked ? null : el('ul', { class: 'items' }, d.items.map((it) => el('li', { text: `${it.quantity} × ${it.item_name}${it.options_label ? ` (${it.options_label})` : ''}` }))),
        d.note ? el('div', { class: 'note cx-note' }, I('info'), el('span', { text: d.note })) : null,
        el('div', { class: 'cx-actions' },
          talk ? el('button', { class: 'cx-act', type: 'button', onclick: () => talk.openChat() }, I('chat'), 'Message',
            el('span', { class: 'cx-dot', 'data-unread': '', hidden: !talk.unread, text: String(talk.unread) })) : null,
          talk ? el('button', { class: 'cx-act', type: 'button', onclick: () => talk.call() }, I('phone'), 'Appeler') : null,
          el('a', { class: 'cx-act', href: directions(target.latitude, target.longitude), target: '_blank', rel: 'noopener noreferrer' }, I('loc'), 'GPS'),
          isDemo() ? el('button', { class: 'cx-act', type: 'button', onclick: () => simulateTo(target, d.route && d.route.coordinates) }, I('moto'), simulation ? 'En route…' : 'Simuler') : null),
        picked
          ? [el('div', { class: 'cx-collect' }, el('span', { text: 'À encaisser en espèces' }), el('b', { text: fmt(d.to_collect) })),
            arrivalBlock(d),
            pendingDeliver() && pendingDeliver().id === d.id
              ? el('div', { class: 'note warn' }, I('info'), el('span', { text: `Code « ${pendingDeliver().code} » enregistré sans connexion : il sera vérifié dès le retour du réseau.` }))
              : null,
            el('p', { class: 'small muted', text: `Demandez au client son code à 4 chiffres (${d.code_attempts_left} essai${d.code_attempts_left > 1 ? 's' : ''} possibles).` }),
            el('form', {
              onsubmit: async (e) => {
                e.preventDefault();
                fill(error);
                const value = code.value.trim();
                try {
                  const r = await api(`/deliveries/${d.id}/deliver`, { method: 'POST', body: { code: value } });
                  stopSimulation();
                  toast(`Livraison terminée · ${fmt(r.collected)} encaissés`);
                  await refresh(true);
                } catch (err) {
                  if (err.offline && /^\d{4}$/.test(value)) {
                    // Sans réseau : le code est gardé et vérifié au retour du réseau.
                    localStorage.setItem(PENDING_KEY, JSON.stringify({ id: d.id, code: value, at: Date.now() }));
                    toast('Code enregistré : vérification dès le retour du réseau');
                    screenKey = '';
                    refresh(true);
                    return;
                  }
                  fill(error, el('div', { class: 'alert', text: err.message }));
                }
              },
            }, code, error, el('button', { class: 'btn green cx-primary', type: 'submit' }, 'Valider la livraison'))]
          : [ready ? el('div', { class: 'note ok', text: 'La commande est prête : récupérez-la au comptoir.' })
            : el('div', { class: 'note', text: 'Le restaurant prépare la commande. Vous pourrez la récupérer dès qu’elle sera prête.' }),
          el('button', {
            class: 'btn dark cx-primary', type: 'button', disabled: !ready,
            onclick: async (e) => {
              e.currentTarget.disabled = true;
              try { await api(`/deliveries/${d.id}/pickup`, { method: 'POST' }); toast('Commande récupérée : direction le client'); await refresh(true); }
              catch (err) { toast(err.message); refresh(true); }
            },
          }, 'J’ai récupéré la commande'),
          el('button', {
            class: 'btn link', type: 'button',
            onclick: async () => {
              if (!window.confirm('Abandonner cette course ? Elle sera proposée à un autre livreur.')) return;
              try { await api(`/deliveries/${d.id}/release`, { method: 'POST' }); stopSimulation(); toast('Course abandonnée'); await refresh(true); }
              catch (err) { toast(err.message); }
            },
          }, 'Abandonner la course')])));
      showMap(mapHost, d);
      // Feuille du bas : glisser vers le bas (ou toucher la poignée) pour voir toute la carte.
      const sheet = body.querySelector('.cx-sheet');
      const handle = sheet.querySelector('.sheet-handle');
      const ctl = T.sheet(sheet, handle, {
        compact: true,
        peek: () => { const h = sheet.querySelector('h2'); return h ? Math.round(h.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top + 14) : 140; },
        onChange: (down) => { sheetDown = down ? d.id : null; },
      });
      if (sheetDown === d.id) ctl.collapse(false);
    }
    let sheetDown = null;

    // Gains : les montants défilent jusqu'à leur valeur (depuis la valeur affichée la fois d'avant).
    const shownGains = {};
    function countB(key, value) {
      const b = el('b', { text: fmt(value) });
      const from = shownGains[key] === undefined ? 0 : shownGains[key];
      shownGains[key] = value;
      if (from === value || calm()) return b;
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / 900);
        b.textContent = fmt(Math.round(from + (value - from) * (1 - (1 - k) ** 3)));
        if (k < 1 && b.isConnected) requestAnimationFrame(step);
      };
      b.textContent = fmt(from);
      requestAnimationFrame(step);
      return b;
    }
    function renderGains(body) {
      const s = me.stats || { today: { deliveries: 0, earnings: 0 }, week: { deliveries: 0, earnings: 0 }, total: { deliveries: 0, earnings: 0 } };
      const courses = (n) => `${n} livraison${n > 1 ? 's' : ''}`;
      fill(body, el('section', null,
        el('h1', { class: 'cx-h', text: 'Gains' }),
        el('div', { class: 'cx-gain-hero' }, el('small', { text: 'Aujourd’hui' }), countB('today', s.today.earnings), el('span', { text: courses(s.today.deliveries) })),
        el('div', { class: 'cx-stats' },
          el('div', { class: 'cx-stat' }, el('small', { text: '7 derniers jours' }), countB('week', s.week.earnings), el('span', { class: 'muted', text: courses(s.week.deliveries) })),
          el('div', { class: 'cx-stat' }, el('small', { text: 'Depuis le début' }), countB('total', s.total.earnings), el('span', { class: 'muted', text: courses(s.total.deliveries) }))),
        el('p', { class: 'small muted', style: 'margin-top:14px', text: 'Vos gains sont les frais de livraison des courses terminées. Le client paie la commande en espèces : vous remettez la part du restaurant selon l’accord avec Winged Eats.' })),
        gainsHistory());
    }

    // Sous les gains : bilans par jour, semaine, mois, année et courses livrées (gardés d'un affichage à
    // l'autre, rechargés quand les gains changent).
    let gainsPanel = null;
    function gainsHistory() {
      if (gainsPanel) { gainsPanel.refresh(); return gainsPanel; }
      const n = (x) => Number(x).toLocaleString('fr-FR').replace(/\s/g, ' ');
      const km = (x) => `${String(Math.round(Number(x) * 10) / 10).replace('.', ',')} km`;
      gainsPanel = statsPanel({
        api,
        title: 'Historique et bilans',
        measures: [{ key: 'earnings', label: 'Gains', format: fmt }, { key: 'deliveries', label: 'Livraisons', format: n }],
        tiles: (t) => [['Gains', fmt(t.earnings)], ['Livraisons', n(t.deliveries)], ['Distance', km(t.km)]],
        allTime: (a) => `Depuis le début : ${fmt(a.earnings)} · ${n(a.deliveries)} livraison${a.deliveries > 1 ? 's' : ''}`,
        listTitle: 'Courses livrées',
        empty: 'Aucune livraison sur cette période.',
        row: (c) => el('li', { class: 'stx-row' },
          el('div', { class: 'grow' },
            el('b', { text: [displayName(c.restaurant.name), c.restaurant.quartier].filter(Boolean).join(' · ') }),
            el('small', { text: `${whenOf(c.delivered_at)} · ${km(c.distance_km)} · course n°${c.id}` })),
          el('div', { class: 'stx-amt' }, el('b', { text: fmt(c.earning) }))),
      });
      return gainsPanel;
    }

    // Photo du livreur : recadrée en carré de 512 px (JPEG), envoyée au serveur.
    function squareJpeg(file, size = 512) {
      return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          const side = Math.min(img.naturalWidth, img.naturalHeight);
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          canvas.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
          URL.revokeObjectURL(url);
          canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image illisible'))), 'image/jpeg', 0.85);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Cette image ne peut pas être lue')); };
        img.src = url;
      });
    }
    async function sendPhoto(blob) {
      const res = await fetch(`${API_SERVER}/api/courier/photo`, {
        method: blob ? 'PUT' : 'DELETE',
        headers: { ...(blob ? { 'Content-Type': 'image/jpeg' } : {}), Authorization: `Bearer ${localStorage.getItem(KEY)}` },
        body: blob || undefined,
      }).catch(() => { throw new Error('Connexion impossible. Vérifiez votre réseau.'); });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Envoi impossible, réessayez.');
    }

    function renderProfile(body) {
      const pick = el('input', {
        type: 'file', accept: 'image/*', hidden: true,
        onchange: async (e) => {
          const file = e.currentTarget.files && e.currentTarget.files[0];
          if (!file) return;
          try { await sendPhoto(await squareJpeg(file)); toast('Photo enregistrée'); } catch (err) { toast(err.message); }
          refresh(true);
        },
      });
      const row = (ic, title, sub, onclick) => el('button', { class: 'cx-row', type: 'button', onclick }, I(ic),
        el('span', null, title, sub ? el('small', { text: sub }) : null), I('right'));
      fill(body, el('section', null,
        el('div', { class: 'cx-profile' },
          el('button', { class: 'cx-photo', type: 'button', 'aria-label': me.photo_url ? 'Changer votre photo' : 'Ajouter votre photo', onclick: () => pick.click() },
            avatar('cx-av xl'), el('span', { class: 'cam', 'aria-hidden': 'true', text: '+' })),
          pick,
          el('h1', { class: 'cx-h', text: displayName(me.name) }),
          el('p', { class: 'muted', text: [`Livreur à ${VEHICLE_LABEL[me.vehicle]}`, me.phone].filter(Boolean).join(' · ') }),
          T.badges(me.badges),
          me.rating
            ? el('p', { class: 'cx-rating' }, I('star'), el('b', { text: String(me.rating.avg.toFixed(1)).replace('.', ',') }), ` · ${me.rating.count} note${me.rating.count > 1 ? 's' : ''} de clients`)
            : el('p', { class: 'small muted', text: 'Pas encore de note : les clients notent chaque livraison.' }),
          me.badges && me.badges.verified ? null : el('p', { class: 'small muted', text: 'Pas encore vérifié : Winged Eats contrôle votre pièce d’identité et votre permis, puis active le badge.' }),
          me.photo_url
            ? el('button', { class: 'btn link', type: 'button', onclick: async () => { try { await sendPhoto(null); toast('Photo retirée'); } catch (err) { toast(err.message); } refresh(true); } }, 'Retirer la photo')
            : el('p', { class: 'small muted', text: 'Ajoutez votre photo : le client la voit pendant la livraison, pour vous reconnaître.' })),
        el('div', { class: 'cx-list' },
          row('bell', 'Notifications', pushOn('we_push_c') ? 'Activées sur ce téléphone' : 'Touchez pour être prévenu des courses proches', pushOn('we_push_c') ? null : (e) => activatePush(e.currentTarget)),
          row(me.badges && me.badges.plan === 'PRO' ? 'star' : 'crown', 'Abonnement',
            me.badges && me.badges.plan ? `Livreur ${T.planLabel[me.badges.plan]} · voir les offres` : 'Sans abonnement · voir les offres', () => { location.hash = '#/abonnement/l'; }),
          row('help', 'Aide et informations', 'Aide, confidentialité, conditions d’utilisation', () => { location.hash = '#/infos'; }),
          row('home', 'Mode client', 'Commander comme client', () => { location.hash = '#/'; }),
          row('x', 'Se déconnecter', 'Le code sera redemandé', () => { if (window.confirm('Se déconnecter de l’espace livreur ?')) logout(); }))));
    }

    async function refresh(force = false) {
      try {
        me = await api('/me');
        if (offline) { offline = false; force = true; }
        saveMe(me);
        if (pendingDeliver()) { await flushPending(); me = await api('/me'); force = true; }
      } catch (err) {
        if (!err.offline) { if (localStorage.getItem(KEY)) toast(err.message); return; }
        // Pas de réseau : la course reste à l'écran (ou revient depuis le téléphone).
        const first = !offline;
        offline = true;
        if (!me) me = cachedMe();
        if (!me) { if (first) toast('Pas de connexion. Réessai automatique…'); return; }
        if (!first && !force) return;
        force = true;
      }
      if (me.position && !lastPos) lastPos = me.position;
      syncTalk(me.delivery);
      if (me.is_online || me.delivery) startGps(); else { stopGps(); stopSimulation(); }
      // Itinéraire recalculé par le serveur à chaque actualisation : la carte suit le livreur.
      if (me.delivery && mapDeliveryId === me.delivery.id) drawRoutes(me.delivery);
      // L'écran n'est redessiné qu'au changement d'état (pas à chaque actualisation).
      const d0 = me.delivery;
      const key = JSON.stringify([tab, me.is_online, d0 && d0.id, d0 && d0.status, d0 && d0.code_attempts_left, d0 && d0.arrived_at, d0 && d0.unreachable_at, waitLeft(d0) === 0, offline, Boolean(pendingDeliver()), Boolean(simulation), me.photo_url, me.badges, tab === 'gains' && me.stats]);
      if (!force && key === screenKey && !(tab === 'courses' && me.is_online && !me.delivery)) {
        updateMap();
        const wait = root.querySelector('[data-wait]');
        if (wait && me.delivery) wait.textContent = waitText(waitLeft(me.delivery));
        return;
      }
      screenKey = key;
      const running = tab === 'courses' && me.delivery;
      const body = el('main', { class: 'cx-body' });
      fill(root, el('div', { class: running ? 'cx running' : 'cx' }, topBar(),
        offline ? el('div', { class: 'cx-offline', role: 'status' }, I('info'), el('span', null, el('b', { text: 'Pas de connexion. ' }), 'La course reste affichée ; vos actions partiront au retour du réseau.')) : null,
        body, tabBar()));
      // Tablette : la barre latérale se place juste sous la barre du haut, quelle que soit sa hauteur.
      const head = root.querySelector('.cx-top');
      const measure = () => {
        const cx = root.querySelector('.cx');
        if (!cx) return;
        cx.style.setProperty('--cx-head', `${head.offsetHeight}px`);
        const bar = root.querySelector('.cx-tabs');
        cx.style.setProperty('--cx-tabs', bar && !window.matchMedia('(min-width: 768px)').matches ? `${bar.offsetHeight}px` : '0px');
      };
      measure();
      if (headObserver) headObserver.disconnect();
      headObserver = window.ResizeObserver ? new ResizeObserver(measure) : null;
      if (headObserver) headObserver.observe(head, { box: 'border-box' });
      remeasure = measure;
      if (tab === 'gains') { dropMap(); return renderGains(body); }
      if (tab === 'profil') { dropMap(); return renderProfile(body); }
      if (me.delivery) return renderDelivery(body, me.delivery);
      dropMap();
      if (!me.is_online) return renderOffline(body);
      return renderOffers(body);
    }

    function start() {
      if (timer) clearInterval(timer);
      refresh(true);
      timer = setInterval(() => refresh(), POLL_MS);
    }

    return {
      mount(container) { root = container; screenKey = ''; if (localStorage.getItem(KEY)) start(); else renderLogin(); },
      stop() {
        if (zonesOpen) zonesOpen.close();
        syncTalk(null);
        if (timer) clearInterval(timer);
        timer = null;
        stopGps();
        stopSimulation();
        if (map) { map.map.remove(); map = null; mapDeliveryId = null; }
        screenKey = '';
      },
    };
  })();

  global.WEPro = { restaurant: restaurantSpace, courier: courierSpace };
}(window));
