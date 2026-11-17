"use client";

import { ActionForm, SheetButton, Submit, TextField } from "@/components/client";
import { Toggle } from "@/components/ui";
import { upsertTemplate } from "@/lib/actions/staff";

export type T = { id?: string; name?: string; start?: string; end?: string; breakMin?: number; price?: number | null; active?: boolean };

export function TemplateSheet({ t, trigger, variant = "dark" }: { t?: T; trigger: React.ReactNode; variant?: "dark" | "ghost" }) {
  return (
    <SheetButton label={trigger} variant={variant} size="md" full={false} className={variant === "ghost" ? "!min-h-0 !p-0" : ""} title={t?.id ? `Sửa ${t.name}` : "Thêm ca mẫu"}>
      {(close) => (
        <ActionForm action={upsertTemplate} onDone={close} className="flex flex-col gap-3">
          {t?.id && <input type="hidden" name="id" value={t.id} />}
          <TextField name="name" label="Tên ca" required defaultValue={t?.name} placeholder="vd. Ca tối" />
          <div className="grid grid-cols-2 gap-3">
            <TextField name="start_time" type="time" label="Bắt đầu" required defaultValue={t?.start ?? "17:00"} />
            <TextField name="end_time" type="time" label="Kết thúc" required defaultValue={t?.end ?? "23:00"} hint="Nhỏ hơn giờ bắt đầu = qua đêm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField name="unpaid_break_minutes" label="Nghỉ giữa ca (phút)" inputMode="numeric" defaultValue={t?.breakMin ?? 0} />
            <TextField name="shift_rate" label="Giá riêng / ca" inputMode="numeric" defaultValue={t?.price ?? ""} placeholder="Không bắt buộc" />
          </div>
          {t?.id && <Toggle name="active" defaultChecked={t.active} label="Đang dùng" sub="Tắt thì không xếp mới được, lịch cũ vẫn giữ" />}
          <Submit>Lưu ca mẫu</Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}
