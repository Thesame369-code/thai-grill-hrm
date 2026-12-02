-- Vào làm lại sau khi đã chấm ra: lưu các khoảng ra ngoài [{from, to}] — không tính công.
alter table attendance add column if not exists away jsonb not null default '[]'::jsonb;
