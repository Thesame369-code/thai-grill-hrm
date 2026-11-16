"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Result } from "@/components/client";
import { toast } from "@/components/toast";

export function QuickCheck({ id, date, action }: { id: string; date: string; action: (id: string, date: string) => Promise<Result> }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Đánh dấu đã xong"
      disabled={pending}
      onClick={() => start(async () => { const r = await action(id, date); if (!r.ok) toast(r.error, "err"); else toast(r.message ?? "Đã xong"); router.refresh(); })}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line bg-surface active:scale-95"
    >
      {pending && <span className="size-4 animate-spin rounded-full border-2 border-yellow border-t-transparent" />}
    </button>
  );
}
