"use client";

import { useState, useTransition } from "react";
import { ActionForm, Dialog, SheetButton, Submit, TextField } from "@/components/client";
import { Icon } from "@/components/icons";
import { toast } from "@/components/toast";
import { buttonClass, Note } from "@/components/ui";
import { resetPassword, terminateEmployee } from "@/lib/actions/staff";

export function TerminateSheet({ id, name, futureShifts, today }: { id: string; name: string; futureShifts: number; today: string }) {
  return (
    <SheetButton label="Cho nghỉ việc" variant="outline" title={`Cho ${name} nghỉ việc?`}>
      <ActionForm action={terminateEmployee} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={id} />
        <TextField name="last_day" type="date" label="Ngày làm việc cuối" required defaultValue={today} />
        {futureShifts > 0 && <Note tone="amber" title="Cần xử lý trước">{futureShifts} ca đã xếp sau ngày cuối sẽ được gỡ và đăng thành ca trống. Lương tháng này vẫn tính bình thường đến khi chốt kỳ.</Note>}
        <div className="rounded-[24px] bg-surface px-4 shadow-[var(--shadow-low)]">
          <div className="flex items-center gap-3 border-b border-line-soft py-3"><span className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="lock" size={16} /></span><span><span className="t-title-sm block">Khoá đăng nhập ngay</span><span className="t-caption text-ink-2">Dữ liệu chấm công & phiếu lương được giữ lại</span></span></div>
          <div className="flex items-center gap-3 py-3"><span className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="trash" size={16} /></span><span><span className="t-title-sm block">Ảnh selfie xoá theo hạn 90 ngày</span><span className="t-caption text-ink-2">Không xoá sớm để phục vụ đối soát</span></span></div>
        </div>
        <Submit>Xác nhận nghỉ việc</Submit>
      </ActionForm>
    </SheetButton>
  );
}

export function ResetPasswordButton({ id }: { id: string }) {
  const [pw, setPw] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button disabled={pending} className={buttonClass("outline", "lg", true)} onClick={() => start(async () => { const r = await resetPassword(id); if (!r.ok) return void toast(r.error, "err"); setPw(r.data!.password); })}>
        {pending ? "Đang đặt lại…" : "Đặt lại mật khẩu"}
      </button>
      <Dialog open={!!pw} onClose={() => setPw(null)}>
        <h3 className="t-heading-sm">Mật khẩu tạm mới</h3>
        <p className="t-body mt-1 text-ink-2">Nhân viên sẽ phải đổi mật khẩu ở lần đăng nhập tới.</p>
        <p className="t-heading mt-3 rounded-[20px] bg-subtle py-3 tracking-wider tabular">{pw}</p>
        <button className={`${buttonClass("primary", "lg", true)} mt-4`} onClick={() => { navigator.clipboard?.writeText(pw ?? ""); toast("Đã sao chép"); setPw(null); }}>Sao chép</button>
      </Dialog>
    </>
  );
}
