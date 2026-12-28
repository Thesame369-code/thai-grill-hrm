-- Sổ đặt bàn (quản lý nhập, nhân viên xem) + Quỹ ve chai (ghi thu, chia cho người được chọn).

-- ───────────── Đặt bàn ─────────────
create type reservation_status as enum ('confirmed', 'cancelled');

create table reservations (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id) on delete cascade,
  reserve_date date not null,
  reserve_time time not null,
  customer_name text not null,
  phone text,
  guests integer not null default 2 check (guests between 1 and 500),
  table_label text,                                  -- khu vực / số bàn
  status reservation_status not null default 'confirmed',
  note text,
  created_by uuid references employees(id),
  updated_by uuid references employees(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reservations_day_idx on reservations (branch_id, reserve_date, reserve_time);

-- ───────────── Quỹ ve chai ─────────────
create table scrap_incomes (                         -- phiếu thu tiền bán ve chai
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id) on delete cascade,
  income_date date not null,
  amount integer not null check (amount > 0),        -- VND
  note text,
  created_by uuid references employees(id),
  created_at timestamptz not null default now()
);
create index scrap_incomes_day_idx on scrap_incomes (branch_id, income_date desc);

create table scrap_payouts (                         -- một lần chia quỹ
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id) on delete cascade,
  payout_date date not null,
  amount integer not null check (amount > 0),        -- tổng đã chia = per_person × số người
  per_person integer not null check (per_person > 0),
  note text,
  created_by uuid references employees(id),
  created_at timestamptz not null default now()
);
create index scrap_payouts_day_idx on scrap_payouts (branch_id, payout_date desc);

create table scrap_payout_recipients (               -- ai được nhận trong lần chia đó
  payout_id uuid not null references scrap_payouts(id) on delete cascade,
  employee_id uuid not null references employees(id),
  amount integer not null check (amount > 0),
  primary key (payout_id, employee_id)
);

-- RLS: chỉ server (service role) đọc/ghi, giống các bảng khác của app.
alter table reservations enable row level security;
alter table scrap_incomes enable row level security;
alter table scrap_payouts enable row level security;
alter table scrap_payout_recipients enable row level security;

-- Tiền quỹ: ghi nhật ký mọi thay đổi.
create trigger audit_scrap_incomes after insert or update or delete on scrap_incomes
  for each row execute function audit_trigger();
create trigger audit_scrap_payouts after insert or update or delete on scrap_payouts
  for each row execute function audit_trigger();
