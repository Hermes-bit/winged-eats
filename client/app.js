'use strict';

// =====================================================================
// Winged Eats · application client
// Design : maquettes/maquette-winged-eats.html (rouge Faso, plats illustrés).
// Fonctions réelles : catalogue, panier, commande (espèces), suivi, restaurants Google.
// Fonctions en démonstration (signalées) : paiement mobile, SMS, livreur, abonnements.
// =====================================================================

// Points indicatifs ; les limites et l'exhaustivité des quartiers ne sont pas garanties.
// Pour Ouagadougou, données GeoNames adaptées (CC BY 4.0), sauf Zone du Bois.
const CITIES = {
  ouaga: {
    name: 'Ouagadougou', short: 'Ouaga',
    zones: [
      { name: 'Ouaga 2000', latitude: 12.31538, longitude: -1.50888 },
      { name: 'Zone du Bois', latitude: 12.3580, longitude: -1.5040 },
      { name: "Patte d'Oie", latitude: 12.32495, longitude: -1.51638 },
      { name: 'Zogona', latitude: 12.37829, longitude: -1.49058 },
      { name: 'Gounghin', latitude: 12.35895, longitude: -1.54442 },
      { name: '1200 Logements', latitude: 12.36888, longitude: -1.4975 },
      { name: 'Balkuy', latitude: 12.29979, longitude: -1.45207 },
      { name: 'Bendogo', latitude: 12.39508, longitude: -1.45425 },
      { name: 'Bilbalogho', latitude: 12.3626, longitude: -1.5311, aliases: ['Bilbalogo'] },
      { name: 'Bissighin', latitude: 12.39354, longitude: -1.60484 },
      { name: 'Boassa', latitude: 12.2921, longitude: -1.61694 },
      { name: 'Cissin', latitude: 12.32472, longitude: -1.53489 },
      { name: 'Cité An III', latitude: 12.3757, longitude: -1.53289, aliases: ['Cité An 3'] },
      { name: 'Cité An II', latitude: 12.34488, longitude: -1.52421 },
      { name: 'Cité An IV B', latitude: 12.39009, longitude: -1.56922 },
      { name: 'Cité Azimo', latitude: 12.40413, longitude: -1.55898 },
      { name: 'Cité Socogib', latitude: 12.38382, longitude: -1.4844, aliases: ['SOCOGIB'] },
      { name: 'Cité de la Caisse', latitude: 12.31054, longitude: -1.51716 },
      { name: 'Cité de l’Avenir', latitude: 12.39398, longitude: -1.45727 },
      { name: 'Dapoya', latitude: 12.38145, longitude: -1.52389 },
      { name: 'Dassasgho', latitude: 12.38719, longitude: -1.46896, aliases: ['Dassasgo'] },
      { name: 'Gounghin Nord', latitude: 12.3612, longitude: -1.55055 },
      { name: 'Gounghin Sud', latitude: 12.35298, longitude: -1.54342 },
      { name: 'Hamdalaye', latitude: 12.37666, longitude: -1.55029 },
      { name: 'Kalgondin', latitude: 12.35058, longitude: -1.49918, aliases: ['Kalghondin'] },
      { name: 'Kamboinsé', latitude: 12.4486, longitude: -1.56279 },
      { name: 'Kamsonghin', latitude: 12.35418, longitude: -1.52177 },
      { name: 'Kilwin', latitude: 12.39546, longitude: -1.58819 },
      { name: 'Kologh-Naba', latitude: 12.3833, longitude: -1.54276, aliases: ['Kologh Naba'] },
      { name: 'Kossodo', latitude: 12.41498, longitude: -1.47193 },
      { name: 'Koulouba', latitude: 12.36702, longitude: -1.51111 },
      { name: 'Kouritenga', latitude: 12.3197, longitude: -1.54269 },
      { name: 'Larlé', latitude: 12.37422, longitude: -1.54187 },
      { name: 'Nampougou', latitude: 12.34275, longitude: -1.58532 },
      { name: 'Nemnin', latitude: 12.3813, longitude: -1.53076 },
      { name: 'Nioko 1', latitude: 12.39501, longitude: -1.43861 },
      { name: 'Nioko 2', latitude: 12.43026, longitude: -1.45562 },
      { name: 'Nonsin', latitude: 12.37386, longitude: -1.56559 },
      { name: 'Ouidi', latitude: 12.37933, longitude: -1.54027 },
      { name: 'Paspanga', latitude: 12.37991, longitude: -1.51733 },
      { name: 'Pissy', latitude: 12.33815, longitude: -1.56503 },
      { name: 'Quartiers Saints', latitude: 12.35964, longitude: -1.52342 },
      { name: 'Samandin', latitude: 12.34977, longitude: -1.53241 },
      { name: 'Sandogo', latitude: 12.31785, longitude: -1.59374 },
      { name: 'Sanyiri', latitude: 12.34629, longitude: -1.48007 },
      { name: 'Silmiougou', latitude: 12.37149, longitude: -1.65651 },
      { name: 'Somgandé', latitude: 12.40927, longitude: -1.50267 },
      { name: 'Tabtenga', latitude: 12.37245, longitude: -1.4518, aliases: ['Taabtenga'] },
      { name: 'Tampouy', latitude: 12.39995, longitude: -1.57086 },
      { name: 'Tanghin', latitude: 12.39896, longitude: -1.53289 },
      { name: 'Toukin', latitude: 12.39678, longitude: -1.50234 },
      { name: 'Wayalghin', latitude: 12.3996, longitude: -1.47502 },
      { name: 'Wemtenga', latitude: 12.37056, longitude: -1.48919 },
      { name: 'Yamtenga', latitude: 12.34849, longitude: -1.44766 },
      { name: 'Zagtouli', latitude: 12.32924, longitude: -1.62566 },
      { name: 'Zone pilote de Cissin', latitude: 12.33359, longitude: -1.52965 },
      { name: 'Zongo', latitude: 12.34595, longitude: -1.59856 },
    ],
  },
  bobo: {
    name: 'Bobo-Dioulasso', short: 'Bobo',
    zones: [
      { name: 'Centre-ville', latitude: 11.1771, longitude: -4.2979 },
      { name: 'Koko', latitude: 11.1830, longitude: -4.2890 },
      { name: 'Sarfalao', latitude: 11.1580, longitude: -4.3120 },
    ],
  },
};
const MAX_QTY = 20;
const POLL_MS = 5000;
const TERMINAL = ['DELIVERED', 'REFUSED', 'CANCELLED'];
const STATUS = {
  PENDING: { label: 'Envoyée', title: 'Commande envoyée', text: 'En attente de confirmation du restaurant.', step: 0, chip: '#FFF1D6' },
  ACCEPTED: { label: 'Acceptée', title: 'Commande acceptée', text: 'Le restaurant lance la préparation.', step: 1, chip: '#FFF1D6' },
  PREPARING: { label: 'En préparation', title: 'En cuisine', text: 'Votre repas est en préparation.', step: 2, chip: '#FFF1D6' },
  READY: { label: 'Prête', title: 'Commande prête', text: 'Elle va vous être remise. Préparez votre code.', step: 3, chip: '#FFF1D6' },
  IN_DELIVERY: { label: 'En livraison', title: 'Votre livreur arrive', text: 'Il a récupéré votre commande et vient chez vous.', step: 4, chip: '#FFF1D6' },
  DELIVERED: { label: 'Livrée', title: 'Bon appétit !', text: 'Commande remise. Merci pour votre confiance.', step: 4, chip: '#E3F4EA' },
  REFUSED: { label: 'Refusée', title: 'Commande refusée', text: "Le restaurant n'a pas pu accepter votre commande.", step: -1, chip: '#FFE3DF' },
  CANCELLED: { label: 'Annulée', title: 'Commande annulée', text: 'Cette commande a été annulée.', step: -1, chip: '#FFE3DF' },
};
const STEP_LABELS = ['Acceptée', 'En préparation', 'Prête', 'Livrée'];
// Retrait sur place : mêmes étapes, mais le client vient chercher sa commande.
const PICKUP_STATUS = {
  PENDING: { text: 'En attente de confirmation du restaurant. Ne vous déplacez pas encore.' },
  READY: { title: 'Commande prête', text: 'Elle vous attend au restaurant. Présentez votre code au comptoir.' },
  DELIVERED: { label: 'Retirée', title: 'Bon appétit !', text: 'Commande retirée. Merci pour votre confiance.' },
};
const isPickupOrder = (o) => Boolean(o && o.fulfillment === 'PICKUP');
const VEHICLE_LABEL = { MOTO: 'à moto', CAR: 'en voiture' };
const DELIVERY_STEPS = ['Acceptée', 'En préparation', 'Prête', 'En route', 'Livrée'];
const PICKUP_STEPS = ['Acceptée', 'En préparation', 'Prête', 'Retirée'];
const STEP_OF = { PENDING: 0, ACCEPTED: 1, PREPARING: 2, READY: 3, IN_DELIVERY: 4 };
const stepLabels = (o) => (isPickupOrder(o) ? PICKUP_STEPS : DELIVERY_STEPS);
// Statut affiché : textes du retrait sur place, ou du livreur (recherche, trouvé, en route).
function statusOf(o) {
  const s = { ...STATUS[o.status], ...(isPickupOrder(o) ? PICKUP_STATUS[o.status] : null) };
  if (s.step >= 0) s.step = o.status === 'DELIVERED' ? stepLabels(o).length : STEP_OF[o.status];
  const c = o.courier;
  if (!isPickupOrder(o) && ['ACCEPTED', 'PREPARING', 'READY'].includes(o.status)) {
    if (c) s.text = `${displayName(c.name)} (${VEHICLE_LABEL[c.vehicle] || 'livreur'}) va chercher votre commande au restaurant.`;
    else if (o.searching_courier) s.text = `${s.text} Recherche d’un livreur…`;
  }
  if (o.status === 'IN_DELIVERY' && c) s.text = `${displayName(c.name)} arrive ${VEHICLE_LABEL[c.vehicle] || ''} avec votre commande.`;
  return s;
}

// Plats et boissons illustrés de la maquette.
const DISH_KEYS = [
  [/brochette|grill|kebab|dibi/i, 'bro'], [/poulet|ailes|chicken|bicyclette|choukouya/i, 'pou'],
  [/poisson|capitaine|tilapia|attiéké|attieke/i, 'poi'], [/pizza/i, 'piz'],
  [/burger|sandwich|frite|tacos|chawarma|shawarma|fast/i, 'bur'],
  [/bière|biere/i, 'beer'],
  [/bissap|jus|boisson|zoom|gingembre|\beau\b|soda|café|cafe|thé|glace|dêguê|degue/i, 'bis'],
  [/\btô\b|gombo|sauce|soupe|feuille|babenda/i, 'to'], [/riz/i, 'riz'],
];
const CAT_FOOD = {
  maquis: 'pou', grillades: 'bro', africaine: 'to', fastfood: 'bur', pizza: 'piz', chawarma: 'bur',
  asiatique: 'riz', europeenne: 'piz', cafe: 'bis', boulangerie: 'bur', desserts: 'bis', restaurant: 'riz',
};
// Catégorie d'un restaurant partenaire (libellés proposés à sa création dans l'admin) → illustration et filtre.
const PARTNER_CAT_KEY = {
  'Grillades': 'grillades', 'Cuisine africaine': 'africaine', 'Maquis': 'maquis', 'Plats du jour': 'africaine', 'Boissons': 'cafe',
  'Fast-food': 'fastfood', 'Pizza': 'pizza', 'Chawarma': 'chawarma', 'Asiatique': 'asiatique', 'Européenne': 'europeenne',
  'Café': 'cafe', 'Boulangerie': 'boulangerie', 'Desserts': 'desserts',
};
// Photo d'un plat envoyée par le restaurant (posée sur l'illustration, qui reste visible si elle échoue).
const photoSrc = (url) => (url ? `${API_SERVER}${url}` : null);
// Logo du restaurant (envoyé par le restaurateur) dans un rond ; rien s'il n'en a pas.
const restoLogo = (r, cls = 'rlogo') => (r && r.logo_url
  ? el('img', { class: cls, src: photoSrc(r.logo_url), alt: '', loading: 'lazy', decoding: 'async', onerror: (e) => e.currentTarget.remove() })
  : null);
const dishPhoto = (item) => (item && item.photo_url
  ? el('img', { class: 'ph', src: photoSrc(item.photo_url), alt: '', loading: 'lazy', decoding: 'async', onerror: (e) => e.currentTarget.remove() })
  : null);
// Plat indisponible : « Indisponible · En cuisson · retour à 18 h 00 ».
function backAt(iso) {
  const t = iso ? new Date(iso) : null;
  if (!t || Number.isNaN(t.getTime())) return null;
  const hour = t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86400000);
  if (t.toDateString() === today.toDateString()) return `retour à ${hour}`;
  if (t.toDateString() === tomorrow.toDateString()) return `retour demain à ${hour}`;
  return `retour le ${t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })} à ${hour}`;
}
const unavailableText = (item) => ['Indisponible', item.unavailable_reason, backAt(item.available_at)].filter(Boolean).join(' · ');
// Indicateur Ouvert / Fermé. Restaurant partenaire : ouvert = il reçoit les commandes maintenant
// (interrupteur sur Ouvert et restaurateur connecté). Fiche Google : horaires déclarés sur Google.
const openPill = (open) => (open === true || open === false
  ? el('span', { class: open ? 'st-pill on' : 'st-pill off', text: open ? 'Ouvert' : 'Fermé' })
  : null);
const RECENT_IDEAS = ['Poulet bicyclette', 'Riz gras', 'Attiéké poisson', 'Dêguê', 'Pizza'];
const BEST_CATS = [
  ['riz', 'Riz gras et riz sauce', 'africaine'], ['bro', 'Brochettes et grillades', 'grillades'],
  ['pou', 'Poulet braisé ou bicyclette', 'maquis'], ['to', 'Tô, sauce gombo, sauce feuilles', 'africaine'],
  ['poi', 'Poisson braisé, attiéké', 'africaine'], ['bur', 'Burgers et sandwichs', 'fastfood'],
  ['bis', 'Bissap, gingembre, zoom-koom', 'cafe'],
];
const SEARCH_IDEAS = [
  ['Poulet', 'blackened-chicken-with'],
  ['Poisson', 'grilled-swordfish-with'],
  ['Pâtes', 'saffron-melon-linguine'],
  ['Frites', 'french-fries-day-truff'],
  ['Crevettes', 'cumin-lime-shrimp-with'],
  ['Riz', 'raspberry-glazed-salmo'],
  ['Salade', 'kale-nectarine--soba-s'],
  ['Tartines', 'jammy-egg-toasts-with-'],
  ['Pain', 'charred-corn-lemon--di'],
  ['Légumes', 'blistered-sweet-pepper'],
];
const SEARCH_CAT_ICONS = { riz: '🍚', bro: '🍢', pou: '🍗', to: '🥣', poi: '🐟', bur: '🍔', bis: '🥤' };

// ---------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------

const $ = (sel) => document.querySelector(sel);
const main = $('#app');
const SVGNS = 'http://www.w3.org/2000/svg';
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* stockage indisponible */ } },
};
const NBSP = ' ';
const num = (n) => Number(n).toLocaleString('fr-FR').replace(/\s/g, NBSP);
const fmtF = (n) => `${num(n)}${NBSP}F`;
const fmtCFA = (n) => `${num(n)}${NBSP}FCFA`;
const fmtKm = (km) => (km === null || km === undefined ? '' : km < 0.5 ? `< 500${NBSP}m` : `${String(Math.round(km * 10) / 10).replace('.', ',')}${NBSP}km`);
const fmtRating = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const scrollBehavior = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
// Téléphone réglé sur « moins d'animations » : tout s'affiche directement.
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const displayName = (name) => String(name || '').replace(/\s*\(démo\)\s*$/i, '');
const isDemo = (name) => /\(démo\)\s*$/i.test(String(name || ''));
const orderDate = (s) => new Date(String(s).replace(' ', 'T') + 'Z');
const dishKey = (name, fallback = 'riz') => (DISH_KEYS.find(([re]) => re.test(name)) || [null, fallback])[1];
const catKeyOf = (r) => PARTNER_CAT_KEY[r.category] || 'restaurant';
const restoKey = (r) => dishKey(displayName(r.name), CAT_FOOD[catKeyOf(r)]);
function initials(name) {
  const stop = ['chez', 'maquis', 'restaurant', 'resto'];
  const words = displayName(name).split(/[\s'’-]+/).filter((w) => w && !stop.includes(w.toLowerCase()));
  return (words.slice(0, 2).map((w) => w[0]).join('') || 'WE').toUpperCase();
}
const cityOf = (origin) => CITIES[(origin && origin.city) || 'ouaga'] || CITIES.ouaga;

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
// replaceChildren n'aplatit pas les tableaux et écrirait « null » : on passe toujours par fill().
function fill(node, ...children) {
  node.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
const setView = (...children) => fill(main, ...children);

function useSvg(id, cls) {
  const s = document.createElementNS(SVGNS, 'svg');
  if (cls) s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(SVGNS, 'use');
  u.setAttribute('href', `#${id}`);
  s.append(u);
  return s;
}
const I = (name) => useSvg(`i-${name}`, 'ic');
const S = () => useSvg('i-star', 'ic star');
const logo = (size = 40) => { const s = useSvg('logo'); s.style.width = `${size}px`; s.style.height = `${size}px`; return s; };

// Vignette illustrée pour les contenus sans photo réelle.
function F(k, h, ...children) {
  const d = el('div', { class: `ft k-${k}`, style: h ? `height:${h}px` : null });
  d.append(...children.flat().filter(Boolean), useSvg(`f-${k}`));
  return d;
}
// Serveur Winged Eats : le même site quand l'application est servie par `npm start` (local ou Render),
// le serveur Render quand elle est publiée sur GitHub Pages (site statique, sans serveur).
const API_SERVER = location.hostname.endsWith('github.io') ? 'https://winged-eats-1.onrender.com' : '';
// Photo de couverture du restaurant (envoyée par le restaurateur), sinon l'illustration de sa catégorie.
function coverFrame(r, h, ...children) {
  if (!r || !r.cover_url) return F(restoKey(r), h, ...children);
  const frame = el('div', { class: 'ft cover', style: h ? `height:${h}px` : null });
  const fallback = () => frame.replaceWith(F(restoKey(r), h, ...children));
  frame.append(el('img', { class: 'ph', src: photoSrc(r.cover_url), alt: '', loading: 'lazy', decoding: 'async', onerror: fallback }), ...children.flat().filter(Boolean));
  return frame;
}
function photoFrame(h, ...children) {
  const status = el('span', { class: 'photo-status', text: 'Photo indisponible' });
  const frame = el('div', { class: 'ft place-photo', style: h ? `height:${h}px` : null }, status, ...children);
  return {
    frame,
    loading: () => { status.textContent = 'Chargement de la photo…'; },
    unavailable: () => { status.textContent = 'Photo indisponible'; },
    show(url, onLoad, priority = false) {
      status.textContent = 'Chargement de la photo…';
      let settled = false;
      let timeout;
      let observer;
      const img = el('img', { class: 'ph', alt: '', loading: priority ? 'eager' : 'lazy', decoding: 'async' });
      img.fetchPriority = priority ? 'high' : 'auto';
      const startTimeout = () => {
        if (settled || timeout) return;
        timeout = setTimeout(() => {
          timeout = null;
          if (!settled && frame.isConnected) {
            status.textContent = 'Photo lente à charger';
            status.hidden = false;
          }
        }, 20000);
      };
      img.addEventListener('load', () => {
        settled = true;
        clearTimeout(timeout);
        observer?.disconnect();
        status.hidden = true;
        if (onLoad) onLoad();
      });
      img.addEventListener('error', () => {
        settled = true;
        clearTimeout(timeout);
        observer?.disconnect();
        img.remove();
        status.textContent = 'Photo indisponible';
        status.hidden = false;
      });
      frame.append(img);
      img.src = url;
      if (priority || !('IntersectionObserver' in window)) startTimeout();
      else {
        observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            startTimeout();
          }
        }, { rootMargin: '200px' });
        observer.observe(frame);
      }
      onCleanup(() => { clearTimeout(timeout); observer?.disconnect(); });
    },
  };
}
function placePhoto(photo, w, h, priority = false, ...children) {
  const view = photoFrame(h, ...children);
  if (photo) view.show(`${API_SERVER}/api/places/photo?name=${encodeURIComponent(photo.name)}&w=${w}`, () => {
    const authors = photo.authors?.length ? photo.authors : photo.author ? [{ name: photo.author, uri: photo.author_uri }] : [];
    if (authors.length) view.frame.append(el('span', { class: 'credit' }, '© ', authors.map((author, i) => [
      i ? ', ' : '', author.uri ? el('a', { href: author.uri, target: '_blank', rel: 'noopener noreferrer', text: author.name }) : author.name,
    ])));
  }, priority);
  return view.frame;
}

async function api(path, options = {}) {
  let res;
  try {
    res = await fetch(`${API_SERVER}/api${path}`, { ...options, headers: options.body ? { 'Content-Type': 'application/json' } : undefined, body: options.body ? JSON.stringify(options.body) : undefined });
  } catch {
    throw Object.assign(new Error('Connexion impossible. Vérifiez votre réseau puis réessayez.'), { offline: true });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Erreur réseau, réessayez');
  return data;
}

const cache = new Map();
function cached(key, ttl, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.promise;
  const promise = loader().catch((e) => { cache.delete(key); throw e; });
  cache.set(key, { at: Date.now(), promise });
  return promise;
}
const okey = (o) => `${o.latitude.toFixed(4)},${o.longitude.toFixed(4)}`;
const qs = (o) => `lat=${o.latitude}&lon=${o.longitude}`;
// Restaurants partenaires (commandables), avec distance, frais de livraison et retrait possible.
const getRestaurants = (o) => cached(`list:${okey(o)}`, 30000, () => api(`/restaurants?${qs(o)}`));
// Modes de commande proposés à cette adresse.
const canDeliver = (r) => Boolean(r && r.is_open && r.in_delivery_zone);
const canPickup = (r) => Boolean(r && r.is_open && r.pickup_available);
const isOrderable = (r) => Boolean(r && (r.in_delivery_zone || r.pickup_available));
const getMenu = (id) => cached(`menu:${id}`, 60000, () => api(`/restaurants/${id}`));
const putMenu = (m) => cache.set(`menu:${m.id}`, { at: Date.now(), promise: Promise.resolve(m) });

// Restaurants réels (Google Places) : chargés en direct, jamais enregistrés ; mémoire de 5 minutes.
let appConfig = { google: { places: false, maps_key: null, map_id: 'DEMO_MAP_ID' }, categories: [] };
let googleError = null;
let configRequest = null;
async function loadGoogleConfig() {
  if (configRequest) return configRequest;
  googleError = 'Connexion aux restaurants en cours…';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  configRequest = (async () => {
    try {
      appConfig = await api('/config', { signal: controller.signal });
      googleError = appConfig.google?.places ? null : 'Google Places n’est pas configuré sur le serveur.';
    } catch (e) {
      googleError = controller.signal.aborted
        ? 'Le serveur met trop de temps à répondre. Réessayez dans un instant.'
        : e.message;
    } finally {
      clearTimeout(timer);
      configRequest = null;
    }
  })();
  return configRequest;
}
async function retryGoogleConfig() {
  const request = loadGoogleConfig();
  route();
  await request;
  if (!introActive && !passwordRecovery && configReady && ['', '#/', '#/offres'].includes(location.hash)) route();
}
const googleOn = () => Boolean(appConfig.google && appConfig.google.places);
const catInfo = (key) => appConfig.categories.find((c) => c.key === key) || { key, label: ({ grillades: 'Grillades', africaine: 'Africaine', maquis: 'Maquis', cafe: 'Boissons' })[key] || 'Restaurant', emoji: '' };
const PT = 5 * 60000;
const gNearby = (o) => cached(`gn:${okey(o)}`, PT, () => api(`/places/nearby?${qs(o)}`));
const gCategory = (o, c) => cached(`gc:${c}:${okey(o)}`, PT, () => api(`/places/search?${qs(o)}&cat=${encodeURIComponent(c)}`));
const gSearch = (o, q) => cached(`gs:${fold(q)}:${okey(o)}`, PT, () => api(`/places/search?${qs(o)}&q=${encodeURIComponent(q)}`));
const gDetails = (id, o) => cached(`gd:${id}`, PT, () => api(`/places/${encodeURIComponent(id)}${o ? `?${qs(o)}` : ''}`));

// ---------------------------------------------------------------------
// Composants communs
// ---------------------------------------------------------------------

function toast(message, ic = 'check') {
  const t = el('div', { class: 'toast', role: 'status' }, I(ic), el('span', { text: message }));
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 2800);
}
const alertBox = (msg, info = false) => el('div', { class: info ? 'alert i' : 'alert', role: info ? 'status' : 'alert' }, I('info'), el('span', { text: msg }));
const demoNote = (text) => el('div', { class: 'demo' }, I('info'), el('span', null, el('b', { text: 'Démonstration · ' }), text));

// Feuille du bas : on la ferme en la tirant vers le bas, avec la croix en haut à droite, en touchant le
// fond ou avec Échap.
function openSheet(build, { flush = false, label = '', onClose = null, swipeDown = true, closeButton = !flush } = {}) {
  const prev = document.activeElement;
  const bg = el('div', { class: 'sheet-bg' });
  const sheet = el('div', { class: flush ? 'bsheet flush' : 'bsheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
  const onKey = (e) => { if (e.key === 'Escape' && [...document.querySelectorAll('.sheet-bg:not(.closing)')].pop() === bg) close(); };
  function close() {
    if (!bg.isConnected || bg.classList.contains('closing')) return;
    bg.classList.add('closing');
    document.removeEventListener('keydown', onKey);
    if (onClose) onClose();
    setTimeout(() => {
      bg.remove();
      if (!document.querySelector('.sheet-bg')) document.body.style.overflow = '';
      if (prev && prev.isConnected) prev.focus({ preventScroll: true });
    }, 200);
  }
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  document.addEventListener('keydown', onKey);
  sheet.append(...[build(close)].flat(Infinity).filter(Boolean));
  if (closeButton) sheet.prepend(el('button', { class: 'sheet-x', type: 'button', 'aria-label': 'Fermer', onclick: close }, I('x')));
  if (swipeDown) {
    let gesture = null;
    sheet.addEventListener('touchstart', (e) => {
      if (gesture) finishDrag(true);
      if (e.touches.length !== 1 || sheet.scrollTop > 0 || e.target.closest('input, textarea, a')) return;
      const touch = e.touches[0];
      gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, distance: 0, dragging: false };
    }, { passive: true });
    sheet.addEventListener('touchmove', (e) => {
      if (!gesture) return;
      if (e.touches.length !== 1) { finishDrag(true); return; }
      const touch = [...e.touches].find((t) => t.identifier === gesture.id);
      if (!touch) { finishDrag(true); return; }
      const dy = touch.clientY - gesture.y;
      const dx = touch.clientX - gesture.x;
      if (!gesture.dragging) {
        if (dy < -8 || Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) || sheet.scrollTop > 0) { gesture = null; return; }
        if (dy < 8) return;
        gesture.dragging = true;
        sheet.classList.remove('zone-drag-return');
        sheet.classList.add('zone-dragging');
      }
      if (e.cancelable) e.preventDefault();
      gesture.distance = Math.max(0, dy);
      sheet.style.transform = `translateY(${gesture.distance}px)`;
    }, { passive: false });
    function finishDrag(cancelled) {
      if (!gesture || !gesture.dragging) { gesture = null; return; }
      const dismiss = !cancelled && gesture.distance >= 90;
      gesture = null;
      sheet.classList.remove('zone-dragging');
      if (dismiss) {
        sheet.classList.add('zone-drag-dismiss');
        sheet.style.transform = 'translateY(100%)';
        close();
      } else {
        sheet.classList.add('zone-drag-return');
        sheet.style.transform = 'translateY(0)';
      }
    }
    sheet.addEventListener('touchend', () => finishDrag(false));
    sheet.addEventListener('touchcancel', () => finishDrag(true));
  }
  bg.append(sheet);
  document.body.append(bg);
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => { const f = sheet.querySelector('[autofocus]') || sheet.querySelector('button:not(.sheet-x), input, a[href]'); if (f) f.focus({ preventScroll: true }); });
  return close;
}
// Feuille posée sur l'écran (suivi, course du livreur, conversation) : on la tire par sa poignée vers
// le bas pour la réduire (ou la fermer, avec `onClose`), vers le haut pour l'agrandir ; un toucher sur la
// poignée fait de même. `peek()` : hauteur qui reste visible une fois réduite.
// `compact` : réduite, la feuille ne garde que l'essentiel (la feuille de style masque le reste) ; elle
// reste entière à l'écran, arrondie et avec sa marge du bas : rien ne dépasse sous l'essentiel.
function sheetDrag(sheet, handle, { peek = () => 150, onClose = null, onChange = null, compact = false } = {}) {
  let collapsed = false;
  let start = null;
  let shift = 0;
  const height = () => sheet.getBoundingClientRect().height;
  const max = () => (onClose ? height() : Math.max(0, height() - peek()));
  const rest = () => (collapsed && compact ? 0 : collapsed ? max() : 0);
  const place = (y, animate) => {
    shift = y;
    sheet.style.transition = animate ? 'transform .3s cubic-bezier(.2, .8, .2, 1)' : 'none';
    sheet.style.transform = y ? `translateY(${Math.round(y)}px)` : '';
  };
  function set(down, animate = true) {
    if (down && onClose) { place(height(), animate); setTimeout(onClose, animate ? 230 : 0); return; }
    const before = sheet.getBoundingClientRect().top;
    collapsed = down;
    if (down) sheet.scrollTop = 0;
    sheet.classList.toggle('is-collapsed', down);
    // La hauteur change (contenu réduit ou complet) : la feuille part de là où on la voit, puis glisse.
    const after = sheet.getBoundingClientRect().top;
    if (animate && before !== after) { place(shift + (before - after), false); void sheet.offsetHeight; }
    place(rest(), animate);
    if (onChange) onChange(down);
  }
  handle.style.touchAction = 'none';
  // Bouton de la poignée (souris, doigt ou clavier) : réduire / agrandir, ou fermer.
  const toggleBtn = handle.querySelector('[data-sheet-toggle]');
  if (toggleBtn) toggleBtn.addEventListener('click', () => set(!collapsed));
  handle.addEventListener('pointerdown', (e) => {
    if ((e.button !== undefined && e.button !== 0) || e.target.closest('a, input, textarea, button')) return;
    start = { y: e.clientY, t: performance.now(), base: rest(), moved: false, id: e.pointerId };
    try { handle.setPointerCapture(e.pointerId); } catch { /* ancien navigateur */ }
  });
  handle.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dy = e.clientY - start.y;
    if (Math.abs(dy) > 5) start.moved = true;
    if (start.moved) place(Math.min(Math.max(max(), start.base), Math.max(0, start.base + dy)), false);
  });
  handle.addEventListener('pointerup', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const s = start;
    start = null;
    const dy = e.clientY - s.y;
    if (!s.moved) { if (!onClose) set(!collapsed); return; }
    const speed = dy / Math.max(1, performance.now() - s.t);
    set(speed > 0.45 ? true : speed < -0.45 ? false : s.base + dy > max() / 2);
  });
  handle.addEventListener('pointercancel', () => { if (start) { start = null; set(collapsed); } });
  return {
    collapse: (animate = true) => set(true, animate),
    expand: (animate = true) => set(false, animate),
    toggle: () => set(!collapsed),
    get collapsed() { return collapsed; },
  };
}

function closeAllSheets() { document.querySelectorAll('.sheet-bg').forEach((n) => n.remove()); document.body.style.overflow = ''; }

function confirmSheet({ title, text, ok = 'Confirmer', cancel = 'Annuler' }) {
  return new Promise((resolve) => {
    let result = false;
    openSheet((close) => [
      el('div', { class: 'grab' }), el('h2', { text: title }), el('p', { class: 'sub', text }),
      el('button', { class: 'btn dk', type: 'button', onclick: () => { result = true; close(); } }, ok),
      el('button', { class: 'btn lt', type: 'button', style: 'margin-top:8px', onclick: close }, cancel),
    ], { label: title, onClose: () => resolve(result) });
  });
}

