'use strict';

// Espace livreur Winged Eats : en ligne, position GPS, courses proches, course en cours
// (restaurant → client), remise avec le code du client.

const API_SERVER = location.hostname.endsWith('github.io') ? 'https://winged-eats-1.onrender.com' : '';
const KEY = 'we_courier_code';
const POLL_MS = 5000;
const SEND_EVERY_MS = 5000;
const root = document.getElementById('root');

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
let simulation = null;
let map = null;
let mapDeliveryId = null;
let screenKey = '';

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
  document.getElementById('toasts').append(t);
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
  try { await api('/position', { method: 'POST', body: { latitude, longitude, heading } }); } catch { /* réessai à la prochaine position */ }
}

function startGps() {
  if (watchId !== null || simulation || !('geolocation' in navigator)) return;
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

// Démonstration : le véhicule roule en ligne droite jusqu'à la destination (une position toutes les 2 s).
function simulateTo(target, from) {
  stopSimulation();
  stopGps();
  const start = from || lastPos || { latitude: target.latitude + 0.012, longitude: target.longitude - 0.01 };
  const steps = 25;
  let i = 0;
  simulation = setInterval(() => {
    i += 1;
    const t = Math.min(1, i / steps);
    const lat = start.latitude + (target.latitude - start.latitude) * t;
    const lon = start.longitude + (target.longitude - start.longitude) * t;
    sendPosition(lat, lon, null, true);
    if (t >= 1) { stopSimulation(); toast('Arrivé à destination (simulation)'); refresh(); }
  }, 2000);
  toast('Simulation du trajet lancée : regardez la carte du client');
}
function stopSimulation() { if (simulation) clearInterval(simulation); simulation = null; }

// ---------------------------------------------------------------------
// Écrans
// ---------------------------------------------------------------------

function logout() {
  localStorage.removeItem(KEY);
  stopGps();
  stopSimulation();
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

async function renderOffers(body) {
  let data;
  try { data = await api('/deliveries'); } catch (err) { fill(body, el('div', { class: 'alert', text: err.message })); return; }
  if (!me || me.delivery) return;
  if (data.position_required) { fill(body, positionHelp()); return; }
  fill(body,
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
      }, 'Accepter la course'))));
}

async function showMap(host, d) {
  if (map && mapDeliveryId === d.id) { host.replaceWith(map.host); map.map.resize(); updateMap(d); return; }
  if (map) { map.map.remove(); map = null; }
  mapDeliveryId = d.id;
  try {
    const center = lastPos ? [lastPos.longitude, lastPos.latitude] : [d.restaurant.longitude, d.restaurant.latitude];
    const { map: m, lib } = await window.WEMap.create(host, center);
    new lib.Marker({ element: el('div', { class: 'store-pin' }) }).setLngLat([d.restaurant.longitude, d.restaurant.latitude]).addTo(m);
    new lib.Marker({ color: '#D74331' }).setLngLat([d.customer.longitude, d.customer.latitude]).addTo(m);
    const self = new lib.Marker({ element: el('div', { class: 'vehicle-marker' }, vehicleIcon(me.vehicle)) }).setLngLat(center).addTo(m);
    const pts = [center, [d.restaurant.longitude, d.restaurant.latitude], [d.customer.longitude, d.customer.latitude]];
    m.fitBounds(pts.reduce((b, p) => b.extend(p), new lib.LngLatBounds(pts[0], pts[0])), { padding: 50, maxZoom: 16, duration: 0 });
    map = { map: m, self, host };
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
          el('div', { class: 'muted', text: `Repère : ${d.customer.repere}` }),
          el('a', { class: 'btn ghost', href: `tel:${d.customer.phone}` }, `Appeler le client · ${d.customer.phone}`)]
        : [el('b', { text: displayName(d.restaurant.name) }),
          el('div', { class: 'muted', text: [d.restaurant.quartier, d.restaurant.address_hint].filter(Boolean).join(' · ') }),
          el('ul', { class: 'items' }, d.items.map((it) => el('li', { text: `${it.quantity} × ${it.item_name}${it.options_label ? ` (${it.options_label})` : ''}` })))],
      el('a', { class: 'btn ghost', href: directions(target.latitude, target.longitude), target: '_blank', rel: 'noopener noreferrer' }, 'Itinéraire GPS'),
      isDemo() ? el('button', { class: 'btn ghost', type: 'button', onclick: () => simulateTo(target) }, simulation ? 'Simulation en cours…' : 'Simuler le trajet (démo)') : null),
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

if (localStorage.getItem(KEY)) start(); else renderLogin();
