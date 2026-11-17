-- ═══════════════════════════════════════════════════════════════
-- GHIỀN THÁI HRM — KHỞI TẠO DATABASE (chạy 1 lần trong Supabase SQL Editor)
-- Gồm migrations 0001→0005 + dữ liệu ban đầu (chi nhánh, vị trí, ca mẫu, ngày lễ).
-- Không có dữ liệu mẫu / nhân viên giả.
-- ═══════════════════════════════════════════════════════════════

-- ───────── 0001_init.sql ─────────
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

-- ───────── 0002_full_app.sql ─────────
-- Ghiền Thái HRM — mở rộng lược đồ cho toàn bộ luồng trong Figma (hàng 1–12).
-- Truy cập dữ liệu đi qua server (service role) sau khi đã kiểm tra quyền trong app;
-- các bảng mới bật RLS và KHÔNG có policy → client (anon/authenticated) không đọc/ghi trực tiếp được.

-- ───────────── Nhân viên ─────────────
alter type pay_type add value if not exists 'monthly';

alter table employees
  add column if not exists hired_on date,
  add column if not exists standard_shift_hours numeric(4,2) not null default 6,
  add column if not exists monthly_salary integer check (monthly_salary >= 0),
  add column if not exists annual_leave_days numeric(4,1) not null default 12,
  add column if not exists last_working_day date,
  add column if not exists bank_name text,
  add column if not exists bank_account text,
  add column if not exists must_change_password boolean not null default false;

-- Lương tháng không cần hourly_rate/shift_rate → nới ràng buộc cũ (app kiểm tra theo pay_type).
alter table employees drop constraint if exists employees_check;
alter table employees drop constraint if exists employees_check1;

create table employee_prefs (
  employee_id uuid primary key references employees(id) on delete cascade,
  remind_before_shift boolean not null default true,
  open_shift_alerts boolean not null default true,
  promos boolean not null default false
);

-- ───────────── Cài đặt quán ─────────────
alter table branches
  add column if not exists require_selfie boolean not null default true,
  add column if not exists max_gps_accuracy_m integer not null default 50,
  add column if not exists late_grace_minutes integer not null default 5,
  add column if not exists early_leave_grace_minutes integer not null default 5,
  add column if not exists ot_min_minutes integer not null default 30,
  add column if not exists ot_rounding_minutes integer not null default 15,
  add column if not exists ot_multiplier_weekday numeric(4,2) not null default 1.5,
  add column if not exists ot_multiplier_weekend numeric(4,2) not null default 2,
  add column if not exists ot_multiplier_holiday numeric(4,2) not null default 3,
  add column if not exists holiday_regular_multiplier numeric(4,2) not null default 3,
  add column if not exists night_premium numeric(4,2) not null default 0.3,
  add column if not exists night_ot_extra numeric(4,2) not null default 0.2,
  add column if not exists payday_of_month integer not null default 5;

-- ───────────── Chấm công ─────────────
create type ot_status as enum ('none', 'pending', 'approved', 'rejected');
create type selfie_review as enum ('unreviewed', 'valid', 'suspicious');

alter table attendance
  add column if not exists late_minutes integer not null default 0,
  add column if not exists late_reason text,
  add column if not exists check_in_accuracy_m integer,
  add column if not exists check_out_accuracy_m integer,
  add column if not exists device text,
  add column if not exists ot_status ot_status not null default 'none',
  add column if not exists ot_reason text,
  add column if not exists ot_requested_minutes integer,
  add column if not exists ot_approved_minutes integer,
  add column if not exists selfie_review selfie_review not null default 'unreviewed',
  add column if not exists reject_reason text;

