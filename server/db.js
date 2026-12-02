'use strict';

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS restaurants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  quartier TEXT NOT NULL,
  address_hint TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  opening_hours TEXT,
  prep_minutes INTEGER NOT NULL DEFAULT 20,
  commission_rate REAL NOT NULL DEFAULT 0.15,
  is_open INTEGER NOT NULL DEFAULT 1,
  -- Modes proposés par le restaurant : livraison à domicile et/ou retrait sur place.
  delivery_enabled INTEGER NOT NULL DEFAULT 1,
  pickup_enabled INTEGER NOT NULL DEFAULT 1,
  -- Dernière activité de l'espace restaurateur : un restaurant n'est « ouvert » pour les clients
  -- que si quelqu'un y est connecté pour recevoir les commandes (voir PARTNER_PRESENCE_MINUTES).
  last_seen_at TEXT,
  -- Restaurant de test ouvert 24h/24 : commandable même sans restaurateur connecté
  -- (son interrupteur Ouvert/Fermé reste respecté). Réservé aux comptes de démonstration.
  always_open INTEGER NOT NULL DEFAULT 0,
  -- Badges montrés aux clients : « Vérifié » (pièces contrôlées par Winged Eats) et abonnement.
  verified INTEGER NOT NULL DEFAULT 0,
  plan TEXT CHECK (plan IN ('ESSENTIEL', 'PRO', 'PREMIUM')),
  partner_code_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS menu_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  -- Rubrique retirée par le restaurateur : cachée, mais conservée pour l'historique.
  archived INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS menu_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price INTEGER NOT NULL CHECK (price >= 0),
  available INTEGER NOT NULL DEFAULT 1,
  -- Plat momentanément indisponible : raison affichée au client et heure de retour (UTC, ISO).
  -- À cette heure, le plat redevient disponible tout seul.
  unavailable_reason TEXT,
  available_at TEXT,
  -- Plat retiré du menu : caché et non commandable, conservé car d'anciennes commandes le citent.
  archived INTEGER NOT NULL DEFAULT 0
);

-- Photo d'un plat, envoyée par le restaurateur (déjà réduite par son téléphone : quelques dizaines de Ko).
CREATE TABLE IF NOT EXISTS item_photos (
  item_id INTEGER PRIMARY KEY REFERENCES menu_items(id) ON DELETE CASCADE,
  mime TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  data BLOB NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Photos de profil des livreurs, logos et photos de couverture des restaurants. Adresse publique :
-- jeton aléatoire.
CREATE TABLE IF NOT EXISTS profile_photos (
  kind TEXT NOT NULL CHECK (kind IN ('COURIER', 'RESTAURANT', 'COVER')),
  owner_id INTEGER NOT NULL,
  mime TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  data BLOB NOT NULL,
  token TEXT NOT NULL UNIQUE,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (kind, owner_id)
);

-- Livreurs : comptes créés par l'administrateur, connexion par code (empreinte SHA-256).
CREATE TABLE IF NOT EXISTS couriers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  vehicle TEXT NOT NULL CHECK (vehicle IN ('MOTO', 'CAR')),
  -- Badges montrés aux clients : « Vérifié » (identité et permis contrôlés) et abonnement.
  verified INTEGER NOT NULL DEFAULT 0,
  plan TEXT CHECK (plan IN ('STANDARD', 'PRO')),
  code_hash TEXT NOT NULL UNIQUE,
  is_online INTEGER NOT NULL DEFAULT 0,
  -- Dernière position GPS envoyée par l'espace livreur.
  latitude REAL,
  longitude REAL,
  heading REAL,
  position_at TEXT,
  last_seen_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Inscriptions envoyées depuis l'application (« Inscrire mon restaurant », « Devenir livreur »).
-- Le téléphone du candidat garde un jeton secret pour suivre la réponse ; le serveur n'en garde que
-- l'empreinte. Acceptée : le compte est créé (account_id) et son code est remis une seule fois au
-- téléphone du candidat (code_given_at). Le code n'est jamais enregistré en clair.
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('RESTAURANT', 'COURIER')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  name TEXT NOT NULL,
  contact_name TEXT,
  phone TEXT NOT NULL,
  city TEXT NOT NULL CHECK (city IN ('ouaga', 'bobo')),
  quartier TEXT,
  address_hint TEXT,
  category TEXT,
  vehicle TEXT CHECK (vehicle IN ('MOTO', 'CAR')),
  latitude REAL,
  longitude REAL,
  plan TEXT,
  message TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  account_id INTEGER,
  reason TEXT,
  code_given_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status, id);