function infoSheet(title, rows, extra) {
  openSheet((close) => [
    el('div', { class: 'grab' }), el('h2', { text: title }),
    rows.map(([q, a]) => el('div', { style: 'padding:10px 0;border-bottom:1px solid var(--line)' }, el('div', { class: 't', text: q }), el('div', { class: 'm', style: 'font-size:13px;margin-top:3px', text: a }))),
    extra || null,
    el('button', { class: 'btn lt', type: 'button', style: 'margin-top:14px', onclick: close }, 'Fermer'),
  ], { label: title });
}

function qty(value, { min = 1, max = MAX_QTY, onChange, trashAtMin = false, lg = false }) {
  const b = el('b', { text: String(value), 'aria-live': 'polite' });
  const minus = el('button', { type: 'button' });
  const plus = el('button', { type: 'button', 'aria-label': 'Plus' }, I('plus'));
  const paint = () => {
    b.textContent = String(value);
    const trash = trashAtMin && value <= min;
    fill(minus, I(trash ? 'trash' : 'minus'));
    minus.setAttribute('aria-label', trash ? 'Retirer' : 'Moins');
    minus.disabled = !trashAtMin && value <= min;
    plus.disabled = value >= max;
  };
  minus.onclick = () => { if (trashAtMin && value <= min) return onChange(0); value = Math.max(min, value - 1); paint(); onChange(value); };
  plus.onclick = () => { value = Math.min(max, value + 1); paint(); onChange(value); };
  paint();
  return el('div', { class: lg ? 'q lg' : 'q' }, minus, b, plus);
}

function topbar(title, { back = '#/', right = null } = {}) {
  return el('header', { class: 'topbar' },
    el('button', { class: 'circ', type: 'button', 'aria-label': 'Retour', onclick: () => goBack(back) }, I('back')),
    el('span', { class: 'title', text: title }),
    right || el('span', { style: 'width:40px' }));
}
function goBack(fallback) { if (navCount > 0) history.back(); else location.hash = fallback; }

// Téléphone burkinabè (l'application ne sert que le Burkina Faso pour le moment) : on peut l'écrire
// avec ou sans indicatif (« 70 12 34 56 », « +226 70 12 34 56 », « 00226 70123456 ») ; même règle que
// le serveur. Résultat : « +22670123456 », ou null.
function normTel(raw) {
  const text = String(raw || '').trim();
  if (!text || text.length > 32 || /[^\d\s.()+\-/]/.test(text)) return null;
  const compact = text.replace(/[\s.()\-/]/g, '');
  if (compact.indexOf('+') > 0 || (compact.match(/\+/g) || []).length > 1) return null;
  let digits = compact.replace('+', '');
  if (digits.length === 13 && digits.startsWith('00226')) digits = digits.slice(5);
  else if (digits.length === 11 && digits.startsWith('226')) digits = digits.slice(3);
  else if (compact.startsWith('+')) return null;
  return /^\d{8}$/.test(digits) ? `+226${digits}` : null;
}
const TEL_HELP = 'Numéro burkinabè : 8 chiffres, avec ou sans +226 ou 00226.';
const telLocal = (p) => { const n = normTel(p); return n ? n.slice(4).match(/\d{2}/g).join(' ') : String(p || ''); };
// Champ téléphone avec l'indicatif +226 affiché devant : il suffit de taper les 8 chiffres.
function telInput(props = {}) {
  const input = el('input', { type: 'tel', inputmode: 'tel', autocomplete: 'tel', maxlength: 24, placeholder: '70 00 00 00', ...props, value: props.value ? telLocal(props.value) : '' });
  input.addEventListener('blur', () => { if (normTel(input.value)) input.value = telLocal(input.value); });
  return el('div', { class: 'telw' }, el('span', { class: 'telc', 'aria-hidden': 'true', text: '+226' }), input);
}

function sec(title, sub, scroller) {
  return el('div', { class: 'sec' },
    el('div', null, el('h2', { class: 'h', text: title }), sub ? el('span', { class: 'm', text: sub }) : null),
    scroller ? el('button', { class: 'arr', type: 'button', 'aria-label': 'Voir la suite', onclick: () => scroller.scrollBy({ left: scroller.clientWidth * 0.62, behavior: scrollBehavior() }) }, I('right')) : null);
}

function emptyState(k, title, text, ...actions) {
  return el('div', { class: 'empty' }, F(k, 120), el('h2', { text: title }), text ? el('p', { text }) : null, ...actions);
}

// ---------------------------------------------------------------------
// Panier, favoris, profil
// ---------------------------------------------------------------------

const cartCount = (rid) => {
  const c = store.get('we_cart', null);
  if (!c || (rid !== undefined && c.restaurant_id !== rid)) return 0;
  return c.lines.reduce((s, l) => s + l.quantity, 0);
};
const cartTotal = () => { const c = store.get('we_cart', null); return c ? c.lines.reduce((s, l) => s + l.line_total, 0) : 0; };
function updateCartBadge() {
  const n = cartCount();
  const b = $('#cart-count');
  if (b) { b.textContent = String(n); b.hidden = n === 0; }
  document.querySelectorAll('.cart-badge').forEach((x) => { x.textContent = String(n); x.hidden = n === 0; });
  paintMiniCart();
}
// Bouton panier (en haut à droite), avec le nombre d'articles.
const cartButton = (cls = 'circ') => el('a', { class: `${cls} cartbtn`, href: '#/cart', 'aria-label': 'Voir le panier' },
  I('bag'), el('span', { class: 'cart-badge', hidden: cartCount() === 0, text: String(cartCount()) }));
// Panier flottant : visible dès qu'un plat est choisi, sur les écrans de navigation (accueil, recherche…).
let miniCartAllowed = false;
function paintMiniCart() {
  let box = document.getElementById('minicart');
  const c = store.get('we_cart', null);
  const n = cartCount();
  if (!miniCartAllowed || !c || !n) {
    if (box) box.remove();
    document.body.classList.remove('has-minicart');
    return;
  }
  if (!box) { box = el('div', { id: 'minicart', class: 'minicart', role: 'region', 'aria-label': 'Votre panier' }); document.body.append(box); }
  document.body.classList.add('has-minicart');
  fill(box,
    el('a', { class: 'mc-open', href: '#/cart', 'aria-label': `Voir le panier : ${plural(n, 'article')}, ${fmtF(cartTotal())}` },
      el('span', { class: 'mc-ic' }, I('bag'), el('b', { text: String(n) })),
      el('span', { class: 'grow' }, el('span', { class: 't', text: 'Voir le panier' }), el('span', { class: 'm', text: `${displayName(c.restaurant_name)} · ${plural(n, 'article')}` })),
      el('b', { class: 'mc-total', text: fmtF(cartTotal()) })),
    el('button', { class: 'mc-x', type: 'button', 'aria-label': 'Vider le panier', onclick: () => clearCart() }, I('x')));
}
// Plat ajouté : sa photo file en arc jusqu'au panier, qui rebondit. Préparé avant la fermeture de la
// fiche du plat (position de la photo), lancé une fois le panier redessiné.
function prepareFly(photo) {
  if (!photo || calm()) return null;
  const from = photo.getBoundingClientRect();
  const art = photo.querySelector('.ft') || photo;
  const ghost = el('div', { class: 'fly-dish', 'aria-hidden': 'true' }, art.cloneNode(true));
  return () => requestAnimationFrame(() => {
    const target = ['.cartbar .btn', '#minicart .mc-ic', '.cartbtn'].map((q) => document.querySelector(q)).find((n) => n && n.getClientRects().length);
    if (!target) return;
    const to = target.getBoundingClientRect();
    const size = 84;
    const x0 = from.left + from.width / 2 - size / 2;
    const y0 = from.top + Math.min(from.height, 230) / 2 - size / 2;
    const x1 = to.left + (target.matches('.cartbar .btn') ? 34 : to.width / 2) - size / 2;
    const y1 = to.top + to.height / 2 - size / 2;
    const lift = Math.min(y0, y1) - 120;
    const frames = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const x = x0 + (x1 - x0) * t;
      const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * lift + t * t * y1;
      return { transform: `translate(${x}px, ${y}px) scale(${1.5 - 1.3 * t})`, opacity: t < 0.85 ? 1 : 0.7 };
    });
    document.body.append(ghost);
    const run = ghost.animate(frames, { duration: 700, easing: 'cubic-bezier(.45, 0, .55, 1)' });
    run.onfinish = () => {
      ghost.remove();
      target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
      document.querySelectorAll('.cart-badge:not([hidden]), #minicart .mc-ic b').forEach((n) => n.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3, 1.6, .5, 1)' }));
    };
  });
}
// Annuler : vider le panier (après confirmation).
async function clearCart() {
  const ok = await confirmSheet({ title: 'Vider le panier ?', text: 'Les articles choisis seront retirés. Vous pourrez en choisir d’autres.', ok: 'Vider le panier', cancel: 'Garder mon panier' });
  if (!ok) return;
  store.remove('we_cart');
  updateCartBadge();
  if (typeof paintCartBar === 'function' && cartBarSlot) paintCartBar();
  toast('Panier vidé', 'bag');
  if (location.hash.startsWith('#/cart')) route();
}
const favs = () => store.get('we_favs', []);
const isFav = (id) => favs().includes(id);
function favBtn(id, cls = 'heart', onChange = null) {
  const b = el('button', { class: cls, type: 'button' }, I('heart'));
  const paint = () => { const on = isFav(id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Retirer des favoris' : 'Ajouter aux favoris'); };
  b.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    const list = favs();
    if (!store.set('we_favs', list.includes(id) ? list.filter((x) => x !== id) : [id, ...list])) {
      toast("Impossible d'enregistrer vos favoris sur cet appareil.", 'info');
      return;
    }
    paint();
    if (isFav(id) && !calm()) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
    toast(isFav(id) ? 'Ajouté à vos favoris' : 'Retiré de vos favoris', 'heart');
    if (onChange) onChange();
  });
  paint();
  return b;
}
function rememberSearch(q) {
  const v = q.trim();
  if (v.length < 2) return;
  store.set('we_recent', [v, ...store.get('we_recent', []).filter((x) => fold(x) !== fold(v))].slice(0, 6));
}

// ---------------------------------------------------------------------
// Cartes de restaurants
// ---------------------------------------------------------------------

// Modes proposés par un restaurant partenaire, pour l'adresse choisie.
function modesText(r) {
  const parts = [];
  if (r.in_delivery_zone) parts.push(`Livraison ${fmtF(r.delivery_fee)}`);
  if (r.pickup_available) parts.push('À emporter');
  return parts.length ? parts.join(' · ') : r.delivery_enabled === false ? 'À emporter (trop loin)' : 'Hors zone de livraison';
}

// Badges des restaurants et des livreurs. « Vérifié » : Winged Eats a contrôlé leurs informations
// (visite du restaurant ; identité et permis du livreur). Abonnement : Essentiel, Pro ou Premium pour
// un restaurant ; Standard ou Pro pour un livreur.
const PLAN_LABEL = { ESSENTIEL: 'Essentiel', PRO: 'Pro', PREMIUM: 'Premium', STANDARD: 'Standard' };
const PLAN_TEXT = {
  r: {
    ESSENTIEL: 'Restaurant partenaire abonné à l’offre Essentiel.',
    PRO: 'Restaurant établi, abonné à l’offre Pro : mis en avant dans l’application.',
    PREMIUM: 'Restaurant abonné à l’offre Premium, la plus complète de Winged Eats.',
  },
  l: {
    STANDARD: 'Livreur abonné à l’offre Standard.',
    PRO: 'Livreur à plein temps, abonné à l’offre Pro : prioritaire aux heures de pointe.',
  },
};
const sealMark = (label = 'Vérifié par Winged Eats') => el('span', { class: 'seal', role: 'img', 'aria-label': label, title: label }, I('seal'));
function badgeChips(b, { onInfo = null } = {}) {
  if (!b || (!b.verified && !b.plan)) return null;
  const chips = [
    b.verified ? el('span', { class: 'bdg ok' }, I('seal'), 'Vérifié') : null,
    b.plan ? el('span', { class: `bdg plan-${b.plan.toLowerCase()}` }, b.plan === 'PREMIUM' ? I('crown') : b.plan === 'PRO' ? I('star') : null, PLAN_LABEL[b.plan] || b.plan) : null,
  ];
  return onInfo
    ? el('button', { class: 'badges', type: 'button', onclick: onInfo, 'aria-label': 'Badges : ce qu’ils veulent dire' }, chips, I('info'))
    : el('span', { class: 'badges' }, chips);
}
function badgeSheet(who, b) {
  const rows = [];
  if (b.verified) {
    rows.push(['Vérifié', who === 'r'
      ? 'Winged Eats a rencontré ce restaurant et contrôlé ses informations : adresse, responsable, téléphone.'
      : 'Winged Eats a contrôlé la pièce d’identité et le permis de conduire de ce livreur.']);
  }
  if (b.plan) rows.push([PLAN_LABEL[b.plan], PLAN_TEXT[who][b.plan] || '']);
  infoSheet('Badges', rows);
}

function partnerCard(r, onFavoriteChange = null) {
  const closed = !r.is_open;
  const out = !isOrderable(r);
  const pickupOnly = !out && !r.in_delivery_zone;
  const tag = closed ? ['Fermé', 'd'] : out ? ['Hors zone', 'd'] : pickupOnly ? ['À emporter', 'g']
    : r.delivery_fee <= 400 ? [`Livraison ${fmtF(r.delivery_fee)}`, 'g'] : null;
  const name = displayName(r.name);
  return el('article', { class: out ? 'rc dim' : 'rc' },
    coverFrame(r, null, tag ? el('span', { class: `tag ${tag[1]}`, text: tag[0] }) : null, favBtn(r.id, 'heart', onFavoriteChange), restoLogo(r)),
    el('div', { class: 't tn' }, el('span', { class: 'ell', text: name }), r.badges && r.badges.verified ? sealMark('Restaurant vérifié') : null),
    el('div', { class: 'm ell' }, openPill(r.is_open), r.rating ? el('b', { class: 'rate-in', text: ` ★ ${fmtRate(r.rating.avg)}` }) : null, ` ${r.prep_minutes}–${r.prep_minutes + 10} min · ${fmtKm(r.distance_km)} · ${r.quartier}`),
    el('div', { class: 'm ell' }, modesText(r), isDemo(r.name) ? el('span', { class: 'soonp', text: ' · Démo' }) : null),
    out ? null : el('a', { class: 'stretch', href: `#/r/${r.id}`, 'aria-label': `${name}, ${r.category}` }));
}

function placeCard(p, onFavoriteChange = null, priority = false) {
  const label = p.category !== 'restaurant' ? catInfo(p.category).label : (p.type_label || 'Restaurant');
  return el('article', { class: 'rc' },
    placePhoto(p.photo, 480, null, priority, el('span', { class: 'tag g', text: p.verified ? 'Vérifié' : 'Bientôt' }), favBtn(p.id, 'heart', onFavoriteChange)),
    el('div', { class: 't ell', text: p.name }),
    // Note masquée par le serveur quand elle repose sur trop peu d'avis.
    el('div', { class: 'm ell' }, p.rating ? [S(), el('b', { style: 'color:#22150F', text: ` ${fmtRating(p.rating)}` }), ` (${num(p.rating_count)})`] : p.rating_count ? `${num(p.rating_count)} avis · nouveau` : 'Pas encore noté',
      p.distance_km !== null ? ` · ${fmtKm(p.distance_km)}` : ''),
    el('div', { class: 'm ell' }, openPill(p.open_now), openPill(p.open_now) ? ` ${label}` : label),
    el('a', { class: 'stretch', href: `#/p/${encodeURIComponent(p.id)}`, 'aria-label': `${p.name}, ${label}` }));
}
const googleCredit = () => el('p', { class: 'gattr' }, 'Données et photos : ', el('b', { text: 'Google Maps' }), ' · établissements pas encore partenaires');

function googleBlock({ title, sub, layout = 'hs', load, transform = (l) => l, empty = null }) {
  if (!googleOn()) return null;
  const box = el('div', { class: layout === 'hs' ? 'hs' : 'vlist' },
    [0, 1].map(() => el('div', { class: 'rc', 'aria-hidden': 'true' }, el('div', { class: 'skel', style: 'height:112px' }), el('div', { class: 'skel', style: 'height:12px;width:70%;margin-top:8px' }))));
  const wrap = el('section', null, sec(title, sub, layout === 'hs' ? box : null), box);
  load().then((list) => {
    const items = transform(list);
    if (!items.length) { if (empty) fill(box, el('p', { class: 'm', style: 'padding:0 0 4px', text: empty })); else wrap.remove(); return; }
    fill(box, items.map((p, index) => placeCard(p, null, index < 2)));
    wrap.append(googleCredit());
  }).catch((e) => fill(box, el('div', { style: 'grid-column:1/-1' }, alertBox(e.message, true))));
  return wrap;
}

// ---------------------------------------------------------------------
// Connexion et adresse
// ---------------------------------------------------------------------

let introActive = false;
let configReady = false;
let currentUser = null;
let passwordRecovery = !!window.WEAuthRecovery;
let authError = null;
const AUTH_CALLBACK_URL = 'https://hermes-bit.github.io/winged-eats/client/';
function clearAuthCallbackUrl() {
  const callback = new URL(AUTH_CALLBACK_URL);
  if (location.origin === callback.origin) history.replaceState(null, '', callback.pathname);
}

if (window.WEAuth) {
  window.WEAuth.onAuthStateChange((event, session) => {
    currentUser = session?.user || null;
    if (event === 'PASSWORD_RECOVERY') passwordRecovery = true;
    if (configReady && event === 'PASSWORD_RECOVERY') {
      introActive = false;
      renderNewPassword();
      return;
    }
    const authCallback = location.hash.includes('access_token=')
      || new URLSearchParams(location.search).has('code');
    if (configReady && event === 'SIGNED_IN' && (introActive || authCallback || location.hash === '#/connexion')) {
      store.set('we_intro_seen', true);
      introActive = false;
      clearAuthCallbackUrl();
      route();
      return;
    }
    if (configReady && location.hash === '#/account') renderAccount();
  });
}

function authMessage(error) {
  if (error?.code === 'invalid_credentials') return 'Adresse e-mail ou mot de passe incorrect.';
  if (error?.code === 'email_not_confirmed') return 'Confirmez votre adresse avec le lien reçu par e-mail.';
  if (error?.status === 429) return 'Trop de tentatives. Veuillez réessayer plus tard.';
  return 'Impossible de terminer cette action. Vérifiez votre connexion ou réessayez plus tard.';
}

function authRedirect() {
  return AUTH_CALLBACK_URL;
}

function showBootLoading() {
  chrome('bare');
  setView(el('div', { class: 'pad', style: 'padding-top:calc(30px + env(safe-area-inset-top))', role: 'status', text: 'Chargement de Winged Eats…' }));
}

function enterAsGuest() {
  const saved = store.set('we_intro_seen', true);
  introActive = false;
  if (!saved) toast("Ce choix ne peut pas être enregistré sur cet appareil.", 'info');
  if (location.hash === '#/connexion') {
    location.hash = '#/';
  } else if (configReady) {
    route();
  } else {
    showBootLoading();
  }
}

function renderWelcome(first = false) {
  chrome('bare');
  window.scrollTo({ top: 0, behavior: 'instant' });
  setView(el('div', { class: first ? 'welcome-screen intro-first' : 'welcome-screen' },
    el('div', { class: 'welcome-hero' },
      el('div', { class: 'welcome-brand' }, logo(39), el('span', { text: 'Winged Eats' })),
      el('div', { class: 'welcome-copy' },
        el('span', { class: 'welcome-badge', text: 'À OUAGA ET À BOBO' }),
        el('h1', null, 'De belles adresses,', el('br'), 'à portée de main.'),
        el('p', { text: 'Commandez chez les restaurants de votre quartier : livrés chez vous, ou à emporter.' }),
        el('span', { class: 'welcome-image-note', text: 'Image illustrative' }))),
    el('div', { class: 'welcome-actions' },
      el('button', { class: 'welcome-button', type: 'button', onclick: renderSignIn }, 'Commencer', el('span', { 'aria-hidden': 'true', text: '→' })),
      el('button', { class: 'welcome-guest-link', type: 'button', onclick: enterAsGuest }, 'Continuer sans compte'),
      el('p', { class: 'welcome-hint', text: 'Livraison à domicile ou retrait sur place · paiement en espèces' }))));
}

function renderSignIn(mode = 'login') {
  chrome('bare');
  window.scrollTo({ top: 0, behavior: 'instant' });
  const signup = mode === 'signup';
  const email = el('input', { id: 'signin-email', type: 'email', autocomplete: 'email', required: true, placeholder: 'vous@exemple.com' });
  const password = el('input', { id: 'signin-password', type: 'password', autocomplete: signup ? 'new-password' : 'current-password', required: true, minlength: signup ? 8 : null, placeholder: signup ? '8 caractères minimum' : 'Mot de passe' });
  const feedback = el('div', { role: 'status', 'aria-live': 'polite' }, authError ? alertBox(authError) : null);
  authError = null;
  const submit = el('button', { class: 'welcome-button', type: 'submit', disabled: !window.WEAuth }, signup ? 'Créer mon compte' : 'Se connecter');
  const form = el('form', { onsubmit: async (event) => {
    event.preventDefault();
    submit.disabled = true;
    fill(feedback);
    try {
      const credentials = { email: email.value.trim(), password: password.value };
      const result = signup
        ? await window.WEAuth.signUp({ ...credentials, options: { emailRedirectTo: authRedirect() } })
        : await window.WEAuth.signInWithPassword(credentials);
      if (!form.isConnected) return;
      if (result.error) { fill(feedback, alertBox(authMessage(result.error))); return; }
      if (signup && !result.data.session) {
        password.value = '';
        fill(feedback, el('p', { class: 'signin-small', text: 'Si cette adresse peut être inscrite, consultez votre e-mail et confirmez votre compte avant de vous connecter.' }));
        return;
      }
      currentUser = result.data.session?.user || null;
      enterAsGuest();
    } catch {
      if (form.isConnected) fill(feedback, alertBox('Connexion impossible. Vérifiez votre réseau puis réessayez.'));
    } finally { if (form.isConnected) submit.disabled = false; }
  } },
    el('label', { class: 'signin-label', for: 'signin-email' }, 'Adresse e-mail'),
    el('div', { class: 'signin-phone' }, email),
    el('label', { class: 'signin-label', for: 'signin-password' }, 'Mot de passe'),
    el('div', { class: 'signin-phone' }, password),
    feedback, submit);
  setView(el('div', { class: 'signin-screen' },
    el('button', { class: 'signin-back', type: 'button', 'aria-label': 'Retour', onclick: () => { if (introActive) renderWelcome(); else goBack('#/account'); } }, I('back')),
    el('div', { class: 'signin-icon', 'aria-hidden': 'true' }, I('user')),
    el('h1', null, 'On fait', el('br'), 'connaissance ?'),
    el('p', { class: 'signin-description', text: signup ? 'Créez votre compte avec votre adresse e-mail.' : 'Connectez-vous avec votre adresse e-mail.' }),
    window.WEAuth ? form : alertBox('La connexion est indisponible. Actualisez la page puis réessayez.'),
    el('button', { class: 'signin-preview', type: 'button', onclick: () => renderSignIn(signup ? 'login' : 'signup') }, signup ? 'Déjà inscrit ? Se connecter' : 'Créer un compte'),
    signup ? null : el('button', { class: 'signin-preview', type: 'button', onclick: renderPasswordReset }, 'Mot de passe oublié ?'),
    el('div', { class: 'signin-separator', text: 'ou' }),
    el('button', { class: 'welcome-button signin-guest', type: 'button', onclick: enterAsGuest }, 'Explorer sans compte'),
    el('p', { class: 'signin-bottom', text: 'Vos favoris restent enregistrés sur cet appareil.' })));
}

function renderPasswordReset() {
  chrome('bare');
  const email = el('input', { id: 'reset-email', type: 'email', autocomplete: 'email', required: true, placeholder: 'vous@exemple.com' });
  const feedback = el('div', { role: 'status', 'aria-live': 'polite' });
  const submit = el('button', { class: 'welcome-button', type: 'submit' }, 'Envoyer le lien');
  const form = el('form', { onsubmit: async (event) => {
    event.preventDefault();
    submit.disabled = true;
    try {
      const { error } = await window.WEAuth.resetPasswordForEmail(email.value.trim(), { redirectTo: authRedirect() });
      if (!form.isConnected) return;
      fill(feedback, error ? alertBox(authMessage(error)) : el('p', { class: 'signin-small', text: 'Si cette adresse possède un compte, un lien de réinitialisation lui sera envoyé.' }));
    } catch {
      if (form.isConnected) fill(feedback, alertBox('Connexion impossible. Vérifiez votre réseau puis réessayez.'));
    } finally { if (form.isConnected) submit.disabled = false; }
  } }, el('label', { class: 'signin-label', for: 'reset-email' }, 'Adresse e-mail'), el('div', { class: 'signin-phone' }, email), feedback, submit);
  setView(el('div', { class: 'signin-screen' },
    el('button', { class: 'signin-back', type: 'button', 'aria-label': 'Retour', onclick: () => renderSignIn() }, I('back')),
    el('h1', { text: 'Mot de passe oublié ?' }), el('p', { class: 'signin-description', text: 'Nous vous enverrons un lien de réinitialisation.' }), form));
}

function renderNewPassword() {
  chrome('bare');
  const password = el('input', { id: 'new-password', type: 'password', autocomplete: 'new-password', required: true, minlength: 8 });
  const feedback = el('div', { role: 'status', 'aria-live': 'polite' });
  const submit = el('button', { class: 'welcome-button', type: 'submit' }, 'Enregistrer');
  const form = el('form', { onsubmit: async (event) => {
    event.preventDefault();
    submit.disabled = true;
    try {
      const { error } = await window.WEAuth.updateUser({ password: password.value });
      if (!form.isConnected) return;
      if (error) { fill(feedback, alertBox(authMessage(error))); return; }
      passwordRecovery = false;
      password.value = '';
      toast('Mot de passe mis à jour.', 'info');
      enterAsGuest();
    } catch {
      if (form.isConnected) fill(feedback, alertBox('Connexion impossible. Vérifiez votre réseau puis réessayez.'));
    } finally { if (form.isConnected) submit.disabled = false; }
  } }, el('label', { class: 'signin-label', for: 'new-password' }, 'Nouveau mot de passe (8 caractères minimum)'), el('div', { class: 'signin-phone' }, password), feedback, submit);
  setView(el('div', { class: 'signin-screen' }, el('h1', { text: 'Nouveau mot de passe' }), form));
}

function renderVerificationPreview() {
  chrome('bare');
  window.scrollTo({ top: 0, behavior: 'instant' });
  setView(el('div', { class: 'signin-screen' },
    el('button', { class: 'signin-back', type: 'button', 'aria-label': 'Retour', onclick: renderSignIn }, I('back')),
    el('div', { class: 'signin-icon', 'aria-hidden': 'true', text: '✦' }),
    el('h1', null, 'Un petit code,', el('br'), "et c'est parti."),
    el('p', { class: 'signin-description', text: 'La vérification par SMS sera disponible après sa configuration.' }),
    el('div', { class: 'signin-label', text: 'Code de vérification' }),
    el('div', { class: 'signin-code', 'aria-label': 'Aperçu du code de vérification' },
      [0, 1, 2, 3].map(() => el('span', { 'aria-hidden': 'true', text: '•' }))),
    el('button', { class: 'welcome-button', type: 'button', disabled: true }, 'Valider mon code', el('span', { 'aria-hidden': 'true', text: '→' })),
    el('button', { class: 'signin-resend', type: 'button', disabled: true }, 'Renvoyer le code'),
    el('p', { class: 'signin-small', text: 'Aucun SMS n’a été envoyé : cet écran est un aperçu.' }),
    el('p', { class: 'signin-bottom', text: 'La connexion sera activée après la mise en place du service SMS.' })));
}

function chooseOrigin(origin, close) {
  store.set('we_origin', origin);
  // Derniers quartiers choisis : proposés en premier la prochaine fois.
  if (origin.label !== 'Ma position') {
    const recent = store.get('we_recent_zones', []).filter((r) => !(r.city === origin.city && r.name === origin.label));
    store.set('we_recent_zones', [{ name: origin.label, city: origin.city, latitude: origin.latitude, longitude: origin.longitude }, ...recent].slice(0, 5));
  }
  if (close) close();
  toast(`Livraison à ${origin.label}`, 'pin');
  if (location.hash.startsWith('#/login')) location.hash = '#/';
  else route();
}

// Où livrer : on tape son quartier et l'application propose les quartiers qui correspondent (sans la
// liste complète). Vide : les derniers quartiers choisis. Ou bien : la position du téléphone.
function zoneSuggestions(city, query, limit = 8) {
  const found = [];
  for (const z of city.zones) {
    let best = null;
    for (const name of [z.name, ...(z.aliases || [])]) {
      const f = fold(name);
      const score = f.startsWith(query) ? 0 : f.split(/[\s'’-]+/).some((w) => w.startsWith(query)) ? 1 : f.includes(query) ? 2 : null;
      if (score !== null && (!best || score < best.score)) best = { score, via: name === z.name ? null : name };
    }
    if (best) found.push({ zone: z, ...best });
  }
  return found.sort((a, b) => a.score - b.score || a.zone.name.localeCompare(b.zone.name, 'fr')).slice(0, limit);
}
// Partie tapée en gras dans la suggestion.
function markMatch(text, query) {
  const i = query ? fold(text).indexOf(query) : -1;
  if (i < 0) return text;
  return [text.slice(0, i), el('b', { text: text.slice(i, i + query.length) }), text.slice(i + query.length)];
}

function zoneSheet(cityKey, message) {
  const city = CITIES[cityKey];
  const current = store.get('we_origin', null);
  openSheet((close) => {
    const err = el('div', null, message ? alertBox(message) : null);
    const gps = el('button', { class: 'btn lt', type: 'button' }, I('loc'), 'Utiliser ma position');
    gps.onclick = () => {
      if (!navigator.geolocation) { fill(err, alertBox("La géolocalisation n'est pas disponible. Tapez votre quartier.")); return; }
      gps.disabled = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => chooseOrigin({ label: 'Ma position', city: cityKey, latitude: pos.coords.latitude, longitude: pos.coords.longitude }, close),
        () => { gps.disabled = false; fill(err, alertBox('Position refusée. Tapez votre quartier.')); },
        { timeout: 10000 });
    };
    const list = el('div', { class: 'list zone-suggest', style: 'margin:0 -16px', role: 'listbox', 'aria-label': 'Quartiers proposés' });
    const status = el('p', { class: 'm zone-status', 'aria-live': 'polite' });
    const input = el('input', {
      type: 'search', placeholder: 'Tapez votre quartier…', 'aria-label': 'Votre quartier', maxlength: 80,
      class: 'zone-filter', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'go',
    });
    const pick = (z) => chooseOrigin({ label: z.name, city: cityKey, latitude: z.latitude, longitude: z.longitude }, close);
    const option = (z, query, via) => el('button', { type: 'button', role: 'option', onclick: () => pick(z) },
      el('span', { class: 'circ' }, I(current && current.city === cityKey && current.label === z.name ? 'check' : 'pin')),
      el('span', { class: 'grow' }, markMatch(z.name, query), via ? el('span', { class: 'm' }, ' · ', markMatch(via, query)) : null),
      I('right'));
    function show() {
      const query = fold(input.value.trim());
      if (!query) {
        const recent = store.get('we_recent_zones', []).filter((r) => r.city === cityKey).slice(0, 3);
        fill(list, recent.length ? [el('div', { class: 'zone-head', text: 'Récents' }), recent.map((z) => option(z, ''))] : null);
        status.textContent = recent.length ? '' : 'Tapez les premières lettres de votre quartier : les suggestions s’affichent.';
        return;
      }
      const found = zoneSuggestions(city, query);
      fill(list, found.map((f) => option(f.zone, query, f.via)));
      status.textContent = found.length ? '' : 'Aucun quartier trouvé. Vérifiez l’orthographe, ou utilisez votre position.';
    }
    input.addEventListener('input', show);
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = zoneSuggestions(city, fold(input.value.trim()), 1)[0];
      if (first) pick(first.zone);
    });
    show();
    setTimeout(() => input.focus(), 260);
    return [
      el('button', { class: 'zone-drag-handle', type: 'button', 'aria-label': 'Fermer la fenêtre', onclick: close }, el('span', { class: 'grab' })),
      el('h2', { text: `Où livrer à ${city.name} ?` }),
      el('div', { class: 'seg', style: 'grid-template-columns:1fr 1fr;margin-bottom:12px' },
        Object.entries(CITIES).map(([k, c]) => el('button', { type: 'button', class: k === cityKey ? 'on' : '', onclick: () => { close(); setTimeout(() => zoneSheet(k), 220); } }, c.name))),
      input, status, list, err,
      el('div', { class: 'divi', text: 'ou' }),
      gps,
      cityKey === 'ouaga' ? el('p', { class: 'm zone-source' }, 'Positions indicatives. Données complémentaires : ',
        el('a', { href: 'https://www.geonames.org/', target: '_blank', rel: 'noopener noreferrer' }, 'GeoNames'),
        ' (', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener noreferrer' }, 'CC BY 4.0'), ').') : null,
    ];
  }, { label: 'Adresse de livraison', swipeDown: true });
}

