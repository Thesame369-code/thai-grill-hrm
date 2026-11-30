-- GHIỀN THÁI HRM — CẬP NHẬT 12/2026
--  1) Lịch sử mức lương theo ngày hiệu lực (đổi lương 22k → 25k từ ngày X)
--  2) Gộp vị trí Bếp nướng + Phụ bếp thành Bếp
-- Chạy 1 lần trong Supabase SQL Editor (chạy lại cũng an toàn).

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

-- Gộp "Bếp nướng" + "Phụ bếp" thành một vị trí "Bếp" (giữ nhân viên, ca trống, việc ca đang gắn).
-- Chạy lại an toàn; không làm gì nếu không có 2 vị trí cũ.
do $$
declare
  bep uuid;
  old uuid;
begin
  if not exists (select 1 from positions where name in ('Bếp nướng', 'Phụ bếp')) then
    return;
  end if;
  select id into bep from positions where name in ('Bếp', 'Bếp nướng', 'Phụ bếp')
    order by (name = 'Bếp') desc, (name = 'Bếp nướng') desc limit 1;
  for old in select id from positions where name in ('Bếp', 'Bếp nướng', 'Phụ bếp') and id <> bep loop
    update employees   set position_id = bep where position_id = old;
    update open_shifts set position_id = bep where position_id = old;
    update tasks       set position_id = bep where position_id = old;
    delete from positions where id = old;
  end loop;
  update positions set name = 'Bếp' where id = bep;
end $$;

insert into supabase_migrations.schema_migrations (version, name) values ('0007', 'pay_rates'), ('0008', 'merge_kitchen') on conflict do nothing;

select 'XONG ✓ — ' || (select string_agg(name, ', ' order by name) from positions) as ket_qua;
