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
