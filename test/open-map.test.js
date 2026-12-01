'use strict';

// Fond de carte : rendu dès que le style est prêt, erreurs de tuiles sans effet, style redemandé en
// cas de panne, message clair si rien ne vient.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const source = readFileSync(require.resolve('../web/client/open-map.js'), 'utf8');

// Fausse bibliothèque de carte : `script(map)` joue les événements (style chargé, erreurs…).
// Minuteries : les courtes (nouvel essai du style) sont immédiates ; avec `fast: 'all'`, toutes le sont.
function mapHarness(script, { fast = 'short' } = {}) {
  let instance;
  class Map {
    constructor(options) {
      this.options = options;
      this.handlers = {};
      this.styleLoaded = false;
      this.setStyleCalls = 0;
      instance = this;
      queueMicrotask(() => script(this));
    }
    on(name, handler) { (this.handlers[name] ||= []).push(handler); }
    once(name, handler) {
      const wrapper = (...args) => { this.handlers[name] = this.handlers[name].filter((h) => h !== wrapper); handler(...args); };
      this.on(name, wrapper);
    }
    off() {}
    emit(name) {
      if (name === 'style.load') this.styleLoaded = true;
      [...(this.handlers[name] || [])].forEach((h) => h({ error: new Error(name) }));
    }
    isStyleLoaded() { return this.styleLoaded; }
    setStyle() { this.setStyleCalls += 1; queueMicrotask(() => this.emit('style.load')); }
    remove() { this.removed = true; }
  }
  const timers = {
    setTimeout: (fn, ms) => (fast === 'all' || ms < 10000 ? { immediate: setImmediate(fn) } : { timeout: setTimeout(fn, ms) }),
    clearTimeout: (h) => { if (h && h.immediate) clearImmediate(h.immediate); if (h && h.timeout) clearTimeout(h.timeout); },
  };
  const window = { maplibregl: { Map } };
  vm.runInNewContext(source, { window, ...timers });
  return { window, get instance() { return instance; } };
}

test('carte Liberty centrée sur les coordonnées fournies, rendue dès que son style est prêt', async () => {
  const harness = mapHarness((map) => map.emit('style.load'));
  const { map } = await harness.window.WEMap.create('carte', [-1.51, 12.365]);
  assert.equal(map.options.style, 'https://tiles.openfreemap.org/styles/liberty');
  assert.deepEqual(map.options.center, [-1.51, 12.365]);
  assert.equal(map.options.container, 'carte');
});

test('une tuile ou une police qui ne charge pas n’arrête pas la carte', async () => {
  const harness = mapHarness((map) => { map.emit('style.load'); map.emit('error'); map.emit('error'); });
  const { map } = await harness.window.WEMap.create('carte', [-1.51, 12.365]);
  assert.equal(map.removed, undefined);
  assert.equal(map.setStyleCalls, 0, 'le style déjà chargé n’est pas redemandé');
});

test('style sans réponse : redemandé, puis la carte s’affiche', async () => {
  const harness = mapHarness((map) => map.emit('error'));
  const { map } = await harness.window.WEMap.create('carte', [-1.51, 12.365]);
  assert.equal(map.setStyleCalls, 1);
  assert.equal(map.removed, undefined);
});

test('rien ne vient : message explicite et carte libérée', async () => {
  const harness = mapHarness(() => {}, { fast: 'all' });
  await assert.rejects(harness.window.WEMap.create('carte', [-1.51, 12.365]), /Carte indisponible/);
  assert.equal(harness.instance.removed, true);
});
