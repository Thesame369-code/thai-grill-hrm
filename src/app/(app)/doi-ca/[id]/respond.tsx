"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sheet, type Result } from "@/components/client";
import { buttonClass, ChoiceChips } from "@/components/ui";
import { toast } from "@/components/toast";

const REASONS = ["Trùng lịch học", "Việc gia đình", "Đã đủ giờ tuần này", "Khác"];

export function RespondButtons({ id, respond }: { id: string; respond: (id: string, accept: boolean, note?: string) => Promise<Result> }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (accept: boolean, note?: string) =>
    start(async () => {
      const r = await respond(id, accept, note);
      if (!r.ok) return void toast(r.error, "err");
      setOpen(false);
      if (r.message) toast(r.message);
      router.refresh();
    });
  return (
    <div className="flex gap-2">
      <button type="button" className={buttonClass("outline", "lg", true)} onClick={() => setOpen(true)} disabled={pending}>Từ chối</button>
      <button type="button" className={buttonClass("primary", "lg", true)} onClick={() => go(true)} disabled={pending}>{pending ? "Đang gửi…" : "Đồng ý đổi"}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Từ chối đổi ca" sub="Người gửi sẽ thấy lý do bạn chọn">
        <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); go(false, String(fd.get("why") ?? "")); }} className="flex flex-col gap-4">
          <ChoiceChips name="why" options={REASONS.map((r) => ({ value: r, label: r }))} defaultValue={REASONS[0]} />
          <button className={buttonClass("dark", "lg", true)} disabled={pending}>Gửi từ chối</button>
        </form>
      </Sheet>
    </div>
  );
}
