-- Thai Grill HRM — lược đồ khởi tạo
-- Vai trò: owner (chủ), manager (quản lý), staff (nhân viên).
-- Mọi bảng đều bật RLS. Nhân viên chỉ thấy dữ liệu của mình; owner/manager thấy theo chi nhánh.

create extension if not exists btree_gist;

-- ───────────── Danh mục ─────────────
create table branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  lat double precision,
  lng double precision,
  radius_m integer not null default 100,          -- bán kính geofence chấm công
  timezone text not null default 'Asia/Ho_Chi_Minh',
  created_at timestamptz not null default now()
);

create table positions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique                       -- Bếp nướng, Phục vụ, Thu ngân, Pha chế...
);

create type app_role as enum ('owner', 'manager', 'staff');
create type pay_type as enum ('hourly', 'per_shift');
create type employee_status as enum ('active', 'inactive');

create table employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  code text not null unique,                      -- mã NV, vd NV001
  full_name text not null,
  phone text unique,
  position_id uuid references positions(id),
  role app_role not null default 'staff',
  pay_type pay_type not null default 'hourly',
  hourly_rate integer check (hourly_rate >= 0),   -- VND
  shift_rate integer check (shift_rate >= 0),     -- VND / ca
  status employee_status not null default 'active',
  photo_consent_at timestamptz,                   -- thời điểm đồng ý chụp selfie (Luật 91/2025/QH15)
  created_at timestamptz not null default now(),
  check (pay_type <> 'hourly' or hourly_rate is not null),
  check (pay_type <> 'per_shift' or shift_rate is not null)
);

create table employee_branches (
  employee_id uuid references employees(id) on delete cascade,
  branch_id uuid references branches(id) on delete cascade,
  primary key (employee_id, branch_id)
);

create table shift_templates (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id) on delete cascade,
  name text not null,                             -- Ca trưa, Ca tối, Ca gãy...
  start_time time not null,
  end_time time not null,                         -- end <= start nghĩa là qua nửa đêm
  unpaid_break_minutes integer not null default 0,
  coefficient numeric(4,2) not null default 1,
  shift_rate integer,                             -- ghi đè giá ca (per_shift)
  color text,
  active boolean not null default true
);

create table holidays (
  date date primary key,
  name text not null
);

-- ───────────── Xếp ca ─────────────
create type schedule_status as enum ('registered', 'approved', 'cancelled');

create table schedules (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  branch_id uuid not null references branches(id),
  shift_template_id uuid references shift_templates(id),
  work_date date not null,
  starts_at timestamptz not null,                 -- chụp lại giờ ca tại thời điểm xếp
  ends_at timestamptz not null,
  unpaid_break_minutes integer not null default 0,
  status schedule_status not null default 'approved',
  note text,
  created_by uuid references employees(id),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Cảnh báo trùng ca: một người không thể có 2 ca chồng giờ.
  exclude using gist (
    employee_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status <> 'cancelled')
);
create index on schedules (branch_id, work_date);

-- ───────────── Chấm công ─────────────
create type attendance_status as enum ('pending', 'approved', 'rejected');
create type attendance_method as enum ('gps_selfie', 'manual');

create table attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  branch_id uuid not null references branches(id),
  schedule_id uuid references schedules(id) on delete set null,
  check_in timestamptz,
  check_out timestamptz,
  method attendance_method not null default 'gps_selfie',
  check_in_photo text,                            -- path trong Storage bucket "selfies"
  check_out_photo text,
  check_in_lat double precision,
  check_in_lng double precision,
  check_in_distance_m integer,
  check_out_lat double precision,
  check_out_lng double precision,
  check_out_distance_m integer,
  overtime_approved boolean not null default false,
  status attendance_status not null default 'pending',
  reviewed_by uuid references employees(id),
  reviewed_at timestamptz,
  note text,                                      -- lý do chấm công bù
  created_at timestamptz not null default now(),
  check (check_out is null or check_in is null or check_out > check_in)
);
create unique index on attendance (schedule_id) where schedule_id is not null;
create index on attendance (employee_id, check_in);

-- ───────────── Nghỉ phép & đơn từ ─────────────
create type request_type as enum ('leave', 'swap_shift', 'missed_punch');
create type request_status as enum ('pending', 'approved', 'rejected', 'cancelled');

