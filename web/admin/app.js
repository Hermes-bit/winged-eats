'use strict';

// Administration Winged Eats : tri des fiches Google Maps.
// Chaque fiche arrive avec le diagnostic du serveur (visible, à vérifier, écartée) ; l'administrateur
// la valide, la masque, corrige sa catégorie ou indique son quartier. Les décisions sont enregistrées
// par le serveur dans server/curation.json (identifiant Google + choix, aucune donnée Google).

const server = location.hostname.endsWith('github.io') ? 'https://winged-eats-1.onrender.com/api' : '/api';
const $ = (selector) => document.querySelector(selector);
let token = null;
let categories = [];
let currentQuery = '';
let nextPage = null;
let nextDecisionOffset = null;
let sequence = 0;
let filter = 'review';
const found = new Map();
const quartiers = new Set();
const message = (text) => { $('#message').textContent = text; };

const STATES = {
  verified: ['Validée', 'ok'],
  hidden: ['Masquée', 'bad'],
  ok: ['Visible (tri automatique)', 'ok'],
  review: ['À vérifier', 'warn'],
  reject: ['Écartée (tri automatique)', 'bad'],
};
const FILTERS = [
  ['review', 'À vérifier', (p) => stateOf(p) === 'review'],
  ['visible', 'Visibles', (p) => p.visible],
  ['reject', 'Écartées', (p) => stateOf(p) === 'reject'],
  ['decided', 'Décidées', (p) => Boolean(p.decision.status)],
  ['all', 'Toutes', () => true],
];
const stateOf = (p) => p.decision.status || p.quality.status;
// Même règle que le serveur (server/routes/places.js) : décision d'abord, puis tri automatique.
function computeVisible(p) {
  if (p.decision.status === 'hidden') return false;
  if (p.quality.reasons.some((r) => r.code === 'closed')) return false;
  return p.decision.status === 'verified' || p.quality.status === 'ok';
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${server}${path}`, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch { throw new Error('Connexion impossible. Vérifiez que le serveur est démarré (npm start).'); }
  let data;
  try { data = await res.json(); } catch { throw new Error('Réponse du serveur invalide. Réessayez.'); }
  if (!res.ok) {
    if (res.status === 401 && token) { logout(); message('Session expirée. Reconnectez-vous.'); }
    throw new Error(data.error || 'Une erreur est survenue.');
  }
  return data;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function logout() {
  token = null;
  sequence += 1;
  $('#login').hidden = false;
  $('#dashboard').hidden = true;
  $('#logout').hidden = true;
  $('#results').replaceChildren();
  $('#decisions').replaceChildren();
  $('#filters').hidden = true;
  $('#count').textContent = '';
  $('#more').hidden = true;
  $('#more-decisions').hidden = true;
  found.clear();
  currentQuery = '';
  nextPage = null;
  nextDecisionOffset = null;
  $('#query').value = '';
  $('#password').value = '';
}

async function loadSummary() {
  try {
    const data = await request('/admin/summary');
    categories = data.categories;
    const d = data.decisions;
    $('#summary').replaceChildren(
      element('span', `${d.verified} fiche${d.verified > 1 ? 's' : ''} validée${d.verified > 1 ? 's' : ''}`, 'pill ok'),
      element('span', `${d.hidden} masquée${d.hidden > 1 ? 's' : ''}`, 'pill bad'),
      element('span', `${d.total} décision${d.total > 1 ? 's' : ''} au total`, 'pill'));
  } catch (error) { message(error.message); }
}

function photoBlock(place) {
  if (place.photo && place.decision.status !== 'hidden' && !place.decision.photos_hidden) {
    const img = element('img', null, 'photo');
    img.alt = '';
    img.loading = 'lazy';
    img.src = `${server}/places/photo?name=${encodeURIComponent(place.photo.name)}&w=480`;
    img.addEventListener('error', () => img.replaceWith(element('div', 'Photo indisponible', 'photo-placeholder')));
    return img;
  }
  return element('div', place.photo ? 'Photo masquée' : 'Aucune photo sur Google', 'photo-placeholder');
}

function card(place) {
  const node = element('article', null, 'card');
  node.dataset.id = place.id;
  const [stateLabel, stateCls] = STATES[stateOf(place)] || [stateOf(place), ''];
  const body = element('div', null, 'card-body');

  const head = element('div', null, 'card-head');
  head.append(element('h2', place.name), element('span', stateLabel, `badge ${stateCls}`));
  body.append(head);
  if (place.raw?.name && place.raw.name !== place.name) body.append(element('p', `Nom sur Google : ${place.raw.name}`, 'raw'));

  const facts = [place.category_label, place.type_label && place.type_label !== place.category_label ? `Google : ${place.type_label}` : null,
    place.raw?.rating ? `★ ${String(place.raw.rating).replace('.', ',')} (${place.rating_count} avis)` : `${place.rating_count} avis`].filter(Boolean);
  body.append(element('p', facts.join(' · '), 'facts'));
  body.append(element('p', place.address || 'Adresse inutilisable', place.address ? 'address' : 'address muted'));
  if (place.raw?.address && place.raw.address !== place.address) body.append(element('p', `Adresse sur Google : ${place.raw.address}`, 'raw'));

  if (place.quality.reasons.length) {
    const list = element('ul', null, 'reasons');
    for (const r of place.quality.reasons) list.append(element('li', r.label));
    body.append(list);
  }
  if (place.maps_uri) {
    const link = element('a', 'Vérifier sur Google Maps ↗', 'maps');
    link.href = place.maps_uri;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    body.append(link);
  }

  // Décision : statut, catégorie, quartier, photos, note.
  const form = element('form', null, 'decision-form');
  const statusRow = element('div', null, 'seg');
  statusRow.setAttribute('role', 'group');
  statusRow.setAttribute('aria-label', 'Décision');
  let status = place.decision.status;
  const statusButtons = [[null, 'Automatique'], ['verified', '✓ Valider'], ['hidden', 'Masquer']].map(([value, label]) => {
    const b = element('button', label, status === value ? 'on' : '');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(status === value));
    b.onclick = () => { status = value; save(); };
    return b;
  });
  statusRow.append(...statusButtons);

  const category = element('select');
  const auto = element('option', `Catégorie automatique (${place.category_label})`);
  auto.value = '';
  category.append(auto, ...[...categories, { key: 'restaurant', label: 'Restaurant (sans précision)' }].map((c) => {
    const o = element('option', c.label);
    o.value = c.key;
    return o;
  }));
  category.value = place.decision.category || '';
  const quartier = element('input');
  quartier.type = 'text';
  quartier.maxLength = 60;
  quartier.placeholder = currentQuery ? `Ex. ${currentQuery}` : 'Quartier';
  quartier.setAttribute('list', 'known-quartiers');
  quartier.value = place.decision.quartier || '';
  const photos = element('input');
  photos.type = 'checkbox';
  photos.checked = place.decision.photos_hidden;
  const note = element('input');
  note.type = 'text';
  note.maxLength = 200;
  note.placeholder = 'Note interne (facultatif)';
  note.value = place.decision.note || '';
  const saveStatus = element('p', null, 'save-status');
  saveStatus.setAttribute('role', 'status');
  const saveBtn = element('button', 'Enregistrer');
  saveBtn.type = 'submit';

  const labelled = (text, input) => { const l = element('label', text); l.append(input); return l; };
  const photoLabel = element('label', null, 'check');
  photoLabel.append(photos, document.createTextNode('Masquer ses photos Google'));
  form.append(statusRow, labelled('Catégorie', category), labelled('Quartier (affiché à la place de l’adresse Google)', quartier), photoLabel, labelled('Note', note), saveBtn, saveStatus);

  async function save() {
    const controls = [...form.querySelectorAll('button, input, select')];
    controls.forEach((c) => { c.disabled = true; });
    saveStatus.className = 'save-status';
    saveStatus.textContent = 'Enregistrement…';
    try {
      const data = await request(`/admin/restaurants/${encodeURIComponent(place.id)}`, {
        method: 'PUT',
        body: { status, category: category.value || null, quartier: quartier.value.trim() || null, photos_hidden: photos.checked, note: note.value.trim() || null },
      });
      place.decision = data.decision;
      place.visible = computeVisible(place);
      if (place.decision.quartier) { quartiers.add(place.decision.quartier); paintQuartiers(); }
      const fresh = card(place);
      node.replaceWith(fresh);
      const done = fresh.querySelector('.save-status');
      done.textContent = place.visible ? 'Enregistré · affichée dans l’application' : 'Enregistré · masquée dans l’application';
      done.classList.add('saved');
      paintFilters();
      loadSummary();
    } catch (error) {
      saveStatus.textContent = error.message;
      controls.forEach((c) => { c.disabled = false; });
    }
  }
  form.onsubmit = (event) => { event.preventDefault(); save(); };

  body.append(form);
  node.append(photoBlock(place), body);
  return node;
}

function paintQuartiers() {
  $('#known-quartiers').replaceChildren(...[...quartiers].sort((a, b) => a.localeCompare(b, 'fr')).map((q) => { const o = element('option'); o.value = q; return o; }));
}

function paintFilters() {
  const list = [...found.values()];
  $('#filters').hidden = !list.length;
  $('#filters').replaceChildren(...FILTERS.map(([key, label, test]) => {
    const b = element('button', `${label} · ${list.filter(test).length}`, filter === key ? 'chip on' : 'chip');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(filter === key));
    b.onclick = () => { filter = key; paintFilters(); paintResults(); };
    return b;
  }));
}

function paintResults() {
  const test = FILTERS.find(([key]) => key === filter)[2];
  const shown = [...found.values()].filter(test);
  $('#results').replaceChildren(...shown.map(card));
  const total = found.size;
  $('#count').textContent = !total ? 'Aucun restaurant trouvé.'
    : `${total} fiche${total > 1 ? 's' : ''} pour « ${currentQuery} » · ${shown.length} affichée${shown.length > 1 ? 's' : ''} avec ce filtre`;
}

async function search(pageToken) {
  const current = ++sequence;
  $('#more').hidden = true;
  $('#count').textContent = 'Recherche en cours…';
  message('');
  try {
    const params = new URLSearchParams({ name: currentQuery });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await request(`/admin/restaurants?${params}`);
    if (sequence !== current) return;
    for (const place of data.places) found.set(place.id, place);
    nextPage = data.nextPageToken;
    $('#more').hidden = !nextPage;
    paintFilters();
    paintResults();
  } catch (error) {
    if (sequence === current) { $('#count').textContent = ''; message(error.message); if (pageToken) $('#more').hidden = false; }
  }
}

// ---------------------------------------------------------------------
// Restaurants partenaires
// ---------------------------------------------------------------------

const ago = (s) => {
  if (!s) return 'jamais connecté';
  const min = Math.round((Date.now() - Date.parse(`${s.replace(' ', 'T')}Z`)) / 60000);
  if (min < 1) return 'connecté à l’instant';
  if (min < 60) return `vu il y a ${min} min`;
  if (min < 1440) return `vu il y a ${Math.round(min / 60)} h`;
  return `vu il y a ${Math.round(min / 1440)} j`;
};

function showCode(name, code) {
  const box = $('#new-code');
  box.replaceChildren(
    element('p', `Code de connexion de « ${name} » :`),
    element('b', code, 'code'),
    element('p', 'Notez-le et remettez-le au restaurateur : il ne sera plus affiché. Il se connecte dans l’application : Compte → Mon restaurant.', 'small'));
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Compte de test (démo) dont le code est fixe (DEMO_CODE_SECRET sur le serveur) : code toujours visible.
function testCodeLine(code) {
  const line = element('p', 'Code de test : ', 'small test-code');
  line.append(element('b', code));
  return line;
}

async function loadPartners() {
  try {
    const data = await request('/admin/partners');
    const select = $('#partner-form [name=category]');
    if (!select.options.length) select.append(...data.categories.map((c) => { const o = element('option', c); o.value = c; return o; }));
    const list = $('#partners-list');
    if (!data.partners.length) { list.replaceChildren(element('p', 'Aucun restaurant partenaire pour le moment.', 'small')); return; }
    list.replaceChildren(...data.partners.map((p) => {
      const row = element('div', null, 'partner-row');
      const status = !p.is_open ? ['Fermé', 'bad'] : p.always_open ? ['Ouvert 24h/24 · test', 'ok'] : p.online ? ['Ouvert · reçoit les commandes', 'ok'] : ['Ouvert, mais restaurateur absent', 'warn'];
      const info = element('div', null, 'grow');
      info.append(element('b', p.name),
        element('p', [p.category, p.quartier, `${p.dishes} plat${p.dishes > 1 ? 's' : ''}`, `${p.orders} commande${p.orders > 1 ? 's' : ''}`, ago(p.last_seen_at)].join(' · '), 'small'));
      if (p.test_code) info.append(testCodeLine(p.test_code));
      const reset = element('button', 'Nouveau code', 'secondary');
      reset.type = 'button';
      reset.onclick = async () => {
        if (!window.confirm(`Créer un nouveau code pour « ${p.name} » ? L’ancien code ne fonctionnera plus.`)) return;
        reset.disabled = true;
        try { const r = await request(`/admin/partners/${p.id}/code`, { method: 'POST' }); showCode(r.name, r.partner_code); }
        catch (error) { message(error.message); }
        finally { reset.disabled = false; }
      };
      row.append(info, element('span', status[0], `badge ${status[1]}`), reset);
      return row;
    }));
  } catch (error) { message(error.message); }
}

$('#partner-form').onsubmit = async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const f = form.elements;
  const button = form.querySelector('button[type=submit]');
  $('#partner-error').textContent = '';
  const pos = f.position.value.match(/(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)/);
  if (!pos) { $('#partner-error').textContent = 'Position : collez « latitude, longitude », par exemple 12.3657, -1.5340.'; return; }
  button.disabled = true;
  try {
    const created = await request('/admin/partners', {
      method: 'POST',
      body: {
        name: f.name.value, category: f.category.value, quartier: f.quartier.value, address_hint: f.address_hint.value,
        latitude: Number(pos[1].replace(',', '.')), longitude: Number(pos[2].replace(',', '.')),
        opening_hours: f.opening_hours.value || null, prep_minutes: Number(f.prep_minutes.value),
        delivery_enabled: f.delivery_enabled.checked, pickup_enabled: f.pickup_enabled.checked,
      },
    });
    form.reset();
    $('#partner-form-box').open = false;
    showCode(created.name, created.partner_code);
    loadPartners();
  } catch (error) { $('#partner-error').textContent = error.message; }
  finally { button.disabled = false; }
};

// ---------------------------------------------------------------------
// Livreurs
// ---------------------------------------------------------------------

function showCourierCode(name, code) {
  const box = $('#new-courier-code');
  box.replaceChildren(
    element('p', `Code de connexion de « ${name} » :`),
    element('b', code, 'code'),
    element('p', 'Notez-le et remettez-le au livreur : il ne sera plus affiché. Il se connecte dans l’application : Compte → Livrer avec Winged Eats.', 'small'));
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function loadCouriers() {
  try {
    const data = await request('/admin/couriers');
    const list = $('#couriers-list');
    if (!data.couriers.length) { list.replaceChildren(element('p', 'Aucun livreur pour le moment.', 'small')); return; }
    list.replaceChildren(...data.couriers.map((c) => {
      const row = element('div', null, 'partner-row');
      const status = c.active_order ? [`En course · commande n°${c.active_order}`, 'warn'] : c.online ? ['En ligne', 'ok'] : ['Hors ligne', 'bad'];
      const info = element('div', null, 'grow');
      info.append(element('b', c.name),
        element('p', [c.vehicle === 'CAR' ? 'Voiture' : 'Moto', c.phone, `${c.delivered} livraison${c.delivered > 1 ? 's' : ''}`, ago(c.last_seen_at)].join(' · '), 'small'));
      if (c.test_code) info.append(testCodeLine(c.test_code));
      const reset = element('button', 'Nouveau code', 'secondary');
      reset.type = 'button';
      reset.onclick = async () => {
        if (!window.confirm(`Créer un nouveau code pour « ${c.name} » ? L’ancien code ne fonctionnera plus.`)) return;
        reset.disabled = true;
        try { const r = await request(`/admin/couriers/${c.id}/code`, { method: 'POST' }); showCourierCode(r.name, r.courier_code); }
        catch (error) { message(error.message); }
        finally { reset.disabled = false; }
      };
      row.append(info, element('span', status[0], `badge ${status[1]}`), reset);
      return row;
    }));
  } catch (error) { message(error.message); }
}

$('#courier-form').onsubmit = async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const f = form.elements;
  const button = form.querySelector('button[type=submit]');
  $('#courier-error').textContent = '';
  button.disabled = true;
  try {
    const created = await request('/admin/couriers', { method: 'POST', body: { name: f.name.value, phone: f.phone.value, vehicle: f.vehicle.value } });
    form.reset();
    $('#courier-form-box').open = false;
    showCourierCode(created.name, created.courier_code);
    loadCouriers();
  } catch (error) { $('#courier-error').textContent = error.message; }
  finally { button.disabled = false; }
};

$('#login-form').onsubmit = async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  message('');
  try {
    const data = await request('/admin/login', { method: 'POST', body: { password: $('#password').value } });
    token = data.access_token;
    $('#password').value = '';
    $('#login').hidden = true;
    $('#dashboard').hidden = false;
    $('#logout').hidden = false;
    await Promise.all([loadSummary(), loadPartners(), loadCouriers()]);
  } catch (error) { message(error.message); }
  finally { button.disabled = false; }
};
$('#logout').onclick = () => { logout(); message(''); };
$('#search-form').onsubmit = (event) => {
  event.preventDefault();
  currentQuery = $('#query').value.trim();
  if (currentQuery.length < 2) { message('Saisissez un quartier de 2 caractères minimum.'); return; }
  quartiers.add(currentQuery);
  paintQuartiers();
  found.clear();
  filter = 'review';
  $('#results').replaceChildren();
  search();
};
$('#more').onclick = () => search(nextPage);

async function loadDecisions(offset = 0) {
  const button = offset ? $('#more-decisions') : $('#load-decisions');
  button.disabled = true;
  message('');
  try {
    const data = await request(`/admin/decisions?offset=${offset}`);
    if (!offset) $('#decisions').replaceChildren();
    if (!offset && !data.rows.length) $('#decisions').append(element('p', 'Aucune décision enregistrée.'));
    const catLabel = (key) => categories.find((c) => c.key === key)?.label || key;
    for (const row of data.rows) {
      const item = element('div', null, 'decision');
      const parts = [
        row.status === 'verified' ? 'Validée' : row.status === 'hidden' ? 'Masquée' : 'Automatique',
        row.category ? `catégorie ${catLabel(row.category)}` : null,
        row.quartier ? `quartier ${row.quartier}` : null,
        row.photos_hidden ? 'photos masquées' : null,
        row.note ? `« ${row.note} »` : null,
      ].filter(Boolean);
      item.append(element('p', parts.join(' · ')), element('p', `${row.place_id}${row.updated_at ? ` · ${new Date(row.updated_at).toLocaleString('fr-FR')}` : ''}`, 'raw'));
      const inspect = element('button', 'Examiner la fiche', 'secondary');
      inspect.type = 'button';
      inspect.onclick = async () => {
        inspect.disabled = true;
        sequence += 1;
        try {
          const place = await request(`/admin/restaurants/${encodeURIComponent(row.place_id)}`);
          found.clear();
          found.set(place.id, place);
          currentQuery = 'décisions enregistrées';
          filter = 'all';
          paintFilters();
          paintResults();
          $('#more').hidden = true;
          $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (error) { message(error.message); }
        finally { inspect.disabled = false; }
      };
      item.append(inspect);
      $('#decisions').append(item);
    }
    nextDecisionOffset = data.nextOffset;
    $('#more-decisions').hidden = nextDecisionOffset === null;
  } catch (error) { message(error.message); }
  finally { button.disabled = false; }
}
$('#load-decisions').onclick = () => loadDecisions();
$('#more-decisions').onclick = () => loadDecisions(nextDecisionOffset);