function renderLogin(message) {
  chrome('bare');
  let cityKey = (store.get('we_origin', null) || {}).city || 'ouaga';
  const err = el('div', null, message ? alertBox(message) : null);
  const segBtns = Object.entries(CITIES).map(([k, c]) => el('button', {
    type: 'button', class: k === cityKey ? 'on' : '',
    onclick: (e) => { cityKey = k; segBtns.forEach((b) => b.classList.toggle('on', b === e.currentTarget)); },
  }, c.name));
  const go = () => zoneSheet(cityKey);
  setView(el('div', { class: 'login' },
    el('div', { class: 'grid9', 'aria-hidden': 'true' }, ['riz', 'bro', 'pou', 'to', 'piz', 'bis', 'poi', 'bur', 'riz'].map((k) => F(k, 84))),
    el('div', { class: 'sheetw' },
      el('div', { class: 'brand' }, logo(40), el('div', { class: 'wm' }, 'Winged ', el('span', { text: 'Eats' }))),
      el('p', { style: 'margin:10px 0 14px;font-size:14px;color:#5A463E', text: 'Découvrez les restaurants de Ouaga et de Bobo.' }),
      el('form', { onsubmit: (e) => { e.preventDefault(); go(); } },
        err,
        el('button', { class: 'btn', type: 'submit' }, 'Continuer')),
      el('div', { class: 'divi', text: 'Ville de livraison' }),
      el('div', { class: 'seg', style: 'grid-template-columns:1fr 1fr' }, segBtns))));
}

// ---------------------------------------------------------------------
// Accueil
// ---------------------------------------------------------------------

const homeState = { category: null, filters: new Set(), sort: 'distance' };
const SORTS = [['distance', 'Distance'], ['fee', 'Frais de livraison'], ['name', 'Nom']];

function filterPartners(list) {
  const f = homeState.filters;
  const out = list.filter((r) => (!homeState.category || catKeyOf(r) === homeState.category)
    && (!f.has('fast') || r.prep_minutes <= 20) && !f.has('rating'));
  const key = { distance: (a, b) => a.distance_km - b.distance_km, fee: (a, b) => a.delivery_fee - b.delivery_fee, name: (a, b) => displayName(a.name).localeCompare(displayName(b.name), 'fr') }[homeState.sort];
  return out.sort((a, b) => (isOrderable(b) - isOrderable(a)) || (b.is_open - a.is_open) || key(a, b));
}
function filterPlaces(list) {
  const f = homeState.filters;
  if (f.has('fast')) return [];
  return list.filter((p) => !f.has('rating') || (p.rating && p.rating >= 4.5));
}

function homeView(list, origin, redraw) {
  const city = cityOf(origin);
  const profile = store.get('we_profile', {});
  const firstName = (profile.name || '').trim().split(/\s+/)[0];
  const inZone = list.filter((r) => r.in_delivery_zone);
  // Commandables à cette adresse : livrés ici, ou à emporter.
  const orderable = list.filter(isOrderable);
  const browsing = Boolean(homeState.category) || homeState.filters.size > 0;
  const cats = googleOn() ? appConfig.categories.map((c) => c.key) : [...new Set(list.map(catKeyOf))];
  const minFee = inZone.length ? Math.min(...inZone.map((r) => r.delivery_fee)) : null;
  const shown = filterPartners(list);
  const reset = () => { homeState.category = null; homeState.filters.clear(); redraw(); };
  const toggleFilter = (k) => { if (homeState.filters.has(k)) homeState.filters.delete(k); else homeState.filters.add(k); redraw(); };
  const toPartners = () => document.getElementById('partners')?.scrollIntoView({ behavior: scrollBehavior() });
  const sortSheet = () => openSheet((close) => [
    el('div', { class: 'grab' }), el('h2', { text: 'Trier par' }),
    SORTS.map(([k, l]) => el('button', { class: homeState.sort === k ? 'pm on' : 'pm', type: 'button', style: 'margin-top:8px', onclick: () => { homeState.sort = k; close(); redraw(); } }, el('b', { text: l }), el('span', { class: 'rd' }))),
  ], { label: 'Trier' });

  const popular = googleBlock({ title: `Populaires à ${city.short}`, sub: 'Restaurants réels · notes Google', load: () => gNearby(origin), transform: (l) => l.filter((p) => p.rating >= 4).sort((a, b) => b.rating - a.rating || b.rating_count - a.rating_count).slice(0, 10) });
  const partnersHs = orderable.length ? el('div', { class: 'hs' }, [...orderable].sort((a, b) => (b.is_open - a.is_open) || a.distance_km - b.distance_km).slice(0, 6).map((r) => partnerCard(r))) : null;

  return [
    googleError ? el('div', { class: 'pad' }, alertBox(googleError === 'Connexion aux restaurants en cours…' ? googleError : `Restaurants Google indisponibles : ${googleError}`, true),
      configRequest ? null : el('button', { class: 'chip', type: 'button', onclick: retryGoogleConfig }, 'Réessayer')) : null,
    el('header', { class: 'home-header' },
    el('div', { class: 'pad fl sp', style: 'padding-top:calc(14px + env(safe-area-inset-top))' },
      el('button', { class: 'addr', type: 'button', onclick: () => zoneSheet(origin.city || 'ouaga'), 'aria-label': `Adresse : ${origin.label}. Modifier` },
        el('div', { class: 'm', text: 'Livrer à' }), el('div', { class: 't' }, `${origin.label}, ${city.name}`, I('down'))),
      el('div', { class: 'fl', style: 'gap:8px' }, el('a', { class: 'circ', href: '#/favorites', 'aria-label': 'Mes favoris' }, I('heart')), cartButton())),
    el('div', { class: 'pad home-intro' },
      el('h1', null, firstName ? `Bonjour ${firstName},` : 'Bonjour,', el('br'), el('em', { text: 'on se régale ?' })),
      el('p', { class: 'm', text: 'Les bonnes adresses de votre quartier, ici.' }),
      el('a', { class: 'home-search', href: '#/search' }, I('search'), 'Un plat, un restaurant, une envie…'))),
    !browsing ? el('div', { class: 'pad', style: 'margin-top:14px' }, el('div', { class: 'banner' },
      el('div', { class: 'banner-copy' },
        el('div', { class: 'banner-label', text: "Les saveurs d’ici ✦" }),
        el('div', { class: 'bt', text: `Les restaurants de ${city.short}, chez vous ou à emporter.` }),
        el('div', { class: 'bs', text: 'Faites-vous livrer à domicile, ou commandez et passez récupérer votre repas.' }),
        el('button', { class: 'chip', type: 'button', onclick: toPartners }, 'Je découvre', I('right'))),
      el('div', { class: 'banner-art', 'aria-hidden': 'true' }, useSvg('f-meal')))) : null,
    el('div', { class: 'chips', style: 'margin-top:12px' },
      el('button', { class: !homeState.category ? 'chip on' : 'chip', type: 'button', onclick: reset }, 'Tout'),
      el('button', { class: 'chip', type: 'button', onclick: toPartners }, 'Restaurants'),
      el('a', { class: 'chip', href: '#/quartiers' }, 'Quartiers de Ouaga'),
      el('button', { class: 'chip', type: 'button', onclick: () => toast('Courses : bientôt disponible', 'info') }, 'Courses', el('span', { class: 'soon', text: 'bientôt' })),
      el('button', { class: 'chip', type: 'button', onclick: () => toast('Pharmacies de garde : bientôt disponible', 'info') }, 'Pharmacie', el('span', { class: 'soon', text: 'bientôt' })),
      el('button', { class: homeState.category === 'cafe' ? 'chip on' : 'chip', type: 'button', onclick: () => { homeState.category = homeState.category === 'cafe' ? null : 'cafe'; redraw(); } }, 'Boissons')),
    sec('Une envie particulière ?'),
    el('div', { class: 'cats', role: 'group', 'aria-label': 'Catégories' }, cats.map((k) => el('button', {
      class: homeState.category === k ? 'cat on' : 'cat', type: 'button', 'aria-pressed': String(homeState.category === k),
      onclick: () => { homeState.category = homeState.category === k ? null : k; redraw(); },
    }, F(CAT_FOOD[k] || 'riz', 52), catInfo(k).label))),
    el('div', { class: 'chips', style: 'margin-top:12px' },
      el('button', { class: homeState.filters.has('rating') ? 'chip on' : 'chip', type: 'button', 'aria-pressed': String(homeState.filters.has('rating')), onclick: () => toggleFilter('rating') }, I('star'), '4,5 et +'),
      browsing ? el('button', { class: 'chip', type: 'button', onclick: reset }, I('x'), 'Réinitialiser') : null),
    !browsing ? popular : null,
    !browsing && partnersHs ? [sec('Commander maintenant', `Livraison à ${origin.label} ou à emporter`, partnersHs), partnersHs] : null,
    !browsing ? dishesBlock(orderable) : null,
    el('div', { id: 'partners', style: 'scroll-margin-top:10px' }),
    googleBlock({
      title: homeState.category ? `${catInfo(homeState.category).label} à ${city.short}` : `À découvrir à ${city.short}`,
      sub: 'Pas encore disponibles à la commande', layout: 'v',
      load: () => (homeState.category ? gCategory(origin, homeState.category) : gNearby(origin)),
      transform: filterPlaces, empty: browsing ? 'Aucun établissement ne correspond à ces filtres.' : null,
    }),
  ];
}

// Petits prix : plats de moins de 3 000 F des partenaires ouverts les plus proches.
function dishesBlock(inZone, { title = 'Bons plans à moins de 3 000 F', max = 3000 } = {}) {
  const open = inZone.filter((r) => r.is_open).sort((a, b) => a.distance_km - b.distance_km).slice(0, 4);
  if (!open.length) return null;
  const box = el('div', { class: 'mini' }, [0, 1, 2].map(() => el('div', { class: 'skel', style: 'height:64px' })));
  const wrap = el('section', null, sec(title, 'Ajoutez en un geste', box), box);
  Promise.allSettled(open.map((r) => getMenu(r.id))).then((res) => {
    const menus = res.filter((x) => x.status === 'fulfilled').map((x) => x.value);
    const picks = menus.flatMap((m) => m.categories.flatMap((c) => c.items.filter((i) => i.available && i.price <= max).map((item) => ({ item, menu: m }))));
    if (!picks.length) { wrap.remove(); return; }
    // Carte de plat : photo (si le restaurant en a mis une) ou illustration, nom, restaurant, prix, bouton +.
    fill(box, picks.slice(0, 9).map(({ item, menu }) => el('button', {
      class: 'deal', type: 'button', 'aria-label': `Ajouter ${item.name}, ${fmtF(item.price)}, chez ${displayName(menu.name)}`,
      onclick: () => openItem(item, menu, updateCartBadge),
    },
    el('span', { class: 'deal-img' }, F(dishKey(item.name, restoKey(menu)), null, dishPhoto(item)), el('span', { class: 'plus', 'aria-hidden': 'true' }, I('plus'))),
    el('span', { class: 'deal-body' },
      el('span', { class: 'n', text: item.name }),
      el('span', { class: 'r', text: displayName(menu.name) }),
      el('span', { class: 'p', text: fmtF(item.price) })))));
  }).catch(() => wrap.remove());
  return wrap;
}

async function renderHome(alive) {
  const origin = store.get('we_origin', null);
  if (!origin) return renderLogin();
  chrome('nav', 'home');
  setView(el('div', { class: 'pad', style: 'padding-top:20px' }, el('div', { class: 'skel', style: 'height:40px;width:60%' }), el('div', { class: 'skel', style: 'height:80px;margin-top:20px' }), el('div', { class: 'skel', style: 'height:150px;margin-top:20px' })));
  let list;
  try { list = await getRestaurants(origin); } catch (e) {
    if (!alive()) return;
    return setView(el('div', { class: 'pad', style: 'padding-top:30px' }, alertBox(e.message), el('button', { class: 'btn', type: 'button', onclick: () => route() }, 'Réessayer')));
  }
  if (!alive()) return;
  const body = el('div');
  const redraw = () => fill(body, homeView(list, origin, redraw));
  redraw();
  setView(body);
  cascade(body);
  // Commande en cours (carte flottante « Suivre »), ou invitation à noter la livraison puis le repas.
  showLiveOrder(alive);
}

async function showLiveOrder(alive) {
  const phones = store.get('we_orders', {});
  const keys = store.get('we_order_keys', {});
  const later = store.get('we_rate_later', {});
  let toRate = null;
  for (const id of Object.keys(phones).map(Number).sort((a, b) => b - a).slice(0, 3)) {
    let o;
    try { o = await api(`/orders/${id}?phone=${encodeURIComponent(phones[id])}`); } catch { continue; }
    if (!alive()) return;
    // Livrée dans les dernières 24 h et pas encore notée : invitation (livraison, puis repas une fois goûté).
    if (o.status === 'DELIVERED' && !toRate && keys[id] && o.ratings && !later[id] && Date.now() - Date.parse(o.ratings.food_open_at || 0) < 23.5 * 3600000) {
      const courierDue = o.ratings.can_rate_courier && !o.ratings.courier;
      const foodDue = !o.ratings.food && Date.now() >= Date.parse(o.ratings.food_open_at);
      if (courierDue || foodDue) toRate = { o, key: keys[id], target: courierDue ? 'COURIER' : 'FOOD' };
    }
    if (TERMINAL.includes(o.status)) continue;
    const meta = store.get('we_order_meta', {})[id] || {};
    const unread = liveUnread(id);
    const node = el('div', { class: 'live' }, el('a', { href: `#/order/${id}` },
      I('moto'), el('span', { class: 'grow' }, el('div', { class: 't', text: `${statusOf(o).label} · n°${id}${isPickupOrder(o) ? ' · à emporter' : ''}` }), el('div', { class: 'm', text: meta.restaurant_name ? displayName(meta.restaurant_name) : 'Suivre la commande' })),
      el('span', { class: 'live-dot', 'data-live-unread': String(id), hidden: !unread, text: String(unread), 'aria-label': `${unread} message${unread > 1 ? 's' : ''} du livreur` }),
      I('right')));
    document.body.append(node);
    onCleanup(() => node.remove());
    return;
  }
  if (!toRate || !alive()) return;
  const { o, key, target } = toRate;
  const meta = store.get('we_order_meta', {})[o.id] || {};
  const name = target === 'COURIER' ? displayName(o.courier.name) : displayName(meta.restaurant_name || 'le restaurant');
  const node = el('div', { class: 'live rate' },
    el('button', { class: 'live-go', type: 'button', onclick: () => rateSheet(o, target, { name, key, tags: o.ratings.tags[target], done: () => { node.remove(); route(); } }) },
      I(target === 'COURIER' ? 'moto' : 'cutlery'),
      el('span', { class: 'grow' }, el('div', { class: 't', text: target === 'COURIER' ? `Notez la livraison ${deName(name)}` : 'Comment était votre repas ?' }), el('div', { class: 'm', text: target === 'COURIER' ? `Commande n°${o.id}` : name })),
      starRow(0)),
    el('button', { class: 'live-x', type: 'button', 'aria-label': 'Plus tard', onclick: () => { const l = store.get('we_rate_later', {}); l[o.id] = true; store.set('we_rate_later', l); node.remove(); } }, I('x')));
  document.body.append(node);
  onCleanup(() => node.remove());
}

// ---------------------------------------------------------------------
// Messages du livreur, partout dans l'application
// ---------------------------------------------------------------------
// Pendant une livraison, le client n'est pas toujours sur l'écran de suivi (accueil, menus…). Le
// téléphone relève quand même la conversation : le livreur voit « Reçu », et le client voit le message
// arriver (bandeau en haut de l'écran, pastille sur la carte de la commande en cours). L'écran de suivi
// de la commande a sa propre messagerie : la relève s'y arrête, comme dans l'espace pro.
const liveTalk = { id: 0, watcher: null, unread: 0, ringing: null, ended: new Set() };
const liveUnread = (id) => (liveTalk.id === id ? liveTalk.unread : 0);
function paintLiveUnread() {
  document.querySelectorAll('[data-live-unread]').forEach((dot) => {
    const n = liveUnread(Number(dot.dataset.liveUnread));
    dot.textContent = String(n);
    dot.hidden = !n;
    dot.setAttribute('aria-label', `${n} message${n > 1 ? 's' : ''} du livreur`);
  });
}
function messagePop(id, who, text, icon, action, openChat) {
  document.querySelectorAll('.msg-pop').forEach((n) => n.remove());
  const pop = el('div', { class: 'msg-pop', role: 'status' },
    el('button', { type: 'button', onclick: () => {
      pop.remove();
      if (openChat) { try { sessionStorage.setItem('we_talk_open', String(id)); } catch { /* rien */ } }
      if (location.hash === `#/order/${id}`) route(); else location.hash = `#/order/${id}`;
    } },
    I(icon), el('span', { class: 'grow' }, el('b', { text: who }), el('span', { text })), el('span', { class: 'msg-pop-go', text: action })));
  document.body.append(pop);
  try { if (navigator.vibrate) navigator.vibrate(80); } catch { /* pas de vibreur */ }
  setTimeout(() => pop.remove(), 8000);
}
function syncLiveTalk(a, b) {
  const keys = store.get('we_order_keys', {});
  const id = Math.max(0, ...Object.keys(keys).map(Number).filter(Number.isSafeInteger));
  const run = id > 0 && !liveTalk.ended.has(`${id}:${keys[id]}`) && a !== 'pro' && !(a === 'order' && Number(b) === id) && Boolean(window.WETalk && window.WETalk.watch);
  if (liveTalk.watcher && (!run || liveTalk.id !== id)) { liveTalk.watcher.stop(); liveTalk.watcher = null; liveTalk.unread = 0; }
  if (!run || liveTalk.watcher) return;
  liveTalk.id = id;
  const shownKey = `we_talk_shown_${id}`;
  liveTalk.watcher = window.WETalk.watch({
    role: 'CUSTOMER',
    base: `${API_SERVER}/api/orders/${id}`,
    auth: () => ({ Authorization: `Bearer ${keys[id]}` }),
    onUpdate: ({ unread, fresh, peer, call }) => {
      liveTalk.unread = unread;
      paintLiveUnread();
      const who = peer && peer.name ? displayName(peer.name) : 'Votre livreur';
      let shown = 0;
      try { shown = Number(sessionStorage.getItem(shownKey)) || 0; } catch { /* rien */ }
      const last = fresh.filter((m) => m.id > shown).pop();
      if (last) { try { sessionStorage.setItem(shownKey, String(last.id)); } catch { /* rien */ } }
      // Appel du livreur : on rejoint l'écran de suivi, qui fait sonner et permet de décrocher.
      if (call && call.from === 'peer' && call.state === 'ringing') {
        if (liveTalk.ringing !== call.id) { liveTalk.ringing = call.id; messagePop(id, who, 'vous appelle', 'phone', 'Répondre', false); }
      } else if (last) {
        messagePop(id, who, last.body, last.kind === 'CALL' ? 'phone' : last.kind === 'EVENT' ? 'pin' : 'chat', 'Voir', last.kind === 'TEXT');
      }
    },
    onEnd: () => { liveTalk.ended.add(`${id}:${keys[id]}`); liveTalk.watcher = null; liveTalk.unread = 0; paintLiveUnread(); },
  });
}

// ---------------------------------------------------------------------
// Offres
// ---------------------------------------------------------------------

async function renderOffres(alive) {
  const origin = store.get('we_origin', null);
  if (!origin) return renderLogin();
  chrome('nav', 'home');
  setView(topbar('', { back: '#/' }), el('div', { class: 'bigt', text: 'Offres' }), el('div', { class: 'pad' }, el('div', { class: 'skel', style: 'height:150px' })));
  let list;
  try { list = await getRestaurants(origin); } catch (e) { if (alive()) setView(topbar('Offres'), el('div', { class: 'pad' }, alertBox(e.message))); return; }
  if (!alive()) return;
  const inZone = list.filter((r) => r.in_delivery_zone && r.is_open);
  const cheap = inZone.filter((r) => r.delivery_fee <= 500).sort((a, b) => a.delivery_fee - b.delivery_fee);
  const cheapHs = cheap.length ? el('div', { class: 'hs' }, cheap.map((r) => partnerCard(r))) : null;
  const takeaway = list.filter((r) => r.pickup_available && r.is_open).sort((a, b) => a.distance_km - b.distance_km).slice(0, 8);
  const takeawayHs = takeaway.length ? el('div', { class: 'hs' }, takeaway.map((r) => partnerCard(r))) : null;
  setView(
    topbar('', { back: '#/' }),
    el('div', { class: 'bigt', text: 'Offres' }),
    el('p', { class: 'm pad', style: 'margin-top:-4px', text: 'Les promotions des restaurants partenaires (1 acheté = 1 offert, livraison offerte…) apparaîtront ici dès leur lancement.' }),
    cheapHs ? [sec('Livraison à petit prix', `${fmtF(500)} ou moins`, cheapHs), cheapHs] : null,
    takeawayHs ? [sec('À emporter près de vous', 'Sans frais de livraison : commandez, puis passez récupérer', takeawayHs), takeawayHs] : null,
    dishesBlock(list.filter((r) => isOrderable(r) && r.is_open)),
    googleBlock({ title: 'Les mieux notés', sub: 'Note Google 4,5 et plus', load: () => gNearby(origin), transform: (l) => l.filter((p) => p.rating >= 4.5) }),
  );
}

// ---------------------------------------------------------------------
// Restaurant et fiche plat
// ---------------------------------------------------------------------

function openItem(item, menu, onAdded) {
  if (!item.available || !menu.is_open) { toast(!menu.is_open ? 'Restaurant fermé : commande impossible' : unavailableText(item), 'info'); return; }
  const state = { quantity: 1, selected: new Map() };
  const section = (menu.categories || []).find((c) => c.items.some((i) => i.id === item.id));
  const k = dishKey(item.name, section ? dishKey(section.name, restoKey(menu)) : restoKey(menu));
  const isSel = (g, oid) => (state.selected.get(g.id) || new Set()).has(oid);
  const unit = () => item.price + item.option_groups.reduce((s, g) => s + g.options.filter((o) => isSel(g, o.id)).reduce((a, o) => a + o.price_delta, 0), 0);
  const missing = () => item.option_groups.find((g) => g.required && !(state.selected.get(g.id)?.size > 0));
  const addBtn = el('button', { class: 'btn', type: 'button', style: 'flex:1' });
  const pills = new Map();
  const refresh = () => {
    const m = missing();
    addBtn.disabled = Boolean(m);
    addBtn.textContent = m ? 'Faites un choix' : `Ajouter · ${fmtF(unit() * state.quantity)}`;
    for (const [g, p] of pills) { const done = (state.selected.get(g.id)?.size || 0) > 0; p.textContent = done ? '✓ Choisi' : 'Obligatoire'; p.style.background = done ? '#E3F4EA' : ''; }
  };
  const groups = item.option_groups.map((g) => {
    const single = g.max_choices === 1;
    const pill = el('span', { class: 'chip', style: 'font-size:11px;cursor:default', text: g.required ? 'Obligatoire' : `Facultatif${single ? '' : ` · ${g.max_choices} max`}` });
    if (g.required) pills.set(g, pill);
    const head = el('div', { class: 'fl sp', style: 'margin-top:14px' }, el('span', { class: 't', text: g.name }), pill);
    // Choix court sans supplément (ex. piment) : contrôle segmenté, comme dans la maquette.
    if (single && g.options.length <= 3 && g.options.every((o) => !o.price_delta)) {
      const btns = g.options.map((o) => el('button', { type: 'button', onclick: (e) => { state.selected.set(g.id, new Set([o.id])); btns.forEach((b) => b.classList.toggle('on', b === e.currentTarget)); refresh(); } }, o.name));
      return [head, el('div', { class: 'seg', style: `margin-top:6px;grid-template-columns:repeat(${g.options.length},1fr)` }, btns)];
    }
    return [head, g.options.map((o) => el('label', { class: 'opt' },
      el('input', {
        type: single ? 'radio' : 'checkbox', name: `g${g.id}`,
        onchange: (e) => {
          let set = state.selected.get(g.id) || new Set();
          if (single) set = new Set([o.id]);
          else if (e.target.checked) {
            if (set.size >= g.max_choices) { e.target.checked = false; toast(`Maximum ${g.max_choices} choix`, 'info'); return; }
            set = new Set(set).add(o.id);
          } else { set = new Set(set); set.delete(o.id); }
          state.selected.set(g.id, set);
          refresh();
        },
      }),
      el('span', { class: 'nm', text: o.name }), el('span', { class: 'm', text: o.price_delta ? `+${fmtF(o.price_delta)}` : '' }),
      el('span', { class: single ? 'rd' : 'rd sq' })))];
  });
  const close = openSheet((closeFn) => [
    el('div', { class: 'platimg' }, F(k, 230, dishPhoto(item)), el('button', { class: 'circ w x', type: 'button', 'aria-label': 'Fermer', onclick: closeFn }, I('x'))),
    el('div', { class: 'pad', style: 'padding-bottom:8px' },
      el('div', { style: 'font:800 21px Inter,sans-serif;margin-top:12px', text: item.name }),
      el('div', { style: 'font-weight:700;margin:2px 0 4px', text: fmtF(item.price) }),
      item.description ? el('div', { class: 'm', style: 'font-size:13px', text: item.description }) : null,
      groups),
    el('div', { class: 'foot' }, qty(1, { lg: true, onChange: (v) => { state.quantity = v; refresh(); } }), addBtn),
  ], { flush: true, label: item.name });
  addBtn.onclick = async () => {
    if (missing()) return;
    const chosen = item.option_groups.flatMap((g) => g.options.filter((o) => isSel(g, o.id)));
    const existing = store.get('we_cart', null);
    if (existing && existing.restaurant_id !== menu.id && existing.lines.length) {
      const ok = await confirmSheet({ title: 'Nouveau panier ?', text: `Votre panier contient des articles de ${displayName(existing.restaurant_name)}. Les remplacer ?`, ok: 'Remplacer le panier', cancel: 'Garder mon panier' });
      if (!ok) return;
    }
    const cart = existing && existing.restaurant_id === menu.id ? existing : { restaurant_id: menu.id, restaurant_name: menu.name, restaurant_category: menu.category, lines: [] };
    const u = unit();
    cart.lines.push({ item_id: item.id, name: item.name, unit_price: u, quantity: state.quantity, option_ids: chosen.map((o) => o.id), options_label: chosen.map((o) => o.name).join(' + '), line_total: u * state.quantity });
    store.set('we_cart', cart);
    const fly = prepareFly(document.querySelector('.bsheet .platimg'));
    close();
    updateCartBadge();
    toast(`Ajouté : ${state.quantity} × ${item.name}`, 'bag');
    if (onAdded) onAdded();
    if (fly) fly();
  };
  refresh();
}

let cartBarSlot = null;
function paintCartBar(rid) {
  if (!cartBarSlot) return;
  const n = cartCount(rid);
  fill(cartBarSlot, n ? el('div', { class: 'cartbar' }, el('a', { class: 'btn dk', href: '#/cart' }, I('bag'), `Voir le panier · ${plural(n, 'article')} · ${fmtF(cartTotal())}`)) : null);
}

async function renderRestaurant(id, alive) {
  const origin = store.get('we_origin', null);
  if (!origin) return renderLogin('Choisissez une adresse de livraison avant de commander.');
  chrome('nonav');
  setView(heroSkeleton() || el('div', { class: 'skel', style: 'height:190px;border-radius:0' }), el('div', { class: 'pad' }, el('div', { class: 'skel', style: 'height:26px;width:60%;margin-top:30px' }), el('div', { class: 'skel', style: 'height:70px;margin-top:16px' })));
  let menu;
  let info = null;
  try {
    [menu, info] = await Promise.all([api(`/restaurants/${id}`), getRestaurants(origin).then((l) => l.find((r) => r.id === id) || null)]);
  } catch (e) {
    if (!alive()) return;
    return setView(topbar('Restaurant'), el('div', { class: 'pad' }, alertBox(e.message), el('button', { class: 'btn', type: 'button', onclick: () => route() }, 'Réessayer')));
  }
  if (!alive()) return;
  putMenu(menu);
  const name = displayName(menu.name);
  const tabs = menu.categories.map((c, i) => el('button', { class: i === 0 ? 'chip on' : 'chip', type: 'button', 'data-t': `c${c.id}`, onclick: () => document.getElementById(`c${c.id}`).scrollIntoView({ behavior: scrollBehavior() }) }, c.name));
  cartBarSlot = el('div');
  setView(
    el('div', { class: 'hero' }, coverFrame(menu, 220), restoLogo(menu, 'rlogo big'),
      el('div', { class: 'acts' }, el('button', { class: 'circ w', type: 'button', 'aria-label': 'Retour', onclick: () => goBack('#/') }, I('back')),
        el('div', { class: 'fl', style: 'gap:8px' }, favBtn(id, 'circ w'), cartButton('circ w')))),
    el('div', { class: 'pad restaurant-intro' },
      el('h1', { class: 'rname', style: 'margin-bottom:0' }, name, isDemo(menu.name) ? el('span', { class: 'soonp', style: 'font-size:12px', text: ' · Démo' }) : null),
      badgeChips(menu.badges, { onInfo: () => badgeSheet('r', menu.badges) }),
      menu.rating ? el('div', { class: 'rate-line' }, I('star'), el('b', { text: fmtRate(menu.rating.avg) }), el('span', { text: ` · ${menu.rating.count} avis de clients Winged Eats` })) : null,
      el('div', { class: 'm', text: [menu.category, menu.quartier, menu.address_hint].filter(Boolean).join(' · ') }),
      el('div', { class: 'kp2' },
        el('div', null, el('b', { text: `${menu.prep_minutes}–${menu.prep_minutes + 10} min` }), el('span', { class: 'm', text: info ? `${modesText(info)} · ${fmtKm(info.distance_km)}` : 'Livraison selon distance' })),
        el('div', null, el('b', { style: `color:${menu.is_open ? 'var(--green)' : 'var(--red2)'}`, text: menu.is_open ? 'Ouvert' : 'Fermé' }), el('span', { class: 'm', text: menu.opening_hours || 'Horaires non renseignés' }))),
      !menu.is_open ? alertBox('Restaurant fermé : vous pouvez consulter le menu, mais pas commander.') : null,
      !info ? alertBox("La disponibilité pour cette adresse ne peut pas être vérifiée.")
        : !isOrderable(info) ? alertBox(`Trop loin (${fmtKm(info.distance_km)}) pour une livraison ou un retrait. Changez d'adresse pour commander.`)
          : !info.in_delivery_zone ? el('div', { class: 'alert i' }, I('info'), el('span', null, el('b', { text: 'À emporter uniquement. ' }), info.delivery_enabled === false ? 'Ce restaurant ne livre pas : commandez et passez récupérer votre repas.' : `Vous êtes hors de la zone de livraison (${fmtKm(info.distance_km)}) : commandez et passez récupérer votre repas.`))
            : null),
    el('div', { class: 'tabsw' }, el('div', { class: 'chips' }, tabs)),
    menu.categories.map((c) => el('section', { id: `c${c.id}`, class: 'msec' },
      el('h3', { text: c.name }),
      c.items.map((item) => {
        const can = item.available && menu.is_open && isOrderable(info);
        return el('button', { class: 'mrow', type: 'button', disabled: !can, onclick: () => openItem(item, menu, () => paintCartBar(menu.id)) },
          el('div', { class: 'grow' },
            el('div', { class: 't', text: item.name }),
            item.description ? el('div', { class: 'm', text: item.description }) : null,
            el('div', { style: 'font-weight:700;margin-top:3px' }, fmtF(item.price), !item.available ? null : item.option_groups.length ? el('span', { class: 'save', text: ' · Personnalisable' }) : null),
            !item.available ? el('div', { class: 'out', style: 'font-size:12.5px;margin-top:2px', text: unavailableText(item) }) : null),
          el('div', { class: 'ftw' }, F(dishKey(item.name, dishKey(c.name, restoKey(menu))), 70, dishPhoto(item)), can ? el('span', { class: 'plus' }, I('plus')) : null));
      }))),
    el('div', { style: 'height:90px' }),
    cartBarSlot);
  paintCartBar(id);
  onCleanup(() => { cartBarSlot = null; });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) tabs.forEach((t) => t.classList.toggle('on', t.dataset.t === en.target.id));
    }, { rootMargin: '-80px 0px -60% 0px' });
    main.querySelectorAll('.msec').forEach((s) => io.observe(s));
    onCleanup(() => io.disconnect());
  }
}

