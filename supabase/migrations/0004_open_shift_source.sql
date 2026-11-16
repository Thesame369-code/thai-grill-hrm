-- Ca trống do nhân viên nhường: khi có người nhận thì chuyển ca gốc sang người nhận.
alter table open_shifts add column if not exists source_schedule_id uuid references schedules(id) on delete set null;
