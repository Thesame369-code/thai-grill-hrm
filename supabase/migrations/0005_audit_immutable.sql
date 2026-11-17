-- Nhật ký chỉ được ghi thêm, không sửa / xoá (kể cả service role qua API)
create or replace function audit_logs_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'Nhật ký chỉ được ghi thêm, không thể sửa hoặc xoá';
end $$;
drop trigger if exists audit_logs_no_change on audit_logs;
create trigger audit_logs_no_change before update or delete on audit_logs
  for each row execute function audit_logs_append_only();

create index if not exists audit_logs_at_idx on audit_logs (at desc) where summary is not null;
create index if not exists audit_logs_cat_idx on audit_logs (category, at desc) where summary is not null;