// ---------------------------------------------------------------------
// Panier et paiement
// ---------------------------------------------------------------------

function mmLogo(orange) {
  return el('img', { src: orange ? '../shared/logos/orange-money.png' : '../shared/logos/moov-money.png', alt: orange ? 'Orange Money' : 'Moov Money' });
}

function mobileMoneyDemo(kind, amount, onCash) {
  const orange = kind === 'o';
  openSheet((close) => [
    el('div', { class: 'grab' }),
    el('div', { style: 'text-align:center;padding-top:8px' },
      el('div', { class: `om ${orange ? 'o' : 'mv'}`, style: 'width:64px;height:64px;border-radius:18px;margin:0 auto' }, mmLogo(orange)),
      el('div', { style: 'font:800 22px Inter,sans-serif;margin-top:14px', text: 'Confirmez le paiement' }),
      el('div', { style: 'font:800 32px Inter,sans-serif;color:#E0362A;margin:6px 0;letter-spacing:-.02em', text: fmtCFA(amount) })),
    el('div', { class: 'otp', 'aria-hidden': 'true' }, ['', '', '', ''].map(() => el('span'))),
    el('div', { class: 'alert i' }, I('info'), el('span', null, el('b', { text: `${orange ? 'Orange Money' : 'Moov Money'} arrive bientôt. ` }), 'Le paiement mobile sera activé dès la signature avec l’opérateur. Pour l’instant, payez en espèces à la livraison ou au retrait.')),
    el('button', { class: 'btn', type: 'button', onclick: () => { close(); onCash(); } }, 'Payer en espèces'),
    el('button', { class: 'btn lt', type: 'button', style: 'margin-top:8px', onclick: close }, 'Fermer'),
  ], { label: 'Paiement mobile' });
}

function renderCart(alive) {
  const cart = store.get('we_cart', null);
  if (!cart || !cart.lines.length) {
    chrome('nav', 'cart');
    return setView(topbar('Panier', { right: el('a', { class: 'circ', href: '#/orders', 'aria-label': 'Commandes' }, I('clock')) }),
      emptyState('riz', 'Votre panier est vide', "Ajoutez des plats d'un restaurant : ils apparaîtront ici.", el('a', { class: 'btn', href: '#/', style: 'width:auto;display:inline-flex' }, 'Découvrir les restaurants')));
  }
  const origin = store.get('we_origin', null);
  if (!origin) return renderLogin('Choisissez votre adresse avant de commander.');
  chrome('nonav', 'cart');
  const save = () => store.set('we_cart', cart);
  const subtotal = () => cart.lines.reduce((s, l) => s + l.line_total, 0);
  const fb = restoKey({ name: cart.restaurant_name, category: cart.restaurant_category });
  // Restaurant vérifié pour cette adresse (frais, zone de livraison, retrait possible).
  let resto = null;
  let blocked = null;
  let tip = 0;
  let submitting = false;
  // Mode choisi : livraison à domicile ou retrait sur place ; mémorisé avec le panier.
  let mode = cart.fulfillment === 'PICKUP' ? 'PICKUP' : 'DELIVERY';
  const pickup = () => mode === 'PICKUP';
  const lines = el('div');
  const tot = el('div', { style: 'margin-top:12px' });
  const errorSlot = el('div');
  const modeSlot = el('div');
  const noticeSlot = el('div');
  const where = el('div');
  const tipSlot = el('div');
  const submit = el('button', { class: 'btn', type: 'submit' });
  // Point de livraison précis, à la place du repère : position GPS, ou épingle placée sur la porte.
  // Le centre d'un quartier choisi dans la liste ne suffit pas au livreur.
  let drop = { latitude: origin.latitude, longitude: origin.longitude };
  let dropOk = origin.label === 'Ma position' || Boolean(origin.precise);
  const dropNote = el('div', { class: 'hint' });
  const paintDropNote = () => {
    dropNote.className = dropOk ? 'hint' : 'hint warn';
    dropNote.textContent = dropOk
      ? 'Le livreur reçoit ce point exact sur sa carte, avec l’itinéraire. Déplacez l’épingle si besoin.'
      : 'Placez l’épingle sur votre porte : le centre du quartier n’est pas assez précis pour le livreur.';
  };
  const saveDrop = (latitude, longitude) => {
    drop = { latitude, longitude };
    dropOk = true;
    store.set('we_origin', { ...store.get('we_origin', origin), latitude, longitude, precise: true });
    paintDropNote();
    fill(errorSlot);
  };
  function dropPicker() {
    const host = el('div', { class: 'drop-map', 'aria-label': 'Point de livraison : touchez la carte ou déplacez l’épingle sur votre porte' });
    let map = null;
    let marker = null;
    const moveTo = (lat, lon) => {
      if (marker) marker.setLngLat([lon, lat]);
      if (map) map.easeTo({ center: [lon, lat], zoom: 17, duration: 500 });
      saveDrop(lat, lon);
    };
    const gps = el('button', {
      class: 'chip', type: 'button',
      onclick: () => {
        if (!navigator.geolocation) { toast('Localisation indisponible sur cet appareil', 'info'); return; }
        gps.disabled = true;
        navigator.geolocation.getCurrentPosition(
          (p) => { gps.disabled = false; moveTo(p.coords.latitude, p.coords.longitude); },
          () => { gps.disabled = false; toast('Position refusée : placez l’épingle sur la carte', 'info'); },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
        );
      },
    }, I('loc'), 'Ma position');
    const mountMap = () => WEMap.create(host, [drop.longitude, drop.latitude], { compact: true }).then(({ map: m, lib }) => {
      map = m;
      // La carte est créée avant d'être affichée : on la redimensionne une fois à l'écran.
      requestAnimationFrame(() => { map.resize(); map.jumpTo({ center: [drop.longitude, drop.latitude], zoom: 16 }); });
      map.jumpTo({ zoom: 16 });
      marker = new lib.Marker({ color: '#D74331', draggable: true }).setLngLat([drop.longitude, drop.latitude]).addTo(map);
      marker.on('dragend', () => { const p = marker.getLngLat(); saveDrop(p.lat, p.lng); });
      map.on('click', (e) => moveTo(e.lngLat.lat, e.lngLat.lng));
      onCleanup(() => map.remove());
    }).catch(() => WEMap.unavailable(host, () => { host.replaceChildren(); mountMap(); }, 'Carte lente à venir : touchez « Ma position », ou réessayez.'));
    mountMap();
    paintDropNote();
    return el('div', { class: 'field' },
      el('div', { class: 'fl sp', style: 'align-items:center;margin-bottom:6px' }, el('label', { text: 'Point de livraison' }), gps),
      host, dropNote);
  }
  const tipBtns = [0, 200, 500, 1000].map((v) => el('button', { type: 'button', class: v === 0 ? 'on' : '', onclick: (e) => { tip = v; tipBtns.forEach((b) => b.classList.toggle('on', b === e.currentTarget)); paint(); } }, v ? fmtF(v) : 'Non'));
  const cashSub = el('span', { class: 'm', text: 'À la livraison' });
  const pmBtn = (key, badge, cls, title, sub) => el('button', { class: key === 'cash' ? 'pm on' : 'pm', type: 'button', 'data-pm': key }, el('span', { class: `om ${cls}` }, badge), el('span', null, el('b', { text: title }), el('br'), typeof sub === 'string' ? el('span', { class: 'm', text: sub }) : sub), el('span', { class: 'rd' }));
  const pms = [pmBtn('cash', 'F', 'cash', 'Espèces', cashSub), pmBtn('o', mmLogo(true), 'o', 'Orange Money', 'Bientôt disponible'), pmBtn('mv', mmLogo(false), 'mv', 'Moov Money', 'Bientôt disponible')];
  const setCash = () => pms.forEach((b) => b.classList.toggle('on', b.dataset.pm === 'cash'));
  const deliveryFeeNow = () => (pickup() ? 0 : resto ? resto.delivery_fee : null);
  pms.forEach((b) => { b.onclick = () => { if (b.dataset.pm === 'cash') setCash(); else mobileMoneyDemo(b.dataset.pm, subtotal() + (deliveryFeeNow() || 0), setCash); }; });

  // Sélecteur Livraison / À emporter, adresse et pourboire selon le mode.
  function paintMode() {
    const options = [['DELIVERY', 'Livraison', canDeliver(resto)], ['PICKUP', 'À emporter', canPickup(resto)]];
    fill(modeSlot, el('div', { class: 'seg', role: 'group', 'aria-label': 'Mode de commande', style: 'grid-template-columns:1fr 1fr;margin:2px 0 10px' },
      options.map(([key, label, ok]) => el('button', {
        type: 'button', class: mode === key ? 'on' : '', 'aria-pressed': String(mode === key), disabled: resto ? !ok : false,
        onclick: () => { mode = key; cart.fulfillment = key; save(); paintMode(); paint(); },
      }, label))));
    cashSub.textContent = pickup() ? 'Au retrait, au comptoir' : 'À la livraison';
    if (pickup()) {
      tip = 0;
      tipBtns.forEach((b, i) => b.classList.toggle('on', i === 0));
      const located = hasPoint(resto);
      fill(where,
        el('div', { class: 'fl', style: 'gap:10px;padding:10px 0;border-bottom:1px solid var(--line)' },
          el('span', { class: 'circ' }, I('store')),
          el('div', { style: 'flex:1' },
            el('div', { class: 't', text: displayName(cart.restaurant_name) }),
            el('div', { class: 'm', text: resto ? [resto.quartier, resto.address_hint, fmtKm(resto.distance_km)].filter(Boolean).join(' · ') : 'Adresse du restaurant' })),
          located ? el('a', { class: 'chip', href: directionsUrl(resto.latitude, resto.longitude), target: '_blank', rel: 'noopener noreferrer' }, 'Itinéraire') : null),
        el('div', { class: 'hint', text: `Prêt en ${resto ? `${resto.prep_minutes}–${resto.prep_minutes + 10}` : '20–30'} min environ après acceptation. Vous recevrez un code à présenter au comptoir.` }));
      fill(tipSlot);
    } else {
      fill(where,
        el('div', { class: 'fl', style: 'gap:10px;padding:10px 0;border-bottom:1px solid var(--line)' },
          el('span', { class: 'circ' }, I('pin')),
          el('div', { style: 'flex:1' }, el('div', { class: 't', text: `${origin.label}, ${cityOf(origin).name}` }), el('div', { class: 'm', text: 'Adresse de livraison' })),
          el('button', { class: 'chip', type: 'button', onclick: () => zoneSheet(origin.city || 'ouaga') }, 'Changer')),
        dropPicker());
      fill(tipSlot,
        el('div', { class: 't', style: 'margin:8px 0 6px' }, 'Pourboire pour le livreur'),
        el('div', { class: 'tip' }, tipBtns),
        el('div', { class: 'hint', text: 'Le pourboire se donne en espèces au livreur ; il n’est pas ajouté au paiement.' }));
    }
  }

  function paint() {
    if (!cart.lines.length) { store.remove('we_cart'); updateCartBadge(); route(); return; }
    fill(lines, cart.lines.map((l, i) => el('div', { class: 'fl', style: 'gap:10px;padding:7px 0' },
      el('div', { style: 'width:38px' }, F(dishKey(l.name, fb), 38)),
      el('div', { style: 'flex:1' }, el('div', { style: 'font-weight:600', text: l.name }), el('div', { class: 'm' }, fmtF(l.unit_price), l.options_label ? el('span', { class: 'save', text: ` ${l.options_label}` }) : null)),
      qty(l.quantity, { trashAtMin: true, onChange: (v) => { if (v === 0) cart.lines.splice(i, 1); else { l.quantity = v; l.line_total = l.unit_price * v; } save(); updateCartBadge(); paint(); } }))));
    const s = subtotal();
    const fee = deliveryFeeNow();
    const total = resto && fee !== null ? s + fee : null;
    fill(tot,
      el('div', { class: 'lr' }, el('span', { text: 'Articles' }), el('span', { text: fmtF(s) })),
      pickup()
        ? el('div', { class: 'lr' }, el('span', { text: 'Retrait sur place' }), el('span', { text: 'Gratuit' }))
        : el('div', { class: 'lr' }, el('span', { text: 'Livraison estimée' }), el('span', { text: fee !== null ? fmtF(fee) : 'À vérifier' })),
      el('div', { class: 'lr', style: 'font-weight:800;font-size:15px' }, el('span', { text: 'Total de la commande' }), el('span', { text: total === null ? 'À vérifier' : fmtCFA(total) })),
      tip && !pickup() ? el('div', { class: 'm', text: `Pourboire séparé : ${fmtF(tip)} en espèces au livreur` }) : null,
      el('div', { class: 'hint', text: 'Les prix et les frais sont recalculés à la commande.' }));
    submit.disabled = submitting || total === null || Boolean(blocked);
    submit.textContent = submitting ? 'Envoi de la commande…' : blocked ? 'Commande indisponible' : total === null ? 'Vérification…'
      : pickup() ? `Commander à emporter · ${fmtF(total)}` : `Commander · ${fmtF(total)} en espèces`;
  }

  const profile = store.get('we_profile', {});
  const form = el('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      if (submitting || !resto || blocked) return;
      if (!pickup() && !dropOk) {
        fill(errorSlot, alertBox('Placez l’épingle sur votre porte (ou touchez « Ma position ») pour que le livreur vous trouve.'));
        where.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      const f = e.target.elements;
      const point = pickup() ? origin : drop;
      const tel = normTel(f.phone.value);
      if (!tel) {
        fill(errorSlot, alertBox(TEL_HELP));
        f.phone.focus();
        return;
      }
      const body = {
        restaurant_id: cart.restaurant_id, fulfillment: mode, customer_name: f.name.value, customer_phone: tel,
        note: [f.note.value, tip && !pickup() ? `Pourboire prévu pour le livreur : ${tip} F` : ''].filter(Boolean).join(' · '),
        latitude: point.latitude, longitude: point.longitude,
        items: cart.lines.map((l) => ({ item_id: l.item_id, quantity: l.quantity, option_ids: l.option_ids })),
      };
      submitting = true;
      paint();
      try {
        const order = await api('/orders', { method: 'POST', body });
        const phones = store.get('we_orders', {}); phones[order.id] = body.customer_phone; store.set('we_orders', phones);
        // Clé secrète de la commande : messagerie et appels avec le livreur, depuis ce téléphone seulement.
        if (order.customer_key) { const keys = store.get('we_order_keys', {}); keys[order.id] = order.customer_key; store.set('we_order_keys', keys); }
        const meta = store.get('we_order_meta', {}); meta[order.id] = { restaurant_id: cart.restaurant_id, restaurant_name: cart.restaurant_name, category: cart.restaurant_category || null }; store.set('we_order_meta', meta);
        store.set('we_profile', { ...store.get('we_profile', {}), name: body.customer_name, phone: body.customer_phone });
        store.remove('we_cart');
        updateCartBadge();
        orderDone();
        location.hash = `#/order/${order.id}`;
      } catch (err) {
        fill(errorSlot, alertBox(err.message));
        errorSlot.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
        submitting = false;
        paint();
      }
    },
  },
    modeSlot,
    noticeSlot,
    where,
    el('div', { class: 't', style: 'margin:14px 0 4px' }, `Votre commande · ${displayName(cart.restaurant_name)}`),
    lines,
    el('div', { class: 'fl sp', style: 'margin:2px 0 6px' },
      el('a', { class: 'm', href: `#/r/${cart.restaurant_id}`, style: 'color:var(--red);font-weight:700' }, '+ Ajouter des articles'),
      el('button', { class: 'linkbtn', type: 'button', onclick: () => clearCart() }, 'Vider le panier')),
    tipSlot,
    el('div', { class: 't', style: 'margin:12px 0 6px' }, 'Payer avec'),
    el('div', { style: 'display:grid;gap:7px' }, pms),
    el('div', { class: 't', style: 'margin:14px 0 0' }, 'Vos coordonnées'),
    el('div', { class: 'field' }, el('label', { for: 'name' }, 'Nom'), el('input', { id: 'name', name: 'name', required: true, maxlength: 80, autocomplete: 'name', value: profile.name || '' })),
    el('div', { class: 'field' }, el('label', { for: 'phone' }, 'Téléphone'), telInput({ id: 'phone', name: 'phone', required: true, value: profile.phone || '' }),
      el('div', { class: 'hint', text: 'Il sert à retrouver votre commande. Votre livreur ne le voit pas : il vous joint dans l’application.' })),
    el('div', { class: 'field' }, el('label', { for: 'note' }, 'Note pour le cuisinier (facultatif)'), el('input', { id: 'note', name: 'note', maxlength: 200, placeholder: '« pas trop d’oignon »' })),
    tot,
    errorSlot,
    el('div', { style: 'position:fixed;z-index:35;left:50%;transform:translateX(-50%);width:min(480px,100%);bottom:0;padding:12px 16px calc(14px + env(safe-area-inset-bottom));background:linear-gradient(#fff0,#fff 30%)' }, submit));
  setView(topbar('Paiement', { back: `#/r/${cart.restaurant_id}` }), el('div', { class: 'pad' }, form));
  paintMode();
  paint();
  // Vérifie le restaurant pour cette adresse, puis choisit un mode possible si celui demandé ne l'est pas.
  const loadFee = () => {
    fill(errorSlot);
    blocked = null;
    getRestaurants(origin).then((list) => {
      if (!alive()) return;
      const r = list.find((x) => x.id === cart.restaurant_id);
      let notice = null;
      if (!r) blocked = "Ce restaurant n'est plus disponible.";
      else if (!r.is_open) blocked = 'Ce restaurant est fermé. Commande impossible.';
      else if (!canDeliver(r) && !canPickup(r)) blocked = `Trop loin (${fmtKm(r.distance_km)}) pour une livraison ou un retrait. Changez d'adresse.`;
      else {
        resto = r;
        if (mode === 'DELIVERY' && !canDeliver(r)) {
          mode = 'PICKUP';
          notice = r.delivery_enabled === false ? 'Ce restaurant ne livre pas : votre commande est à emporter.' : `Hors zone de livraison (${fmtKm(r.distance_km)}) : votre commande est à emporter.`;
        } else if (mode === 'PICKUP' && !canPickup(r)) {
          mode = 'DELIVERY';
          notice = 'Ce restaurant ne propose pas le retrait : votre commande sera livrée.';
        }
        cart.fulfillment = mode;
        save();
      }
      if (blocked) fill(errorSlot, alertBox(blocked));
      fill(noticeSlot, notice ? el('div', { class: 'alert i', style: 'margin-bottom:8px' }, I('info'), el('span', { text: notice })) : null);
      paintMode();
      paint();
    }).catch((e) => {
      if (!alive()) return;
      fill(errorSlot, alertBox(e.message), el('button', { class: 'btn lt', type: 'button', onclick: loadFee }, 'Réessayer la vérification'));
      paint();
    });
  };
  loadFee();
}

// ---------------------------------------------------------------------
// Plan stylisé (maquette) : sans tuiles cartographiques
// ---------------------------------------------------------------------

function planSvg(extra = '') {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('class', 'map');
  s.setAttribute('viewBox', '0 0 322 702');
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<rect width="322" height="702" fill="#F3EBDD"/><path d="M-20 90C80 70 120 130 220 110S330 60 360 80V0H-20z" fill="#BFDDE8"/><path d="M190 380h140v140H200z" fill="#D6E8C2"/><g stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round"><path d="M-10 250L340 210"/><path d="M110 0L150 720"/><path d="M-10 430L340 470"/><path d="M250 120L210 720"/></g><g stroke="#fff" stroke-width="5" fill="none"><path d="M-10 340L340 330"/><path d="M40 0L60 720"/><path d="M-10 560L340 600"/><path d="M180 150L330 300"/></g><g stroke="#F6D69A" stroke-width="10" fill="none" stroke-linecap="round"><path d="M-10 160L340 150"/></g>${extra}`;
  return s;
}

// ---------------------------------------------------------------------
// Suivi de commande
// ---------------------------------------------------------------------

async function restaurantMeta(o) {
  const meta = store.get('we_order_meta', {})[o.id];
  // Retrait : il faut l'adresse et la position du restaurant ; sinon le nom suffit.
  if (meta && meta.restaurant_name && !isPickupOrder(o)) return { name: meta.restaurant_name, category: meta.category };
  try {
    const m = await getMenu(o.restaurant_id);
    return { name: m.name, category: m.category, quartier: m.quartier, address_hint: m.address_hint, latitude: m.latitude, longitude: m.longitude };
  } catch { return { name: meta?.restaurant_name || 'Restaurant', category: meta?.category || null }; }
}

const directionsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
const hasPoint = (p) => Boolean(p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude));

// ---------------------------------------------------------------------
// Suivi en direct du livreur : véhicule animé et trajet sur la carte
// ---------------------------------------------------------------------

// Véhicules vus de profil, tournés vers la droite (retournés quand le livreur roule vers l'ouest).
const lineData = (coords) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });


// Livreur vu de dessus (logo Winged Eats), tourné vers l'est : la carte le fait pivoter dans sa direction.
const VEHICLE_TOP = { MOTO: 'icons/livreur-moto.png', CAR: 'icons/livreur-voiture.png' };
function vehicleTop(vehicle) {
  return el('img', { class: 'vtop', src: VEHICLE_TOP[vehicle] || VEHICLE_TOP.MOTO, alt: '', draggable: 'false' });
}

