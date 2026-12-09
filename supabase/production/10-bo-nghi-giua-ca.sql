-- Ghiền Thái HRM — bỏ "nghỉ giữa ca không lương" (đang trừ 60 phút ở một số ca 17:30–22:00 từ 1/12).
-- Bước 1 (xem trước):
select e.full_name, to_char(s.work_date,'DD/MM') as ngay,
       to_char(s.starts_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI') || '–' || to_char(s.ends_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI') as ca,
       s.unpaid_break_minutes as tru_phut
from schedules s join employees e on e.id = s.employee_id
where s.work_date >= '2026-12-01' and s.unpaid_break_minutes > 0 and s.status <> 'cancelled'
order by s.work_date, e.full_name;
select name, start_time, end_time, unpaid_break_minutes from shift_templates where unpaid_break_minutes > 0;

-- Bước 2 (sửa):
update schedules set unpaid_break_minutes = 0 where work_date >= '2026-12-01' and unpaid_break_minutes > 0;
update shift_templates set unpaid_break_minutes = 0 where unpaid_break_minutes > 0;
