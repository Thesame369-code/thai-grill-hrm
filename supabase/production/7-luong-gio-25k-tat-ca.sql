-- Ghiền Thái HRM — mọi giờ làm tính đúng lương giờ của từng người (vd 25k/giờ):
-- tăng ca, cuối tuần, ngày lễ, làm đêm đều KHÔNG nhân hệ số, không phụ cấp đêm.
-- (Chủ quán vẫn đổi lại được trong Cài đặt › Lương & ngày lễ.)
update branches set ot_multiplier_weekday = 1, ot_multiplier_weekend = 1, ot_multiplier_holiday = 1,
  holiday_regular_multiplier = 1, night_premium = 0, night_ot_extra = 0;
alter table branches
  alter column ot_multiplier_weekday set default 1, alter column ot_multiplier_weekend set default 1,
  alter column ot_multiplier_holiday set default 1, alter column holiday_regular_multiplier set default 1,
  alter column night_premium set default 0, alter column night_ot_extra set default 0;
-- Kiểm tra lại (tất cả phải là 1.00 và 0.00):
select name, ot_multiplier_weekday, ot_multiplier_weekend, ot_multiplier_holiday, holiday_regular_multiplier, night_premium, night_ot_extra from branches;