// Petites distances en ville, points [lon, lat] : mètres, et cap en degrés (0 = nord, sens horaire).
const metersBetween = (a, b) => Math.hypot((b[0] - a[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (b[1] - a[1]) * 110540);
const bearingOf = (a, b) => (Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI;
// Cap au départ d'un itinéraire : sur ses premiers mètres réels (le premier segment peut être minuscule).
function startBearing(coords) {
  if (!coords || coords.length < 2) return null;
  const far = coords.find((c) => metersBetween(coords[0], c) > 8) || coords[coords.length - 1];
  return metersBetween(coords[0], far) > 1 ? bearingOf(coords[0], far) : null;
}

// Projection d'un point sur un tracé [[lon, lat], …] : segment `i`, part `t` du segment, point projeté, distance (m).
function projectOnPath(coords, p) {
  const kx = 111320 * Math.cos((p[1] * Math.PI) / 180);
  const ky = 110540;
  let best = { i: 0, t: 0, point: coords[0], d: Infinity };
  for (let i = 0; i < coords.length - 1; i += 1) {
    const a = coords[i];
    const b = coords[i + 1];
    const ax = (a[0] - p[0]) * kx;
    const ay = (a[1] - p[1]) * ky;
    const dx = (b[0] - a[0]) * kx;
    const dy = (b[1] - a[1]) * ky;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best.d) best = { i, t, point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d };
  }
  return best;
}

// Reste de l'itinéraire depuis la position du livreur : on repart de son point sur la rue,
// puis on suit chaque virage (jamais en coupant à travers un pâté de maisons).
function trimRoute(coords, pos) {
  if (!coords || coords.length < 2) return [];
  if (!pos) return coords;
  const near = projectOnPath(coords, pos);
  return [pos, near.point, ...coords.slice(near.i + 1)];
}

// Chemin entre deux positions reçues : le long de l'itinéraire quand les deux y sont (dans l'ordre),
// sinon tout droit (livreur hors itinéraire, ou première position).
function pathBetween(route, from, to) {
  if (route && route.length > 1) {
    const a = projectOnPath(route, from);
    const b = projectOnPath(route, to);
    if (a.d < 40 && b.d < 40 && (b.i > a.i || (b.i === a.i && b.t >= a.t))) return [from, a.point, ...route.slice(a.i + 1, b.i + 1), b.point, to];
  }
  return [from, to];
}

// Fait rouler le marqueur le long d'un chemin, à vitesse constante. `onStep(point, cap, reste, fini, parcouru)`.
function drive(marker, path, ms, onStep) {
  const cum = [0];
  for (let k = 1; k < path.length; k += 1) cum.push(cum[k - 1] + metersBetween(path[k - 1], path[k]));
  const total = cum[cum.length - 1];
  const end = path[path.length - 1];
  if (total < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    marker.setLngLat(end);
    onStep(end, total >= 1 ? bearingOf(path[path.length - 2], end) : null, [end], true, path);
    return () => {};
  }
  let raf = 0;
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / ms);
    const dist = total * t;
    let k = 1;
    while (k < cum.length - 1 && cum[k] < dist) k += 1;
    const f = cum[k] > cum[k - 1] ? (dist - cum[k - 1]) / (cum[k] - cum[k - 1]) : 1;
    const p = [path[k - 1][0] + (path[k][0] - path[k - 1][0]) * f, path[k - 1][1] + (path[k][1] - path[k - 1][1]) * f];
    marker.setLngLat(p);
    onStep(p, metersBetween(path[k - 1], path[k]) > 1 ? bearingOf(path[k - 1], path[k]) : null, [p, ...path.slice(k)], t >= 1, path.slice(0, k));
    if (t < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

// Partagé avec l'espace livreur (pro.js) : mêmes calculs sur les rues, même logo.
window.WETrack = { vehicleTop, projectOnPath, trimRoute, metersBetween, bearingOf, startBearing, icon: I, badges: (b) => badgeChips(b), seal: sealMark, planLabel: PLAN_LABEL, sheet: sheetDrag, stars: (n) => starsText(n) };

// Épingle nommée (restaurant, domicile) : le rond est centré sur le point, le nom s'affiche dessous.
const trackPin = (cls, icon, label) => el('div', { class: `tpin ${cls}` }, el('span', { class: 'tdot' }, I(icon)), label ? el('span', { class: 'tlbl', text: label }) : null);

// Carte de suivi : restaurant, domicile, livreur (vu de dessus, tourné dans sa direction) au centre d'un
// halo, trajet par les rues (restant en trait plein, étape suivante en pointillé), chemin parcouru en rouge.
// Entre deux positions reçues, le véhicule roule le long de l'itinéraire, à la manière d'une vraie course.
async function createTrackMap(host, o, r) {
  const resto = hasPoint(o.restaurant) ? o.restaurant : hasPoint(r) ? r : null;
  const home = !isPickupOrder(o) && hasPoint(o) ? o : null;
  const start = o.courier?.position || home || resto;
  if (!start) throw new Error(isPickupOrder(o) ? 'Position du restaurant indisponible.' : 'Adresse de livraison indisponible pour cette commande.');
  // Itinéraires calculés avec les données OpenStreetMap : lien « Corriger la carte » demandé par le service.
  const { map, lib } = await WEMap.create(host, [start.longitude, start.latitude], {
    attribution: 'Itinéraires OSRM · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Corriger la carte</a>',
  });
  const restoPt = resto ? [resto.longitude, resto.latitude] : null;
  const homePt = home ? [home.longitude, home.latitude] : null;
  if (restoPt) new lib.Marker({ element: trackPin('resto', 'cutlery', displayName(resto.name || r.name)), anchor: 'center' }).setLngLat(restoPt).addTo(map);
  if (homePt) new lib.Marker({ element: trackPin('home', 'home', 'Votre livraison'), anchor: 'center' }).setLngLat(homePt).addTo(map);

  let layerCount = 0;
  const line = (id, paint) => {
    if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: lineData([]) });
    layerCount += 1;
    map.addLayer({ id: `${id}-${layerCount}`, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint });
  };
  line('next', { 'line-color': '#30231D', 'line-width': 3, 'line-opacity': 0.45, 'line-dasharray': [1.2, 1.6] });
  line('trail', { 'line-color': '#D74331', 'line-width': 4, 'line-opacity': 0.55 });
  line('ahead', { 'line-color': '#FFFFFF', 'line-width': 9 });
  line('ahead', { 'line-color': '#30231D', 'line-width': 5 });
  const setLine = (id, coords) => map.getSource(id).setData(lineData(coords || []));

  let marker = null;
  let current = null;
  let route = null; // itinéraire restant reçu à la dernière actualisation
  let driveRest = null; // fin du trajet que le véhicule est en train de parcourir à l'écran
  let trailDrawn = []; // trace rouge affichée en ce moment
  let trailShown = [];
  let stopDrive = () => {};
  let lastLeg = null;
  let latest = o;
  let street = { leg: null, coords: null }; // dernier trajet par les rues reçu, pour chaque étape
  const turn = (cap) => { if (marker && cap !== null && Number.isFinite(cap)) marker.setRotation(cap - 90); };
  const bounds = (points) => {
    const pts = points.filter(Boolean);
    if (!pts.length) return null;
    return pts.reduce((b, p) => b.extend(p), new lib.LngLatBounds(pts[0], pts[0]));
  };
  const overview = (animate) => {
    const ord = latest;
    const picked = ord.status === 'IN_DELIVERY';
    const ahead = (ord.route && ord.route.coordinates) || [];
    const next = (ord.next_route && ord.next_route.coordinates) || [];
    const b = bounds([current, picked ? null : restoPt, homePt, ...ahead, ...next]);
    if (!b) return;
    const ne = b.getNorthEast();
    const sw = b.getSouthWest();
    if (ne.lng === sw.lng && ne.lat === sw.lat) { map.jumpTo({ center: b.getCenter(), zoom: 15 }); return; }
    // La fiche est posée sur la carte : le trajet se cadre dans la partie visible au-dessus d'elle.
    const sheet = document.querySelector('.tsheet');
    const visible = sheet ? Math.max(0, window.innerHeight - sheet.getBoundingClientRect().top) : 150;
    const bottom = Math.round(Math.min(visible + 30, window.innerHeight * 0.72));
    map.fitBounds(b, { padding: { top: 100, bottom, left: 80, right: 96 }, maxZoom: 16, duration: animate ? 600 : 0 });
  };
  return {
    update(order) {
      latest = order;
      const c = order.courier;
      const serverTrail = ((c && c.trail) || []).map(([lat, lon]) => [lon, lat]);
      const pos = c && c.position ? [c.position.longitude, c.position.latitude] : null;
      // Jamais de ligne droite : sans nouveau tracé, on garde le dernier trajet par les rues de l'étape.
      const fresh = order.route && order.route.coordinates && order.route.coordinates.length > 1 ? order.route.coordinates : null;
      if (fresh) street = { leg: order.route.leg, coords: fresh };
      const nextRoute = fresh || (order.route && street.leg === order.route.leg ? street.coords : null);
      if (order.next_route && order.next_route.coordinates && order.next_route.coordinates.length > 1) setLine('next', order.next_route.coordinates);
      else if (!order.next_route) setLine('next', []);
      if (!pos) {
        stopDrive();
        if (marker) { marker.remove(); marker = null; current = null; }
        trailShown = serverTrail;
        trailDrawn = trailShown;
        setLine('trail', trailShown);
        setLine('ahead', []);
      } else if (!marker) {
        const markerEl = el('div', { class: 'tcourier', 'aria-label': `Livreur ${VEHICLE_LABEL[c.vehicle] || ''}` },
          el('span', { class: 'ring' }), el('span', { class: 'ring r2' }), vehicleTop(c.vehicle));
        marker = new lib.Marker({ element: markerEl, anchor: 'center', rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(pos).addTo(map);
        current = pos;
        // Cap de départ : celui du GPS, sinon la direction de l'itinéraire.
        turn(Number.isFinite(c.position.heading) ? c.position.heading : startBearing(nextRoute));
        trailShown = serverTrail;
        trailDrawn = trailShown;
        setLine('trail', trailShown);
        setLine('ahead', trimRoute(nextRoute, pos));
      } else if (pos[0] !== current[0] || pos[1] !== current[1]) {
        // Nouvelle position : le véhicule roule jusqu'à elle le long de la rue, la trace rouge le suit
        // et le trajet restant raccourcit devant lui.
        // Si le véhicule n'a pas fini sa portion précédente, il la termine avant de suivre la suite
        // de l'itinéraire : il reste toujours sur la rue.
        stopDrive();
        const guide = driveRest ? [...driveRest, ...(route || [])] : route;
        const path = pathBetween(guide, current, pos);
        const before = trailDrawn;
        let drawn = 0;
        stopDrive = drive(marker, path, POLL_MS - 500, (p, cap, rest, done, behind) => {
          current = p;
          driveRest = done ? null : rest;
          turn(cap);
          const now = performance.now();
          if (!done && now - drawn < 200) return;
          drawn = now;
          if (done) {
            trailShown = serverTrail.length ? serverTrail : [...before, ...path];
            trailDrawn = trailShown;
            setLine('trail', trailShown);
            setLine('ahead', trimRoute(nextRoute, p));
          } else {
            trailDrawn = [...before, ...behind, p];
            setLine('trail', trailDrawn);
            setLine('ahead', [...rest, ...trimRoute(nextRoute, pos).slice(1)]);
          }
        });
      } else {
        trailShown = serverTrail;
        trailDrawn = trailShown;
        setLine('trail', trailShown);
        setLine('ahead', trimRoute(nextRoute, pos));
      }
      route = nextRoute;
      // Vue d'ensemble au début, puis à chaque nouvelle étape (vers le restaurant, vers le client).
      const leg = `${order.route ? order.route.leg : 'none'}:${Boolean(pos)}`;
      if (leg !== lastLeg) { lastLeg = leg; overview(false); }
    },
    locate() {
      const target = current || homePt || restoPt;
      if (target) map.easeTo({ center: target, zoom: Math.max(map.getZoom(), 16), duration: 600 });
    },
    overview() { overview(true); },
    resize() { map.resize(); },
    remove() { stopDrive(); map.remove(); },
  };
}

// ---------------------------------------------------------------------
// Notes : la livraison juste après, le repas une fois goûté (30 min plus tard)
// ---------------------------------------------------------------------
const fmtRate = (n) => Number(n).toFixed(1).replace('.', ',');
const starsText = (n) => `${fmtRate(n)} ★`;
const STAR_WORDS = ['', 'Très décevant', 'Décevant', 'Correct', 'Très bien', 'Excellent'];
const deName = (n) => (/^[aeiouyhàâäéèêëîïôöûüAEIOUYHÀÂÉÈÊÎÏÔÛ]/.test(String(n)) ? `d’${n}` : `de ${n}`);
const starRow = (n) => el('span', { class: 'rate-mini', 'aria-hidden': 'true', text: '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n) });

// Note envoyée depuis le téléphone qui a passé la commande (clé secrète de la commande).
async function sendRating(orderId, key, body) {
  let res;
  try {
    res = await fetch(`${API_SERVER}/api/orders/${orderId}/rating`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
  } catch { throw new Error('Pas de connexion : réessayez dans un instant.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Envoi impossible, réessayez.');
  return data;
}

// Fenêtre de note : étoiles, mots-clés, commentaire facultatif. `target` : COURIER ou FOOD.
function rateSheet(order, target, { name, key, done = null, tags = [] }) {
  let stars = 0;
  const chosen = new Set();
  openSheet((close) => {
    const hint = el('p', { class: 'rate-hint', text: 'Touchez une étoile' });
    const send = el('button', { class: 'btn', type: 'button', disabled: true }, 'Envoyer ma note');
    const row = el('div', { class: 'rate-stars', role: 'radiogroup', 'aria-label': 'Note sur 5' });
    const paint = (lit = false) => fill(row, [1, 2, 3, 4, 5].map((n) => el('button', {
      type: 'button', role: 'radio', class: n <= stars ? (lit && !calm() ? 'on lit' : 'on') : '', style: lit && n <= stars ? `--d:${(n - 1) * 60}ms` : null, 'aria-checked': String(stars === n), 'aria-label': `${n} étoile${n > 1 ? 's' : ''}`,
      onclick: () => { stars = n; paint(true); hint.textContent = STAR_WORDS[n]; send.disabled = false; },
    }, I('star'))));
    paint();
    const tagRow = tags.length ? el('div', { class: 'rate-tags' }, tags.map((t) => el('button', {
      type: 'button', class: 'chip', 'aria-pressed': 'false',
      onclick: (e) => { const b = e.currentTarget; if (chosen.has(t)) chosen.delete(t); else chosen.add(t); b.classList.toggle('on', chosen.has(t)); b.setAttribute('aria-pressed', String(chosen.has(t))); },
    }, t))) : null;
    const comment = el('textarea', { maxlength: 300, rows: 2, 'aria-label': 'Commentaire (facultatif)', placeholder: target === 'COURIER' ? 'Un mot pour votre livreur (facultatif)' : 'Un mot sur le repas (facultatif)' });
    const err = el('div', { role: 'alert' });
    send.onclick = async () => {
      send.disabled = true;
      fill(err);
      try {
        const data = await sendRating(order.id, key, { target, stars, tags: [...chosen], comment: comment.value.trim() || null });
        close();
        toast('Merci pour votre note !', 'star');
        if (done) done(data);
      } catch (e) { fill(err, alertBox(e.message)); send.disabled = false; }
    };
    return [
      el('div', { class: 'grab' }),
      el('div', { class: 'rate-art', 'aria-hidden': 'true' }, target === 'COURIER' ? vehicleTop((order.courier && order.courier.vehicle) || 'MOTO') : I('cutlery')),
      el('h2', { class: 'rate-title', text: target === 'COURIER' ? `Comment s’est passée la livraison avec ${name} ?` : `Comment était votre repas ${deName(name)} ?` }),
      row, hint, tagRow,
      el('div', { class: 'field' }, comment),
      err, send,
      el('button', { class: 'btn lt', type: 'button', style: 'margin-top:8px', onclick: close }, 'Plus tard'),
    ];
  }, { label: target === 'COURIER' ? 'Noter la livraison' : 'Noter le repas' });
}

// Bloc « Vos avis » sous le statut d'une commande livrée.
function ratingsBlock(o, r, key, onRated) {
  const rt = o.ratings;
  if (o.status !== 'DELIVERED' || !rt || !key) return null;
  const courierName = o.courier ? displayName(o.courier.name) : 'votre livreur';
  const restoName = displayName(r.name);
  const cta = (icon, title, sub, onclick) => el('button', { class: 'rate-cta', type: 'button', onclick }, el('span', { class: 'rate-ic' }, I(icon)),
    el('span', { class: 'grow' }, el('b', { text: title }), el('small', { text: sub })), starRow(0));
  const doneLine = (text, n) => el('div', { class: 'rate-done' }, I('check'), el('span', { class: 'grow', text }), starRow(n));
  const rows = [];
  if (rt.can_rate_courier) {
    rows.push(rt.courier ? doneLine(`Livraison ${deName(courierName)} notée · merci !`, rt.courier.stars)
      : cta('moto', `Notez la livraison ${deName(courierName)}`, 'Votre avis aide les livreurs à progresser.', () => rateSheet(o, 'COURIER', { name: courierName, key, done: onRated, tags: rt.tags.COURIER })));
  }
  const openAt = rt.food_open_at ? Date.parse(rt.food_open_at) : null;
  if (rt.food) rows.push(doneLine(`Repas ${deName(restoName)} noté · merci !`, rt.food.stars));
  else if (openAt && Date.now() >= openAt) rows.push(cta('cutlery', 'Comment était votre repas ?', restoName, () => rateSheet(o, 'FOOD', { name: restoName, key, done: onRated, tags: rt.tags.FOOD })));
  else if (openAt) rows.push(el('p', { class: 'm rate-later', text: `Vous pourrez noter le repas ${deName(restoName)} vers ${new Date(openAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}, une fois goûté.` }));
  return rows.length ? el('section', { class: 'rate-block' }, el('div', { class: 't', text: 'Vos avis' }), rows) : null;
}

// Heure d'arrivée affichée en grand : « Arrivée dans 6 min », recalculée chaque minute côté client.
// Nombre et unité d'un seul tenant (« 29 min » ne se coupe pas en fin de ligne).
const etaLabel = (o) => etaText(o).replace(/(\d) (min|h)(?![a-zà-ÿ])/g, '$1 $2');
function etaText(o, now = Date.now()) {
  if (o.status === 'DELIVERED') return isPickupOrder(o) ? 'Commande retirée' : 'Commande livrée';
  if (TERMINAL.includes(o.status)) return statusOf(o).title;
  if (o.status === 'PENDING') return 'En attente du restaurant';
  const at = o.eta && Date.parse(o.eta.at);
  if (!Number.isFinite(at)) return statusOf(o).title;
  const min = Math.max(1, Math.round((at - now) / 60000));
  if (isPickupOrder(o)) return o.status === 'READY' ? 'Prête : venez la récupérer' : `Prête dans ${min} min`;
  if (min <= 1) return 'Arrivée imminente';
  if (min < 60) return `Arrivée dans ${min} min`;
  return `Arrivée vers ${new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

// Barre en trois étapes : préparation, récupération (ou « prête »), livraison (ou retrait).
const barSeen = new Map();
function trackBar(o) {
  const pick = isPickupOrder(o);
  const labels = pick ? ['Reçue', 'Préparation', 'Prête', 'Retirée'] : ['Reçue', 'Préparation', 'En route', 'Arrivée'];
  const base = { PENDING: 0, ACCEPTED: 0.18, PREPARING: 1 / 3, READY: pick ? 2 / 3 : 0.5, IN_DELIVERY: 2 / 3, DELIVERED: 1 }[o.status] || 0;
  const p = !pick && o.status === 'IN_DELIVERY' && o.courier && o.courier.arrived_at ? 0.9 : base;
  const reached = (i) => p >= i / 3 - 1e-6;
  const current = [0, 1, 2, 3].filter(reached).pop();
  // La barre se remplit en glissant depuis l'étape d'avant (depuis le début à l'ouverture du suivi) ;
  // chaque étape atteinte s'allume quand le remplissage y arrive.
  const prev = barSeen.get(o.id);
  barSeen.set(o.id, p);
  const from = prev === undefined ? 0 : prev;
  const grow = !calm() && p > from + 1e-6;
  const fresh = (i) => grow && reached(i) && !(prev !== undefined && prev >= i / 3 - 1e-6);
  return [
    el('div', { class: grow ? 'tbar2 filling' : 'tbar2', role: 'img', 'aria-label': `Étape : ${labels[current]}`, style: `--p:${p.toFixed(3)};--p0:${from.toFixed(3)}` },
      el('span', { class: 'tb-fill' }),
      labels.map((_, i) => el('i', {
        class: [!reached(i) ? '' : i === current && o.status !== 'DELIVERED' ? 'now' : 'on', fresh(i) ? 'pop' : ''].join(' ').trim(),
        style: fresh(i) ? `--d:${Math.max(0, ((i / 3 - from) / Math.max(p - from, 0.01)) * 0.75).toFixed(2)}s` : null,
      }))),
    el('div', { class: 'tbar2-l', 'aria-hidden': 'true' }, labels.map((l, i) => el('span', { class: !reached(i) ? '' : i === current && o.status !== 'DELIVERED' ? 'now' : 'on', text: l }))),
  ];
}

// Statut de la commande : carte sombre (heure d'arrivée, véhicule, étapes, phrase, « Suivre sur la carte »).
function statusCard(o, controls) {
  const failed = statusOf(o).step < 0;
  const pick = isPickupOrder(o);
  const done = TERMINAL.includes(o.status);
  return el('section', { class: failed ? 'tstatus off' : 'tstatus' },
    el('div', { class: 'tst-top' },
      el('div', { class: 'grow' }, el('small', { text: pick ? 'Statut du retrait' : 'Statut de la livraison' }), el('b', { 'data-eta': '', text: etaLabel(o) })),
      el('span', { class: pick ? 'tst-art store' : 'tst-art', 'aria-hidden': 'true' }, pick ? I('store') : vehicleTop((o.courier && o.courier.vehicle) || 'MOTO'))),
    failed ? null : trackBar(o),
    el('p', { class: 'tst-phrase' }, el('span', { class: 'tst-state', text: done ? statusOf(o).label : 'En cours' }), ' ',
      el('span', { 'data-phrase': '', text: `Commande n°${o.id} · ${trackPhrase(o)}` })),
    !done ? el('button', { class: 'tst-btn', type: 'button', onclick: controls.follow }, pick ? 'Voir le restaurant sur la carte' : 'Suivre sur la carte') : null);
}

// Phrase d'état sous la barre : « Commande n°12 · Issa approche avec votre commande. »
function trackPhrase(o) {
  const c = o.courier;
  const who = c ? displayName(c.name) : 'Votre livreur';
  if (isPickupOrder(o)) {
    if (o.status === 'PENDING') return 'Le restaurant va confirmer. Ne vous déplacez pas encore.';
    if (o.status === 'READY') return 'Elle vous attend : présentez votre code au comptoir.';
    if (o.status === 'DELIVERED') return 'Bon appétit !';
    if (TERMINAL.includes(o.status)) return statusOf(o).text;
    return 'Le restaurant prépare votre commande.';
  }
  if (o.status === 'IN_DELIVERY' && c && c.unreachable_at) return `${who} n’arrive pas à vous joindre et vous attend : répondez-lui.`;
  if (o.status === 'IN_DELIVERY' && c && c.arrived_at) return `${who} est à votre point de livraison : donnez-lui votre code.`;
  switch (o.status) {
    case 'PENDING': return 'Le restaurant va confirmer votre commande.';
    case 'IN_DELIVERY': return o.eta && Date.parse(o.eta.at) - Date.now() < 180000 ? `${who} arrive : préparez votre code.` : `${who} approche avec votre commande.`;
    case 'DELIVERED': return 'Bon appétit !';
    case 'REFUSED': case 'CANCELLED': return statusOf(o).text;
    default:
      if (c) return o.status === 'READY' ? `Votre commande est prête : ${who} la récupère.` : `${who} va chercher votre commande au restaurant.`;
      return o.searching_courier ? 'En préparation · recherche d’un livreur à proximité.' : 'Le restaurant prépare votre commande.';
  }
}

// Joindre le livreur : messages et appels dans l'application (aucun numéro n'est échangé).
const unreadLabel = (n) => (n ? `Messages du livreur, ${n} non lu${n > 1 ? 's' : ''}` : 'Écrire au livreur');
function talkButtons(talk) {
  if (!talk) return null;
  const n = talk.unread;
  return el('div', { class: 'tround-w' },
    el('button', { class: 'tround msg', type: 'button', 'aria-label': unreadLabel(n), onclick: () => talk.openChat() },
      I('chat'), el('span', { class: 'tdot', 'data-unread': '', hidden: !n, text: String(n) })),
    el('button', { class: 'tround call', type: 'button', 'aria-label': 'Appeler le livreur dans l’application', onclick: () => talk.call() }, I('phone')));
}

function courierCard(o, talk = null) {
  const c = o.courier;
  if (isPickupOrder(o) || TERMINAL.includes(o.status)) return null;
  if (c) {
    const seen = c.position && c.position.at ? Math.round((Date.now() - Date.parse(`${c.position.at.replace(' ', 'T')}Z`)) / 1000) : null;
    const fresh = seen === null ? 'position en attente' : seen < 60 ? 'position en direct' : `position d’il y a ${Math.round(seen / 60)} min`;
    return el('div', { class: 'tcard courier-card' },
      el('div', { class: 'tav' }, c.photo_url
        ? el('img', { class: 'vphoto', src: photoSrc(c.photo_url), alt: `Photo de ${displayName(c.name)}`, onerror: (e) => e.currentTarget.replaceWith(vehicleTop(c.vehicle)) })
        : vehicleTop(c.vehicle)),
      el('div', { class: 'who' },
        el('b', null, displayName(c.name), c.badges && c.badges.verified ? sealMark('Livreur vérifié') : null,
          c.badges && c.badges.plan ? el('span', { class: `bdg mini plan-${c.badges.plan.toLowerCase()}`, text: PLAN_LABEL[c.badges.plan] }) : null),
        el('span', { text: `${c.rating ? `${starsText(c.rating.avg)} · ` : ''}${VEHICLE_LABEL[c.vehicle] || 'Livreur'} · ${fresh}` })),
      talkButtons(talk));
  }
  if (o.searching_courier) {
    return el('div', { class: 'tcard courier-card searching' }, el('span', { class: 'search-dot', 'aria-hidden': 'true' }),
      el('span', { text: 'Recherche d’un livreur à proximité…' }));
  }
  return null;
}

function trackView(o, r, host, onCancel, controls, talk = null, extras = {}) {
  const failed = statusOf(o).step < 0;
  const k = restoKey(r);
  const pick = isPickupOrder(o);
  return [
    el('div', { class: 'trackw' },
      host,
      el('div', { style: 'position:absolute;top:calc(12px + env(safe-area-inset-top));left:16px;z-index:3' }, el('a', { class: 'circ w', href: '#/orders', 'aria-label': 'Mes commandes' }, I('back'))),
      el('div', { class: 'tctl' },
        el('button', { type: 'button', onclick: controls.locate, 'aria-label': pick ? 'Centrer sur le restaurant' : 'Centrer sur le livreur' }, I('loc'), 'Localiser'),
        el('button', { type: 'button', onclick: controls.overview, 'aria-label': 'Voir tout le trajet' }, I('search'), 'Trajet'))),
    el('div', { class: 'tsheet', 'aria-live': 'polite' },
      el('div', { class: 'sheet-handle' }, el('span', { class: 'grab' }),
        el('button', { class: 'sheet-toggle', type: 'button', 'data-sheet-toggle': '', 'aria-label': 'Réduire ou agrandir la fiche' }, I('down'))),
      el('div', { 'data-offline': '' }),
      o.status === 'IN_DELIVERY' && o.courier && o.courier.unreachable_at
        ? el('div', { class: 'alert unreach' }, I('phone'), el('span', null, el('b', { text: 'Votre livreur vous attend. ' }), 'Il n’arrive pas à vous joindre : répondez-lui, ou rejoignez-le à votre point de livraison.'),
          talk ? el('button', { class: 'chip', type: 'button', onclick: () => talk.openChat() }, 'Répondre') : null)
        : null,
      courierCard(o, talk),
      statusCard(o, controls),
      ratingsBlock(o, r, extras.key, extras.onRated),
      !failed && o.status !== 'DELIVERED' ? el('div', { class: 'code' }, pick ? 'Code à présenter au comptoir : ' : 'Code de remise à donner au livreur : ', el('b', { text: String(o.pickup_code).split('').join(' ') })) : null,
      el('div', { class: 'fl', style: 'gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)' },
        o.restaurant && o.restaurant.logo_url ? el('img', { class: 'av', src: photoSrc(o.restaurant.logo_url), alt: '' }) : el('div', { class: 'av', text: initials(r.name) }),
        el('div', { style: 'flex:1' }, el('div', { class: 't', text: displayName(r.name) }), el('div', { class: 'm', text: pick ? `Commande n°${o.id} · à emporter` : `Commande n°${o.id} · livraison` })),
        pick && hasPoint(r) ? el('a', { class: 'chip', href: directionsUrl(r.latitude, r.longitude), target: '_blank', rel: 'noopener noreferrer' }, 'Itinéraire') : null),
      el('div', { class: 't', style: 'margin:16px 0 4px' }, 'Détail'),
      o.items.map((it) => el('div', { class: 'fl', style: 'gap:10px;padding:6px 0' },
        el('div', { style: 'width:38px' }, F(dishKey(it.item_name, k), 38)),
        el('div', { style: 'flex:1' }, el('div', { style: 'font-weight:600', text: `${it.quantity} × ${it.item_name}` }), it.options_label ? el('div', { class: 'm', text: it.options_label }) : null),
        el('b', { text: fmtF(it.line_total) }))),
      pick
        ? el('div', { class: 'lr' }, el('span', { class: 'm', text: 'Retrait sur place' }), el('b', { text: 'Gratuit' }))
        : el('div', { class: 'lr' }, el('span', { class: 'm', text: 'Livraison' }), el('b', { text: fmtF(o.delivery_fee) })),
      el('div', { class: 'lr', style: 'font-weight:800;font-size:15px' }, el('span', { text: 'Total' }), el('span', { text: fmtCFA(o.total) })),
      el('div', { class: 'm', text: pick ? 'Paiement en espèces au retrait' : 'Paiement en espèces à la livraison' }),
      o.status === 'PENDING' ? el('button', { class: 'btn lt', type: 'button', style: 'margin-top:14px;color:var(--red2)', onclick: onCancel }, 'Annuler la commande') : null,
      el('a', { class: 'btn dk', href: '#/', style: 'margin-top:10px' }, "Retour à l'accueil")),
  ];
}

async function renderOrder(id, alive) {
  // Écran de suivi plein écran (bouton retour en haut) : pas de barre de navigation sur la fiche.
  chrome('nonav', null);
  const phones = store.get('we_orders', {});
  const phone = phones[id];
  if (!phone) {
    const field = telInput({ required: true, 'aria-label': 'Téléphone' });
    const input = field.querySelector('input');
    const err = el('div');
    return setView(topbar(`Commande n°${id}`, { back: '#/orders' }),
      el('div', { class: 'pad' }, el('p', { class: 'm', text: 'Entrez le numéro utilisé lors de la commande.' }),
        el('form', { onsubmit: (e) => {
          e.preventDefault();
          const tel = normTel(input.value);
          if (!tel) { fill(err, alertBox(TEL_HELP)); return; }
          const p = store.get('we_orders', {}); p[id] = tel; store.set('we_orders', p); route();
        } }, field, err, el('button', { class: 'btn', type: 'submit', style: 'margin-top:12px' }, 'Suivre la commande'))));
  }
  setView(el('div', { class: 'skel', style: 'height:330px;border-radius:0' }), el('div', { class: 'pad' }, el('div', { class: 'skel', style: 'height:160px;margin-top:16px' })));
  let r = null;
  let timer = null;
  // La carte est créée une fois et garde son élément : seuls le livreur et son trajet bougent.
  const host = el('div', { class: 'gmap', 'aria-label': 'Carte de suivi' });
  let track = null;
  let mapState = 'none';
  let latest = null;
  let lastSig = '';
  // Décompte de l'heure d'arrivée entre deux actualisations.
  const tick = setInterval(() => {
    const etaEl = latest && main.querySelector('[data-eta]');
    setEta(etaEl, etaLabel(latest));
  }, 20000);
  // La fiche se réduit (glisser vers le bas, ou toucher la poignée) pour laisser voir la carte.
  let sheetCtl = null;
  let sheetDown = false;
  const controls = {
    locate: () => track && track.locate(),
    overview: () => track && track.overview(),
    follow: () => { if (sheetCtl) sheetCtl.collapse(); setTimeout(() => track && track.overview(), 340); },
  };
  const bindSheet = () => {
    const sheet = main.querySelector('.tsheet');
    const handle = sheet && sheet.querySelector('.sheet-handle');
    if (!handle) return;
    sheetCtl = sheetDrag(sheet, handle, {
      compact: true,
      peek: () => {
        const anchor = sheet.querySelector('.courier-card') || sheet.querySelector('.tst-top');
        return anchor ? Math.round(anchor.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top + 14) : 150;
      },
      onChange: (down) => { sheetDown = down; handle.querySelector('.sheet-toggle').setAttribute('aria-label', down ? 'Agrandir la fiche' : 'Réduire la fiche'); },
    });
    if (sheetDown) sheetCtl.collapse(false);
  };
  const show = (ord) => { setView(trackView(ord, r, host, cancel, controls, talk, { key: orderKey, onRated: () => draw() })); bindSheet(); };
  const stop = () => { if (timer) clearInterval(timer); timer = null; };
  // Messagerie et appels avec le livreur : depuis le téléphone qui a passé la commande (clé secrète).
  const orderKey = store.get('we_order_keys', {})[id] || null;
  let talk = null;
  let openTalkWhenReady = false;
  const paintTalk = ({ unread, peer }) => {
    const dot = main.querySelector('.courier-card [data-unread]');
    if (dot) { dot.textContent = String(unread); dot.hidden = !unread; }
    const btn = main.querySelector('.courier-card .tround.msg');
    if (btn) btn.setAttribute('aria-label', unreadLabel(unread));
    if (openTalkWhenReady && talk && peer) { openTalkWhenReady = false; talk.openChat(); }
  };
  const syncTalk = (o) => {
    const live = Boolean(o.courier) && !isPickupOrder(o) && !TERMINAL.includes(o.status);
    if (live && !talk && orderKey && window.WETalk) {
      // Arrivée par le bandeau « nouveau message » : la conversation s'ouvre dès la première relève.
      try { if (sessionStorage.getItem('we_talk_open') === String(id)) { sessionStorage.removeItem('we_talk_open'); openTalkWhenReady = true; } } catch { /* rien */ }
      talk = window.WETalk.create({ role: 'CUSTOMER', base: `${API_SERVER}/api/orders/${id}`, auth: () => ({ Authorization: `Bearer ${orderKey}` }), onChange: paintTalk, pushPath: '/push' });
    } else if (!live && talk) { talk.stop(); talk = null; }
  };
  onCleanup(() => { stop(); clearInterval(tick); mapState = 'closed'; if (track) track.remove(); track = null; if (talk) talk.stop(); talk = null; });
  const cancel = async () => {
    const ok = await confirmSheet({ title: 'Annuler la commande ?', text: "L'annulation est possible tant que le restaurant n'a pas accepté.", ok: 'Oui, annuler', cancel: 'Non, garder' });
    if (!ok) return;
    try { await api(`/orders/${id}/cancel`, { method: 'POST', body: { phone } }); toast('Commande annulée'); draw(); } catch (err) { toast(err.message, 'info'); }
  };
  // Sans réseau : la dernière version de la commande (code de remise, livreur, détail) reste affichée.
  let lastOkAt = null;
  const cacheGet = () => (store.get('we_order_cache', {})[id] || null);
  const cachePut = (o) => {
    if (TERMINAL.includes(o.status)) { const all = store.get('we_order_cache', {}); delete all[id]; store.set('we_order_cache', all); return; }
    const { route: _a, next_route: _b, ...light } = o;
    const keep = Object.entries(store.get('we_order_cache', {})).filter(([k]) => Number(k) !== id).slice(-2);
    store.set('we_order_cache', Object.fromEntries([...keep, [id, { o: { ...light, courier: light.courier && { ...light.courier, trail: [] } }, r, at: Date.now() }]]));
  };
  const offlineBar = (at) => {
    const slot = main.querySelector('[data-offline]');
    if (!slot) return;
    fill(slot, at ? el('div', { class: 'offline-bar' }, I('info'), el('span', null, el('b', { text: 'Pas de connexion. ' }),
      `Informations du ${new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} : votre code de remise reste valable.`)) : null);
  };
  const draw = async () => {
    try {
      const o = await api(`/orders/${id}?phone=${encodeURIComponent(phone)}`);
      if (!alive()) return stop();
      if (!r) r = await restaurantMeta(o);
      if (!alive()) return stop();
      latest = o;
      lastOkAt = Date.now();
      cachePut(o);
      syncTalk(o);
      // L'écran n'est redessiné qu'au changement d'étape ; la position du livreur, elle, met juste la carte à jour.
      const { courier, route: _route, next_route: _next, eta: _eta, ...rest } = o;
      const sig = JSON.stringify({ ...rest, courier: courier && { name: courier.name, vehicle: courier.vehicle, picked_up_at: courier.picked_up_at, seen: Boolean(courier.position), arrived: courier.arrived_at, unreachable: courier.unreachable_at }, talk: Boolean(talk) });
      if (sig !== lastSig) {
        lastSig = sig;
        show(o);
        if (track) track.resize();
      } else {
        const card = main.querySelector('.courier-card');
        const fresh = courierCard(o, talk);
        if (card && fresh) card.replaceWith(fresh);
        const etaEl = main.querySelector('[data-eta]');
        setEta(etaEl, etaLabel(o));
        const phrase = main.querySelector('[data-phrase]');
        if (phrase) phrase.textContent = `Commande n°${o.id} · ${trackPhrase(o)}`;
      }
      if (mapState === 'none') {
        mapState = 'creating';
        host.replaceChildren();
        createTrackMap(host, o, r).then((t) => {
          if (mapState === 'closed' || !alive()) { t.remove(); return; }
          track = t;
          mapState = 'ready';
          t.update(latest);
        }).catch(() => {
          if (mapState === 'closed' || !alive()) return;
          mapState = 'failed';
          WEMap.unavailable(host, () => { mapState = 'none'; host.replaceChildren(); draw(); });
        });
      } else if (track) {
        track.update(o);
      }
      offlineBar(null);
      // Livrée sous nos yeux (ou il y a moins de 30 min) : petite fête, une seule fois par commande.
      if (o.status === 'DELIVERED' && o.ratings && o.ratings.food_open_at && Date.now() < Date.parse(o.ratings.food_open_at)) {
        const fete = store.get('we_celebrated', {});
        if (!fete[id]) { fete[id] = true; store.set('we_celebrated', fete); confetti(); }
      }
      if (o.status === 'DELIVERED' && o.ratings && o.ratings.can_rate_courier && !o.ratings.courier && orderKey) {
        const asked = store.get('we_rate_asked', {});
        if (!asked[id]) {
          asked[id] = true;
          store.set('we_rate_asked', asked);
          setTimeout(() => { if (alive()) rateSheet(o, 'COURIER', { name: displayName(o.courier.name), key: orderKey, done: () => draw(), tags: o.ratings.tags.COURIER }); }, 700);
        }
      }
      if (TERMINAL.includes(o.status)) stop();
    } catch (e) {
      if (!alive()) return stop();
      // Coupure de réseau : on garde (ou on réaffiche) la dernière version, et on réessaie tout seul.
      const cached = e.offline ? cacheGet() : null;
      if (e.offline && (latest || cached)) {
        if (!latest) {
          latest = cached.o;
          r = r || cached.r;
          lastSig = 'hors-connexion';
          // La messagerie reste utilisable : les messages attendent le retour du réseau.
          syncTalk(cached.o);
          if (mapState === 'none') host.replaceChildren(el('div', { class: 'map-off' }, I('pin'), el('span', { text: 'Carte indisponible sans connexion' })));
          show(cached.o);
        }
        offlineBar(lastOkAt || (cached && cached.at) || Date.now());
        return;
      }
      setView(topbar(`Commande n°${id}`, { back: '#/orders' }), el('div', { class: 'pad' }, alertBox(e.message), el('button', { class: 'btn', type: 'button', onclick: () => route() }, 'Réessayer')));
      stop();
    }
  };
  timer = setInterval(draw, POLL_MS);
  await draw();
}

let ordersTab = 'all';
async function renderOrders(alive) {
  chrome('nav', 'account');
  const phones = store.get('we_orders', {});
  const ids = Object.keys(phones).map(Number).sort((a, b) => b - a).slice(0, 20);
  const head = topbar('Commandes', { back: '#/account' });
  if (!ids.length) return setView(head, emptyState('pou', 'Aucune commande', 'Vos commandes passées sur cet appareil apparaîtront ici.', el('a', { class: 'btn', href: '#/', style: 'width:auto;display:inline-flex' }, 'Commander maintenant')));
  const body = el('div', { class: 'pad' }, el('div', { class: 'skel', style: 'height:70px;margin-top:14px' }));
  const seg = el('div', { class: 'seg', style: 'grid-template-columns:1fr 1fr' });
  setView(head, el('div', { class: 'pad', style: 'margin-top:6px' }, seg), body);
  const results = await Promise.allSettled(ids.map((id) => api(`/orders/${id}?phone=${encodeURIComponent(phones[id])}`)));
  if (!alive()) return;
  const orders = results.filter((x) => x.status === 'fulfilled').map((x) => x.value);
  const names = await Promise.all(orders.map(restaurantMeta));
  if (!alive()) return;
  const summary = (o) => o.items.map((it) => `${it.item_name}${it.quantity > 1 ? ` x${it.quantity}` : ''}`).join(', ');
  const when = (o) => orderDate(o.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const draw = () => {
    fill(seg, [['all', 'Toutes'], ['again', 'Recommander']].map(([k, l]) => el('button', { type: 'button', class: ordersTab === k ? 'on' : '', onclick: () => { ordersTab = k; draw(); } }, l)));
    const current = orders.filter((o) => !TERMINAL.includes(o.status));
    const past = orders.filter((o) => TERMINAL.includes(o.status));
    if (ordersTab === 'again') {
      const seen = new Set();
      const uniq = orders.filter((o) => (seen.has(o.restaurant_id) ? false : seen.add(o.restaurant_id)));
      fill(body, el('div', { class: 't', style: 'margin:14px 0 4px' }, 'Vos restaurants'), uniq.map((o) => {
        const r = names[orders.indexOf(o)];
        return el('a', { class: 'fl', href: `#/r/${o.restaurant_id}`, style: 'gap:10px;padding:10px 0;border-bottom:1px solid var(--line)' },
          el('div', { style: 'width:52px' }, F(restoKey(r), 52)), el('div', { style: 'flex:1' }, el('div', { class: 't', text: displayName(r.name) }), el('div', { class: 'm', text: `Dernière commande : ${summary(o)}` })),
          el('span', { class: 'circ', style: 'color:var(--red)', 'aria-label': 'Recommander' }, I('redo')));
      }));
      return;
    }
    fill(body,
      current.length ? [el('div', { class: 't', style: 'margin:14px 0 6px;color:var(--red)' }, 'En cours'), current.map((o) => {
        const r = names[orders.indexOf(o)];
        return el('a', { class: 'fl', href: `#/order/${o.id}`, style: 'gap:10px;background:#FFF4F2;border-radius:14px;padding:10px;margin-bottom:8px' },
          el('div', { style: 'width:52px' }, F(restoKey(r), 52)),
          el('div', { style: 'flex:1' }, el('div', { class: 't', text: displayName(r.name) }), el('div', { class: 'm', text: `${plural(o.items.reduce((n, it) => n + it.quantity, 0), 'article')} · ${fmtF(o.total)} · ${isPickupOrder(o) ? 'À emporter · ' : ''}${statusOf(o).label}` })),
          I('right'));
      })] : null,
      el('div', { class: 't', style: 'margin:16px 0 4px' }, 'Passées'),
      past.length ? past.map((o) => {
        const r = names[orders.indexOf(o)];
        return el('div', { class: 'fl', style: 'gap:10px;padding:10px 0;border-bottom:1px solid var(--line)' },
          el('a', { href: `#/order/${o.id}`, style: 'width:52px' }, F(restoKey(r), 52)),
          el('a', { href: `#/order/${o.id}`, style: 'flex:1' }, el('div', { class: 't', text: displayName(r.name) }), el('div', { class: 'm ell', text: summary(o) }), el('div', { class: 'm', text: `${fmtF(o.total)} · ${when(o)} · ${statusOf(o).label}` })),
          el('a', { class: 'circ', href: `#/r/${o.restaurant_id}`, style: 'color:var(--red)', 'aria-label': 'Recommander' }, I('redo')));
      }) : el('p', { class: 'm', text: 'Aucune commande terminée.' }));
  };
  draw();
}

// ---------------------------------------------------------------------
// Recherche
// ---------------------------------------------------------------------

function renderNeighborhoods(alive) {
  chrome('nav', 'search');
  const origin = store.get('we_origin', null);
  const input = el('input', { type: 'search', placeholder: 'Ex. Zogona, Gounghin…', 'aria-label': 'Quartier de Ouagadougou', maxlength: 80, required: true, style: 'flex:1;border:0;background:none;font-size:14px;outline:none' });
  const results = el('div', { class: 'vlist', 'aria-live': 'polite' });
  const status = el('div', { class: 'pad', 'aria-live': 'polite' });
  const more = el('div', { class: 'pad' });
  const suggestions = el('div', { class: 'neighborhood-suggestions', 'aria-label': 'Quartiers disponibles' });
  let sequence = 0;
  let nextPageToken = null;
  let currentName = '';
  const seen = new Set();
  async function load(token = null) {
    const request = ++sequence;
    fill(status, el('p', { class: 'm', text: 'Recherche en cours…' }));
    fill(more);
    try {
      const params = new URLSearchParams({ name: currentName });
      if (origin) { params.set('lat', origin.latitude); params.set('lon', origin.longitude); }
      if (token) params.set('pageToken', token);
      const data = await api(`/places/neighborhood?${params}`);
      if (!alive() || request !== sequence) return;
      for (const p of data.places) {
        if (!seen.has(p.id)) {
          const priority = seen.size < 2;
          seen.add(p.id);
          results.append(placeCard(p, null, priority));
        }
      }
      nextPageToken = data.nextPageToken;
      fill(status, el('p', { class: 'm', text: seen.size ? `${seen.size} résultat(s) pour « ${currentName} »` : 'Aucun restaurant trouvé pour cette recherche.' }));
      if (nextPageToken) fill(more, el('button', { class: 'btn lt', type: 'button', onclick: () => load(nextPageToken) }, 'Afficher plus de résultats'));
    } catch (e) {
      if (!alive() || request !== sequence) return;
      fill(status, alertBox(e.message));
      fill(more, el('button', { class: 'btn lt', type: 'button', onclick: () => load(token) }, 'Réessayer'));
    }
  }
  function search(name) {
    const value = name.trim();
    if (value.length < 2 || value.length > 80) {
      sequence += 1;
      fill(more);
      fill(status, alertBox('Saisissez un nom de quartier de 2 à 80 caractères.'));
      return;
    }
    currentName = value;
    input.value = value;
    showSuggestions();
    nextPageToken = null;
    seen.clear();
    fill(results);
    load();
  }
  function showSuggestions() {
    const query = fold(input.value.trim());
    const zones = CITIES.ouaga.zones.filter((zone) =>
      [zone.name, ...(zone.aliases || [])].some((name) => fold(name).includes(query)));
    fill(suggestions, zones.length
      ? zones.map((zone) => el('button', { class: 'chip', type: 'button', onclick: () => { input.blur(); search(zone.name); } }, zone.name))
      : el('p', { class: 'm', text: 'Quartier absent de la liste ? Saisissez son nom et appuyez sur Chercher.' }));
  }
  input.addEventListener('input', showSuggestions);
  showSuggestions();
  setView(topbar('Restaurants par quartier', { back: '#/' }),
    el('div', { class: 'pad' },
      el('p', { class: 'm', text: 'Recherchez un quartier de Ouagadougou. Google peut inclure des adresses voisines et ne garantit pas une liste exhaustive.' }),
      googleOn()
        ? [el('form', { class: 'fl search-form', role: 'search', onsubmit: (e) => { e.preventDefault(); search(input.value); input.blur(); } }, I('search'), input, el('button', { class: 'chip', type: 'submit' }, 'Chercher')),
          suggestions]
        : alertBox('La recherche Google est indisponible. Réessayez plus tard.')),
    status, results, more, googleCredit());
}

function highlight(text, q) {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (!q || i < 0) return [text];
  return [text.slice(0, i), el('mark', { style: 'background:#FFE3DF;color:inherit;border-radius:3px', text: text.slice(i, i + q.length) }), text.slice(i + q.length)];
}

let searchQuery = '';
async function renderSearch(alive) {
  const origin = store.get('we_origin', null);
  if (!origin) return renderLogin();
  chrome('nav', 'search');
  const input = el('input', { type: 'search', placeholder: 'Rechercher dans Winged Eats', 'aria-label': 'Rechercher', value: searchQuery, autocomplete: 'off', enterkeyhint: 'search', style: 'flex:1;border:0;background:none;outline:none' });
  const clear = el('button', { class: 'circ', type: 'button', style: 'width:30px;height:30px;background:#fff', 'aria-label': 'Effacer', hidden: !searchQuery }, I('x'));
  const body = el('div', { 'aria-live': 'polite' });
  setView(el('div', { class: 'pad search-header' },
    el('form', { class: 'fl search-form', role: 'search', 'aria-label': 'Recherche Winged Eats', onsubmit: (e) => { e.preventDefault(); rememberSearch(input.value); input.blur(); } },
      el('button', { class: 'search-back', type: 'button', 'aria-label': 'Retour', onclick: () => goBack('#/') }, I('back')), input, clear)), body);
  let list = [];
  let menus = [];
  let loaded = false;
  const gSlot = el('div');
  let gTimer = null;
  let gQuery = '';
  const scheduleGoogle = (q) => {
    if (!googleOn()) return;
    if (q && q === gQuery) return;
    clearTimeout(gTimer);
    if (q.length < 3) { gQuery = ''; fill(gSlot); return; }
    gQuery = q;
    fill(gSlot, el('div', { class: 't pad', style: 'margin:16px 0 6px' }, 'Sur Google Maps'), el('div', { class: 'pad' }, el('div', { class: 'skel', style: 'height:50px' })));
    gTimer = setTimeout(async () => {
      try {
        const places = await gSearch(origin, q);
        if (!alive() || gQuery !== q || input.value.trim() !== q) return;
        fill(gSlot, el('div', { class: 't pad', style: 'margin:16px 0 2px' }, `Sur Google Maps · ${places.length}`),
          el('div', { class: 'list' }, places.map((p) => el('a', { href: `#/p/${encodeURIComponent(p.id)}`, onclick: () => rememberSearch(q) },
            el('div', { style: 'width:40px' }, placePhoto(p.photo, 120, 40, false)),
            el('span', { class: 'grow' }, el('div', null, highlight(p.name, q)), el('div', { class: 'm', text: [p.category !== 'restaurant' ? catInfo(p.category).label : (p.type_label || 'Restaurant'), fmtKm(p.distance_km), 'Bientôt sur Winged Eats'].filter(Boolean).join(' · ') })),
            I('right')))),
          places.length ? googleCredit() : el('p', { class: 'm pad', text: 'Aucun établissement trouvé.' }));
      } catch (e) { if (alive() && gQuery === q && input.value.trim() === q) fill(gSlot, el('div', { class: 'pad' }, alertBox(e.message, true))); }
    }, 650);
  };
  onCleanup(() => clearTimeout(gTimer));
  const draw = () => {
    const q = input.value.trim();
    searchQuery = input.value;
    clear.hidden = !input.value;
    if (!q) {
      scheduleGoogle('');
      const recent = store.get('we_recent', []);
      const chips = recent.length ? recent : RECENT_IDEAS;
      fill(body,
        el('div', { class: 'search-recent-heading pad' },
          el('span', { text: recent.length ? 'Recherches récentes' : 'Idées de recherche' }),
          recent.length ? el('button', { class: 'search-clear-recent', type: 'button', onclick: () => { store.remove('we_recent'); draw(); } }, 'Effacer') : null),
        el('div', { class: 'search-recents' }, chips.map((x) => el('button', { class: 'search-recent', type: 'button', onclick: () => { input.value = x; rememberSearch(x); draw(); } }, I('clock'), x))),
        el('section', { class: 'search-discover pad' },
          el('h2', { class: 'search-section-title', text: 'Des idées pour vous' }),
          el('div', { class: 'search-ideas' }, SEARCH_IDEAS.map(([name, image]) => el('button', { class: 'search-idea', type: 'button', onclick: () => { input.value = name; rememberSearch(name); draw(); } },
            el('span', { class: 'search-idea-image' }, el('img', { src: `search-images/${image}.webp`, alt: '', loading: 'lazy', decoding: 'async', onerror: (e) => e.currentTarget.remove() })),
            el('span', { text: name })))),
          el('p', { class: 'search-illustration-note', text: 'Images d’illustration créées avec l’aide de l’IA · disponibilité non garantie.' })),
        el('section', { class: 'search-categories pad' },
          el('h2', { class: 'search-section-title', text: 'Meilleures catégories' }),
          el('div', { class: 'search-category-list' }, BEST_CATS.map(([k, l, cat]) => el('button', { type: 'button', onclick: () => { homeState.category = cat; homeState.filters.clear(); location.hash = '#/'; } },
            el('span', { class: 'search-category-icon', 'aria-hidden': 'true', text: SEARCH_CAT_ICONS[k] }), el('span', { class: 'search-category-label', text: l }))))));
      return;
    }
    const fq = fold(q);
    const restos = list.filter((r) => fold(`${displayName(r.name)} ${r.category} ${r.quartier}`).includes(fq));
    const dishes = [];
    for (const m of menus) for (const c of m.categories) for (const item of c.items) if (fold(`${item.name} ${item.description || ''} ${c.name}`).includes(fq)) dishes.push({ item, menu: m });
    scheduleGoogle(q);
    fill(body,
      !loaded ? el('div', { class: 'pad' }, el('div', { class: 'skel', style: 'height:50px;margin-top:16px' })) : null,
      restos.length ? [el('div', { class: 't pad', style: 'margin:16px 0 2px' }, `Restaurants · ${restos.length}`),
        el('div', { class: 'list' }, restos.map((r) => el('a', { href: isOrderable(r) ? `#/r/${r.id}` : null, onclick: () => rememberSearch(q) },
          el('div', { style: 'width:40px' }, F(restoKey(r), 40)),
          el('span', { class: 'grow' }, el('div', null, highlight(displayName(r.name), q)), el('div', { class: 'm', text: `${r.category} · ${fmtKm(r.distance_km)} · ${modesText(r)}` })),
          I('right'))))] : null,
      dishes.length ? [el('div', { class: 't pad', style: 'margin:16px 0 2px' }, `Plats · ${dishes.length}`),
        el('div', { class: 'list' }, dishes.map(({ item, menu }) => el('button', { type: 'button', onclick: () => { rememberSearch(q); if (item.available && menu.is_open) openItem(item, menu, updateCartBadge); else location.hash = `#/r/${menu.id}`; } },
          el('div', { style: 'width:40px' }, F(dishKey(item.name, restoKey(menu)), 40)),
          el('span', { class: 'grow' }, el('div', null, highlight(item.name, q)), el('div', { class: 'm', text: `${displayName(menu.name)}${!item.available ? ` · ${unavailableText(item)}` : ''}` })),
          el('b', { text: fmtF(item.price) }))))] : null,
      loaded && !restos.length && !dishes.length && !googleOn()
        ? el('div', { class: 'pad', style: 'margin-top:16px' }, alertBox(googleError || 'La recherche Google est indisponible. Réessayez plus tard.', true))
        : loaded && !restos.length && !dishes.length && q.length < 3
          ? el('p', { class: 'm pad', text: 'Saisissez au moins 3 caractères pour rechercher sur Google Maps.' }) : null,
      googleOn() ? gSlot : null);
  };
  let deb = null;
  onCleanup(() => clearTimeout(deb));
  input.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(draw, 120); });
  clear.addEventListener('click', () => { input.value = ''; draw(); input.focus(); });
  draw();
  try {
    list = await getRestaurants(origin);
    if (!alive()) return;
    draw();
    const settled = await Promise.allSettled(list.filter(isOrderable).slice(0, 12).map((r) => getMenu(r.id)));
    if (!alive()) return;
    menus = settled.filter((x) => x.status === 'fulfilled').map((x) => x.value);
    loaded = true;
    draw();
  } catch (e) { if (alive()) { loaded = true; fill(body, el('div', { class: 'pad' }, alertBox(e.message))); } }
}

