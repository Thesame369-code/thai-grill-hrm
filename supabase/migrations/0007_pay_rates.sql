-- Lịch sử mức lương: mỗi lần đổi lương ghi 1 dòng kèm ngày hiệu lực.
-- Tính lương: mỗi ca dùng mức có hiệu lực vào ngày của ca đó.
create table if not exists pay_rates (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  effective_from date not null,
  pay_type pay_type not null,
  hourly_rate integer,
  shift_rate integer,
  standard_shift_hours numeric(4,1),
  monthly_salary integer,
  note text,
  created_by uuid references employees(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (employee_id, effective_from)
);
create index if not exists pay_rates_emp_idx on pay_rates (employee_id, effective_from desc);
alter table pay_rates enable row level security;
