"use client";
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Sheet, type Result } from "@/components/client";
import { Icon } from "@/components/icons";
import { buttonClass, ChoiceChips } from "@/components/ui";
import { toast } from "@/components/toast";

function useAct() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (p: () => Promise<Result>, after?: () => void) =>
    start(async () => {
      const r = await p();
      if (!r.ok) return void toast(r.error, "err");
      after?.();
      toast(r.message ?? "Đã lưu");
      router.refresh();
    });
  return { pending, go };
}

/** Sheet nhập lý do từ chối (12.6). */
function RejectSheet({ open, onClose, title, presets, onSubmit, pending, cta = "Từ chối" }: { open: boolean; onClose: () => void; title: string; presets: string[]; onSubmit: (reason: string) => void; pending: boolean; cta?: string }) {
  return (
    <Sheet open={open} onClose={onClose} title={title} sub="Nhân viên sẽ nhận được lý do này">
      <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const r = [fd.get("preset"), String(fd.get("more") ?? "").trim()].filter((x) => x && x !== "Khác").join(" · "); onSubmit(r); }} className="flex flex-col gap-4">
        <ChoiceChips name="preset" options={presets.map((p) => ({ value: p, label: p }))} defaultValue={presets[0]} />
        <label className="rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-2.5">
          <span className="t-caption text-ink-2">Ghi chú thêm</span>
          <textarea name="more" rows={2} maxLength={200} className="t-body w-full resize-none bg-transparent outline-none" />
        </label>
        <button className={buttonClass("danger", "lg", true)} disabled={pending}>{pending ? "Đang gửi…" : cta}</button>
      </form>
    </Sheet>
  );
}

export function OtActions({ id, requested, step, min, approve, reject }: { id: string; requested: number; step: number; min: number; approve: (id: string, m: number) => Promise<Result>; reject: (id: string, r: string) => Promise<Result> }) {
  const [open, setOpen] = useState<"approve" | "reject" | null>(null);
  const [m, setM] = useState(requested);
  const { pending, go } = useAct();
  const label = (x: number) => (x >= 60 ? `${Math.floor(x / 60)} giờ${x % 60 ? ` ${x % 60} phút` : ""}` : `${x} phút`);
  return (
    <>
      <div className="flex gap-2">
        <button type="button" className={buttonClass("outline", "md", true)} onClick={() => setOpen("reject")}>Từ chối</button>
        <button type="button" className={buttonClass("primary", "md", true)} onClick={() => setOpen("approve")}>Duyệt</button>
      </div>
      <Sheet open={open === "approve"} onClose={() => setOpen(null)} title="Duyệt tăng ca" sub={`Nhân viên đề nghị ${label(requested)}`}>
        <div className="flex items-center justify-between rounded-[24px] bg-yellow-soft p-3">
          <button type="button" aria-label="Bớt" disabled={m - step < min} onClick={() => setM(m - step)} className="inline-flex size-12 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)] disabled:opacity-40"><Icon name="minus" size={20} /></button>
          <div className="text-center"><p className="t-heading-lg tabular">{label(m)}</p><p className="t-caption text-ink-2">bước {step} phút · tối thiểu {min}</p></div>
          <button type="button" aria-label="Thêm" disabled={m + step > requested} onClick={() => setM(m + step)} className="inline-flex size-12 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)] disabled:opacity-40"><Icon name="plus" size={20} /></button>
        </div>
        <p className="t-caption mt-2 text-center text-ink-2">Chỉ duyệt được bằng hoặc ít hơn số phút đề nghị</p>
        <button className={`${buttonClass("primary", "lg", true)} mt-4`} disabled={pending} onClick={() => go(() => approve(id, m), () => setOpen(null))}>{pending ? "Đang duyệt…" : `Duyệt ${label(m)}`}</button>
      </Sheet>
      <RejectSheet open={open === "reject"} onClose={() => setOpen(null)} title="Từ chối tăng ca" presets={["Không có yêu cầu ở lại", "Đủ người, không cần tăng ca", "Ở lại việc riêng", "Khác"]} pending={pending} onSubmit={(r) => go(() => reject(id, r), () => setOpen(null))} />
    </>
  );
}

export function MissedActions({ id, decide }: { id: string; decide: (id: string, ok: boolean, note?: string) => Promise<Result> }) {
  const [open, setOpen] = useState(false);
  const { pending, go } = useAct();
  return (
    <>
      <div className="flex gap-2">
        <button type="button" className={buttonClass("outline", "md", true)} onClick={() => setOpen(true)}>Từ chối</button>
        <button type="button" className={buttonClass("primary", "md", true)} disabled={pending} onClick={() => go(() => decide(id, true))}>Duyệt giờ này</button>
      </div>
      <RejectSheet open={open} onClose={() => setOpen(false)} title="Từ chối chấm công bù" presets={["Giờ không khớp camera", "Không có mặt ở quán", "Khác"]} pending={pending} onSubmit={(r) => go(() => decide(id, false, r), () => setOpen(false))} />
    </>
  );
}

export function SelfieActions({ id, review }: { id: string; review: (id: string, v: "valid" | "suspicious", r?: string) => Promise<Result> }) {
  const [open, setOpen] = useState(false);
  const { pending, go } = useAct();
  return (
    <>
      <div className="flex gap-2">
        <button type="button" className={buttonClass("outline", "md", true)} onClick={() => setOpen(true)}>Nghi vấn</button>
        <button type="button" className={buttonClass("primary", "md", true)} disabled={pending} onClick={() => go(() => review(id, "valid"))}>Hợp lệ</button>
      </div>
      <RejectSheet open={open} onClose={() => setOpen(false)} title="Đánh dấu nghi vấn" presets={["Không phải người này", "Ảnh chụp lại màn hình", "Không ở quán", "Khác"]} pending={pending} cta="Đánh dấu nghi vấn" onSubmit={(r) => go(() => review(id, "suspicious", r), () => setOpen(false))} />
    </>
  );
}

export function BulkValid({ ids, review, children }: { ids: string[]; review: (id: string, v: "valid") => Promise<Result>; children: ReactNode }) {
  const { pending, go } = useAct();
  return (
    <button type="button" disabled={pending} className={buttonClass("dark", "md", true)} onClick={() => go(async () => { for (const id of ids) { const r = await review(id, "valid"); if (!r.ok) return r; } return { ok: true, message: `Đã xác nhận ${ids.length} ảnh` }; })}>
      {pending ? "Đang xác nhận…" : children}
    </button>
  );
}
