-- GHIỀN THÁI HRM — CẬP NHẬT: khoá tạm tài khoản nhân viên
-- Chạy 1 lần trong Supabase SQL Editor (chạy lại cũng an toàn).

-- Khoá tạm tài khoản nhân viên (chặn đăng nhập, giữ hồ sơ & lịch)
alter table employees
  add column if not exists locked_at timestamptz,
  add column if not exists locked_reason text,
  add column if not exists locked_by uuid references employees(id) on delete set null;

insert into supabase_migrations.schema_migrations (version, name) values ('0006', 'employee_lock') on conflict do nothing;

select 'XONG ✓ — đã thêm chức năng khoá tài khoản' as ket_qua;
