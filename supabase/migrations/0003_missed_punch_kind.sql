-- Chấm công bù cho cả giờ vào (ngoài khu vực / quên chấm vào) và giờ ra (quên chấm ra).
alter table missed_punches
  add column if not exists kind text not null default 'check_out' check (kind in ('check_in', 'check_out')),
  add column if not exists requested_at timestamptz;
update missed_punches set requested_at = requested_check_out where requested_at is null;
alter table missed_punches alter column requested_check_out drop not null;
alter table missed_punches alter column requested_at set not null;

-- Chỉ số cho các truy vấn hay dùng (tốc độ)
create index if not exists schedules_employee_date on schedules (employee_id, work_date);
create index if not exists attendance_schedule on attendance (schedule_id);
create index if not exists attendance_status_idx on attendance (status) where status = 'pending';
create index if not exists attendance_ot_pending on attendance (ot_status) where ot_status = 'pending';
create index if not exists leave_status_idx on leave_requests (status);
create index if not exists swap_status_idx on swap_requests (status);
create index if not exists task_logs_date on task_logs (work_date);
create index if not exists payslips_employee on payslips (employee_id);
create index if not exists notifications_unread on notifications (employee_id) where read_at is null;
create index if not exists open_shifts_date on open_shifts (work_date) where status = 'open';
