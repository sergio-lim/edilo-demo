create table if not exists companies (
  id text primary key,
  name text not null,
  email text not null,
  phone text not null,
  status text not null default 'activa',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists buildings (
  id text primary key,
  company_id text not null references companies(id),
  name text not null,
  address text not null,
  price_barbacoa integer not null,
  price_salon integer not null,
  requires_approval boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists users (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  name text not null,
  phone text not null default '',
  role text not null,
  company_id text references companies(id),
  building_id text references buildings(id),
  apartment text,
  resident_status text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists employees (
  id text primary key,
  company_id text not null references companies(id),
  name text not null,
  phone text not null,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id text primary key,
  company_id text not null references companies(id),
  building_id text not null references buildings(id),
  resident_user_id text references users(id),
  apartment text not null,
  neighbor_name text not null,
  phone text not null default '',
  service text not null,
  date date not null,
  time text not null,
  price integer not null,
  status text not null,
  employee_id text references employees(id),
  employee_name text,
  rejection_reason text,
  source text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists orders_active_slot
  on orders (building_id, service, date, time)
  where status <> 'rechazado';

create table if not exists notifications (
  id text primary key,
  user_id text not null references users(id),
  order_id text references orders(id),
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id text primary key,
  user_id text not null references users(id),
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists users_company_idx on users (company_id);
create index if not exists users_building_idx on users (building_id);
create index if not exists orders_company_idx on orders (company_id);
create index if not exists orders_building_idx on orders (building_id);
create index if not exists notifications_user_idx on notifications (user_id);