// ---------------------------------------------------------------------
// Carte « À emporter » : Google Maps si la clé navigateur est configurée, sinon plan stylisé
// ---------------------------------------------------------------------

function pinEl(it) {
  const rated = Number.isFinite(it.rating) && it.rating > 0 && it.rating <= 5;
  const details = [it.name, rated ? `note ${fmtRating(it.rating)} sur 5` : null, fmtKm(it.km), it.label].filter(Boolean).join(', ');
  return el('button', { class: `mpin${it.kind === 'osm' || it.kind === 'google' ? ' g' : ''}`, type: 'button', 'aria-label': details, 'aria-pressed': 'false' },
    el('span', { class: 'pi' }, I('cutlery'), rated ? el('span', { class: 'pin-rating', text: fmtRating(it.rating) }) : null),
    it.label ? el('span', { class: 'pl', text: it.label }) : null);
}

function mapDistance(a, b) {
  const rad = Math.PI / 180;
  const dlat = (b.lat - a.latitude) * rad;
  const dlon = (b.lon - a.longitude) * rad;
  const h = Math.sin(dlat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.lat * rad) * Math.sin(dlon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

let mapsLoading = null;
let mapsAuthFailed = false;
let mapsErrorCode = null;
let mapsErrorCaptureInstalled = false;
function captureMapsError() {
  if (mapsErrorCaptureInstalled) return;
  mapsErrorCaptureInstalled = true;
  const originalError = console.error;
  const captureError = function (...args) {
    const message = args.filter((arg) => typeof arg === 'string').join(' ');
    if (message.includes('Google Maps JavaScript API error')) {
      const code = message.match(/\b[A-Za-z]+MapError\b/)?.[0];
      if (code) {
        mapsErrorCode = code;
        const diagnostic = document.getElementById('maps-error-code');
        if (diagnostic) diagnostic.textContent = `Code Google Maps : ${code}`;
      }
    }
    originalError.apply(console, args);
  };
  console.error = captureError;
  setTimeout(() => {
    if (console.error === captureError) console.error = originalError;
    mapsErrorCaptureInstalled = false;
  }, 30000);
}
function loadGoogleMaps(key) {
  if (window.google?.maps?.importLibrary) return Promise.resolve();
  if (mapsLoading) return mapsLoading;
  mapsLoading = new Promise((resolve, reject) => {
    captureMapsError();
    const timer = setTimeout(() => reject(new Error('Google Maps ne répond pas.')), 15000);
    window.__weMapsReady = () => { clearTimeout(timer); resolve(); };
    window.gm_authFailure = () => {
      clearTimeout(timer);
      mapsAuthFailed = true;
      reject(new Error('La clé Google Maps a été refusée.'));
      if (location.hash.startsWith('#/map')) route();
    };
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&language=fr&region=BF&callback=__weMapsReady`;
    script.async = true;
    script.onerror = () => { clearTimeout(timer); reject(new Error('Chargement de Google Maps impossible.')); };
    document.head.append(script);
  }).catch((error) => { mapsLoading = null; throw error; });
  return mapsLoading;
}

let mapReturn = null;
let mapReturnTimer = null;
function clearMapReturn() {
  clearTimeout(mapReturnTimer);
  mapReturn = null;
}
function expireMapReturnData() {
  if (!mapReturn) return;
  mapReturn.items = null;
  mapReturn.pagination = null;
  mapReturn.error = null;
}

function mapCard(item, alive, onOpen) {
  const isGoogle = item.kind === 'google';
  const isOsm = item.kind === 'osm';
  const href = isGoogle ? `#/p/${encodeURIComponent(item.id)}` : isOsm ? `https://www.openstreetmap.org/${item.osmId}` : item.href;
  const linkProps = isOsm ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  const picture = el('div', { class: 'map-card-picture' }, photoFrame(null).frame);
  const remember = (event) => {
    if (isGoogle && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) onOpen(item);
  };
  const media = el('div', { class: 'map-card-media' }, picture,
    el('a', { class: 'map-card-media-link', href, ...linkProps, onclick: remember, 'aria-label': `Voir ${item.name}` }));
  const meta = isGoogle
    ? [item.rating ? `★ ${fmtRating(item.rating)}${item.rating_count ? ` (${num(item.rating_count)})` : ''}` : null,
      item.address, item.open_now === true ? 'Ouvert' : item.open_now === false ? 'Fermé' : null].filter(Boolean).join(' · ')
    : isOsm ? [item.cuisine, fmtKm(item.km), item.address, item.hours ? `Horaires déclarés : ${item.hours}` : null].filter(Boolean).join(' · ') : item.sub;
  const title = el('a', { class: 'map-card-title', href, ...linkProps, onclick: remember, text: item.name });
  const favorite = isGoogle ? favBtn(item.id, 'map-card-fav') : null;
  const card = el('article', { class: 'map-card', 'aria-label': item.name },
    media,
    el('div', { class: 'map-card-body' },
      el('div', { class: 'map-card-heading' }, title, favorite),
      el('div', { class: 'map-card-meta', text: meta || (isOsm ? 'Informations non renseignées' : 'Informations indisponibles') }),
      el('div', { class: 'map-card-note', text: isGoogle ? 'Fiche Google · commande indisponible' : isOsm ? 'Fiche OpenStreetMap · commande indisponible' : 'Voir le restaurant' })));
  function loadPhoto() {
    if (isGoogle) {
      fill(picture, placePhoto(item.photo, 600, null, true));
    } else if (isOsm) {
      const view = photoFrame(null);
      fill(picture, view.frame);
      if (!item.commons) return;
      view.loading();
      WEOSM.photo(item.commons).then((photo) => {
        if (!alive() || !view.frame.isConnected) return;
        if (!photo) return view.unavailable();
        view.show(photo.imageUrl, () => {
          view.frame.append(el('span', { class: 'credit' }, 'Photo : ',
            el('a', { href: photo.fileUrl, target: '_blank', rel: 'noopener noreferrer', text: photo.author }), ' · ',
            el('a', { href: photo.licenseUrl, target: '_blank', rel: 'noopener noreferrer', text: photo.license })));
        });
      }).catch(() => { if (alive() && view.frame.isConnected) view.unavailable(); });
    } else {
      fill(picture, F(item.k, null));
    }
  }
  return { card, loadPhoto };
}

function nearbyMapItems(items, selectedId) {
  const selected = items.find((item) => item.id === selectedId);
  if (!selected) return items;
  const origin = { latitude: selected.latitude ?? selected.lat, longitude: selected.longitude ?? selected.lng };
  return [...items].sort((a, b) => {
    if (a.id === b.id) return 0;
    if (a.id === selectedId) return -1;
    if (b.id === selectedId) return 1;
    const distance = (item) => mapDistance(origin, { lat: item.latitude ?? item.lat, lon: item.longitude ?? item.lng });
    return distance(a) - distance(b);
  });
}

function mapCarousel(sheet, alive, onSelect, onOpen = () => {}) {
  const track = el('div', { class: 'map-carousel', role: 'region', 'aria-label': 'Restaurants à proximité, faites défiler horizontalement', tabindex: '0' });
  const info = el('div', { class: 'map-carousel-info', 'aria-live': 'polite' });
  const entries = new Map();
  let selectedId = null;
  let suppressScroll = false;
  let timer = null;
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver((changes) => {
    for (const change of changes) if (change.isIntersecting) {
      const entry = entries.get(change.target.dataset.placeId);
      if (entry && !entry.loaded) { entry.loaded = true; entry.loadPhoto(); }
      observer.unobserve(change.target);
    }
  }, { root: track, rootMargin: '0px 120px' }) : null;
  sheet.classList.add('map-carousel-shell');
  fill(sheet, track, info);
  onCleanup(() => { clearTimeout(timer); if (observer) observer.disconnect(); });
  function loadNearby() {
    if (observer) return;
    const children = [...track.children];
    const index = children.findIndex((child) => child.dataset.placeId === selectedId);
    for (const child of children.slice(Math.max(0, index - 1), index + 2)) {
      const entry = entries.get(child.dataset.placeId);
      if (entry && !entry.loaded) { entry.loaded = true; entry.loadPhoto(); }
    }
  }
  function selectVisible() {
    if (suppressScroll || !track.children.length) return;
    const center = track.getBoundingClientRect().left + track.clientWidth / 2;
    const cardCenter = (child) => { const rect = child.getBoundingClientRect(); return rect.left + rect.width / 2; };
    const card = [...track.children].reduce((best, child) =>
      Math.abs(cardCenter(child) - center) < Math.abs(cardCenter(best) - center) ? child : best);
    const id = card.dataset.placeId;
    if (id !== selectedId) { selectedId = id; loadNearby(); onSelect(entries.get(id).item); }
  }
  function scrollToCard(card, behavior = 'instant') {
    const rect = card.getBoundingClientRect();
    const center = track.getBoundingClientRect().left + track.clientWidth / 2;
    track.scrollTo({ left: track.scrollLeft + rect.left + rect.width / 2 - center, behavior });
  }
  track.addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(selectVisible, 100); }, { passive: true });
  track.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const children = [...track.children];
    const index = children.findIndex((child) => child.dataset.placeId === selectedId);
    const next = children[index + (event.key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    scrollToCard(next, scrollBehavior());
  });
  return {
    clear() {
      clearTimeout(timer);
      if (observer) observer.disconnect();
      track.replaceChildren();
      entries.clear();
      selectedId = null;
    },
    update(items, id, reset = false) {
      const ids = new Set(items.map((item) => String(item.id)));
      for (const [key, entry] of entries) if (!ids.has(key)) {
        if (observer) observer.unobserve(entry.card);
        entry.card.remove();
        entries.delete(key);
      }
      for (const item of items) {
        const key = String(item.id);
        if (!entries.has(key)) {
          const entry = { ...mapCard(item, alive, (opened) => onOpen(opened, [...track.children].map((child) => entries.get(child.dataset.placeId).item))), item, loaded: false };
          entry.card.dataset.placeId = key;
          entries.set(key, entry);
          track.append(entry.card);
          if (observer) observer.observe(entry.card);
        }
      }
      track.hidden = !items.length;
      if (reset) {
        clearTimeout(timer);
        suppressScroll = true;
        for (const item of items) track.append(entries.get(String(item.id)).card);
        const selected = entries.get(String(id));
        if (selected) scrollToCard(selected.card);
        else track.scrollLeft = 0;
        requestAnimationFrame(() => { suppressScroll = false; });
      }
      selectedId = id === null || id === undefined ? null : String(id);
      loadNearby();
    },
    status(...content) { fill(info, ...content); },
  };
}

async function renderGoogleMap(origin, alive, target = null, restored = null) {
  chrome('nav', 'map');
  const host = el('div', { class: 'gmap', 'aria-label': 'Carte Google des restaurants' });
  const sheet = el('div', { class: 'msheet', 'aria-live': 'polite' });
  const search = el('button', { class: 'chip', type: 'button', style: 'background:#fff' }, 'Rechercher dans cette zone');
  const over = el('div', { class: 'over' },
    el('a', { class: 'searchpill', href: '#/search' }, I('search'), el('span', { class: 'm', text: 'Rechercher un restaurant' })),
    el('div', { style: 'margin-top:10px' }, search));
  setView(el('div', { class: 'mapw' }, host, over, sheet));
  fill(sheet, el('div', { class: 'grab' }), el('p', { class: 'm', text: 'Chargement de la carte…' }));
  try {
    await loadGoogleMaps(appConfig.google.maps_key);
    const { Map: GoogleMap } = await google.maps.importLibrary('maps');
    const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
    if (!alive()) return;
    const map = new GoogleMap(host, { center: restored?.center || { lat: origin.latitude, lng: origin.longitude }, zoom: restored?.zoom ?? (target ? 16 : 12), mapId: appConfig.google.map_id || 'DEMO_MAP_ID', disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: 'greedy' });
    let markers = new Map();
    let placesById = new Map();
    let request = 0;
    let firstSearch = true;
    let selectedPlace = null;
    let hasBrowsed = false;
    let mapStatus = '';
    let mapError = null;
    let moreAction = null;
    let pagination = null;
    let currentSearchOrigin = restored?.searchOrigin || origin;
    let restoreOrder = null;
    onCleanup(() => { request++; markers.forEach((marker) => { marker.map = null; }); google.maps.event.clearInstanceListeners(map); });
    const carousel = mapCarousel(sheet, alive, (item) => {
      hasBrowsed = true;
      restoreOrder = null;
      selectedPlace = item;
      map.panTo({ lat: item.latitude, lng: item.longitude });
      show();
    }, (item, items) => {
      const center = map.getCenter();
      clearMapReturn();
      mapReturn = {
        route: location.hash, selectedId: item.id, items, ids: items.map((place) => place.id),
        center: item.id === selectedPlace?.id ? { lat: center.lat(), lng: center.lng() } : { lat: item.latitude, lng: item.longitude },
        zoom: map.getZoom(),
        searchOrigin: currentSearchOrigin, expiresAt: Date.now() + PT,
        pagination: pagination ? { ...pagination } : null,
        error: mapError ? mapError.message : null,
      };
      mapReturnTimer = setTimeout(expireMapReturnData, PT);
    });
    function show(reset = false, preserveOrder = false) {
      const p = selectedPlace;
      markers.forEach((marker, id) => {
        marker.content.classList.toggle('on', id === p?.id);
        marker.content.setAttribute('aria-pressed', String(id === p?.id));
      });
      let items = [...placesById.values()];
      if (restoreOrder) {
        const ranks = new Map(restoreOrder.map((id, i) => [id, i]));
        items.sort((a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity));
      } else if (reset && !preserveOrder) items = nearbyMapItems(items, p?.id);
      carousel.update(items, p?.id, reset);
      carousel.status(
        el('p', { class: 'm', text: `${markers.size} établissement(s) · ${mapStatus || 'Données Google Maps, résultats non exhaustifs.'}` }),
        mapError ? alertBox(mapError.message) : null,
        moreAction ? el('button', { class: 'chip', type: 'button', onclick: moreAction }, mapError ? 'Réessayer les résultats supplémentaires' : 'Afficher plus de résultats') : null);
    }
    function addMarker(p) {
      const button = pinEl({ kind: 'google', name: p.name, km: p.distance_km, rating: p.rating, label: null });
      button.classList.add('gm');
      button.addEventListener('click', () => {
        map.panTo({ lat: p.latitude, lng: p.longitude });
        map.setZoom(16);
        selectedPlace = placesById.get(p.id);
        hasBrowsed = false;
        restoreOrder = null;
        show(true);
      });
      placesById.set(p.id, { ...p, kind: 'google' });
      markers.set(p.id, new AdvancedMarkerElement({ map, position: { lat: p.latitude, lng: p.longitude }, content: button, title: p.name }));
    }
    if (target) { addMarker(target); selectedPlace = placesById.get(target.id); show(true); }
    async function loadMapPages(current, center, pageToken, limit) {
      let token = pageToken;
      mapError = null;
      moreAction = null;
      mapStatus = 'Recherche de restaurants supplémentaires…';
      show(Boolean(restoreOrder), true);
      try {
        for (let page = 0; page < limit; page++) {
          pagination = { center, token, remaining: limit - page, loading: true };
          const params = new URLSearchParams({ lat: center.latitude, lon: center.longitude });
          if (token) params.set('pageToken', token);
          const data = await api(`/places/map?${params}`);
          if (!alive() || current !== request) return;
          for (const p of data.places) {
            if (Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && !markers.has(p.id)) {
              addMarker(p);
              if (!selectedPlace) selectedPlace = placesById.get(p.id);
            }
          }
          token = data.nextPageToken;
          show();
          if (!token) break;
        }
        mapStatus = '';
        pagination = token ? { center, token, remaining: 1, loading: false } : null;
        if (token) moreAction = () => loadMapPages(current, center, token, 1);
      } catch (error) {
        if (!alive() || current !== request) return;
        mapStatus = 'Les résultats déjà chargés restent visibles.';
        mapError = error;
        pagination = { center, token, remaining: 1, loading: false };
        moreAction = () => loadMapPages(current, center, token, 1);
      }
      if (alive() && current === request) {
        show(!hasBrowsed && !mapError, Boolean(restoreOrder));
        restoreOrder = null;
      }
    }
    async function findPlaces() {
      const current = ++request;
      search.disabled = true;
      mapStatus = 'Recherche des restaurants…';
      mapError = null;
      moreAction = null;
      pagination = null;
      restoreOrder = null;
      show();
      try {
        const center = map.getCenter();
        const searchOrigin = { latitude: center.lat(), longitude: center.lng() };
        currentSearchOrigin = searchOrigin;
        const places = await gNearby(searchOrigin);
        if (!alive() || current !== request) return;
        markers.forEach((marker) => { marker.map = null; });
        markers = new Map();
        placesById = new Map();
        carousel.clear();
        hasBrowsed = false;
        const located = places.filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
        const selected = firstSearch ? target : null;
        if (selected && !located.some((p) => p.id === selected.id)) located.unshift(selected);
        firstSearch = false;
        for (const p of located) if (!markers.has(p.id)) addMarker(p);
        selectedPlace = placesById.get((selected || located[0])?.id) || null;
        show(true);
        await loadMapPages(current, searchOrigin, null, 3);
      } catch (error) {
        if (alive() && current === request) {
          mapError = error;
          mapStatus = 'Impossible de charger la zone.';
          moreAction = findPlaces;
          show();
        }
      } finally { if (alive() && current === request) search.disabled = false; }
    }
    search.addEventListener('click', findPlaces);
    if (restored && !restored.items) {
      try {
        const [place, places] = await Promise.all([gDetails(restored.selectedId, null), gNearby(restored.searchOrigin)]);
        if (!alive()) return;
        if (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) throw new Error('La position de ce restaurant est indisponible.');
        restoreOrder = restored.ids;
        const located = places.filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
        if (!located.some((p) => p.id === place.id)) located.push({ ...place, photo: place.photos?.[0] || null });
        for (const p of located) if (!markers.has(p.id)) addMarker(p);
        selectedPlace = placesById.get(restored.selectedId);
        firstSearch = false;
        show(true, true);
        await loadMapPages(request, restored.searchOrigin, null, 3);
      } catch (error) {
        if (!alive()) return;
        mapReturn = restored;
        fill(sheet, alertBox(error.message), el('button', { class: 'chip', type: 'button', onclick: route }, 'Réessayer'));
      }
    } else if (restored) {
      for (const p of restored.items) addMarker(p);
      selectedPlace = placesById.get(restored.selectedId) || null;
      hasBrowsed = true;
      firstSearch = false;
      pagination = restored.pagination;
      if (restored.error) {
        mapError = new Error(restored.error);
        mapStatus = 'Les résultats déjà chargés restent visibles.';
      }
      if (pagination && !pagination.loading) {
        const page = pagination;
        moreAction = () => loadMapPages(request, page.center, page.token, page.remaining);
      }
      show(true, true);
      if (pagination?.loading) {
        const page = pagination;
        await loadMapPages(request, page.center, page.token, page.remaining);
      }
    } else await findPlaces();
  } catch (error) {
    if (!alive()) return;
    fill(sheet, el('div', { class: 'grab' }), alertBox(error.message), el('p', { class: 'm', text: 'Vérifiez la clé et les restrictions Google Maps.' }), el('button', { class: 'chip', type: 'button', onclick: route }, 'Réessayer'));
  }
}

async function renderMap(alive, placeId = null) {
  const savedOrigin = store.get('we_origin', null);
  let origin = { latitude: 12.3714, longitude: -1.5197, city: 'ouaga' };
  let target = null;
  if (mapReturn && Date.now() >= mapReturn.expiresAt) expireMapReturnData();
  const restored = mapReturn?.route === location.hash ? mapReturn : null;
  if (restored) clearMapReturn();
  if (placeId && !restored) {
    chrome('nav', 'map');
    setView(topbar('Carte du restaurant'), el('div', { class: 'pad' }, el('p', { class: 'm', text: 'Chargement du restaurant…' })));
    if (!appConfig.google.maps_key || !googleOn() || mapsAuthFailed) {
      return setView(topbar('Carte du restaurant'), el('div', { class: 'pad' },
        alertBox('La carte Google est indisponible : la position du restaurant ne peut pas être affichée ici.'),
        el('span', { id: 'maps-error-code', class: 'm', text: mapsErrorCode ? `Code Google Maps : ${mapsErrorCode}` : '' }),
        el('a', { class: 'btn lt', href: `#/p/${encodeURIComponent(placeId)}` }, 'Retour à la fiche')));
    }
    try { target = await gDetails(placeId, savedOrigin); } catch (e) {
      if (alive()) setView(topbar('Carte du restaurant'), el('div', { class: 'pad' }, alertBox(e.message), el('button', { class: 'btn lt', type: 'button', onclick: route }, 'Réessayer')));
      return;
    }
    if (!alive()) return;
    if (!Number.isFinite(target.latitude) || !Number.isFinite(target.longitude)) {
      return setView(topbar('Carte du restaurant'), el('div', { class: 'pad' }, alertBox('La position de ce restaurant n’est pas disponible.'), el('a', { class: 'btn lt', href: `#/p/${encodeURIComponent(placeId)}` }, 'Retour à la fiche')));
    }
    origin = { latitude: target.latitude, longitude: target.longitude, city: 'ouaga' };
  }
  if (appConfig.google.maps_key && googleOn() && !mapsAuthFailed) return renderGoogleMap(origin, alive, target, restored);
  chrome('nav', 'map');
  const wrap = el('div', { class: 'mapw' }, planSvg());
  const sheet = el('div', { class: 'msheet' }, el('div', { class: 'grab' }), el('div', { class: 'skel', style: 'height:70px' }));
  const filters = { open: false };
  setView(wrap);
  let list;
  try { list = await getRestaurants(origin); } catch (e) { if (alive()) { fill(sheet, alertBox(e.message)); wrap.append(sheet); } return; }
  if (!alive()) return;
  const all = list.filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude)).map((r) => ({
      id: `r${r.id}`, kind: 'partner', lat: r.latitude, lng: r.longitude, km: r.distance_km, name: displayName(r.name), open: r.is_open, available: r.is_open && isOrderable(r), rating: null,
      label: r.in_delivery_zone && r.delivery_fee <= 400 ? fmtF(r.delivery_fee) : null, href: `#/r/${r.id}`, k: restoKey(r),
      sub: `${r.prep_minutes}–${r.prep_minutes + 10} min · ${fmtKm(r.distance_km)} · ${modesText(r)}${isDemo(r.name) ? ' · Démo' : ''}`,
    })).sort((a, b) => a.km - b.km);
  const visible = () => all.filter((it) => !filters.open || it.open);
  const pins = new Map();
  const markers = new Map();
  let gmap = null;
  let selected = null;
  const mapNotice = mapsAuthFailed ? 'Clé Google Maps refusée' : !googleOn() ? 'Google Places indisponible' : 'Carte Google non configurée';
  let osmStatus = `${mapNotice} · chargement OpenStreetMap…`;
  let osmLoading = true;
  let osmError = null;
  const mapDiagnostic = () => mapsAuthFailed
    ? el('div', { id: 'maps-error-code', class: 'm', style: 'font-size:11px', text: mapsErrorCode ? `Code Google Maps : ${mapsErrorCode}` : '' })
    : null;
  let addOsmPins = null;
  const carousel = mapCarousel(sheet, alive, (item) => {
    if (gmap) gmap.flyTo({ center: [item.lng, item.lat], zoom: 16 });
    select(item.id, false);
  });
  const paintSheet = (reset = false) => {
    const items = visible();
    carousel.update(reset ? nearbyMapItems(items, selected) : items, selected, reset);
    carousel.status(
      !items.length ? el('p', { class: 'm', text: osmLoading ? 'Recherche des restaurants OpenStreetMap…' : osmError ? 'Impossible de charger les restaurants OpenStreetMap.' : 'Aucun restaurant trouvé sur OpenStreetMap dans cette zone.' }) : null,
      osmError ? el('button', { class: 'chip', type: 'button', onclick: route }, 'Réessayer') : null,
      mapDiagnostic(),
      el('div', { class: 'm', style: 'font-size:10px;margin-top:6px' }, `${osmStatus} · `,
        el('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener noreferrer', text: '© contributeurs OpenStreetMap' })),
    );
  };
  const select = (id, reset = true) => {
    selected = id;
    pins.forEach((p, k) => { p.classList.toggle('on', k === id); p.setAttribute('aria-pressed', String(k === id)); });
    markers.forEach((m, k) => { m.zIndex = k === id ? 1000 : null; });
    paintSheet(reset);
  };
  function applyFilters() {
    const ok = new Set(visible().map((it) => it.id));
    pins.forEach((p, k) => { p.style.display = ok.has(k) ? '' : 'none'; });
    markers.forEach((m, k) => { m.map = ok.has(k) ? gmap : null; });
    if (!ok.has(selected)) selected = visible()[0]?.id || null;
    select(selected);
  }
  const chipToggle = (label, key) => el('button', { class: filters[key] ? 'chip on' : 'chip', type: 'button', style: filters[key] ? '' : 'background:#fff', onclick: (e) => { filters[key] = !filters[key]; e.currentTarget.classList.toggle('on', filters[key]); e.currentTarget.style.background = filters[key] ? '' : '#fff'; applyFilters(); } }, label);
  const over = el('div', { class: 'over' },
    el('a', { class: 'searchpill', href: '#/search' }, I('search'), el('span', { class: 'm', style: 'font-size:13px', text: 'Rechercher un restaurant' })));
  try {
    const host = el('div', { class: 'gmap' });
    fill(wrap, host, over, sheet);
    paintSheet();
    const { map, lib } = await WEMap.create(host, [origin.longitude, origin.latitude]);
    if (!alive()) { map.remove(); return; }
    onCleanup(() => map.remove());
    addOsmPins = (items) => { for (const it of items) {
      const p = pinEl(it);
      p.classList.add('gm');
      p.addEventListener('click', () => {
        map.flyTo({ center: [it.lng, it.lat], zoom: 16 });
        select(it.id);
      });
      const marker = new lib.Marker({ element: p, anchor: 'bottom' }).setLngLat([it.lng, it.lat]);
      pins.set(it.id, p);
      markers.set(it.id, {
        set map(value) {
          if (value) { marker.addTo(map); p.setAttribute('aria-label', `${it.name}, ${fmtKm(it.km)}`); }
          else marker.remove();
        },
        set zIndex(value) { p.style.zIndex = value || ''; },
      });
    } };
    addOsmPins(all);
    gmap = map;
    applyFilters();
  } catch (e) {
    if (!alive()) return;
    fill(wrap, el('div', { class: 'pad' }, alertBox(`Carte indisponible : ${e.message}`), el('button', { class: 'btn lt', type: 'button', onclick: route }, 'Réessayer')));
    return;
  }
  if (!Array.isArray(appConfig.moderation?.excluded_osm_ids)) {
    osmLoading = false;
    osmError = 'La liste de modération est indisponible.';
    osmStatus = `${mapNotice} · ${osmError}`;
    paintSheet();
    return;
  }
  const excludedOsmIds = new Set(appConfig.moderation.excluded_osm_ids);
  WEOSM.nearby('ouaga').then((places) => {
    if (!alive()) return;
    osmLoading = false;
    const additions = places.filter((p) => !excludedOsmIds.has(p.id) && !all.some((partner) => partner.kind === 'partner'
      && fold(partner.name) === fold(p.name)
      && mapDistance({ latitude: partner.lat, longitude: partner.lng }, p) < 0.1)).map((p) => ({
      ...p, id: `osm:${p.id}`, osmId: p.id, kind: 'osm', lng: p.lon,
      km: mapDistance(origin, p), open: false, available: false, label: null,
    })).sort((a, b) => a.km - b.km).slice(0, 100);
    all.push(...additions);
    all.sort((a, b) => a.km - b.km);
    osmStatus = `${mapNotice} · ${additions.length} commerces OpenStreetMap à 8 km du centre-ville · horaires non vérifiés`;
    addOsmPins(additions);
    applyFilters();
  }).catch((error) => {
    if (!alive()) return;
    osmLoading = false;
    osmError = error.message;
    osmStatus = `${mapNotice} · ${error.message}`;
    paintSheet();
  });
}

