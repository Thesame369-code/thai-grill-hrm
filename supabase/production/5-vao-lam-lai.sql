-- Ghiền Thái HRM — cập nhật 12/2026: cho nhân viên chấm vào làm lại sau khi đã chấm ra.
-- Dán toàn bộ vào Supabase › SQL Editor › Run. Chạy lại nhiều lần vẫn an toàn.
alter table attendance add column if not exists away jsonb not null default '[]'::jsonb;
