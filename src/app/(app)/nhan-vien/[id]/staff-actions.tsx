"use client";

import { useState, useTransition } from "react";
import { ActionForm, Dialog, SheetButton, Submit, TextField } from "@/components/client";
import { Icon } from "@/components/icons";
import { toast } from "@/components/toast";
import { buttonClass, Note } from "@/components/ui";
import { deleteEmployee, lockEmployee, resetPassword, terminateEmployee } from "@/lib/actions/staff";
import { useRouter } from "next/navigation";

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

const LOCK_REASONS = ["Nghỉ dài ngày", "Đang xem xét kỷ luật", "Mất điện thoại", "Khác"];

/** Khoá tạm: chặn đăng nhập, giữ hồ sơ & lịch. */
export function LockSheet({ id, name }: { id: string; name: string }) {
  const [preset, setPreset] = useState(LOCK_REASONS[0]);
  return (
    <SheetButton label={<><Icon name="lock" size={18} />Khoá tài khoản</>} variant="outline" title={`Khoá tài khoản ${name}?`} sub="Bị đăng xuất ngay, không đăng nhập được cho tới khi mở khoá. Hồ sơ, lịch ca và lương giữ nguyên.">
      {(close) => (
        <ActionForm action={lockEmployee} onDone={(r) => r.ok && close()} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={id} />
          <div className="flex flex-wrap gap-2">
            {LOCK_REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setPreset(r)} className={`t-title-sm min-h-10 rounded-full border-[1.5px] px-4 ${preset === r ? "border-yellow bg-yellow" : "border-line-soft bg-surface"}`}>{r}</button>
            ))}
          </div>
          <TextField name="more" label="Ghi chú (không bắt buộc)" placeholder="vd. Nghỉ thai sản tới 03/2027" />
          <input type="hidden" name="preset" value={preset} />
          <Submit variant="dark">Khoá tài khoản</Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}

/** Xoá hẳn: chỉ cho tài khoản tạo nhầm (server từ chối nếu đã có dữ liệu công/lương). */
export function DeleteButton({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="t-title-sm flex min-h-12 items-center justify-center gap-2 rounded-full text-red"><Icon name="trash" size={17} />Xoá tài khoản</button>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <span className="mx-auto mb-3 inline-flex size-12 items-center justify-center rounded-full bg-red-subtle text-red"><Icon name="trash" size={22} /></span>
        <h3 className="t-heading-sm">Xoá hẳn {name}?</h3>
        <p className="t-body mt-2 text-ink-2">Chỉ dùng cho tài khoản <b>tạo nhầm</b>. Không khôi phục được. Người đã đi làm thì dùng <b>Cho nghỉ việc</b> để giữ lịch sử chấm công và lương.</p>
        <div className="mt-5 flex flex-col gap-2">
          <button className={buttonClass("danger", "lg", true)} disabled={pending} onClick={() => start(async () => { const r = await deleteEmployee(id); if (!r.ok) { setOpen(false); return void toast(r.error, "err"); } router.push(r.data!.redirect); })}>{pending ? "Đang xoá…" : "Xoá vĩnh viễn"}</button>
          <button className={buttonClass("ghost", "lg", true)} onClick={() => setOpen(false)}>Giữ lại</button>
        </div>
      </Dialog>
    </>
  );
}
