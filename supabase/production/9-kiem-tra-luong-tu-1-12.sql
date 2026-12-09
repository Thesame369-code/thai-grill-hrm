-- Ghiền Thái HRM — KIỂM TRA lương từ 01/12/2026 (chỉ SELECT, không sửa gì).
-- Bước A: từng ca của từng người. Bước B: tổng theo người.
-- Cách tính giống app: vào trễ ≤5 phút tính từ đầu ca, đến sớm không tính; ra sau ca vẫn tính đủ giờ (cùng giá).

-- ===== Bước A: chi tiết từng ca =====
with ca as (
  select e.full_name, s.work_date,
         to_char(s.starts_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI') || '–' || to_char(s.ends_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI') as ca,
         to_char(a.check_in  at time zone 'Asia/Ho_Chi_Minh','HH24:MI') as vao,
         to_char(a.check_out at time zone 'Asia/Ho_Chi_Minh','HH24:MI') as ra,
         a.status, s.unpaid_break_minutes as nghi_phut,
         coalesce((select r.hourly_rate from pay_rates r where r.employee_id = e.id and r.effective_from <= s.work_date
                   order by r.effective_from desc limit 1), e.hourly_rate) as gia_gio,
         case when a.check_in is null or a.check_out is null or a.status = 'rejected' then 0
              else greatest(0, extract(epoch from (
                     case when a.check_out between s.ends_at - interval '5 minutes' and s.ends_at then s.ends_at else a.check_out end
                     - case when a.check_in <= s.starts_at + interval '5 minutes' then s.starts_at else a.check_in end
                   )) / 60 - coalesce(s.unpaid_break_minutes, 0)) end as phut
  from schedules s
  join employees e on e.id = s.employee_id
  left join attendance a on a.schedule_id = s.id
  where s.work_date >= '2026-12-01'
)
select full_name as "Tên", to_char(work_date,'DD/MM') as "Ngày", ca as "Ca", vao as "Vào", ra as "Ra",
       case when vao is null then 'KHÔNG CHẤM CÔNG' when ra is null then 'THIẾU GIỜ RA' when status='rejected' then 'BỊ TỪ CHỐI' else '' end as "Ghi chú",
       round(phut / 60.0, 2) as "Giờ", gia_gio as "Giá/giờ", round(phut / 60.0 * gia_gio) as "Tiền"
from ca order by full_name, work_date;

-- ===== Bước B: tổng theo người (bôi đen đoạn dưới rồi Run riêng) =====
-- with ... (copy nguyên phần "with ca as (...)" ở trên) ...
-- select full_name, count(*) filter (where phut > 0) as so_ca, round(sum(phut)/60.0, 2) as tong_gio,
--        round(sum(phut / 60.0 * gia_gio)) as tong_tien
-- from ca group by full_name order by full_name;
