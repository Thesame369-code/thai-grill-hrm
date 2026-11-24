-- Khoá tạm tài khoản nhân viên (chặn đăng nhập, giữ hồ sơ & lịch)
alter table employees
  add column if not exists locked_at timestamptz,
  add column if not exists locked_reason text,
  add column if not exists locked_by uuid references employees(id) on delete set null;
