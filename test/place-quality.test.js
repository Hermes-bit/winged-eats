'use strict';

// Tri et nettoyage des fiches Google : cas relevés sur de vraies réponses autour de Ouagadougou (30/11/2026).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { categorize } = require('../server/services/categories');
const {
  assess, flagSharedPositions, cleanName, cleanAddress, reliableRating, dedupe,
} = require('../server/services/place-quality');

const place = (over = {}) => ({
  id: 'ChIJ_quality_00001',
  displayName: { text: 'Le Jardin' },
  primaryType: 'restaurant',
  primaryTypeDisplayName: { text: 'Restaurant' },
  types: ['restaurant', 'food'],
  location: { latitude: 12.36, longitude: -1.53 },
  userRatingCount: 120,
  rating: 4.3,
  photos: [{ name: 'places/ChIJ_quality_00001/photos/AXCi2Q_photo' }],
  businessStatus: 'OPERATIONAL',
  ...over,
});
const codes = (q) => q.reasons.map((r) => r.code);

test('une vraie fiche de restaurant est gardée', () => {
  assert.deepEqual(assess(place()), { status: 'ok', reasons: [] });
});

test('ce qui n’est pas un restaurant est écarté : hôtel, discothèque sans cuisine, fermé', () => {
  const hotel = assess(place({ primaryType: 'hotel', primaryTypeDisplayName: { text: 'Hôtel' }, types: ['hotel', 'restaurant', 'lodging'] }));
  assert.equal(hotel.status, 'reject');
  assert.equal(hotel.reasons[0].label, 'Pas un restaurant (Hôtel)');

  const disco = assess(place({ displayName: { text: 'Yin Yang' }, primaryType: 'night_club', primaryTypeDisplayName: { text: 'Discothèque' }, types: ['night_club', 'bar'] }));
  assert.deepEqual(codes(disco), ['drinks_only']);

  const maquis = assess(place({ displayName: { text: 'Maquis Le Forgeron' }, primaryType: 'night_club', types: ['night_club', 'bar'] }));
  assert.equal(maquis.status, 'ok', 'un maquis sert à manger même s’il est classé discothèque');
  const barGrill = assess(place({ displayName: { text: 'Sika Lounge' }, primaryType: 'bar', types: ['bar', 'restaurant'] }));
  assert.equal(barGrill.status, 'ok', 'bar qui déclare aussi la restauration');

  assert.deepEqual(codes(assess(place({ businessStatus: 'CLOSED_PERMANENTLY' }))), ['closed']);
  assert.deepEqual(codes(assess(place({ businessStatus: 'CLOSED_TEMPORARILY' }))), ['closed_temporarily']);
});

test('doutes à vérifier : position par défaut, aucun avis, fiche vide, nom suspect', () => {
  const center = assess(place({ location: { latitude: 12.3714277, longitude: -1.5196603 } }));
  assert.equal(center.status, 'review');
  assert.deepEqual(codes(center), ['default_position']);
  assert.deepEqual(codes(assess(place({ location: undefined }))), ['no_position']);
  assert.deepEqual(codes(assess(place({ userRatingCount: 0, rating: undefined }))), ['no_reviews']);
  assert.deepEqual(codes(assess(place({ userRatingCount: 2, photos: [] }))), ['sparse']);
  assert.equal(assess(place({ userRatingCount: 2 })).status, 'ok', 'peu d’avis mais une photo : gardé');
  assert.deepEqual(codes(assess(place({ displayName: { text: 'GC EVENT Ouaga 2000' } }))), ['suspect_name']);
  assert.deepEqual(codes(assess(place({ displayName: { text: 'Restaurant de l’Hôtel du Lac' } }))), ['suspect_name']);
  assert.deepEqual(codes(assess(place({ displayName: { text: '70 12 34 56 cuisine' } }))), ['suspect_name']);
});

test('plusieurs fiches au même point exact : position imprécise', () => {
  const list = [1, 2, 3].map((i) => ({ id: `p${i}`, latitude: 12.4, longitude: -1.5, quality: { status: 'ok', reasons: [] } }));
  list.push({ id: 'p4', latitude: 12.41, longitude: -1.5, quality: { status: 'ok', reasons: [] } });
  flagSharedPositions(list);
  assert.deepEqual(list.map((p) => p.quality.status), ['review', 'review', 'review', 'ok']);
  assert.match(list[0].quality.reasons[0].label, /partagée avec 2 autres fiches/);
});

