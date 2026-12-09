-- Mặc định của quán: mọi giờ làm = lương giờ của từng người (tăng ca, cuối tuần, lễ, đêm không nhân hệ số).
alter table branches
  alter column ot_multiplier_weekday set default 1,
  alter column ot_multiplier_weekend set default 1,
  alter column ot_multiplier_holiday set default 1,
  alter column holiday_regular_multiplier set default 1,
  alter column night_premium set default 0,
  alter column night_ot_extra set default 0;
update branches set ot_multiplier_weekday = 1, ot_multiplier_weekend = 1, ot_multiplier_holiday = 1,
  holiday_regular_multiplier = 1, night_premium = 0, night_ot_extra = 0;
