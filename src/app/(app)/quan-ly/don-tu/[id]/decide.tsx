"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, Sheet, Submit, type Result } from "@/components/client";
import { buttonClass, ChoiceChips } from "@/components/ui";
import { toast } from "@/components/toast";

const REASONS = ["Thiếu người ca đó", "Báo quá gấp", "Trùng ngày cao điểm", "Khác"];

export function LeaveDecision({ id, hasShifts, action }: { id: string; hasShifts: boolean; action: (s: unknown, fd: FormData) => Promise<Result> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <ActionForm action={action} className="flex gap-2">
        <input type="hidden" name="id" value={id} /><input type="hidden" name="decision" value="approve" />
        {hasShifts && <input type="hidden" name="post_open" value="1" />}
        <button type="button" className={buttonClass("outline", "lg", true)} onClick={() => setOpen(true)}>Từ chối</button>
        <Submit full>{hasShifts ? "Duyệt & đăng ca trống" : "Duyệt đơn"}</Submit>
      </ActionForm>
      {hasShifts && (
        <ActionForm action={action}>
          <input type="hidden" name="id" value={id} /><input type="hidden" name="decision" value="approve" />
          <Submit variant="ghost" size="md">Chỉ duyệt, tôi tự xếp người thay</Submit>
        </ActionForm>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Từ chối đơn nghỉ" sub="Nhân viên sẽ thấy lý do này">
        <ActionForm action={action} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={id} /><input type="hidden" name="decision" value="reject" />
          <ReasonInput />
          <Submit variant="danger">Gửi từ chối</Submit>
        </ActionForm>
      </Sheet>
    </div>
  );
}

function ReasonInput() {
  const [preset, setPreset] = useState(REASONS[0]);
  const [more, setMore] = useState("");
  return (
    <>
      <div onChange={(e) => setPreset((e.target as HTMLInputElement).value)}><ChoiceChips name="preset" options={REASONS.map((r) => ({ value: r, label: r }))} defaultValue={REASONS[0]} /></div>
      <label className="rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-2.5">
        <span className="t-caption text-ink-2">Gợi ý cho nhân viên (tuỳ chọn)</span>
        <textarea value={more} onChange={(e) => setMore(e.target.value)} rows={2} maxLength={200} placeholder="vd. Em đổi sang thứ Ba tuần sau được không?" className="t-body w-full resize-none bg-transparent outline-none" />
      </label>
      <input type="hidden" name="note" value={[preset !== "Khác" ? preset : "", more.trim()].filter(Boolean).join(" · ")} />
    </>
  );
}

export function SwapDecision({ id, action }: { id: string; action: (id: string, ok: boolean, note?: string) => Promise<Result> }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (ok: boolean) => start(async () => { const r = await action(id, ok, ok ? undefined : note); if (!r.ok) return void toast(r.error, "err"); if (r.data?.redirect) router.push(r.data.redirect); });
  return (
    <div className="flex gap-2">
      <button type="button" className={buttonClass("outline", "lg", true)} onClick={() => setOpen(true)}>Từ chối</button>
      <button type="button" className={buttonClass("primary", "lg", true)} disabled={pending} onClick={() => go(true)}>{pending ? "Đang duyệt…" : "Duyệt đổi ca"}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Từ chối đổi ca" sub="Cả hai nhân viên sẽ nhận được thông báo">
        <label className="block rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-2.5">
          <span className="t-caption text-ink-2">Lý do</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={200} placeholder="vd. Ca tối thứ Năm cần người có kinh nghiệm nướng" className="t-body w-full resize-none bg-transparent outline-none" />
        </label>
        <button className={`${buttonClass("danger", "lg", true)} mt-4`} disabled={pending || note.trim().length < 3} onClick={() => go(false)}>Gửi từ chối</button>
      </Sheet>
    </div>
  );
}