create table missed_punches (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references attendance(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  requested_check_out timestamptz not null,
  reason text not null,
  attachment text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references employees(id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);
create index on missed_punches (status);

-- ───────────── Đơn từ (thay bảng requests chung) ─────────────
drop table if exists requests;
drop type if exists request_type;
drop type if exists request_status;

create type leave_type as enum ('annual', 'sick', 'unpaid');
create type decision_status as enum ('pending', 'approved', 'rejected', 'cancelled');

create table leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  leave_type leave_type not null,
  from_date date not null,
  to_date date not null,
  days numeric(4,1) not null check (days > 0),
  reason text not null,
  attachment text,
  status decision_status not null default 'pending',
  decided_by uuid references employees(id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  check (to_date >= from_date)
);
create index on leave_requests (employee_id, from_date);

create table swap_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references employees(id) on delete cascade,
  requester_schedule_id uuid not null references schedules(id) on delete cascade,
  target_employee_id uuid not null references employees(id) on delete cascade,
  target_schedule_id uuid references schedules(id) on delete cascade, -- null = nhường ca
  message text,
  target_status text not null default 'pending' check (target_status in ('pending', 'accepted', 'declined')),
  target_note text,
  target_responded_at timestamptz,
  status text not null default 'pending_target'
    check (status in ('pending_target', 'pending_manager', 'approved', 'rejected', 'declined', 'cancelled')),
  decided_by uuid references employees(id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);

create table open_shifts (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  shift_template_id uuid references shift_templates(id),
  position_id uuid references positions(id),
  work_date date not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  unpaid_break_minutes integer not null default 0,
  slots integer not null default 1 check (slots >= 0),
  reason text,
  posted_by uuid references employees(id),
  status text not null default 'open' check (status in ('open', 'filled', 'cancelled')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- ───────────── Giao việc (thiết kế lại) ─────────────
drop table if exists task_logs;
drop table if exists tasks;
drop type if exists task_priority;
drop type if exists task_status;

create type task_phase as enum ('open', 'during', 'close');

create table tasks (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  title text not null,
  instructions text,
  phase task_phase not null default 'during',
  due_time time,
  requires_photo boolean not null default false,
  recurring_daily boolean not null default true,
  work_date date,                                      -- việc một lần (khi recurring_daily = false)
  shift_template_ids uuid[] not null default '{}',     -- áp dụng cho các ca mẫu này
  position_id uuid references positions(id),           -- giao cho vị trí (nhóm)
  employee_id uuid references employees(id),           -- hoặc một người cụ thể
  active boolean not null default true,
  created_by uuid references employees(id),
  created_at timestamptz not null default now(),
  check (recurring_daily or work_date is not null)
);

create table task_logs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  work_date date not null,
  done_at timestamptz not null default now(),
  photo text,
  photo_taken_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  unique (task_id, work_date, employee_id)
);

-- ───────────── Lương ─────────────
alter table payroll_periods
  add column if not exists total_net bigint,
  add column if not exists payslip_count integer;

alter table payslips
  add column if not exists sent_at timestamptz,
  add column if not exists payout_expected date;

create table payslip_disputes (
  id uuid primary key default gen_random_uuid(),
  payslip_id uuid not null references payslips(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  category text not null,
  description text not null,
  attachment text,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected', 'cancelled')),
  response text,
  adjustment_amount integer,
  resolved_by uuid references employees(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

-- ───────────── Thông báo ─────────────
create table notifications (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  kind text not null,                -- leave | swap | payslip | shift | attendance | task | system
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (employee_id, created_at desc);

-- ───────────── Quên mật khẩu (OTP) ─────────────
create table password_resets (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  verified_at timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- ───────────── Nhật ký dễ đọc cho chủ quán ─────────────
alter table audit_logs
  add column if not exists category text,          -- payroll | attendance | staff | schedule | settings
  add column if not exists summary text,
  add column if not exists detail text,
  add column if not exists actor_employee_id uuid references employees(id);

-- ───────────── RLS cho bảng mới: chỉ server (service role) ─────────────
alter table employee_prefs enable row level security;
alter table missed_punches enable row level security;
alter table leave_requests enable row level security;
alter table swap_requests enable row level security;
alter table open_shifts enable row level security;
alter table tasks enable row level security;
alter table task_logs enable row level security;
alter table payslip_disputes enable row level security;
alter table notifications enable row level security;
alter table password_resets enable row level security;

-- Audit cho các bảng nhạy cảm mới
create trigger audit_missed_punches after insert or update or delete on missed_punches
  for each row execute function audit_trigger();
create trigger audit_payslip_disputes after insert or update or delete on payslip_disputes
  for each row execute function audit_trigger();

-- ───────── 0003_missed_punch_kind.sql ─────────
-- Chấm công bù cho cả giờ vào (ngoài khu vực / quên chấm vào) và giờ ra (quên chấm ra).
alter table missed_punches
  add column if not exists kind text not null default 'check_out' check (kind in ('check_in', 'check_out')),
  add column if not exists requested_at timestamptz;
update missed_punches set requested_at = requested_check_out where requested_at is null;
alter table missed_punches alter column requested_check_out drop not null;
alter table missed_punches alter column requested_at set not null;

-- Chỉ số cho các truy vấn hay dùng (tốc độ)
create index if not exists schedules_employee_date on schedules (employee_id, work_date);
create index if not exists attendance_schedule on attendance (schedule_id);
create index if not exists attendance_status_idx on attendance (status) where status = 'pending';
create index if not exists attendance_ot_pending on attendance (ot_status) where ot_status = 'pending';
create index if not exists leave_status_idx on leave_requests (status);
create index if not exists swap_status_idx on swap_requests (status);
create index if not exists task_logs_date on task_logs (work_date);
create index if not exists payslips_employee on payslips (employee_id);
create index if not exists notifications_unread on notifications (employee_id) where read_at is null;
create index if not exists open_shifts_date on open_shifts (work_date) where status = 'open';

-- ───────── 0004_open_shift_source.sql ─────────
-- Ca trống do nhân viên nhường: khi có người nhận thì chuyển ca gốc sang người nhận.
alter table open_shifts add column if not exists source_schedule_id uuid references schedules(id) on delete set null;

-- ───────── 0005_audit_immutable.sql ─────────
-- Nhật ký chỉ được ghi thêm, không sửa / xoá (kể cả service role qua API)
create or replace function audit_logs_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'Nhật ký chỉ được ghi thêm, không thể sửa hoặc xoá';
end $$;
drop trigger if exists audit_logs_no_change on audit_logs;
create trigger audit_logs_no_change before update or delete on audit_logs
  for each row execute function audit_logs_append_only();

create index if not exists audit_logs_at_idx on audit_logs (at desc) where summary is not null;
create index if not exists audit_logs_cat_idx on audit_logs (category, at desc) where summary is not null;

-- ───────── Ghi nhận đã áp migration (để sau này `supabase db push` không chạy lại) ─────────
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
  ('0001', 'init'), ('0002', 'full_app'), ('0003', 'missed_punch_kind'), ('0004', 'open_shift_source'), ('0005', 'audit_immutable')
on conflict do nothing;

-- ───────── Dữ liệu ban đầu ─────────
-- Toạ độ quán: đặt chính xác sau trong app (Cài đặt › Chấm công › "Dùng vị trí hiện tại").
insert into branches (name, address, radius_m)
select 'Ghiền Thái', null, 100 where not exists (select 1 from branches);

insert into positions (name)
select n from unnest(array['Quản lý ca','Bếp nướng','Phụ bếp','Phục vụ','Pha chế','Thu ngân']) n
where not exists (select 1 from positions);

insert into shift_templates (branch_id, name, start_time, end_time, unpaid_break_minutes, color)
select b.id, t.name, t.s::time, t.e::time, t.br, t.c
from (select id from branches limit 1) b,
     (values ('Ca trưa','10:00','14:00',0,'#facc15'), ('Ca full','10:00','22:00',60,'#facc15'), ('Ca tối','17:00','23:00',0,'#dc2626')) t(name, s, e, br, c)
where not exists (select 1 from shift_templates);

-- Ngày lễ dương lịch cố định. Tết Nguyên Đán, Giỗ Tổ, ngày nghỉ liền kề 2/9: thêm trong app mỗi năm.
insert into holidays (date, name) values
  ('2026-01-01','Tết Dương lịch'), ('2026-04-30','Ngày Thống nhất'), ('2026-05-01','Quốc tế Lao động'), ('2026-09-02','Quốc khánh'),
  ('2027-01-01','Tết Dương lịch'), ('2027-04-30','Ngày Thống nhất'), ('2027-05-01','Quốc tế Lao động'), ('2027-09-02','Quốc khánh')
on conflict (date) do nothing;

select 'XONG ✓ — đã tạo ' || (select count(*) from information_schema.tables where table_schema = 'public') || ' bảng' as ket_qua;
