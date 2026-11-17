"use client";
import { useState } from "react";
import { Icon } from "@/components/icons";

/** Hai ô giờ/phút lớn, bấm +/- (11.1). */
export function TimeBoxes({ def }: { def: string }) {
  const [h0, m0] = def.split(":").map(Number);
  const [h, setH] = useState(h0);
  const [m, setM] = useState(Math.round(m0 / 5) * 5 % 60);
  const Box = ({ v, set, max, step, label, name }: { v: number; set: (n: number) => void; max: number; step: number; label: string; name: string }) => (
    <div className="flex flex-1 flex-col items-center rounded-[24px] border-[1.5px] border-yellow bg-yellow-soft py-2">
      <button type="button" aria-label={`Tăng ${label}`} onClick={() => set((v + step) % (max + 1))} className="inline-flex size-10 items-center justify-center"><Icon name="chevronDown" size={20} className="rotate-180" /></button>
      <input name={name} value={String(v).padStart(2, "0")} inputMode="numeric" aria-label={label} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "").slice(-2)); if (n <= max) set(n); }} className="w-full bg-transparent text-center text-[44px] font-bold leading-[52px] tabular outline-none" />
      <button type="button" aria-label={`Giảm ${label}`} onClick={() => set((v - step + max + 1) % (max + 1))} className="inline-flex size-10 items-center justify-center"><Icon name="chevronDown" size={20} /></button>
      <span className="t-caption text-ink-2">{label}</span>
    </div>
  );
  return (
    <div className="flex items-center gap-3">
      <Box v={h} set={setH} max={23} step={1} label="Giờ" name="hh" />
      <span className="text-[40px] font-bold">:</span>
      <Box v={m} set={setM} max={59} step={5} label="Phút" name="mm" />
    </div>
  );
}
