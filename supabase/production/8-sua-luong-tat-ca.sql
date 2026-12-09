-- Ghiền Thái HRM — áp lương 25k/giờ cho mọi giờ + dọn các lỗi cũ. Dán cả file rồi bấm Run.

-- 1) Mọi giờ làm = lương giờ của từng người (tăng ca, cuối tuần, lễ, đêm không nhân hệ số)
update branches set ot_multiplier_weekday = 1, ot_multiplier_weekend = 1, ot_multiplier_holiday = 1,
  holiday_regular_multiplier = 1, night_premium = 0, night_ot_extra = 0;
alter table branches
  alter column ot_multiplier_weekday set default 1, alter column ot_multiplier_weekend set default 1,
  alter column ot_multiplier_holiday set default 1, alter column holiday_regular_multiplier set default 1,
  alter column night_premium set default 0, alter column night_ot_extra set default 0;

-- 2) Nhân viên lương giờ: giờ sau ca đã tự tính theo giờ chấm → đóng các yêu cầu tăng ca còn treo
--    (để không chặn chốt lương; không đổi số tiền)
update attendance a set ot_status = 'approved', ot_approved_minutes = coalesce(a.ot_requested_minutes, 0)
from employees e where e.id = a.employee_id and e.pay_type = 'hourly' and a.ot_status = 'pending';

-- 3) Những chỗ còn phải sửa tay (app không tự đoán được giờ thật):
select 'Thiếu giờ ra → Bảng công › Sửa giờ' as viec_can_lam, s.work_date as ngay, e.full_name as nhan_vien,
       'Vào ' || to_char(a.check_in at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI') as chi_tiet
from attendance a join schedules s on s.id = a.schedule_id join employees e on e.id = a.employee_id
where a.check_in is not null and a.check_out is null and a.check_in < now() - interval '14 hours'
union all
select 'Chấm bù chờ duyệt → Duyệt công', s.work_date, e.full_name,
       m.kind || ' ' || to_char(m.requested_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI')
from missed_punches m join attendance a on a.id = m.attendance_id join schedules s on s.id = a.schedule_id join employees e on e.id = m.employee_id
where m.status = 'pending'
union all
select 'Kỳ lương ĐÃ CHỐT (số cũ, không tự tính lại)', p.period_start, '', p.status::text
from payroll_periods p where p.status <> 'draft'
order by 2, 3;