-- Trajet du livreur pendant une course : affiché au client sur la carte de suivi.
CREATE TABLE IF NOT EXISTS courier_positions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  courier_id INTEGER NOT NULL REFERENCES couriers(id),
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_courier_positions_order ON courier_positions(order_id, id);

-- Téléphones à prévenir (notifications Web Push) : restaurateur ou livreur, un par appareil.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('RESTAURANT', 'COURIER')),
  owner_id INTEGER NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_push_owner ON push_subscriptions(role, owner_id);

-- Courses qu'un livreur a écartées (« Pas intéressé ») : elles ne lui sont plus proposées.
CREATE TABLE IF NOT EXISTS courier_declines (
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  courier_id INTEGER NOT NULL REFERENCES couriers(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (order_id, courier_id)
);

-- Variantes : un groupe (ex. "Accompagnement") contient des options (ex. "Frites", "Alloco +500").
CREATE TABLE IF NOT EXISTS option_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  required INTEGER NOT NULL DEFAULT 0,
  max_choices INTEGER NOT NULL DEFAULT 1 CHECK (max_choices >= 1)
);

CREATE TABLE IF NOT EXISTS options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES option_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_delta INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  restaurant_id INTEGER NOT NULL REFERENCES restaurants(id),
  -- DELIVERY : livré à domicile (repère obligatoire, frais de livraison).
  -- PICKUP : le client vient chercher sa commande (pas de frais, repère vide).
  fulfillment TEXT NOT NULL DEFAULT 'DELIVERY' CHECK (fulfillment IN ('DELIVERY', 'PICKUP')),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  -- Position du client au moment de la commande (adresse de livraison, ou point de départ pour le retrait).
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  repere TEXT NOT NULL,
  note TEXT,
  distance_km REAL NOT NULL,
  subtotal INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL,
  total INTEGER NOT NULL,
  commission INTEGER NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'CASH' CHECK (payment_method IN ('CASH')),
  status TEXT NOT NULL DEFAULT 'PENDING',
  pickup_code TEXT NOT NULL,
  -- Livraison par un livreur Winged Eats : affectation, récupération au restaurant, essais du code client.
  courier_id INTEGER REFERENCES couriers(id),
  courier_assigned_at TEXT,
  picked_up_at TEXT,
  -- Acceptation par le restaurant : point de départ du temps de préparation (heure d'arrivée).
  accepted_at TEXT,
  -- Empreinte de la clé secrète remise au téléphone du client : messagerie et appels avec le livreur.
  customer_key_hash TEXT,
  -- Livreur arrivé au point du client (position à moins de 100 m, ou « Je suis arrivé »).
  arrived_at TEXT,
  -- Le livreur n'arrive pas à joindre le client : il attend, Winged Eats est prévenu (assistance).
  unreachable_at TEXT,
  -- Commande livrée (ou retirée au comptoir).
  delivered_at TEXT,
  code_attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status ON orders(restaurant_id, status);

-- Messages entre le client et son livreur (dans l'application : aucun numéro n'est échangé).
-- kind CALL : trace d'un appel (« Appel · 1 min 05 », « Appel manqué ») ; EVENT : arrivée du livreur,
-- client injoignable… client_id : identifiant donné par le téléphone (un message renvoyé après une
-- coupure de réseau n'est enregistré qu'une fois). delivered_at / read_at : « Reçu », « Lu ».
CREATE TABLE IF NOT EXISTS order_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('CUSTOMER', 'COURIER')),
  kind TEXT NOT NULL DEFAULT 'TEXT' CHECK (kind IN ('TEXT', 'CALL', 'EVENT')),
  body TEXT NOT NULL,
  client_id TEXT,
  delivered_at TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_order_messages ON order_messages(order_id, id);