// ---------------------------------------------------------------------
// Fiche d'un établissement réel (Google)
// ---------------------------------------------------------------------

async function renderPlace(id, alive) {
  chrome('nonav');
  setView(el('div', { class: 'skel', style: 'height:190px;border-radius:0' }), el('div', { class: 'pad' }, el('div', { class: 'skel', style: 'height:26px;width:60%;margin-top:30px' })));
  const origin = store.get('we_origin', null);
  let p;
  try { p = await gDetails(id, origin); } catch (e) {
    if (!alive()) return;
    return setView(topbar('Établissement'), el('div', { class: 'pad' }, alertBox(e.message), el('button', { class: 'btn', type: 'button', onclick: () => { cache.delete(`gd:${id}`); route(); } }, 'Réessayer')));
  }
  if (!alive()) return;
  const label = p.category !== 'restaurant' ? catInfo(p.category).label : (p.type_label || 'Restaurant');
  const tel = p.phone ? String(p.phone).replace(/[^\d+]/g, '') : null;
  setView(
    el('div', { class: 'hero' },
      p.photos.length ? el('div', { class: 'gal' }, p.photos.map((ph, i) => placePhoto(ph, 900, 220, i === 0, p.photos.length > 1 ? el('span', { class: 'tag d', text: `${i + 1}/${p.photos.length}` }) : null))) : placePhoto(null, 900, 220),
      el('div', { class: 'acts' }, el('button', { class: 'circ w', type: 'button', 'aria-label': 'Retour', onclick: () => goBack('#/') }, I('back')),
        favBtn(p.id, 'circ w'))),
    el('div', { class: 'pad', style: 'margin-top:-28px;position:relative' },
      el('div', { class: 'logo-sq', 'aria-hidden': 'true', text: initials(p.name) }),
      el('h1', { class: 'rname', style: 'margin-bottom:0', text: p.name }),
      el('div', { class: 'm fl', style: 'gap:4px;flex-wrap:wrap' }, p.rating ? [S(), el('b', { style: 'color:#22150F', text: fmtRating(p.rating) }), ` (${num(p.rating_count)}) · `] : null, `${label}${p.address ? ` · ${p.address}` : ''}`),
      el('div', { class: 'kp2' },
        el('div', null, el('b', { text: p.distance_km !== null ? fmtKm(p.distance_km) : '—' }), el('span', { class: 'm', text: 'Distance' })),
        el('div', null, el('b', { style: `color:${p.open_now === false ? 'var(--red2)' : 'var(--green)'}`, text: p.open_now === true ? 'Ouvert' : p.open_now === false ? 'Fermé' : '—' }), el('span', { class: 'm', text: 'En ce moment' }))),
      el('div', { class: 'alert i' }, I('moto'), el('span', null, el('b', { text: 'Bientôt sur Winged Eats. ' }), 'Cet établissement n’est pas encore partenaire : la commande en ligne n’est pas possible. Vous pouvez l’appeler ou vous y rendre.')),
      el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:8px' },
        tel ? el('a', { class: 'btn', href: `tel:${tel}` }, I('phone'), 'Appeler') : null,
        p.maps_uri ? el('a', { class: tel ? 'btn lt' : 'btn', href: p.maps_uri, target: '_blank', rel: 'noopener' }, I('loc'), 'Itinéraire') : null),
      Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
        ? el('a', { class: 'btn lt', href: `#/map/${encodeURIComponent(p.id)}`, style: 'margin-top:8px' }, I('pin'), 'Voir sur la carte') : null,
      p.summary ? el('p', { class: 'm', style: 'font-size:13px;margin-top:14px', text: p.summary }) : null,
      el('div', { class: 't', style: 'margin:16px 0 4px', text: 'Menu' }),
      el('p', { class: 'm', style: 'font-size:13px;margin:4px 0 10px', text: tel
        ? 'Le menu et les prix ne sont pas fournis ici. Consultez le site ou contactez le restaurant pour les demander.'
        : 'Le menu et les prix ne sont pas fournis ici. Consultez le site ou la fiche Google Maps pour plus d’informations.' }),
      p.website ? el('a', { class: 'btn lt', href: p.website, target: '_blank', rel: 'noopener noreferrer' }, 'Site du restaurant · menu si disponible')
        : p.maps_uri ? el('a', { class: 'btn lt', href: p.maps_uri, target: '_blank', rel: 'noopener noreferrer' }, 'Voir la fiche Google Maps') : null,
      p.hours.length ? [el('div', { class: 't', style: 'margin:16px 0 4px' }, 'Horaires'), el('ul', { class: 'hours' }, p.hours.map((h) => { const [d, ...r] = h.split(': '); return el('li', null, el('span', { text: d.charAt(0).toUpperCase() + d.slice(1) }), el('b', { text: r.join(': ') })); }))] : null,
      p.address_full ? [el('div', { class: 't', style: 'margin:16px 0 4px' }, 'Adresse'), el('div', { class: 'm', style: 'font-size:13px', text: p.address_full })] : null),
    el('p', { class: 'gattr', style: 'padding-bottom:30px', text: 'Données et photos : Google Maps (mises à jour automatiquement).' }));
}

// ---------------------------------------------------------------------
// Compte et espaces en démonstration
// ---------------------------------------------------------------------

async function renderFavorites(alive) {
  const origin = store.get('we_origin', null);
  if (!origin) return renderLogin('Choisissez une adresse pour afficher vos favoris.');
  chrome('nav', 'favorites');
  const ids = favs().filter((id) => typeof id === 'string');
  const head = topbar('Mes favoris', { back: '#/account' });
  if (!ids.length) return setView(head, emptyState('pou', 'Aucun favori', 'Enregistrez vos restaurants préférés sur cet appareil.', el('a', { class: 'btn', href: '#/', style: 'width:auto;display:inline-flex' }, 'Découvrir les restaurants')));
  const body = el('div', { class: 'vlist', 'aria-live': 'polite' });
  setView(head, el('p', { class: 'm pad', text: 'Favoris enregistrés sur cet appareil. Les fiches Google sont actualisées à l’ouverture.' }), body);
  const slots = new Map(ids.map((id) => [id, el('div')]));
  for (const id of ids) body.append(slots.get(id));
  const googleIds = ids.filter((id) => typeof id === 'string');
  let nextGoogleId = 0;
  const googleWorkers = Array.from({ length: Math.min(4, googleIds.length) }, async () => {
    while (alive() && nextGoogleId < googleIds.length) {
      const index = nextGoogleId++;
      const id = googleIds[index];
      const slot = slots.get(id);
      try {
        const place = await gDetails(id, origin);
        if (!alive()) return;
        fill(slot, placeCard(place, route, index < 2));
      } catch (e) {
        if (!alive()) return;
        fill(slot, alertBox(`Impossible de charger un favori Google : ${e.message}`), favBtn(id, 'chip', route));
      }
    }
  });
  let partners = [];
  let partnerError = null;
  if (ids.some((id) => typeof id === 'number')) {
    try { partners = await getRestaurants(origin); } catch (e) { partnerError = e; }
  }
  if (!alive()) return;
  for (const id of ids) {
    if (!alive()) return;
    if (typeof id === 'string') continue;
    const slot = slots.get(id);
    if (typeof id === 'number') {
      if (partnerError) {
        fill(slot, alertBox(`Impossible de charger un restaurant favori : ${partnerError.message}`), el('button', { class: 'btn lt', type: 'button', onclick: route }, 'Réessayer'));
        continue;
      }
      const partner = partners.find((r) => r.id === id);
      if (partner) { fill(slot, partnerCard(partner, route)); continue; }
    }
    fill(slot, alertBox('Ce restaurant favori est indisponible.'), favBtn(id, 'chip', route));
  }
  await Promise.all(googleWorkers);
  if (ids.some((id) => typeof id === 'string')) body.append(googleCredit());
}

const RP = [
  { n: 'Essentiel', d: 'Maquis', p: [7500, 20000, 72000], c: '8 %', f: ['Menu, commandes et paiement mobile', 'Versement chaque semaine'] },
  { n: 'Pro', d: 'Restaurants établis', p: [20000, 54000, 192000], c: '5 %', f: ['Mise en avant « Populaires »', 'Offres 1+1 et codes promo', 'Statistiques détaillées'], best: 1 },
  { n: 'Premium', d: 'Chaînes', p: [40000, 108000, 384000], c: '3 %', f: ['Plusieurs points de vente', 'Bannière en accueil, conseiller dédié'] },
];
const LP = [
  { n: 'Standard', d: 'Pour démarrer', p: [3000, 8000, 29000], c: '90 %', f: ['Courses à Ouaga ou Bobo', 'Gains versés chaque jour', 'Assurance accident de base'] },
  { n: 'Pro', d: 'Plein temps', p: [6000, 16000, 58000], c: '100 %', f: ['Priorité aux heures de pointe', 'Gilet et sac isotherme offerts', 'Support prioritaire'], best: 1 },
];
const PER = ['mois', 'trimestre', 'an'];
function plansEl(P, who, i) {
  return P.map((x) => {
    const tot = x.p[i];
    const full = x.p[0] * [1, 3, 12][i];
    const sv = Math.round((1 - tot / full) * 100);
    return el('div', { class: x.best ? 'plan best' : 'plan' }, x.best ? el('span', { class: 'ribbon', text: 'Le plus choisi' }) : null,
      el('div', { class: 'fl sp', style: 'align-items:flex-start' },
        el('div', null, el('div', { class: 't', text: x.n }), el('div', { class: 'm', text: who === 'r' ? `Commission ${x.c}` : `Vous gardez ${x.c}` })),
        el('div', { style: 'text-align:right' }, el('div', { class: 'pr' }, `${fmtF(tot)} `, el('small', { text: `/ ${PER[i]}` })),
          el('div', { class: sv > 0 ? 'save' : 'm', text: sv > 0 ? `-${sv} % · ${fmtF(Math.round(tot / [1, 3, 12][i]))} / mois` : x.d }))),
      el('ul', null, x.f.map((t) => el('li', null, I('check'), t))));
  });
}
function renderSubscription(who) {
  chrome('nonav');
  const box = el('div');
  const btns = PER.map((p, j) => el('button', { type: 'button', class: j === 0 ? 'on' : '', onclick: (e) => { btns.forEach((b) => b.classList.toggle('on', b === e.currentTarget)); fill(box, plansEl(who === 'r' ? RP : LP, who, j)); } }, p === 'an' ? 'Année' : p[0].toUpperCase() + p.slice(1)));
  fill(box, plansEl(who === 'r' ? RP : LP, who, 0));
  const soon = () => toast('Paiement mobile bientôt disponible', 'info');
  setView(topbar(who === 'r' ? 'Abonnement restaurant' : 'Abonnement livreur', { back: '#/account' }),
    demoNote('tarifs proposés, à valider avec les restaurants et les livreurs. Souscription bientôt ouverte.'),
    el('div', { class: 'pad' },
      el('div', { style: 'font:800 20px Inter,sans-serif;letter-spacing:-.02em;margin:10px 0 2px', text: who === 'r' ? 'Vendez plus, payez moins de commission' : 'Gardez vos frais de livraison' }),
      el('div', { class: 'm', style: 'font-size:13px;margin-bottom:10px', text: who === 'r' ? 'Sans abonnement, la commission est de 15 %. Premier mois offert au lancement.' : "L'abonnement se rembourse en 2 à 3 jours de courses. Pass semaine : 1 000 F." }),
      el('div', { class: 'seg' }, btns), box,
      who === 'l' ? el('div', { class: 'fl', style: 'gap:8px;margin-top:12px;font-size:12px;background:var(--soft);border-radius:12px;padding:10px' }, I('pin'), el('span', null, 'Bobo-Dioulasso : ', el('b', { text: '-20 %' }), ' sur tous les abonnements la première année.')) : null,
      el('a', { class: 'btn lt', href: who === 'r' ? '#/inscription/restaurant' : '#/inscription/livreur', style: 'margin-top:14px' },
        I(who === 'r' ? 'store' : 'moto'), who === 'r' ? 'Inscrire mon restaurant' : 'Devenir livreur')),
    el('div', { style: 'position:fixed;left:50%;transform:translateX(-50%);width:min(480px,100%);bottom:0;padding:12px 16px calc(14px + env(safe-area-inset-bottom));display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#fff;z-index:30' },
      el('button', { class: 'btn', type: 'button', style: 'background:#FF7900', onclick: soon }, 'Orange Money'),
      el('button', { class: 'btn', type: 'button', style: 'background:#0054A6', onclick: soon }, 'Moov Money')));
}

function renderRider() {
  chrome('nonav');
  const profile = store.get('we_profile', {});
  const onl = el('span', { class: 't', style: 'color:#7D6A61', text: 'Hors ligne' });
  const tg = el('button', { class: 'tg', type: 'button', 'aria-label': 'En ligne' });
  tg.onclick = () => { tg.classList.toggle('on'); const on = tg.classList.contains('on'); onl.textContent = on ? 'En ligne' : 'Hors ligne'; onl.style.color = on ? '#1E8A4C' : '#7D6A61'; if (on) toast('Aperçu : la réception de courses arrive bientôt', 'info'); };
  setView(el('div', { class: 'trackw', style: 'height:calc(100dvh - 300px);min-height:330px' },
    planSvg('<path d="M50 250L150 270L160 400" stroke="#22150F" stroke-width="4" fill="none" stroke-dasharray="6 6"/><circle cx="50" cy="250" r="8" fill="#22150F"/><circle cx="160" cy="400" r="8" fill="#E0362A"/>'),
    el('div', { class: 'pad', style: 'position:relative;z-index:2;padding-top:calc(12px + env(safe-area-inset-top))' },
      el('div', { class: 'fl sp', style: 'background:#fff;border-radius:16px;padding:10px 12px;box-shadow:0 2px 12px #2a171222' },
        el('div', { class: 'fl' }, el('button', { class: 'circ', type: 'button', 'aria-label': 'Retour', onclick: () => goBack('#/account') }, I('back')),
          el('div', null, el('div', { class: 't', text: profile.name || 'Futur livreur' }), el('div', { class: 'm', text: 'Livreur Winged · aperçu' }))),
        el('div', { class: 'fl' }, onl, tg)),
      el('div', { class: 'kp', style: 'margin-top:8px' }, [['Gains', '0 F'], ['Courses', '0'], ['En ligne', '0 h']].map(([a, b]) => el('div', { style: 'background:#fff' }, el('span', { class: 'm', text: a }), el('b', { text: b })))))),
  el('div', { class: 'tsheet' },
    el('div', { class: 'grab' }),
    el('div', { class: 'demo', style: 'margin:0 0 10px' }, I('info'), el('span', null, el('b', { text: 'Démonstration · ' }), 'l’application livreur arrive bientôt. Voici comment une course vous sera proposée.')),
    el('div', { class: 'fl sp' }, el('span', { class: 'h', text: 'Exemple de course' }), el('span', { class: 'chip', style: 'background:#FFE3DF;color:#B8231A;cursor:default' }, I('clock'), '0:30')),
    el('div', { style: 'font:800 30px Inter,sans-serif;letter-spacing:-.02em;margin:6px 0 2px', text: fmtF(700) }),
    el('div', { class: 'm', text: 'Frais de livraison + pourboire · avec l’abonnement Pro vous gardez 100 %' }),
    el('div', { class: 'fl m', style: 'gap:12px;margin:12px 0' }, I('moto'), 'Récupération au restaurant, puis livraison au point exact du client'),
    el('a', { class: 'btn', href: '#/abonnement/l' }, 'Voir les abonnements livreur')));
}

// ---------------------------------------------------------------------
// Inscriptions : « Inscrire mon restaurant », « Devenir livreur »
// ---------------------------------------------------------------------
// La candidature part au serveur ; ce téléphone garde le jeton qui permet d'en suivre la réponse dans
// l'espace pro (#/pro/restaurant, #/pro/livreur). Acceptée : le code de connexion y arrive.

const JOIN_CATEGORIES = ['Maquis', 'Grillades', 'Cuisine africaine', 'Fast-food', 'Pizza', 'Chawarma', 'Asiatique', 'Européenne', 'Café', 'Boulangerie', 'Desserts'];
const joinSaved = () => store.get('we_join', {});

function renderJoin(which) {
  const r = which === 'restaurant';
  if (!r && which !== 'livreur') { location.hash = '#/account'; return; }
  const kind = r ? 'RESTAURANT' : 'COURIER';
  const space = r ? '#/pro/restaurant' : '#/pro/livreur';
  // Candidature déjà envoyée depuis ce téléphone : on en suit la réponse dans l'espace pro.
  if (joinSaved()[kind]) { location.hash = space; return; }
  chrome('nonav');
  const origin = store.get('we_origin', null);
  const profile = store.get('we_profile', {});
  let city = origin && origin.city === 'bobo' ? 'bobo' : 'ouaga';
  let vehicle = 'MOTO';
  let plan = null;
  let spot = null;
  let sending = false;

  const field = (id, label, control, hint) => el('div', { class: 'field' }, el('label', { for: id }, label), control, hint ? el('div', { class: 'hint', text: hint }) : null);
  const input = (id, props) => el('input', { id, name: id, ...props });
  const choice = (options, current, onPick, label, cls = 'seg') => {
    const box = el('div', { class: cls, role: 'group', 'aria-label': label, style: cls === 'seg' ? `grid-template-columns:repeat(${options.length},1fr)` : null });
    const paint = (value) => fill(box, options.map(([key, ...content]) => el('button', {
      type: 'button', class: key === value ? 'on' : '', 'aria-pressed': String(key === value), onclick: () => { onPick(key); paint(key); },
    }, content)));
    paint(current);
    return box;
  };
  const check = (name, text) => el('label', { class: 'join-check' }, el('input', { type: 'checkbox', name, required: true }), el('span', { text }));

  // Abonnement souhaité (facultatif) : mêmes offres que l'écran « Abonnements ».
  const offers = (r ? RP : LP).map((p) => ({ key: p.n.toUpperCase(), name: p.n, price: p.p[0], terms: r ? `Commission ${p.c}` : `Vous gardez ${p.c}`, best: p.best }));
  const plansBox = el('div', { class: 'join-plans', role: 'radiogroup', 'aria-label': 'Abonnement souhaité' });
  const paintPlans = () => fill(plansBox, [{ key: null, name: 'Je verrai avec Winged Eats', terms: r ? 'Sans abonnement : commission 15 %' : 'On en parle à l’appel' }, ...offers].map((o) => el('button', {
    type: 'button', role: 'radio', 'aria-checked': String(plan === o.key), class: plan === o.key ? 'on' : '',
    onclick: () => { plan = o.key; paintPlans(); },
  }, el('span', { class: 'rd', 'aria-hidden': 'true' }),
  el('span', { class: 'grow' }, el('b', { text: o.name }), o.best ? el('span', { class: 'bdg plan-pro mini', text: 'Le plus choisi' }) : null, el('span', { class: 'm', text: o.terms })),
  o.price ? el('span', { class: 'pr' }, fmtF(o.price), el('small', { text: ' / mois' })) : null)));
  paintPlans();

  // Position du restaurant (facultative) : utile si l'on remplit le formulaire sur place.
  const spotNote = el('div', { class: 'hint', text: 'Facultatif. Sinon, Winged Eats placera votre restaurant sur la carte avec vous.' });
  const spotBtn = el('button', { class: 'btn lt', type: 'button' }, I('loc'), 'Je suis au restaurant : enregistrer sa position');
  spotBtn.onclick = () => {
    if (!navigator.geolocation) { spotNote.textContent = 'Position indisponible sur ce téléphone.'; return; }
    spotBtn.disabled = true;
    spotNote.textContent = 'Recherche de la position…';
    navigator.geolocation.getCurrentPosition((p) => {
      spot = { latitude: p.coords.latitude, longitude: p.coords.longitude };
      spotBtn.disabled = false;
      fill(spotBtn, I('check'), 'Position du restaurant enregistrée');
      spotBtn.classList.add('done');
      spotNote.textContent = `Précision : environ ${Math.max(5, Math.round(p.coords.accuracy || 0))} m. Touchez à nouveau pour la remplacer.`;
    }, () => { spotBtn.disabled = false; spotNote.textContent = 'Position refusée. Ce n’est pas grave : Winged Eats la placera avec vous.'; },
    { enableHighAccuracy: true, timeout: 15000 });
  };

  const errorSlot = el('div', { role: 'alert' });
  const submit = el('button', { class: 'btn', type: 'submit' }, 'Envoyer ma candidature');
  const steps = ['Vous envoyez ce formulaire (2 minutes).', 'Winged Eats vous appelle et vérifie vos informations.',
    r ? 'Votre code arrive dans l’application : vous ajoutez vos plats et ouvrez.' : 'Votre code arrive dans l’application : vous livrez.'];
  const form = el('form', {
    class: 'join-form',
    onsubmit: async (e) => {
      e.preventDefault();
      if (sending) return;
      const f = e.target.elements;
      const tel = normTel(f.phone.value);
      if (!tel) { fill(errorSlot, alertBox(TEL_HELP)); f.phone.focus(); return; }
      const body = { kind, phone: tel, city, plan, consent: f.consent.checked, message: f.message.value.trim() || null };
      if (r) {
        Object.assign(body, { name: f.name.value, contact_name: f.contact.value, category: f.category.value, quartier: f.quartier.value, address_hint: f.hint.value }, spot || {});
      } else {
        Object.assign(body, { name: f.name.value, vehicle, quartier: f.quartier.value.trim() || null, documents: f.documents.checked });
      }
      sending = true;
      submit.disabled = true;
      submit.textContent = 'Envoi…';
      fill(errorSlot);
      try {
        const sent = await api('/applications', { method: 'POST', body });
        const saved = store.set('we_join', { ...joinSaved(), [kind]: { token: sent.token, id: sent.id, name: body.name.trim(), at: new Date().toISOString() } });
        toast(saved ? 'Candidature envoyée' : 'Candidature envoyée. Winged Eats vous appellera.', 'check');
        location.hash = saved ? space : '#/account';
      } catch (err) {
        fill(errorSlot, alertBox(err.message));
        errorSlot.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
        sending = false;
        submit.disabled = false;
        submit.textContent = 'Envoyer ma candidature';
      }
    },
  },
  el('div', { class: 'join-sec', text: r ? 'Votre restaurant' : 'Vous' }),
  r ? [
    field('name', 'Nom du restaurant', input('name', { required: true, maxlength: 80, placeholder: 'Ex. Maquis Wend Kuni', autocomplete: 'organization' })),
    field('category', 'Type de cuisine', el('select', { id: 'category', name: 'category', required: true },
      el('option', { value: '', text: 'Choisir…' }), JOIN_CATEGORIES.map((c) => el('option', { value: c, text: c })))),
  ] : field('name', 'Nom et prénom', input('name', { required: true, maxlength: 60, autocomplete: 'name', value: profile.name || '', placeholder: 'Ex. Moussa Kaboré' })),
  el('div', { class: 'field' }, el('label', { text: 'Ville' }), choice([['ouaga', 'Ouagadougou'], ['bobo', 'Bobo-Dioulasso']], city, (v) => { city = v; }, 'Ville')),
  r ? [
    field('quartier', 'Quartier', input('quartier', { required: true, maxlength: 60, placeholder: 'Ex. Dassasgho' })),
    field('hint', 'Repère pour vous trouver', input('hint', { required: true, maxlength: 200, placeholder: 'Ex. Face à la pharmacie, portail bleu' })),
    el('div', { class: 'field' }, spotBtn, spotNote),
  ] : [
    field('quartier', 'Votre quartier (facultatif)', input('quartier', { maxlength: 60, placeholder: 'Ex. Gounghin' }), 'Pour vous proposer des courses près de chez vous.'),
    el('div', { class: 'field' }, el('label', { text: 'Votre véhicule' }),
      choice([['MOTO', vehicleTop('MOTO'), el('span', { text: 'Moto' })], ['CAR', vehicleTop('CAR'), el('span', { text: 'Voiture' })]], vehicle, (v) => { vehicle = v; }, 'Véhicule', 'join-veh')),
    check('documents', 'J’ai une pièce d’identité valide et un permis de conduire. Je les montrerai à Winged Eats.'),
  ],
  el('div', { class: 'join-sec', text: 'Vous joindre' }),
  r ? field('contact', 'Nom du responsable', input('contact', { required: true, maxlength: 60, autocomplete: 'name', value: profile.name || '', placeholder: 'Ex. Awa Sawadogo' })) : null,
  field('phone', 'Téléphone', telInput({ id: 'phone', name: 'phone', required: true, value: profile.phone || '' }), 'Winged Eats vous appelle à ce numéro. 8 chiffres, avec ou sans +226.'),
  el('div', { class: 'join-sec' }, 'Abonnement souhaité', el('a', { class: 'join-more', href: r ? '#/abonnement/r' : '#/abonnement/l' }, 'Détail des offres')),
  plansBox,
  el('div', { class: 'hint', text: 'Rien à payer maintenant : vous en parlez avec Winged Eats à l’appel. Tarifs indicatifs pendant la phase de test.' }),
  field('message', 'Un mot pour nous (facultatif)', input('message', { maxlength: 300, placeholder: r ? 'Ex. horaires, spécialités, nombre de plats' : 'Ex. vos disponibilités' })),
  check('consent', 'J’accepte que Winged Eats m’appelle pour vérifier ma candidature. Ces informations ne servent qu’à mon inscription.'),
  errorSlot,
  el('div', { class: 'join-submit' }, submit));

  setView(topbar(r ? 'Inscrire mon restaurant' : 'Devenir livreur', { back: '#/account' }),
    el('div', { class: 'pad' },
      el('section', { class: 'join-hero' },
        el('div', { class: r ? 'join-art r' : 'join-art' }, r ? I('store') : vehicleTop('MOTO')),
        el('h1', { text: r ? 'Vendez sur Winged Eats' : 'Livrez avec Winged Eats' }),
        el('p', { text: r ? 'Recevez les commandes de votre quartier sur votre téléphone : livrées par nos livreurs ou retirées au comptoir.'
          : 'Acceptez les courses près de chez vous, à moto ou en voiture, et suivez vos gains chaque jour.' }),
        el('ol', { class: 'join-steps' }, steps.map((t, i) => el('li', null, el('b', { text: String(i + 1) }), el('span', { text: t }))))),
      form));
}