create table requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  type request_type not null,
  from_at timestamptz,
  to_at timestamptz,
  schedule_id uuid references schedules(id),      -- ca liên quan (đổi ca / chấm bù)
  swap_with_employee_id uuid references employees(id),
  reason text,
  status request_status not null default 'pending',
  reviewed_by uuid references employees(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ───────────── Lương ─────────────
create type component_kind as enum ('allowance', 'bonus', 'penalty', 'deduction');
create type payroll_status as enum ('draft', 'locked', 'paid');
create type payslip_status as enum ('draft', 'sent', 'confirmed', 'disputed', 'paid');

create table payroll_periods (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  period_start date not null,
  period_end date not null,
  status payroll_status not null default 'draft',
  rules jsonb not null default '{}'::jsonb,       -- snapshot AttendanceRules + PayRules khi chốt
  locked_by uuid references employees(id),
  locked_at timestamptz,
  unique (branch_id, period_start, period_end),
  check (period_end >= period_start)
);

create table pay_components (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references payroll_periods(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  kind component_kind not null,
  label text not null,
  amount integer not null check (amount >= 0),
  created_by uuid references employees(id),
  created_at timestamptz not null default now()
);

create table payslips (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references payroll_periods(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  total_regular_minutes integer not null default 0,
  total_overtime_minutes integer not null default 0,
  total_night_minutes integer not null default 0,
  base_pay integer not null default 0,
  overtime_pay integer not null default 0,
  night_pay integer not null default 0,
  allowances integer not null default 0,
  bonuses integer not null default 0,
  penalties integer not null default 0,
  deductions integer not null default 0,
  gross integer not null default 0,
  net integer not null default 0,
  detail jsonb not null default '{}'::jsonb,      -- dòng từng ca (PayslipLine[])
  status payslip_status not null default 'draft',
  confirmed_at timestamptz,
  dispute_note text,
  paid_at timestamptz,
  unique (period_id, employee_id)
);

-- ───────────── Giao việc ─────────────
create type task_priority as enum ('normal', 'urgent', 'mandatory');
create type task_status as enum ('open', 'done', 'cancelled');

create table tasks (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  title text not null,
  description text,
  priority task_priority not null default 'normal',
  requires_photo boolean not null default false,
  -- Giao cho 1 trong 3: một người, một vị trí (nhóm), hoặc một ca mẫu.
  assignee_employee_id uuid references employees(id),
  assignee_position_id uuid references positions(id),
  assignee_shift_template_id uuid references shift_templates(id),
  due_date date,
  recurring_daily boolean not null default false, -- checklist mở/đóng quán mỗi ngày
  created_by uuid references employees(id),
  created_at timestamptz not null default now(),
  check (num_nonnulls(assignee_employee_id, assignee_position_id, assignee_shift_template_id) = 1)
);

create table task_logs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  employee_id uuid not null references employees(id),
  work_date date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  status task_status not null default 'done',
  photo text,
  note text,
  created_at timestamptz not null default now(),
  unique (task_id, work_date, employee_id)
);

-- ───────────── Audit ─────────────
create table audit_logs (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid,
  action text not null,                            -- INSERT / UPDATE / DELETE
  actor uuid,                                      -- auth.uid()
  old_data jsonb,
  new_data jsonb,
  at timestamptz not null default now()
);

create or replace function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_logs (table_name, row_id, action, actor, old_data, new_data)
  values (
    tg_table_name,
    coalesce((case when tg_op = 'DELETE' then old.id else new.id end), null),
    tg_op,
    auth.uid(),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create trigger audit_attendance after insert or update or delete on attendance
  for each row execute function audit_trigger();
create trigger audit_pay_components after insert or update or delete on pay_components
  for each row execute function audit_trigger();
create trigger audit_payslips after insert or update or delete on payslips
  for each row execute function audit_trigger();
create trigger audit_payroll_periods after insert or update or delete on payroll_periods
  for each row execute function audit_trigger();
create trigger audit_employees after insert or update or delete on employees
  for each row execute function audit_trigger();

-- Kỳ lương đã chốt thì không sửa được công / khoản lương của kỳ đó.
create or replace function guard_locked_period() returns trigger
language plpgsql as $$
declare v_status payroll_status;
begin
  select status into v_status from payroll_periods
   where id = coalesce(new.period_id, old.period_id);
  if v_status in ('locked', 'paid') then
    raise exception 'Kỳ lương đã chốt, không thể sửa';
  end if;
  return coalesce(new, old);
end $$;

create trigger guard_pay_components before insert or update or delete on pay_components
  for each row execute function guard_locked_period();

-- ───────────── Hàm phân quyền ─────────────
create or replace function current_employee_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from employees where user_id = auth.uid() and status = 'active'
$$;

create or replace function current_role_is(roles app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from employees
     where user_id = auth.uid() and status = 'active' and role = any(roles)
  )
$$;

create or replace function manages_branch(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select current_role_is(array['owner']::app_role[])
      or (current_role_is(array['manager']::app_role[]) and exists (
            select 1 from employee_branches
             where employee_id = current_employee_id() and branch_id = b))
$$;

-- ───────────── RLS ─────────────
alter table branches enable row level security;
alter table positions enable row level security;
alter table employees enable row level security;
alter table employee_branches enable row level security;
alter table shift_templates enable row level security;
alter table holidays enable row level security;
alter table schedules enable row level security;
alter table attendance enable row level security;
alter table requests enable row level security;
alter table payroll_periods enable row level security;
alter table pay_components enable row level security;
alter table payslips enable row level security;
alter table tasks enable row level security;
alter table task_logs enable row level security;
alter table audit_logs enable row level security;

-- Danh mục: mọi nhân viên đang làm được đọc; owner/manager được sửa.
create policy read_all on branches for select using (current_employee_id() is not null);
create policy write_owner on branches for all using (current_role_is(array['owner']::app_role[]));
create policy read_all on positions for select using (current_employee_id() is not null);
create policy write_mgr on positions for all using (current_role_is(array['owner','manager']::app_role[]));
create policy read_all on holidays for select using (current_employee_id() is not null);
create policy write_mgr on holidays for all using (current_role_is(array['owner','manager']::app_role[]));
create policy read_all on shift_templates for select using (current_employee_id() is not null);
create policy write_mgr on shift_templates for all using (manages_branch(branch_id));

-- Nhân viên: xem đồng nghiệp (để xem lịch nhóm); owner/manager sửa.
create policy read_all on employees for select using (current_employee_id() is not null);
create policy write_mgr on employees for all using (current_role_is(array['owner','manager']::app_role[]));
create policy read_all on employee_branches for select using (current_employee_id() is not null);
create policy write_mgr on employee_branches for all using (current_role_is(array['owner','manager']::app_role[]));

-- Lịch: ai cũng xem lịch nhóm; nhân viên tự đăng ký ca (status = registered); quản lý duyệt/sửa.
create policy read_all on schedules for select using (current_employee_id() is not null);
create policy self_register on schedules for insert
  with check (employee_id = current_employee_id() and status = 'registered');
create policy write_mgr on schedules for all using (manages_branch(branch_id));

-- Chấm công: nhân viên xem của mình; ghi qua server action (service role) để kiểm tra GPS.
create policy read_own on attendance for select using (employee_id = current_employee_id());
create policy read_mgr on attendance for select using (manages_branch(branch_id));
create policy write_mgr on attendance for update using (manages_branch(branch_id));

-- Đơn từ
create policy own on requests for select using (employee_id = current_employee_id());
create policy own_insert on requests for insert
  with check (employee_id = current_employee_id() and status = 'pending');
create policy own_cancel on requests for update
  using (employee_id = current_employee_id() and status = 'pending')
  with check (status = 'cancelled');
create policy mgr on requests for all using (current_role_is(array['owner','manager']::app_role[]));

-- Lương: chỉ owner/manager; nhân viên chỉ xem phiếu đã gửi của mình.
create policy mgr on payroll_periods for all using (manages_branch(branch_id));
create policy mgr on pay_components for all using (
  exists (select 1 from payroll_periods p where p.id = period_id and manages_branch(p.branch_id)));
create policy own_comp on pay_components for select using (employee_id = current_employee_id());
create policy mgr on payslips for all using (
  exists (select 1 from payroll_periods p where p.id = period_id and manages_branch(p.branch_id)));
create policy own_read on payslips for select
  using (employee_id = current_employee_id() and status <> 'draft');
-- Xác nhận / khiếu nại phiếu lương: đi qua server action (kiểm tra chuyển trạng thái hợp lệ).

-- Giao việc
create policy read_all on tasks for select using (current_employee_id() is not null);
create policy mgr on tasks for all using (manages_branch(branch_id));
create policy read_all on task_logs for select using (current_employee_id() is not null);
create policy own_insert on task_logs for insert with check (employee_id = current_employee_id());

-- Audit: chỉ owner đọc.
create policy owner_read on audit_logs for select using (current_role_is(array['owner']::app_role[]));

-- ───────────── Storage ─────────────
-- Ảnh selfie chấm công: bucket riêng tư, chỉ server (service role) ghi; quản lý xem qua signed URL.
insert into storage.buckets (id, name, public) values ('selfies', 'selfies', false)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('task-photos', 'task-photos', false)
  on conflict (id) do nothing;