-- Notes du client après la livraison : le livreur (tout de suite), le repas du restaurant (30 min à 1 h
-- plus tard, quand il l'a goûté : un message le lui demande, food_asked_at). Une ligne par commande.
CREATE TABLE IF NOT EXISTS order_ratings (
  order_id INTEGER PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  restaurant_id INTEGER NOT NULL,
  courier_id INTEGER,
  courier_stars INTEGER CHECK (courier_stars BETWEEN 1 AND 5),
  courier_tags TEXT,
  courier_comment TEXT,
  courier_rated_at TEXT,
  food_stars INTEGER CHECK (food_stars BETWEEN 1 AND 5),
  food_tags TEXT,
  food_comment TEXT,
  food_rated_at TEXT,
  food_asked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ratings_restaurant ON order_ratings(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_ratings_courier ON order_ratings(courier_id);

-- Téléphones du client à prévenir (messages et appels de son livreur), pour une commande.
CREATE TABLE IF NOT EXISTS order_push (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (order_id, endpoint)
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES menu_items(id),
  item_name TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  options_label TEXT NOT NULL DEFAULT '',
  line_total INTEGER NOT NULL
);
`;

function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

// Bases créées avant l'ajout du retrait sur place : on ajoute les colonnes sans toucher aux données.
function migrate(db) {
  const columns = (table) => new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
  const restaurants = columns('restaurants');
  if (!restaurants.has('delivery_enabled')) db.exec('ALTER TABLE restaurants ADD COLUMN delivery_enabled INTEGER NOT NULL DEFAULT 1');
  if (!restaurants.has('pickup_enabled')) db.exec('ALTER TABLE restaurants ADD COLUMN pickup_enabled INTEGER NOT NULL DEFAULT 1');
  if (!restaurants.has('last_seen_at')) db.exec('ALTER TABLE restaurants ADD COLUMN last_seen_at TEXT');
  if (!restaurants.has('always_open')) db.exec('ALTER TABLE restaurants ADD COLUMN always_open INTEGER NOT NULL DEFAULT 0');
  // Badges (0.13.0).
  if (!restaurants.has('verified')) db.exec('ALTER TABLE restaurants ADD COLUMN verified INTEGER NOT NULL DEFAULT 0');
  if (!restaurants.has('plan')) db.exec("ALTER TABLE restaurants ADD COLUMN plan TEXT CHECK (plan IN ('ESSENTIEL', 'PRO', 'PREMIUM'))");
  const riders = columns('couriers');
  if (!riders.has('verified')) db.exec('ALTER TABLE couriers ADD COLUMN verified INTEGER NOT NULL DEFAULT 0');
  if (!riders.has('plan')) db.exec("ALTER TABLE couriers ADD COLUMN plan TEXT CHECK (plan IN ('STANDARD', 'PRO'))");
  if (!columns('menu_categories').has('archived')) db.exec('ALTER TABLE menu_categories ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
  if (!columns('menu_items').has('archived')) db.exec('ALTER TABLE menu_items ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
  const items = columns('menu_items');
  if (!items.has('unavailable_reason')) db.exec('ALTER TABLE menu_items ADD COLUMN unavailable_reason TEXT');
  if (!items.has('available_at')) db.exec('ALTER TABLE menu_items ADD COLUMN available_at TEXT');
  const orders = columns('orders');
  if (!orders.has('fulfillment')) {
    db.exec("ALTER TABLE orders ADD COLUMN fulfillment TEXT NOT NULL DEFAULT 'DELIVERY' CHECK (fulfillment IN ('DELIVERY', 'PICKUP'))");
  }
  if (!orders.has('courier_id')) db.exec('ALTER TABLE orders ADD COLUMN courier_id INTEGER REFERENCES couriers(id)');
  if (!orders.has('courier_assigned_at')) db.exec('ALTER TABLE orders ADD COLUMN courier_assigned_at TEXT');
  if (!orders.has('picked_up_at')) db.exec('ALTER TABLE orders ADD COLUMN picked_up_at TEXT');
  if (!orders.has('code_attempts')) db.exec('ALTER TABLE orders ADD COLUMN code_attempts INTEGER NOT NULL DEFAULT 0');
  if (!orders.has('accepted_at')) db.exec('ALTER TABLE orders ADD COLUMN accepted_at TEXT');
  // Clé secrète de la commande, gardée par le téléphone du client : messagerie et appels (0.14.0).
  if (!orders.has('customer_key_hash')) db.exec('ALTER TABLE orders ADD COLUMN customer_key_hash TEXT');
  // Livreur arrivé au point du client ; client signalé injoignable (0.14.0).
  if (!orders.has('arrived_at')) db.exec('ALTER TABLE orders ADD COLUMN arrived_at TEXT');
  if (!orders.has('unreachable_at')) db.exec('ALTER TABLE orders ADD COLUMN unreachable_at TEXT');
  // Heure de la livraison (ou du retrait) : point de départ du message « notez votre repas » (0.15.0).
  if (!orders.has('delivered_at')) db.exec('ALTER TABLE orders ADD COLUMN delivered_at TEXT');
  // Messagerie créée sans accusés de réception ni événements (essais de la 0.14.0) : table reconstruite.
  const talk = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'order_messages'").get();
  if (talk && !talk.sql.includes("'EVENT'")) {
    db.exec('BEGIN');
    try {
      db.exec('ALTER TABLE order_messages RENAME TO order_messages_v1');
      db.exec('DROP INDEX IF EXISTS idx_order_messages');
      db.exec(SCHEMA.slice(SCHEMA.indexOf('CREATE TABLE IF NOT EXISTS order_messages'), SCHEMA.indexOf('CREATE INDEX IF NOT EXISTS idx_order_messages')));
      db.exec('INSERT INTO order_messages (id, order_id, sender, kind, body, created_at) SELECT id, order_id, sender, kind, body, created_at FROM order_messages_v1');
      db.exec('DROP TABLE order_messages_v1');
      db.exec('CREATE INDEX IF NOT EXISTS idx_order_messages ON order_messages(order_id, id)');
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_order_messages_client ON order_messages(order_id, client_id) WHERE client_id IS NOT NULL');
  // Photos de couverture des restaurants (0.11.0) : la table créée en 0.10.0 n'acceptait que les
  // photos de livreur et les logos. SQLite ne modifie pas une contrainte : on reconstruit la table.
  const photos = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'profile_photos'").get();
  if (photos && !photos.sql.includes("'COVER'")) {
    db.exec('BEGIN');
    try {
      db.exec('ALTER TABLE profile_photos RENAME TO profile_photos_v1');
      db.exec(photos.sql.replace('profile_photos_v1', 'profile_photos').replace("'RESTAURANT')", "'RESTAURANT', 'COVER')"));
      db.exec('INSERT INTO profile_photos (kind, owner_id, mime, data, token, updated_at) SELECT kind, owner_id, mime, data, token, updated_at FROM profile_photos_v1');
      db.exec('DROP TABLE profile_photos_v1');
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
  }
  // Index sur des colonnes ajoutées par migration : créés après elles.
  db.exec('CREATE INDEX IF NOT EXISTS idx_orders_courier ON orders(courier_id, status)');
}

module.exports = { openDatabase };
