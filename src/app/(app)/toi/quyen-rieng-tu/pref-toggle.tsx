"use client";
import { useState, useTransition } from "react";
import type { Result } from "@/components/client";
import { toast } from "@/components/toast";

export function PrefToggle({ k, value, label, sub, action }: { k: string; value: boolean; label: string; sub?: string; action: (k: string, v: boolean) => Promise<Result> }) {
  const [on, setOn] = useState(value);
  const [, start] = useTransition();
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2.5">
      <span className="min-w-0 flex-1"><span className="t-body block">{label}</span>{sub && <span className="t-caption block text-ink-2">{sub}</span>}</span>
      <input type="checkbox" checked={on} onChange={(e) => { const v = e.target.checked; setOn(v); start(async () => { const r = await action(k, v); if (!r.ok) { setOn(!v); toast(r.error, "err"); } }); }} className="peer sr-only" />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-emphasized transition peer-checked:bg-yellow after:absolute after:top-[3px] after:left-[3px] after:size-[22px] after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}