test('catégories corrigées sur les erreurs constatées', () => {
  const c = (name, over = {}) => categorize(place({ displayName: { text: name }, ...over })).key;
  assert.equal(c('PASTA & BASTA - PIZZERIA - RESTAURANT', { types: ['bar', 'restaurant'] }), 'pizza');
  assert.equal(c('GRILL HOUSE', { types: ['bar', 'restaurant'] }), 'grillades');
  assert.equal(c('Belchicken Burkina'), 'fastfood', '« Burkina » ne classe plus en cuisine africaine');
  assert.equal(c('THE GARDEN Restaurant - Lounge'), 'restaurant', '« The » n’est pas un salon de thé');
  assert.equal(c('Chez les copains'), 'restaurant', '« copains » ne contient pas le mot « pain »');
  assert.equal(c('Maquis Resto Bonne Nouvelle', { primaryType: 'african_restaurant' }), 'maquis', 'nom explicite prioritaire');
  assert.equal(c('Royal Garden', { primaryType: 'indian_restaurant' }), 'asiatique');
  assert.equal(c('Upright Café Gounghin'), 'cafe');
  assert.equal(c('Le Barka', { primaryType: 'bar', types: ['bar'] }), 'maquis');
  assert.equal(c('Restaurant Sénégalais Mam-Diarra'), 'africaine');
});

test('noms en majuscules remis en casse normale, sans toucher aux noms soignés', () => {
  assert.equal(cleanName('MAQUIS CENTRAL PARK'), 'Maquis Central Park');
  assert.equal(cleanName('MAQUIS LA TENDANCE'), 'Maquis la Tendance');
  assert.equal(cleanName("L' ATELIER"), "L' Atelier");
  assert.equal(cleanName('MAISON DES SAVEURS D’AFRIQUE'), 'Maison des Saveurs d’Afrique');
  assert.equal(cleanName('VIP SIAO'), 'VIP Siao', 'les sigles courts restent en majuscules');
  assert.equal(cleanName('Koffi GOMBO'), 'Koffi GOMBO');
  assert.equal(cleanName('P’TIT PARIS Gounghin'), 'P’TIT PARIS Gounghin');
  assert.equal(cleanName('  Chez Simon  - '), 'Chez Simon');
  assert.equal(cleanName(''), 'Établissement');
});

test('adresses : boîtes postales, téléphones, codes plus et « Unnamed Road » retirés', () => {
  assert.equal(cleanAddress('9F56+RPC, rue 8.32, Ouagadougou'), 'rue 8.32');
  assert.equal(cleanAddress('10 commune ouagadougou, 10 BP13395, secteur 04, Ouagadougou'), 'secteur 04');
  assert.equal(cleanAddress('114 Rue Gandaogo 09 bp897 ouaga 09, Ouagadougou'), '114 Rue Gandaogo');
  assert.equal(cleanAddress('+226 77, 66 68 68, Ouagadougou'), null);
  assert.equal(cleanAddress('53175555 04050505, Ouagadougou'), null);
  assert.equal(cleanAddress('9G98+9FF, Unnamed Road, Ouagadougou'), null);
  assert.equal(cleanAddress('01BP, Ouagadougou'), null);
  assert.equal(cleanAddress('1909, Ouagadougou'), null);
  assert.equal(cleanAddress('Derrière les éditions le Pays, Ouagadougou, Ouagadougou'), 'Derrière les éditions le Pays');
  assert.equal(cleanAddress('N5, Ouagadougou'), 'N5');
  assert.equal(cleanAddress(null), null);
});

test('note affichée seulement avec assez d’avis ; doublons fusionnés', () => {
  assert.equal(reliableRating(5, 1), null);
  assert.equal(reliableRating(4.2, 12), 4.2);
  const a = { id: 'a', name: 'Chez Simon', latitude: 12.36, longitude: -1.53, rating_count: 10 };
  const b = { id: 'b', name: 'CHEZ SIMON', latitude: 12.3601, longitude: -1.5301, rating_count: 900 };
  const far = { id: 'c', name: 'Chez Simon', latitude: 12.30, longitude: -1.53, rating_count: 5 };
  assert.deepEqual(dedupe([a, b, far]).map((p) => p.id), ['b', 'c']);
});
