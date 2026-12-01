'use strict';

// Fond de carte : MapLibre (bibliothèque), données OpenStreetMap servies par OpenFreeMap.
// Pensé pour les réseaux mobiles lents ou coupés :
// - la bibliothèque est servie avec l'application (dossier vendor/) : plus de serveur extérieur, et le
//   téléphone la garde après la première fois ;
// - une tuile, une police ou une image qui ne se charge pas n'arrête plus la carte ;
// - un style de carte qui ne répond pas est redemandé ; la carte est rendue dès que son style est prêt
//   (les tuiles continuent d'arriver ensuite) ;
// - en dernier recours, WEMap.unavailable() affiche « Réessayer » et réessaie seul au retour du réseau.

(() => {
  const LIB = 'vendor/maplibre-gl-4.7.1/';
  const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
  const LIB_TIMEOUT_MS = 45000; // ~800 Ko : une connexion 3G lente peut y passer plusieurs secondes
  const STYLE_TIMEOUT_MS = 30000;
  const STYLE_RETRIES = 3;
  let loading;

  function load() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = `${LIB}maplibre-gl.css`;
      const script = document.createElement('script');
      script.src = `${LIB}maplibre-gl.js`;
      let scriptReady = false;
      let cssReady = false;
      let settled = false;
      const timeout = setTimeout(() => fail(), LIB_TIMEOUT_MS);
      function fail() {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        script.remove();
        css.remove();
        loading = null;
        reject(new Error('Carte indisponible pour le moment : connexion trop lente.'));
      }
      script.onerror = fail;
      // Feuille de style introuvable : la carte fonctionne quand même (seuls les boutons sont moins jolis).
      css.onerror = () => { cssReady = true; ready(); };
      function ready() {
        if (!scriptReady || !cssReady || settled) return;
        settled = true;
        clearTimeout(timeout);
        resolve(window.maplibregl);
      }
      css.onload = () => { cssReady = true; ready(); };
      script.onload = () => {
        if (!window.maplibregl) return fail();
        scriptReady = true;
        ready();
      };
      document.head.append(css, script);
    });
    return loading;
  }

  // `attribution` : mention ajoutée à celles de la carte (ex. service d'itinéraires et son lien).
  // `compact` : mentions repliées derrière un bouton (i), pour les petites cartes.
  async function create(container, center, { attribution = null, compact = false } = {}) {
    const lib = await load();
    const map = new lib.Map({
      container,
      style: STYLE,
      center,
      zoom: 13,
      attributionControl: attribution || compact ? { compact: true, ...(attribution ? { customAttribution: attribution } : {}) } : true,
    });
    // Erreur avant que le style soit prêt : le style est redemandé (quelques fois). Une erreur de tuile,
    // de police ou d'image, elle, n'empêche pas la carte de s'afficher : on l'ignore.
    let retries = 0;
    let removed = false;
    map.on('error', () => {
      if (removed || map.isStyleLoaded() || retries >= STYLE_RETRIES) return;
      retries += 1;
      setTimeout(() => { if (!removed && !map.isStyleLoaded()) map.setStyle(STYLE); }, 4000 * retries);
    });
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Carte indisponible pour le moment : connexion trop lente.')), STYLE_TIMEOUT_MS);
        const done = () => { clearTimeout(timer); resolve(); };
        if (map.isStyleLoaded()) done(); else map.once('style.load', done);
      });
      return { map, lib };
    } catch (error) {
      removed = true;
      map.remove();
      throw error;
    }
  }

  // Carte impossible à afficher : message et « Réessayer » (aussi tout seul au retour du réseau).
  function unavailable(host, retry, text = 'Carte indisponible pour le moment : connexion trop lente.') {
    const again = () => { window.removeEventListener('online', again); if (host.isConnected) retry(); };
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'map-retry-btn';
    button.textContent = 'Réessayer';
    button.addEventListener('click', again);
    const box = document.createElement('div');
    box.className = 'map-retry';
    const p = document.createElement('p');
    p.textContent = text;
    box.append(p, button);
    host.replaceChildren(box);
    window.addEventListener('online', again);
  }

  window.WEMap = { create, unavailable, load };
})();
