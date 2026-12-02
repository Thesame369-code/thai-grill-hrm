-- Ghiền Thái HRM — đổi "Ca vệ sinh tổng" thành 14:00–22:00 (vệ sinh xong làm luôn ca tối).
-- Áp cho ca mẫu + các ngày vệ sinh từ hôm nay trở đi. Ngày cũ (1/12) không cần sửa:
-- lương giờ giờ đã tính theo giờ chấm thực tế.
update shift_templates set end_time = '22:00' where name = 'Ca vệ sinh tổng';
update schedules s set ends_at = ((s.work_date + time '22:00') at time zone 'Asia/Ho_Chi_Minh')
from shift_templates t
where t.id = s.shift_template_id and t.name = 'Ca vệ sinh tổng'
  and s.work_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date and s.status <> 'cancelled';
-- Kiểm tra lại:
select s.work_date, e.full_name,
       to_char(s.starts_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI') || '-' || to_char(s.ends_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI') as gio_ca
from schedules s join employees e on e.id = s.employee_id join shift_templates t on t.id = s.shift_template_id
where t.name = 'Ca vệ sinh tổng' and s.work_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date order by 1, 2;