// ---------------------------------------------------------------------
// Espace pro : restaurateur et livreur, dans la même application
// ---------------------------------------------------------------------

// Code restaurateur ou livreur enregistré sur ce téléphone.
const hasProCode = (key) => { try { return Boolean(localStorage.getItem(key)); } catch { return false; } };

// pro.js et pro.css ne sont chargés que lorsqu'un professionnel ouvre son espace (léger en 3G).
let proLoading = null;
function loadPro() {
  if (window.WEPro) return Promise.resolve(window.WEPro);
  if (proLoading) return proLoading;
  proLoading = new Promise((resolve, reject) => {
    const css = el('link', { rel: 'stylesheet', href: 'pro.css?v=20' });
    const script = el('script', { src: 'pro.js?v=20' });
    script.onload = () => resolve(window.WEPro);
    script.onerror = () => { proLoading = null; script.remove(); css.remove(); reject(new Error('Espace pro indisponible : vérifiez votre connexion puis réessayez.')); };
    document.head.append(css, script);
  });
  return proLoading;
}

async function renderPro(kind, alive) {
  const space = { restaurant: 'restaurant', livreur: 'courier' }[kind];
  if (!space) { location.hash = '#/account'; return; }
  chrome('bare');
  document.body.classList.add('pro-mode');
  onCleanup(() => document.body.classList.remove('pro-mode'));
  const box = el('div', { class: space === 'courier' ? 'pro pro-c' : 'pro pro-r' },
    el('div', { class: 'pad' }, el('div', { class: 'skel', style: 'height:180px;margin-top:30px' })));
  setView(box);
  try {
    const pro = await loadPro();
    if (!alive()) return;
    box.replaceChildren();
    pro[space].mount(box);
    // En quittant l'espace pro : plus d'actualisation ni de GPS.
    onCleanup(() => pro[space].stop());
  } catch (e) {
    if (alive()) setView(topbar('Espace pro', { back: '#/account' }), el('div', { class: 'pad' }, alertBox(e.message)));
  }
}

// Photo du client (facultative) : recadrée en carré de 256 px et gardée sur ce téléphone seulement.
function readSquarePhoto(file, size = 256) {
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
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible')); };
    img.src = url;
  });
}
function clientAvatar(ini) {
  const photo = store.get('we_avatar', null);
  const pick = el('input', {
    type: 'file', accept: 'image/*', hidden: true,
    onchange: async (e) => {
      const file = e.currentTarget.files && e.currentTarget.files[0];
      if (!file) return;
      try { store.set('we_avatar', await readSquarePhoto(file)); toast('Photo enregistrée sur ce téléphone'); renderAccount(); }
      catch { toast('Cette image ne peut pas être lue', 'info'); }
    },
  });
  const open = () => openSheet((close) => [
    el('div', { class: 'grab' }), el('h2', { text: 'Votre photo' }),
    el('p', { class: 'm', text: 'Facultative. Elle reste sur ce téléphone : elle n’est envoyée à personne.' }),
    el('button', { class: 'btn', type: 'button', onclick: () => { close(); pick.click(); } }, photo ? 'Changer la photo' : 'Choisir une photo'),
    photo ? el('button', { class: 'btn lt', type: 'button', style: 'margin-top:8px;color:var(--red2)', onclick: () => { close(); store.remove('we_avatar'); renderAccount(); } }, 'Retirer la photo') : null,
    el('button', { class: 'btn lt', type: 'button', style: 'margin-top:8px', onclick: close }, 'Fermer'),
  ], { label: 'Votre photo' });
  return [el('button', { class: 'av me', type: 'button', 'aria-label': photo ? 'Changer votre photo' : 'Ajouter votre photo', onclick: open },
    photo ? el('img', { src: photo, alt: '' }) : (ini || I('user')), el('span', { class: 'cam', 'aria-hidden': 'true' }, '+')), pick];
}

function renderAccount() {
  chrome('nav', 'account');
  const profile = store.get('we_profile', {});
  const origin = store.get('we_origin', null);
  const ini = (profile.name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const row = (ic, title, sub, onclick, right) => el('button', { type: 'button', onclick }, I(ic), el('span', { class: 'grow' }, title, sub ? [el('br'), el('span', { class: 'm', text: sub })] : null), right || I('right'));
  setView(
    el('div', { class: 'pad fl sp', style: 'padding-top:calc(20px + env(safe-area-inset-top))' },
      el('div', null, el('div', { style: 'font:800 24px Inter,sans-serif;letter-spacing:-.02em', text: profile.name || 'Bienvenue' }),
        el('div', { class: 'm', text: currentUser?.email || profile.phone || 'Restaurants et favoris' })),
      clientAvatar(ini)),
    el('div', { class: 'list', style: 'margin-top:6px' },
      currentUser
        ? row('user', 'Se déconnecter', currentUser.email, async () => {
          try {
            const { error } = await window.WEAuth.signOut({ scope: 'local' });
            if (error) { toast(authMessage(error), 'info'); return; }
            currentUser = null;
            renderAccount();
          } catch { toast('Déconnexion impossible. Vérifiez votre réseau.', 'info'); }
        })
        : row('user', 'Se connecter', 'Avec votre adresse e-mail', () => { location.hash = '#/connexion'; }),
      row('pin', 'Ville', origin ? `${cityOf(origin).name} · ${origin.label}` : 'Non choisie', () => zoneSheet((origin && origin.city) || 'ouaga'), el('span', { class: 'chip', style: 'font-size:11px', text: 'Changer' })),
      row('globe', 'Langue', 'Français · Mooré et Dioula bientôt', () => infoSheet('Langue', [['Français', 'Langue actuelle de l’application.'], ['Mooré', 'Traduction en préparation.'], ['Dioula', 'Traduction en préparation.']])),
      row('bag', 'Mes commandes', (() => {
        const n = Object.keys(store.get('we_orders', {})).length;
        return n ? `${n} commande${n > 1 ? 's' : ''} passée${n > 1 ? 's' : ''} sur cet appareil · suivi et historique` : 'Suivi et historique de vos commandes';
      })(), () => { location.hash = '#/orders'; }),
      row('heart', 'Mes favoris', 'Restaurants enregistrés sur cet appareil', () => { location.hash = '#/favorites'; }),
      el('div', { class: 'pro-section', text: 'Espace pro' }),
      row('store', 'Mon restaurant', hasProCode('we_partner_code') ? 'Connecté · commandes et menu de votre restaurant'
        : joinSaved().RESTAURANT ? 'Candidature envoyée · voir la réponse' : 'Se connecter, ou inscrire votre restaurant', () => { location.hash = '#/pro/restaurant'; }),
      row('moto', 'Livrer avec Winged Eats', hasProCode('we_courier_code') ? 'Connecté · courses près de vous'
        : joinSaved().COURIER ? 'Candidature envoyée · voir la réponse' : 'Se connecter, ou devenir livreur', () => { location.hash = '#/pro/livreur'; }),
      el('div', { class: 'pro-section', text: 'Aide et informations' }),
      INFO_ROWS.map(([slug, ic, title, sub]) => row(ic, title, sub, () => { location.hash = `#/infos/${slug}`; }))),
    el('div', { class: 'fl', style: 'justify-content:center;gap:8px;margin:24px 0 8px' }, logo(28), el('b', { class: 'unb', text: 'Winged Eats' })),
    el('p', { class: 'm', style: 'text-align:center', text: `Ouagadougou · Bobo-Dioulasso · version ${appConfig.version || 'test'}` }));
}
// ---------------------------------------------------------------------
// Aide et informations : aide, compte, communication, confidentialité, accessibilité, conditions,
// à propos, entreprise. Les textes sont dans legal.js, chargé à la demande (#/infos/…).
// ---------------------------------------------------------------------
const INFO_ROWS = [
  ['aide', 'help', 'Aide', 'Commander, suivre, payer, régler un problème'],
  ['compte', 'user', 'Gérer le compte Winged Eats', 'Vos informations, effacer vos données'],
  ['communication', 'bell', 'Communication', 'Notifications, messages et appels'],
  ['confidentialite', 'lock', 'Confidentialité', 'Vos données et vos droits'],
  ['accessibilite', 'eye', 'Accessibilité', 'Une application utilisable par tous'],
  ['conditions', 'doc', 'Conditions d’utilisation', 'Règles pour les clients et les partenaires'],
  ['a-propos', 'info', 'À propos', 'Winged Eats, version, crédits'],
  ['entreprise', 'store', 'Informations sur l’entreprise', 'Mentions légales'],
];
// Effacer les données de ce téléphone (côté client ; les espaces pro gardent leur code).
async function clearDeviceData() {
  if (!(await confirmSheet({ title: 'Effacer les données ?', text: 'Adresse, panier, favoris, liste de commandes, photo et préférences seront supprimés de ce téléphone.', ok: 'Tout effacer' }))) return;
  if (currentUser && window.WEAuth) {
    try {
      const { error } = await window.WEAuth.signOut({ scope: 'local' });
      if (error) { toast(authMessage(error), 'info'); return; }
      currentUser = null;
    } catch { toast('Déconnexion impossible. Vérifiez votre réseau.', 'info'); return; }
  }
  ['we_origin', 'we_cart', 'we_orders', 'we_order_meta', 'we_profile', 'we_favs', 'we_recent', 'we_intro_seen', 'we_avatar', 'we_recent_zones', 'we_join', 'we_order_keys', 'we_order_cache', 'we_rate_asked', 'we_rate_later', 'we_celebrated'].forEach((k) => store.remove(k));
  // Conversations du client avec ses livreurs (messages vus, en attente, notifications).
  try { Object.keys(localStorage).filter((k) => k.startsWith('we_talk_') && k.includes('_api_orders_')).forEach((k) => localStorage.removeItem(k)); } catch { /* navigation privée */ }
  cache.clear(); closeAllSheets(); location.hash = '#/'; route();
}
let legalLoading = null;
function loadLegal() {
  if (window.WELegal) return Promise.resolve(window.WELegal);
  if (legalLoading) return legalLoading;
  legalLoading = new Promise((resolve, reject) => {
    const script = el('script', { src: 'legal.js?v=2' });
    script.onload = () => resolve(window.WELegal);
    script.onerror = () => { legalLoading = null; script.remove(); reject(new Error('Page indisponible : vérifiez votre connexion puis réessayez.')); };
    document.head.append(script);
  });
  return legalLoading;
}
// {contact}, {societe}, {version} dans les textes ; ce qui manque encore s'affiche « à compléter ».
function legalText(lg, text) {
  const c = lg.COMPANY;
  const todo = (t) => el('span', { class: 'todo', text: t });
  return String(text).split(/(\{contact\}|\{societe\}|\{version\})/).map((part) => {
    if (part === '{contact}') {
      const bits = [c.email ? el('a', { href: `mailto:${c.email}`, text: c.email }) : null, c.phone ? el('a', { href: `tel:${String(c.phone).replace(/[^0-9+]/g, '')}`, text: c.phone }) : null].filter(Boolean);
      return ['l’assistance Winged Eats (', bits.length ? bits.flatMap((x, i) => (i ? [' · ', x] : [x])) : todo('coordonnées à compléter'), ')'];
    }
    if (part === '{societe}') return c.name || ['la société qui édite Winged Eats (', todo('raison sociale à compléter'), ')'];
    if (part === '{version}') return `Version ${appConfig.version || 'test'}`;
    return part;
  });
}
function legalAction(name) {
  if (name === 'clear-device') return el('button', { class: 'btn lt legal-btn', type: 'button', onclick: clearDeviceData }, 'Effacer les données de ce téléphone');
  if (name === 'notifications') {
    const p = 'Notification' in window ? Notification.permission : 'unsupported';
    const text = { granted: 'autorisées', denied: 'refusées (à réautoriser dans les réglages)', default: 'pas encore demandées', unsupported: 'non disponibles sur ce navigateur' }[p] || p;
    return el('p', { class: 'legal-state' }, I('bell'), el('span', { text: `Sur ce téléphone : notifications ${text}.` }));
  }
  if (name === 'motion') {
    return el('p', { class: 'legal-state' }, I('info'), el('span', { text: calm() ? 'Sur ce téléphone : animations réduites (réglage du téléphone).' : 'Sur ce téléphone : animations normales. Pour les réduire, activez « Réduire les animations » dans les réglages d’accessibilité du téléphone.' }));
  }
  return null;
}
async function renderInfos(slug, alive) {
  chrome('nonav');
  const head = (title, back) => topbar(title, { back });
  setView(head('Aide et informations', '#/account'), el('div', { class: 'pad' }, el('div', { class: 'skel', style: 'height:140px;margin-top:20px' })));
  let lg;
  try { lg = await loadLegal(); } catch (e) {
    if (!alive()) return;
    return setView(head('Aide et informations', '#/account'), el('div', { class: 'pad' }, alertBox(e.message), el('button', { class: 'btn', type: 'button', style: 'margin-top:12px', onclick: () => route() }, 'Réessayer')));
  }
  if (!alive()) return;
  const page = slug && lg.PAGES.find((x) => x.slug === slug);
  if (!page) {
    return setView(head('Aide et informations', '#/account'),
      el('div', { class: 'list legal-index' }, INFO_ROWS.map(([s, ic, title, sub]) => el('button', { type: 'button', onclick: () => { location.hash = `#/infos/${s}`; } },
        I(ic), el('span', { class: 'grow' }, title, el('br'), el('span', { class: 'm', text: sub })), I('right')))));
  }
  const T = (t) => legalText(lg, t);
  setView(head(page.title, '#/infos'),
    el('article', { class: 'pad legal' },
      el('p', { class: 'legal-date', text: `Mise à jour : ${lg.UPDATED}` }),
      page.intro ? el('p', { class: 'legal-intro' }, T(page.intro)) : null,
      page.sections.map((s) => el('section', null,
        el('h2', { text: s.h }),
        (s.p || []).map((x) => el('p', null, T(x))),
        s.list ? el('ul', null, s.list.map((x) => el('li', null, T(x)))) : null,
        s.qa ? el('dl', { class: 'legal-qa' }, s.qa.map(([q, a]) => [el('dt', null, T(q)), el('dd', null, T(a))])) : null,
        s.fields ? el('dl', { class: 'legal-fields' }, s.fields.map(([label, key]) => [el('dt', { text: label }), el('dd', null, lg.COMPANY[key] || el('span', { class: 'todo', text: 'à compléter' }))])) : null,
        (s.note || []).map((x) => el('p', null, T(x))),
        s.action ? legalAction(s.action) : null)),
      el('p', { class: 'legal-foot', text: `Winged Eats · version ${appConfig.version || 'test'}` })));
}

// ---------------------------------------------------------------------
// Routage
// ---------------------------------------------------------------------

let routeSeq = 0;
let navCount = -1;
let cleanups = [];
let navShown = false;
function onCleanup(fn) { cleanups.push(fn); }

function chrome(mode, section) {
  document.body.classList.toggle('nonav', mode === 'nonav');
  document.body.classList.toggle('bare', mode === 'bare');
  const nav = document.getElementById('nb');
  nav.classList.toggle('search-compact', section === 'search');
  if (mode === 'nav' && !navShown) {
    navShown = true;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const finish = (event) => {
        if (event.target !== nav || event.animationName !== 'nav-enter') return;
        nav.classList.remove('entering');
        nav.removeEventListener('animationend', finish);
        nav.removeEventListener('animationcancel', finish);
      };
      nav.addEventListener('animationend', finish);
      nav.addEventListener('animationcancel', finish);
      nav.classList.add('entering');
    }
  }
  document.querySelectorAll('#nb a').forEach((a) => {
    const on = a.dataset.s === section;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  // Panier flottant sur les écrans avec la barre de navigation (pas sur le panier lui-même).
  miniCartAllowed = mode === 'nav' && section !== 'cart';
  updateCartBadge();
}

// ---------------------------------------------------------------------
// Mouvements : passage d'une page à l'autre, commande envoyée, livraison fêtée…
// ---------------------------------------------------------------------
// Page suivante : elle arrive de la droite (en avant) ou de la gauche (retour), comme dans une
// application ; entre les onglets du bas, un fondu. Ouverture d'un restaurant : la photo de sa carte
// s'agrandit jusqu'en haut de sa page. Navigateurs sans « View Transitions » : affichage direct.
const TAB_PAGES = ['', 'map', 'search', 'favorites', 'account'];
const navTrail = [];
function navDirection(hash) {
  const h = hash || '#/';
  const last = navTrail[navTrail.length - 1];
  if (h === last) return 'same';
  const back = navTrail.length >= 2 && h === navTrail[navTrail.length - 2];
  if (back) navTrail.pop();
  else { navTrail.push(h); if (navTrail.length > 60) navTrail.shift(); }
  if (!last) return 'first';
  // Onglets de la barre du bas : toujours un fondu, même en revenant à l'onglet d'avant.
  const tab = (x) => TAB_PAGES.includes(x.replace(/^#/, '').replace(/^[/]/, '').split('/')[0]);
  if (tab(last) && tab(h)) return 'tab';
  return back ? 'back' : 'forward';
}
let heroPick = null;
let heroCover = null;
document.addEventListener('click', (e) => {
  const link = e.target.closest && e.target.closest('a[href^="#/r/"]');
  const card = link && link.closest('.rc');
  const cover = card && card.querySelector('.ft');
  heroPick = cover ? { id: Number(link.getAttribute('href').split('/')[2]), node: cover, t: performance.now() } : null;
}, true);
const canSlide = (dir) => Boolean(document.startViewTransition) && ['forward', 'back', 'tab'].includes(dir) && !calm()
  && !document.getElementById('launch-screen') && !document.querySelector('.space-veil, .order-ok');
function pageTransition(dir, a, b, update) {
  const root = document.documentElement;
  const hero = dir === 'forward' && a === 'r' && heroPick && heroPick.id === Number(b) && performance.now() - heroPick.t < 1500 && heroPick.node.isConnected ? heroPick.node : null;
  heroPick = null;
  if (hero) hero.style.viewTransitionName = 'hero';
  heroCover = hero;
  root.dataset.vt = dir;
  let shown;
  const t = document.startViewTransition(() => { shown = update(); heroCover = null; });
  const end = () => { delete root.dataset.vt; document.querySelectorAll('.hero-skel').forEach((n) => { n.style.viewTransitionName = ''; }); };
  t.finished.then(end, end);
  t.ready.catch(() => {});
  return t.updateCallbackDone.then(() => shown, () => shown);
}
// Page du restaurant en cours de chargement : sa photo est déjà là, à la place du gris.
function heroSkeleton() {
  if (!heroCover) return null;
  const n = heroCover.cloneNode(true);
  n.querySelectorAll('.tag, .heart, .rlogo, button').forEach((x) => x.remove());
  n.classList.add('hero-skel');
  n.style.height = '220px';
  n.style.viewTransitionName = 'hero';
  return n;
}
// Accueil : les blocs et les cartes apparaissent l'un après l'autre.
function cascade(rootEl) {
  if (calm() || document.getElementById('launch-screen')) return;
  let k = 0;
  for (const block of rootEl.children) {
    if (k > 14) break;
    const cards = [...block.querySelectorAll('.rc, .deal, .cat')].slice(0, 6);
    if (cards.length) {
      cards.forEach((c) => { c.classList.add('casc'); c.style.setProperty('--k', String(k)); k += 0.6; });
    } else {
      block.classList.add('casc');
      block.style.setProperty('--k', String(k));
      k += 1;
    }
  }
}
// Commande envoyée : coche qui se dessine, puis le suivi apparaît dessous.
function orderDone() {
  if (calm()) return;
  const badge = el('div', { class: 'ok-badge' });
  badge.innerHTML = '<svg viewBox="0 0 52 52" aria-hidden="true"><circle class="ok-c" cx="26" cy="26" r="23"/><path class="ok-p" d="M15 27l7 7 15-16"/></svg>';
  for (let i = 0; i < 8; i += 1) badge.append(el('i', { class: 'ok-dot', style: `--a:${i * 45}deg` }));
  const node = el('div', { class: 'order-ok', role: 'status' }, badge, el('b', { text: 'Commande envoyée !' }), el('p', { text: 'Le restaurant la reçoit à l’instant.' }));
  document.body.append(node);
  setTimeout(() => { node.classList.add('leaving'); setTimeout(() => node.remove(), 450); }, 1500);
}
// Livraison terminée : confettis aux couleurs de l'application.
function confetti() {
  if (calm()) return;
  const box = el('div', { class: 'confetti', 'aria-hidden': 'true' });
  const colors = ['#D6F24A', '#F6B21B', '#E0362A', '#FFFFFF', '#2FA463'];
  for (let i = 0; i < 40; i += 1) {
    box.append(el('i', { style: `left:${(Math.random() * 100).toFixed(1)}%;background:${colors[i % colors.length]};--x:${Math.round((Math.random() * 2 - 1) * 90)}px;--r:${Math.round(Math.random() * 720 - 360)}deg;animation-delay:${(Math.random() * 0.3).toFixed(2)}s;animation-duration:${(1.5 + Math.random() * 0.9).toFixed(2)}s` }));
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3000);
}
// Heure d'arrivée : quand les minutes changent, le texte défile vers le haut.
function setEta(node, text) {
  if (!node || node.textContent === text) return;
  node.textContent = text;
  if (calm()) return;
  node.classList.remove('roll');
  void node.offsetWidth;
  node.classList.add('roll');
}

// ---------------------------------------------------------------------
// Passage d'un espace à l'autre : client ↔ livreur ↔ restaurateur
// ---------------------------------------------------------------------
// Un voile aux couleurs de l'espace s'ouvre en cercle depuis le doigt, l'icône de l'espace apparaît
// avec ses ondes, puis le nouvel espace s'ouvre dans une fenêtre arrondie qui s'agrandit (comme à
// l'ouverture de l'application). Le voile reste le temps que l'espace pro se charge.
const SPACES = {
  courier: { title: 'Espace livreur', sub: 'Vos courses, près de vous', icon: 'moto' },
  restaurant: { title: 'Mon restaurant', sub: 'Commandes et menu', icon: 'store' },
  client: { title: null, sub: 'Mode client', icon: null },
};
// Abonnements et inscriptions : pages de passage, elles ne changent pas d'espace.
const spaceOf = (a, b) => (a === 'pro' ? ({ livreur: 'courier', restaurant: 'restaurant' }[b] || null) : ['abonnement', 'inscription', 'infos'].includes(a) ? null : 'client');
let currentSpace = null;
let lastTap = null;
document.addEventListener('pointerdown', (e) => { lastTap = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { capture: true, passive: true });
function spaceVeil(space) {
  document.querySelectorAll('.space-veil').forEach((n) => n.remove());
  if (document.getElementById('launch-screen') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const s = SPACES[space];
  const tap = lastTap && performance.now() - lastTap.t < 1500 ? lastTap : { x: innerWidth / 2, y: innerHeight / 2 };
  const r = Math.ceil(Math.hypot(Math.max(tap.x, innerWidth - tap.x), Math.max(tap.y, innerHeight - tap.y)));
  const node = el('div', { class: `space-veil sv-${space}`, role: 'status', style: `--x:${Math.round(tap.x)}px;--y:${Math.round(tap.y)}px;--r:${r}px` },
    el('span', { class: 'sv-hole', 'aria-hidden': 'true' }),
    el('div', { class: 'sv-content' },
      el('div', { class: 'sv-mark', 'aria-hidden': 'true' },
        el('span', { class: 'sv-rings' }, [0, 1, 2].map((i) => el('span', { class: 'sv-ring', style: `--i:${i}` }))),
        s.icon ? el('span', { class: 'sv-icon' }, I(s.icon)) : el('span', { class: 'sv-icon sv-logo' }, logo(84))),
      s.title ? el('div', { class: 'sv-title', text: s.title }) : el('div', { class: 'sv-title' }, el('b', { text: 'Winged' }), ' ', el('span', { text: 'Eats' })),
      el('p', { text: s.sub })));
  document.body.append(node);
  const started = performance.now();
  let done = false;
  // Entrée (0,45 s) et un court temps de pose, puis ouverture vers le nouvel espace (0,6 s).
  const ready = () => {
    if (done) return;
    done = true;
    setTimeout(() => { node.classList.add('leaving'); setTimeout(() => node.remove(), 650); }, Math.max(0, 750 - (performance.now() - started)));
  };
  return { ready };
}

function route() {
  const token = ++routeSeq;
  const alive = () => token === routeSeq;
  const [a, b] = (location.hash.replace(/^#\/?/, '') || '').split('/').filter(Boolean);
  const dir = navDirection(location.hash);
  const space = spaceOf(a, b);
  const veil = space && currentSpace && space !== currentSpace ? spaceVeil(space) : null;
  if (space) currentSpace = space;
  if (!veil) return canSlide(dir) ? pageTransition(dir, a, b, () => enterRoute(a, b, alive)) : enterRoute(a, b, alive);
  // Changement d'espace : le voile couvre d'abord l'écran quitté, puis le nouvel espace s'installe
  // dessous ; le voile s'ouvre quand il est prêt (espace pro chargé).
  return new Promise((r) => setTimeout(r, 430)).then(() => {
    if (!alive()) { veil.ready(); return undefined; }
    const shown = enterRoute(a, b, alive);
    Promise.race([Promise.resolve(shown).catch(() => {}), new Promise((r) => setTimeout(r, space === 'client' ? 1200 : 8000))]).then(veil.ready);
    return shown;
  });
}

function enterRoute(a, b, alive) {
  if (mapReturn && location.hash !== mapReturn.route && location.hash !== `#/p/${encodeURIComponent(mapReturn.selectedId)}`) clearMapReturn();
  cleanups.forEach((fn) => { try { fn(); } catch { /* rien */ } });
  cleanups = [];
  closeAllSheets();
  window.scrollTo({ top: 0, behavior: 'instant' });
  // Écran affiché : sur les grands écrans, les formulaires restent en colonne lisible au centre.
  document.body.dataset.view = a || 'home';
  syncLiveTalk(a, b);
  return showRoute(a, b, alive);
}

function showRoute(a, b, alive) {
  if (a === 'r' && b) return renderRestaurant(Number(b), alive);
  if (a === 'p' && b) return renderPlace(decodeURIComponent(b), alive);
  if (a === 'cart') return renderCart(alive);
  if (a === 'order' && b) return renderOrder(Number(b), alive);
  if (a === 'orders') return renderOrders(alive);
  if (a === 'favorites') return renderFavorites(alive);
  if (a === 'search') return renderSearch(alive);
  if (a === 'quartiers') return renderNeighborhoods(alive);
  if (a === 'map') return renderMap(alive, b ? decodeURIComponent(b) : null);
  if (a === 'offres') return renderOffres(alive);
  if (a === 'account') return renderAccount();
  if (a === 'pro') return renderPro(b, alive);
  if (a === 'inscription') return renderJoin(b);
  if (a === 'infos') return renderInfos(b, alive);
  if (a === 'connexion') return renderSignIn();
  if (a === 'livreur') return renderRider();
  if (a === 'abonnement') return renderSubscription(b === 'l' ? 'l' : 'r');
  if (a === 'login') return renderLogin();
  return renderHome(alive);
}

// L'application remet elle-même chaque écran en haut : sans cela, Safari (iPhone) restaure l'ancienne
// position de défilement à la réouverture, puis la page saute.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
document.querySelectorAll('#nb a').forEach((a) => a.prepend(I(a.dataset.i)));
window.addEventListener('hashchange', () => {
  navCount += 1;
  introActive = false;
  if (configReady) route(); else showBootLoading();
});
navCount = 0;
(async function boot() {
  const launch = document.getElementById('launch-screen');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  main.inert = true;
  const finishLaunch = () => {
    launch.classList.add('leaving');
    setTimeout(() => { launch.remove(); main.inert = false; }, reducedMotion ? 0 : 750);
  };
  // Écran d'ouverture : 3 s d'animation (icône, ondes, nom, accroche), puis 0,75 s de sortie.
  setTimeout(finishLaunch, reducedMotion ? 0 : 3000);
  introActive = !store.get('we_intro_seen', false) && ['', '#/', '#/login'].includes(location.hash);
  if (introActive) renderWelcome(true); else showBootLoading();
  loadGoogleConfig().then(() => {
    if (configReady && !introActive && !passwordRecovery && ['', '#/', '#/offres'].includes(location.hash)) route();
  });
  if (window.WEAuth) {
    try {
      const { data, error } = await Promise.race([
        window.WEAuth.getSession(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Délai dépassé')), 5000)),
      ]);
      currentUser = data.session?.user || null;
      if (error) authError = 'Le lien de connexion ou de réinitialisation est invalide ou expiré.';
    } catch { authError = 'La connexion est momentanément indisponible.'; }
  }
  configReady = true;
  if (passwordRecovery && currentUser) { introActive = false; renderNewPassword(); }
  else if (passwordRecovery) { introActive = false; authError = 'Le lien de réinitialisation est invalide ou expiré.'; renderSignIn(); }
  else if (currentUser) {
    introActive = false;
    store.set('we_intro_seen', true);
    clearAuthCallbackUrl();
    route();
  } else if (!introActive) route();
  // Application installable (PWA) : l'interface reste disponible hors connexion.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* navigation privée, http… */ });
}());
