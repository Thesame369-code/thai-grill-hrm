-- Ghiền Thái HRM — thêm Sổ đặt bàn + Quỹ ve chai.
-- Dán toàn bộ vào Supabase Dashboard → SQL Editor → Run. Chạy lại nhiều lần vẫn an toàn (không xoá gì).

-- ───────────── Đặt bàn ─────────────
do $$ begin
  create type reservation_status as enum ('confirmed', 'cancelled');
exception when duplicate_object then null; end $$;

create table if not exists reservations (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id) on delete cascade,
  reserve_date date not null,
  reserve_time time not null,
  customer_name text not null,
  phone text,
  guests integer not null default 2 check (guests between 1 and 500),
  table_label text,
  status reservation_status not null default 'confirmed',
  note text,
  created_by uuid references employees(id),
  updated_by uuid references employees(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reservations_day_idx on reservations (branch_id, reserve_date, reserve_time);

-- ───────────── Quỹ ve chai ─────────────
create table if not exists scrap_incomes (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id) on delete cascade,
  income_date date not null,
  amount integer not null check (amount > 0),
  note text,
  created_by uuid references employees(id),
  created_at timestamptz not null default now()
);
create index if not exists scrap_incomes_day_idx on scrap_incomes (branch_id, income_date desc);

create table if not exists scrap_payouts (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id) on delete cascade,
  payout_date date not null,
  amount integer not null check (amount > 0),
  per_person integer not null check (per_person > 0),
  note text,
  created_by uuid references employees(id),
  created_at timestamptz not null default now()
);
create index if not exists scrap_payouts_day_idx on scrap_payouts (branch_id, payout_date desc);

create table if not exists scrap_payout_recipients (
  payout_id uuid not null references scrap_payouts(id) on delete cascade,
  employee_id uuid not null references employees(id),
  amount integer not null check (amount > 0),
  primary key (payout_id, employee_id)
);

alter table reservations enable row level security;
alter table scrap_incomes enable row level security;
alter table scrap_payouts enable row level security;
alter table scrap_payout_recipients enable row level security;

drop trigger if exists audit_scrap_incomes on scrap_incomes;
create trigger audit_scrap_incomes after insert or update or delete on scrap_incomes
  for each row execute function audit_trigger();
drop trigger if exists audit_scrap_payouts on scrap_payouts;
create trigger audit_scrap_payouts after insert or update or delete on scrap_payouts
  for each row execute function audit_trigger();

-- Kiểm tra lại: phải ra 4 dòng.
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('reservations', 'scrap_incomes', 'scrap_payouts', 'scrap_payout_recipients')
order by 1;
