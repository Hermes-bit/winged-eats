-- Socle prive pour les partenaires et commandes a emporter.
-- Ne pas executer avant d'avoir lu docs/pickup-supabase.md.
-- L'ensemble est atomique : une erreur annule toutes les modifications.
begin;

create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

-- Ne pas modifier une installation PostGIS existante dans un autre schema.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_extension e
    join pg_catalog.pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'postgis' and n.nspname = 'extensions'
  ) then
    raise exception 'PostGIS existe dans un autre schema ; arreter et adapter la migration.';
  end if;
end
$$;

-- Sans IF NOT EXISTS : ne jamais reutiliser silencieusement un schema existant.
create schema winged_pickup;
revoke all on schema winged_pickup from public, anon, authenticated;
grant usage on schema winged_pickup to service_role;

create table winged_pickup.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 150),
  google_place_id text unique,
  neighborhood text not null check (length(btrim(neighborhood)) between 1 and 100),
  address text not null check (length(btrim(address)) between 1 and 300),
  location extensions.geography(point, 4326),
  approval_status text not null default 'draft'
    check (approval_status in ('draft', 'pending', 'approved', 'rejected')),
  is_open boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index restaurants_location_idx on winged_pickup.restaurants using gist (location);

create table winged_pickup.restaurant_members (
  restaurant_id uuid not null references winged_pickup.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (restaurant_id, user_id)
);

create table winged_pickup.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references winged_pickup.restaurants(id),
  name text not null check (length(btrim(name)) between 1 and 100),
  position integer not null default 0,
  unique (id, restaurant_id)
);

create table winged_pickup.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references winged_pickup.restaurants(id),
  category_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 150),
  description text check (length(description) <= 1000),
  price_xof integer not null check (price_xof >= 0),
  available boolean not null default false,
  approval_status text not null default 'draft'
    check (approval_status in ('draft', 'pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id),
  foreign key (category_id, restaurant_id)
    references winged_pickup.menu_categories(id, restaurant_id)
);

-- Les chemins de fichiers appartiennent a un stockage prive ; aucune photo Google.
create table winged_pickup.restaurant_images (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references winged_pickup.restaurants(id),
  storage_path text not null unique check (length(btrim(storage_path)) between 1 and 500),
  kind text not null check (kind in ('logo', 'photo')),
  approval_status text not null default 'draft'
    check (approval_status in ('draft', 'pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table winged_pickup.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references winged_pickup.restaurants(id),
  customer_id uuid not null references auth.users(id),
  customer_name text not null check (length(btrim(customer_name)) between 1 and 80),
  customer_phone text not null check (customer_phone ~ '^\+226[0-9]{8}$'),
  note text check (length(note) <= 300),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'refused', 'preparing', 'ready', 'completed', 'cancelled')),
  subtotal_xof integer not null check (subtotal_xof >= 0),
  total_xof integer not null check (total_xof = subtotal_xof),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id)
);
create index orders_restaurant_status_idx on winged_pickup.orders (restaurant_id, status, created_at desc);
create index orders_customer_idx on winged_pickup.orders (customer_id, created_at desc);

create table winged_pickup.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  restaurant_id uuid not null,
  item_id uuid not null,
  item_name text not null check (length(btrim(item_name)) between 1 and 150),
  unit_price_xof integer not null check (unit_price_xof >= 0),
  quantity integer not null check (quantity between 1 and 20),
  line_total_xof bigint not null check (line_total_xof = unit_price_xof::bigint * quantity),
  foreign key (order_id, restaurant_id) references winged_pickup.orders(id, restaurant_id),
  foreign key (item_id, restaurant_id) references winged_pickup.menu_items(id, restaurant_id)
);
create index order_items_order_idx on winged_pickup.order_items (order_id);

alter table winged_pickup.restaurants enable row level security;
alter table winged_pickup.restaurant_members enable row level security;
alter table winged_pickup.menu_categories enable row level security;
alter table winged_pickup.menu_items enable row level security;
alter table winged_pickup.restaurant_images enable row level security;
alter table winged_pickup.orders enable row level security;
alter table winged_pickup.order_items enable row level security;
revoke all on all tables in schema winged_pickup from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema winged_pickup to service_role;

commit;
