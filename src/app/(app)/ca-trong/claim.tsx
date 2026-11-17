"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog, type Result } from "@/components/client";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/components/ui";
import { toast } from "@/components/toast";

export function ClaimButton({ id, label, claim }: { id: string; label: string; claim: (id: string) => Promise<Result> }) {
  const [confirm, setConfirm] = useState(false);
  const [conflict, setConflict] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const leave = !!conflict && /nghỉ/i.test(conflict);
  const go = () =>
    start(async () => {
      const r = await claim(id);
      setConfirm(false);
      if (!r.ok) {
        if (r.error.startsWith("CONFLICT:")) return setConflict(r.error.slice(9));
        toast(r.error, "err");
        return router.refresh();
      }
      if (r.data?.redirect) router.push(r.data.redirect);
    });
  return (
    <>
      <button type="button" className={buttonClass("primary", "md", true)} onClick={() => setConfirm(true)}>Nhận ca này</button>
      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <span className="mx-auto mb-3 inline-flex size-12 items-center justify-center rounded-full bg-yellow-soft"><Icon name="calendar" size={22} /></span>
        <h3 className="t-heading-sm">Nhận ca này?</h3>
        <p className="t-body mt-2 text-ink-2">{label}. Ca sẽ vào lịch của bạn ngay và quản lý được báo.</p>
        <div className="mt-5 flex flex-col gap-2">
          <button className={buttonClass("primary", "lg", true)} disabled={pending} onClick={go}>{pending ? "Đang nhận…" : "Nhận ca"}</button>
          <button className={buttonClass("ghost", "lg", true)} onClick={() => setConfirm(false)}>Để sau</button>
        </div>
      </Dialog>
      <Dialog open={!!conflict} onClose={() => setConflict(null)}>
        <span className="mx-auto mb-3 inline-flex size-12 items-center justify-center rounded-full bg-red-soft text-red"><Icon name="alert" size={22} /></span>
        <h3 className="t-heading-sm">Không nhận được ca</h3>
        <p className="t-body mt-2 text-ink-2">{conflict}.{leave ? " Muốn đi làm ngày này, hãy huỷ đơn nghỉ trước." : " Hãy đổi hoặc nhường ca đang trùng trước."}</p>
        <div className="mt-5 flex flex-col gap-2">
          <a href={leave ? "/don-tu" : "/doi-ca"} className={buttonClass("primary", "lg", true)}>{leave ? "Xem đơn nghỉ" : "Đổi ca đang trùng"}</a>
          <button className={buttonClass("ghost", "lg", true)} onClick={() => setConflict(null)}>Đóng</button>
        </div>
      </Dialog>
    </>
  );
}
