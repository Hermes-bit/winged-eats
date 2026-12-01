'use strict';

// Espaces professionnels de l'application Winged Eats : restaurateur et livreur.
// Chargé seulement quand on ouvre « Compte → Mon restaurant » ou « Compte → Livrer avec Winged Eats »
// (#/pro/restaurant, #/pro/livreur). Chaque espace s'affiche dans un conteneur aux styles isolés
// (pro.css : .pro-r pour le restaurateur, .pro-c pour le livreur).

(function attach(global) {
  // Sonnerie et vibration quand l'application est ouverte : nouvelle commande ou nouvelle course.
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

      fill(root, el('div', { class: 'login' },
        el('section', { class: 'login-hero' },
          el('div', { class: 'logo' }, logoMark(), el('b', null, 'Winged ', el('span', { style: 'color:var(--gold-500)', text: 'Eats' }))),
          el('div', null, el('span', { class: 'eyebrow', text: 'Espace restaurateur' })),
          el('p', { text: 'Recevez les commandes, suivez la préparation et gérez vos ruptures en temps réel.' })),
        el('section', { class: 'login-card' },
          el('a', { class: 'sublink', href: '#/account', style: 'display:inline-block;margin-bottom:10px' }, '← Retour au compte'),
          el('h1', { text: 'Connexion' }),
          el('p', { id: 'code-help', text: 'Saisissez le code à 8 caractères remis lors de votre inscription.' }),
          form,
          el('div', { class: 'login-foot' }, icon('lock'), el('span', { text: 'Le code reste sur ce téléphone jusqu’à la déconnexion. Ne le partagez pas.' })))));
      input.focus();
    }

    // ---------------------------------------------------------------------
    // Tableau de bord
    // ---------------------------------------------------------------------

    function start() {
      showAllDone = false;
      const name = displayName(restaurant.name);
      const openSwitch = el('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': 'true', disabled: true },
        el('span', { class: 'track' }), el('span', { class: 'lbl', text: '…' }));
      const tabs = el('div', { class: 'segctl', role: 'tablist' });
      const content = el('main', { class: 'wrap' });
      shell = { openSwitch, tabs, content, isOpen: null, pending: 0, loadedOnce: false };

      fill(root,
        el('header', { class: 'topbar' },
          el('div', { class: 'wrap' },
            el('div', { class: 'topbar-row' },
              el('span', { class: 'lsq', 'aria-hidden': 'true', text: initials(restaurant.name) }),
              el('div', { class: 'who' },
                el('small', { text: 'Espace restaurateur · sans abonnement' }),
                el('b', null, name, isDemo(restaurant.name) ? el('span', { class: 'demo-chip', text: 'Démo' }) : null)),
              el('a', { class: 'sublink', href: '#/' }, '← Mode client'),
              openSwitch,
              el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Se déconnecter', title: 'Se déconnecter', onclick: logout }, icon('logout'))),
            tabs)),
        content);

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

      renderTabs();
      showTab(tab);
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
      const tabBtn = (key, label, count) => el('button', {
        class: tab === key ? 'on' : '', type: 'button', role: 'tab', 'aria-selected': String(tab === key),
        onclick: () => { if (tab !== key) { tab = key; renderTabs(); showTab(key); } },
      }, label, count ? el('span', { class: 'cnt', text: String(count) }) : null);
      fill(shell.tabs, tabBtn('orders', 'Commandes', shell.pending), tabBtn('menu', 'Mon menu'));
    }

    function showTab(key) {
      stopTimer();
      window.scrollTo({ top: 0 });
      if (key === 'menu') return renderMenu();
      return renderOrders();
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

      return el('article', { class: `ocard s-${o.status}`, 'aria-label': `Commande ${o.id}, ${label}` },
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
        fill(content, intro, modesPanel(menu),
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
      stop() { stopTimer(); keepAwake(false); shell = null; document.title = 'Winged Eats'; },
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

    const VEHICLE_SVG = {
      MOTO: '<svg viewBox="0 0 64 44" aria-hidden="true"><rect x="5" y="9" width="15" height="13" rx="2.5" fill="#E8B654" stroke="#30231D" stroke-width="1.6"/><circle cx="14" cy="34" r="7.5" fill="#30231D"/><circle cx="14" cy="34" r="2.6" fill="#D9CFC6"/><circle cx="51" cy="34" r="7.5" fill="#30231D"/><circle cx="51" cy="34" r="2.6" fill="#D9CFC6"/><path d="M14 34l8-9h17l6-9" stroke="#30231D" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M45 16l6 18" stroke="#30231D" stroke-width="3.2" stroke-linecap="round"/><path d="M41 15h8" stroke="#30231D" stroke-width="3" stroke-linecap="round"/><rect x="20" y="22" width="22" height="7" rx="3.5" fill="#D74331"/><path d="M27 23l9-11" stroke="#30231D" stroke-width="6.5" stroke-linecap="round"/><path d="M33 14l10 2" stroke="#30231D" stroke-width="3.6" stroke-linecap="round"/><path d="M28 24l7 6h5" stroke="#3F5D8A" stroke-width="4.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="38" cy="8" r="5.6" fill="#D74331" stroke="#30231D" stroke-width="1.4"/></svg>',
      CAR: '<svg viewBox="0 0 64 44" aria-hidden="true"><path d="M4 33v-8c0-3 2-4.6 4.6-5.2l7.4-1.6 7-7.4c1-1 2-1.6 3.4-1.6h16.4c1.4 0 2.6.5 3.6 1.5l7 7.6 4.8.9C61 19.8 62 21.4 62 24v9z" fill="#D74331" stroke="#30231D" stroke-width="1.6" stroke-linejoin="round"/><path d="M19 18.4l5.6-6c.5-.6 1.2-.8 1.9-.8h7.5v6.8zM36 11.6h6.6c.7 0 1.4.3 1.9.8l5.4 6H36z" fill="#CFE6F2" stroke="#30231D" stroke-width="1.2"/><circle cx="17" cy="33" r="6.6" fill="#30231D"/><circle cx="17" cy="33" r="2.4" fill="#D9CFC6"/><circle cx="49" cy="33" r="6.6" fill="#30231D"/><circle cx="49" cy="33" r="2.4" fill="#D9CFC6"/></svg>',
    };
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
    const vehicleIcon = (v) => { const s = el('span'); s.innerHTML = VEHICLE_SVG[v] || VEHICLE_SVG.MOTO; return s.firstChild; };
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
      } catch { throw new Error('Connexion impossible. Vérifiez votre réseau.'); }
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

    // Itinéraire à partir de la position actuelle : on reprend le tracé au point le plus proche.
    function trimPath(coords, pos) {
      if (!coords || coords.length < 2) return [];
      if (!pos) return coords;
      let best = 0;
      let bestD = Infinity;
      coords.forEach((c, i) => { const d = (c[0] - pos[0]) ** 2 + (c[1] - pos[1]) ** 2; if (d < bestD) { bestD = d; best = i; } });
      return [pos, ...coords.slice(best + 1)];
    }

    // Démonstration : le véhicule suit l'itinéraire par les rues (ligne droite à défaut), en une minute
    // environ, une position toutes les 2 s : le client le voit rouler sur sa carte.
    function simulateTo(target, route) {
      stopSimulation();
      stopGps();
      const start = lastPos || { latitude: target.latitude + 0.012, longitude: target.longitude - 0.01 };
      const from = [start.longitude, start.latitude];
      const end = [target.longitude, target.latitude];
      const pts = route && route.length > 1 ? [...trimPath(route, from), end] : [from, end];
      const meters = (a, b) => Math.hypot((b[0] - a[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (b[1] - a[1]) * 110540);
      const cum = [0];
      for (let k = 1; k < pts.length; k += 1) cum.push(cum[k - 1] + meters(pts[k - 1], pts[k]));
      const total = cum[cum.length - 1];
      const steps = Math.max(12, Math.min(40, Math.round(total / 90)));
      let i = 0;
      simulation = setInterval(() => {
        i += 1;
        const dist = Math.min(total, (total * i) / steps);
        let k = 1;
        while (k < cum.length - 1 && cum[k] < dist) k += 1;
        const t = cum[k] > cum[k - 1] ? (dist - cum[k - 1]) / (cum[k] - cum[k - 1]) : 1;
        const lon = pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t;
        const lat = pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t;
        sendPosition(lat, lon, null, true);
        if (i >= steps) { stopSimulation(); toast('Arrivé à destination (simulation)'); refresh(); }
      }, 2000);
      toast('Simulation lancée : le véhicule suit les rues, regardez la carte du client');
    }
    function stopSimulation() { if (simulation) clearInterval(simulation); simulation = null; }

    // ---------------------------------------------------------------------
    // Écrans
    // ---------------------------------------------------------------------

    function logout() {
      localStorage.removeItem(KEY);
      stopGps();
      stopSimulation();
      testMode = false;
      if (timer) clearInterval(timer);
      timer = null;
      if (map) { map.map.remove(); map = null; }
      me = null;
      renderLogin();
    }

    function renderLogin(message) {
      const input = el('input', { class: 'code-input', autocomplete: 'off', maxlength: 12, placeholder: 'CODE', 'aria-label': 'Code livreur' });
      const error = el('div');
      if (message) fill(error, el('div', { class: 'alert', text: message }));
      fill(root, el('div', { class: 'wrap', style: 'padding-top:40px' },
        el('div', { class: 'card' },
          el('p', { class: 'small muted', style: 'margin:0;font-weight:800;letter-spacing:.1em', text: 'WINGED EATS · LIVREUR' }),
          el('a', { href: '#/account', style: 'color:var(--red2);font-weight:800;text-decoration:none', text: '← Retour au compte' }),
          el('h1', { text: 'Connexion' }),
          el('p', { class: 'muted', text: 'Saisissez le code à 8 caractères remis par Winged Eats.' }),
          el('form', {
            onsubmit: async (e) => {
              e.preventDefault();
              fill(error);
              try {
                localStorage.setItem(KEY, input.value.trim().toUpperCase());
                await api('/login', { method: 'POST', body: { code: input.value.trim().toUpperCase() } });
                start();
              } catch (err) { localStorage.removeItem(KEY); fill(error, el('div', { class: 'alert', text: err.message })); }
            },
          }, input, error, el('button', { class: 'btn dark', type: 'submit' }, 'Se connecter')),
          el('p', { class: 'small muted', text: 'Le code reste sur ce téléphone jusqu’à la déconnexion. Ne le partagez pas.' }))));
      input.focus();
    }

    function header() {
      const sw = el('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(me.is_online), 'aria-label': me.is_online ? 'En ligne' : 'Hors ligne' },
        el('span', { text: me.is_online ? 'En ligne' : 'Hors ligne' }), el('span', { class: 'track' }));
      sw.onclick = async () => {
        sw.disabled = true;
        try { await api('/me', { method: 'PATCH', body: { is_online: !me.is_online } }); await refresh(true); }
        catch (err) { toast(err.message); sw.disabled = false; }
      };
      return el('header', { class: 'top' }, el('div', { class: 'row' },
        el('span', { class: 'veh' }, vehicleIcon(me.vehicle)),
        el('div', { class: 'who' }, el('small', { text: `Livreur · ${VEHICLE_LABEL[me.vehicle]}` }), el('b', { text: displayName(me.name) })),
        sw,
        el('a', { class: 'icon-btn', href: '#/', style: 'width:auto;padding:0 10px;font-size:13px;font-weight:800;display:grid;place-items:center;text-decoration:none', title: 'Revenir au mode client', text: 'Client' }),
        el('button', { class: 'icon-btn', type: 'button', style: 'width:auto;padding:0 10px;font-size:13px;font-weight:800', 'aria-label': 'Se déconnecter', title: 'Se déconnecter', onclick: logout, text: 'Quitter' })));
    }

    function positionHelp(extra) {
      return el('div', { class: 'note' },
        document.body.dataset.gps === 'denied'
          ? 'Localisation refusée : autorisez-la dans votre navigateur pour recevoir des courses et être suivi par le client.'
          : 'Recherche de votre position GPS…',
        isDemo() ? el('button', {
          class: 'btn ghost', type: 'button',
          onclick: async () => { stopGps(); await sendPosition(12.3700, -1.5200, null, true); toast('Position de démonstration : centre de Ouaga'); refresh(true); },
        }, 'Utiliser une position de démonstration') : null, extra);
    }

    // Notifications du téléphone pour les courses proches (même application fermée).
    function pushNote() {
      if (pushOn('we_push_c')) return null;
      return el('div', { class: 'note' },
        el('b', { text: 'Soyez prévenu des courses près de vous. ' }), 'Votre téléphone sonnera même écran verrouillé.',
        el('button', {
          class: 'btn ghost', type: 'button',
          onclick: async (e) => {
            e.currentTarget.disabled = true;
            try {
              await api('/push', { method: 'POST', body: { subscription: await pushSubscription(API_SERVER) } });
              localStorage.setItem('we_push_c', '1');
              toast('Notifications activées');
              refresh(true);
            } catch (err) { toast(err.message); refresh(true); }
          },
        }, 'Activer les notifications'));
    }

    async function renderOffers(body) {
      let data;
      try { data = await api('/deliveries'); } catch (err) { fill(body, el('div', { class: 'alert', text: err.message })); return; }
      if (!me || me.delivery) return;
      if (data.position_required) { fill(body, positionHelp()); return; }
      const ids = data.deliveries.map((d) => d.id);
      if (offersSeen && ids.some((i) => !offersSeen.has(i))) { ring(); toast('Nouvelle course près de vous'); }
      offersSeen = new Set(ids);
      fill(body,
        testMode ? el('div', { class: 'note' }, el('b', { text: 'Position de test. ' }),
          'Vous êtes loin de Ouagadougou : votre véhicule est placé à Ouaga pour voir les courses. « Simuler le trajet » le fait rouler.') : null,
        pushNote(),
        el('h2', { style: 'margin-top:16px', text: data.deliveries.length ? `Courses disponibles · ${data.deliveries.length}` : 'En attente de courses…' }),
        data.deliveries.length ? null : el('p', { class: 'muted', text: 'Les livraisons acceptées par un restaurant à moins de 8 km apparaîtront ici. Gardez cette page ouverte.' }),
        data.deliveries.map((d) => el('div', { class: 'card' },
          el('div', { class: 'offer' },
            el('div', { class: 'grow' },
              el('b', { text: displayName(d.restaurant.name) }),
              el('div', { class: 'small muted', text: [d.restaurant.quartier, d.restaurant.address_hint].filter(Boolean).join(' · ') }),
              el('span', { class: 'pill', text: `Restaurant à ${km(d.pickup_km)}` }),
              el('span', { class: 'pill', text: `Livraison ${km(d.trip_km)}` }),
              el('span', { class: 'pill gold', text: d.status === 'READY' ? 'Prête' : 'En préparation' })),
            el('div', { style: 'text-align:right' }, el('div', { class: 'earn', text: fmt(d.earning) }), el('div', { class: 'small muted', text: 'à gagner' }))),
          el('button', {
            class: 'btn', type: 'button',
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
          }, 'Pas intéressé'))));
    }

    // Itinéraire par les rues sur la carte du livreur : étape en cours en trait plein, suivante en pointillé.
    const lineData = (coords) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords || [] } });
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
      m.getSource('ahead').setData(lineData(d.route ? trimPath(d.route.coordinates, pos) : []));
      m.getSource('next').setData(lineData(d.next_route ? d.next_route.coordinates : []));
    }

    async function showMap(host, d) {
      if (map && mapDeliveryId === d.id) { host.replaceWith(map.host); map.map.resize(); updateMap(); drawRoutes(d); return; }
      if (map) { map.map.remove(); map = null; }
      mapDeliveryId = d.id;
      try {
        const center = lastPos ? [lastPos.longitude, lastPos.latitude] : [d.restaurant.longitude, d.restaurant.latitude];
        const { map: m, lib } = await window.WEMap.create(host, center, {
          attribution: 'Itinéraires OSRM · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Corriger la carte</a>',
        });
        new lib.Marker({ element: el('div', { class: 'store-pin' }) }).setLngLat([d.restaurant.longitude, d.restaurant.latitude]).addTo(m);
        new lib.Marker({ color: '#D74331' }).setLngLat([d.customer.longitude, d.customer.latitude]).addTo(m);
        const self = new lib.Marker({ element: el('div', { class: 'vehicle-marker' }, vehicleIcon(me.vehicle)) }).setLngLat(center).addTo(m);
        const route = (d.route && d.route.coordinates) || [];
        const pts = [center, [d.restaurant.longitude, d.restaurant.latitude], [d.customer.longitude, d.customer.latitude], ...route];
        m.fitBounds(pts.reduce((b, p) => b.extend(p), new lib.LngLatBounds(pts[0], pts[0])), { padding: 50, maxZoom: 16, duration: 0 });
        map = { map: m, self, host };
        drawRoutes(d);
      } catch (err) { host.replaceChildren(el('div', { class: 'alert', text: err.message })); }
    }
    function updateMap() { if (map && lastPos) map.self.setLngLat([lastPos.longitude, lastPos.latitude]); }

    function renderDelivery(body, d) {
      const picked = d.status === 'IN_DELIVERY';
      const ready = d.status === 'READY';
      const target = picked ? d.customer : d.restaurant;
      const mapHost = el('div', { class: 'map', 'aria-label': 'Carte de la course' });
      const code = el('input', { class: 'code-input', inputmode: 'numeric', maxlength: 4, placeholder: '• • • •', 'aria-label': 'Code donné par le client' });
      const error = el('div');
      fill(body,
        el('div', { class: 'steps', 'aria-hidden': 'true' }, [0, 1, 2].map((i) => el('i', { class: i < (picked ? 2 : 1) ? 'on' : '' }))),
        el('h1', { text: picked ? `2. Livrez ${d.customer.name}` : `1. Allez chez ${displayName(d.restaurant.name)}` }),
        mapHost,
        el('div', { class: 'card' },
          picked
            ? [el('b', { text: d.customer.name }),
              d.customer.repere ? el('div', { class: 'muted', text: `Repère : ${d.customer.repere}` }) : el('div', { class: 'muted', text: 'Point exact du client sur la carte' }),
              el('a', { class: 'btn ghost', href: `tel:${d.customer.phone}` }, `Appeler le client · ${d.customer.phone}`)]
            : [el('b', { text: displayName(d.restaurant.name) }),
              el('div', { class: 'muted', text: [d.restaurant.quartier, d.restaurant.address_hint].filter(Boolean).join(' · ') }),
              el('ul', { class: 'items' }, d.items.map((it) => el('li', { text: `${it.quantity} × ${it.item_name}${it.options_label ? ` (${it.options_label})` : ''}` })))],
          el('a', { class: 'btn ghost', href: directions(target.latitude, target.longitude), target: '_blank', rel: 'noopener noreferrer' }, 'Itinéraire GPS'),
          isDemo() ? el('button', { class: 'btn ghost', type: 'button', onclick: () => simulateTo(target, d.route && d.route.coordinates) }, simulation ? 'Simulation en cours…' : 'Simuler le trajet (démo)') : null),
        picked
          ? el('div', { class: 'card' },
            el('div', { class: 'lr' }, el('span', { text: 'À encaisser en espèces' }), el('b', { style: 'font-size:20px', text: fmt(d.to_collect) })),
            el('p', { class: 'small muted', text: `Demandez au client son code à 4 chiffres (${d.code_attempts_left} essai${d.code_attempts_left > 1 ? 's' : ''} possibles).` }),
            el('form', {
              onsubmit: async (e) => {
                e.preventDefault();
                fill(error);
                try {
                  const r = await api(`/deliveries/${d.id}/deliver`, { method: 'POST', body: { code: code.value.trim() } });
                  stopSimulation();
                  toast(`Livraison terminée · ${fmt(r.collected)} encaissés`);
                  await refresh(true);
                } catch (err) { fill(error, el('div', { class: 'alert', text: err.message })); }
              },
            }, code, error, el('button', { class: 'btn green', type: 'submit' }, 'Valider la livraison')))
          : el('div', { class: 'card' },
            ready ? el('div', { class: 'note ok', text: 'La commande est prête : récupérez-la au comptoir.' })
              : el('div', { class: 'note', text: 'Le restaurant prépare la commande. Vous pourrez la récupérer dès qu’elle sera prête.' }),
            el('button', {
              class: 'btn dark', type: 'button', disabled: !ready,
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
            }, 'Abandonner la course')));
      showMap(mapHost, d);
    }

    async function refresh(force = false) {
      try { me = await api('/me'); } catch (err) { if (localStorage.getItem(KEY)) toast(err.message); return; }
      if (me.position && !lastPos) lastPos = me.position;
      if (me.is_online || me.delivery) startGps(); else { stopGps(); stopSimulation(); }
      // Itinéraire recalculé par le serveur à chaque actualisation : la carte suit le livreur.
      if (me.delivery && mapDeliveryId === me.delivery.id) drawRoutes(me.delivery);
      // L'écran n'est redessiné qu'au changement d'état (pas à chaque actualisation).
      const key = JSON.stringify([me.is_online, me.delivery && me.delivery.id, me.delivery && me.delivery.status, me.delivery && me.delivery.code_attempts_left, Boolean(simulation)]);
      if (!force && key === screenKey && !(me.is_online && !me.delivery)) { updateMap(); return; }
      screenKey = key;
      const body = el('main', { class: 'wrap' });
      fill(root, header(), body);
      if (me.delivery) return renderDelivery(body, me.delivery);
      if (map) { map.map.remove(); map = null; mapDeliveryId = null; }
      if (!me.is_online) {
        fill(body, el('div', { class: 'card' },
          el('h2', { text: 'Vous êtes hors ligne' }),
          el('p', { class: 'muted', text: 'Mettez-vous en ligne (en haut à droite) pour recevoir les courses proches. Votre position est partagée uniquement quand vous êtes en ligne ou en course.' })));
        return;
      }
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
