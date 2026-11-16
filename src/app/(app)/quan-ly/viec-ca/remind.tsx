"use client";
import { useState, useTransition } from "react";
import type { Result } from "@/components/client";
import { toast } from "@/components/toast";

export function RemindButton({ taskId, ids, action }: { taskId: string; ids: string[]; action: (id: string, ids: string[]) => Promise<Result> }) {
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending || sent} onClick={() => start(async () => { const r = await action(taskId, ids); if (!r.ok) return void toast(r.error, "err"); setSent(true); toast(r.message ?? "Đã nhắc"); })} className="t-title-xs shrink-0 rounded-full bg-yellow-soft px-3 py-1.5 disabled:opacity-60">
      {sent ? "Đã nhắc" : pending ? "…" : "Nhắc"}
    </button>
  );
}
