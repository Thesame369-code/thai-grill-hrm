-- ═══════════════════════════════════════════════════════════════
-- GẮN TÀI KHOẢN CHỦ QUÁN (chạy SAU khi đã tạo user ở Authentication › Users)
--   Email của user phải là:  <số điện thoại>@nv.ghienthai.app   (vd 0912345678@nv.ghienthai.app)
-- Sửa 2 dòng SĐT và HỌ TÊN bên dưới rồi bấm Run.
-- ═══════════════════════════════════════════════════════════════
do $$
declare
  v_phone text := '0912345678';          -- ← SĐT chủ quán (10 số, bắt đầu bằng 0)
  v_name  text := 'Họ Tên Chủ Quán';     -- ← Họ tên chủ quán
  v_uid uuid; v_emp uuid; v_branch uuid;
begin
  if v_phone !~ '^0\d{9}$' then raise exception 'SĐT phải có 10 số và bắt đầu bằng 0: %', v_phone; end if;
  select id into v_uid from auth.users where email = v_phone || '@nv.ghienthai.app';
  if v_uid is null then raise exception 'Chưa có user % — vào Authentication › Users › Add user để tạo trước', v_phone || '@nv.ghienthai.app'; end if;
  if exists (select 1 from employees where phone = v_phone) then raise exception 'SĐT % đã được gắn rồi', v_phone; end if;
  select id into v_branch from branches limit 1;
  insert into employees (user_id, code, full_name, phone, role, pay_type, monthly_salary, must_change_password, status)
  values (v_uid, 'CQ001', v_name, v_phone, 'owner', 'monthly', 0, false, 'active') returning id into v_emp;
  insert into employee_branches (employee_id, branch_id) values (v_emp, v_branch);
  insert into employee_prefs (employee_id) values (v_emp);
  raise notice 'XONG ✓ — % đăng nhập bằng SĐT % và mật khẩu vừa đặt', v_name, v_phone;
end $$;
select full_name, phone, role from employees where role = 'owner';
