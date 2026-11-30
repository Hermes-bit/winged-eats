'use strict';

// Catégories façon plateforme de livraison, et classement d'une fiche Google dans l'une d'elles.
//
// Ordre de décision (du plus fiable au moins fiable) :
//  1. mot explicite dans le nom (« Maquis … », « … Pizzeria », « Chawarma … ») ;
//  2. type principal Google spécifique (pizza_restaurant, lebanese_restaurant…) ;
//  3. autres mots du nom (grill, braisé, burger…) ;
//  4. types Google secondaires ;
//  5. bar, pub ou discothèque : maquis ;
//  6. sinon : « Restaurant ».
// Les mots trop courants au Burkina (« Faso », « Burkina ») ne servent plus à classer.

const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const CATEGORIES = [
  { key: 'maquis', label: 'Maquis', emoji: '🍻', query: 'maquis', types: [], strong: ['maquis', 'buvette', 'cabaret', 'dolo'], words: [] },
  { key: 'grillades', label: 'Grillades', emoji: '🍖', query: 'grillades poulet braisé', types: ['barbecue_restaurant', 'steak_house'], strong: [], words: ['grill', 'braise', 'brochette', 'dibi', 'rotisserie', 'poulet', 'choukouya', 'porc au four', 'barbecue'] },
  { key: 'africaine', label: 'Africaine', emoji: '🍲', query: 'restaurant cuisine africaine', types: ['african_restaurant'], strong: [], words: ['africain', 'afrique', 'afrik', 'riz gras', 'attieke', 'garba', 'chez maman', 'tantie', 'sauce', 'ivoirien', 'senegal', 'tieb', 'to et sauce'] },
  { key: 'fastfood', label: 'Fast-food', emoji: '🍔', query: 'fast food burger', types: ['fast_food_restaurant', 'hamburger_restaurant', 'sandwich_shop', 'meal_takeaway', 'food_court'], strong: [], words: ['burger', 'fast', 'tacos', 'sandwich', 'snack', 'chicken', 'food'] },
  { key: 'pizza', label: 'Pizza', emoji: '🍕', query: 'pizzeria', types: ['pizza_restaurant'], strong: ['pizza', 'pizzeria'], words: [] },
  { key: 'chawarma', label: 'Chawarma', emoji: '🌯', query: 'chawarma libanais', types: ['lebanese_restaurant', 'middle_eastern_restaurant', 'turkish_restaurant', 'mediterranean_restaurant', 'greek_restaurant'], strong: ['chawarma', 'shawarma', 'kebab', 'falafel'], words: ['libanais', 'liban'] },
  { key: 'asiatique', label: 'Asiatique', emoji: '🍜', query: 'restaurant asiatique chinois', types: ['asian_restaurant', 'chinese_restaurant', 'japanese_restaurant', 'thai_restaurant', 'sushi_restaurant', 'vietnamese_restaurant', 'korean_restaurant', 'indian_restaurant', 'ramen_restaurant'], strong: ['sushi'], words: ['chinois', 'china', 'asia', 'wok', 'thai', 'indien', 'india', 'japon'] },
  { key: 'europeenne', label: 'Européenne', emoji: '🍝', query: 'restaurant français italien', types: ['french_restaurant', 'italian_restaurant', 'fine_dining_restaurant', 'spanish_restaurant', 'brunch_restaurant', 'breakfast_restaurant'], strong: [], words: ['bistro', 'brasserie', 'trattoria', 'gourmet', 'italien', 'francais'] },
  { key: 'cafe', label: 'Café', emoji: '☕', query: 'café salon de thé', types: ['cafe', 'coffee_shop', 'tea_house', 'cafeteria'], strong: [], words: ['cafe', 'coffee', 'salon de the'] },
  { key: 'boulangerie', label: 'Boulangerie', emoji: '🥐', query: 'boulangerie pâtisserie', types: ['bakery', 'confectionery'], strong: ['boulangerie', 'patisserie'], words: ['pain', 'viennoiserie'] },
  { key: 'desserts', label: 'Desserts', emoji: '🍦', query: 'glacier desserts', types: ['ice_cream_shop', 'dessert_shop', 'dessert_restaurant', 'juice_shop', 'chocolate_shop'], strong: ['glacier'], words: ['glace', 'yaourt', 'dessert', 'jus', 'smoothie'] },
];
const GENERIC = { key: 'restaurant', label: 'Restaurant', emoji: '🍽️' };
const CATEGORY_BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c]));
const DRINK_TYPES = new Set(['bar', 'pub', 'night_club', 'wine_bar', 'cocktail_bar', 'lounge_bar', 'beer_garden', 'brewery', 'karaoke']);

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Mot long (6 lettres et plus) : accepté n'importe où, y compris dans un nom composé (« Belchicken »).
// Mot court : doit commencer un mot (« pain » ne doit pas trouver « copains »).
function hasWord(foldedName, word) {
  const w = fold(word);
  if (w.length >= 6) return foldedName.includes(w);
  return new RegExp(`(^|[^a-z0-9])${escapeRe(w)}`).test(foldedName);
}

function categorize(place) {
  const name = fold(place.displayName?.text || place.name);
  const primary = place.primaryType;
  const types = (place.types || []).filter(Boolean);

  const strong = CATEGORIES.find((c) => c.strong.some((w) => hasWord(name, w)));
  if (strong) return strong;
  const byPrimary = primary && CATEGORIES.find((c) => c.types.includes(primary));
  if (byPrimary) return byPrimary;
  const byName = CATEGORIES.find((c) => c.words.some((w) => hasWord(name, w)));
  if (byName) return byName;
  const byType = types.map((t) => CATEGORIES.find((c) => c.types.includes(t))).find(Boolean);
  if (byType) return byType;
  if ([primary, ...types].some((t) => DRINK_TYPES.has(t))) return CATEGORY_BY_KEY.get('maquis');
  return GENERIC;
}

const publicCategories = () => CATEGORIES.map(({ key, label, emoji }) => ({ key, label, emoji }));
const categoryInfo = (key) => CATEGORY_BY_KEY.get(key) || (key === GENERIC.key ? GENERIC : null);

module.exports = {
  CATEGORIES, GENERIC, CATEGORY_BY_KEY, DRINK_TYPES, categorize, publicCategories, categoryInfo, fold, hasWord,
};
