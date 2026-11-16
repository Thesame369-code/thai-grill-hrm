"use client";
import { ActionForm, SheetButton, Submit, TextField, type Result } from "@/components/client";

export function AddHoliday({ action }: { action: (s: unknown, fd: FormData) => Promise<Result> }) {
  return (
    <SheetButton label="+ Thêm" variant="soft" size="sm" full={false} title="Thêm ngày lễ" sub="Làm ngày này được tính hệ số ngày lễ">
      {(close) => (
        <ActionForm action={action} onDone={(r) => r.ok && close()} className="flex flex-col gap-3">
          <TextField name="date" label="Ngày" type="date" required />
          <TextField name="name" label="Tên ngày lễ" required placeholder="vd. Giỗ Tổ Hùng Vương" />
          <Submit>Thêm ngày lễ</Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}
