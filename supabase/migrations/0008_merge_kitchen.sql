-- Gộp "Bếp nướng" + "Phụ bếp" thành một vị trí "Bếp" (giữ nhân viên, ca trống, việc ca đang gắn).
-- Chạy lại an toàn; không làm gì nếu không có 2 vị trí cũ.
do $$
declare
  bep uuid;
  old uuid;
begin
  if not exists (select 1 from positions where name in ('Bếp nướng', 'Phụ bếp')) then
    return;
  end if;
  select id into bep from positions where name in ('Bếp', 'Bếp nướng', 'Phụ bếp')
    order by (name = 'Bếp') desc, (name = 'Bếp nướng') desc limit 1;
  for old in select id from positions where name in ('Bếp', 'Bếp nướng', 'Phụ bếp') and id <> bep loop
    update employees   set position_id = bep where position_id = old;
    update open_shifts set position_id = bep where position_id = old;
    update tasks       set position_id = bep where position_id = old;
    delete from positions where id = old;
  end loop;
  update positions set name = 'Bếp' where id = bep;
end $$;
