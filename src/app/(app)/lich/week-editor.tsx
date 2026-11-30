"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/client";
import { Icon } from "@/components/icons";
import { toast } from "@/components/toast";
import { cx } from "@/components/ui";
import { setDayShift } from "@/lib/actions/schedule";

export type ShiftOption = { id: string; label: string; tone: string; time: string };
type Target = { employeeId: string; name: string; date: string; dayText: string; current: (string | null)[] };

const Ctx = createContext<{ open: (t: Target) => void; pendingKey: string | null } | null>(null);

/** Bảng chọn ca dùng chung cho cả lưới tuần (1 sheet, không lặp lại theo từng ô). */
export function WeekEditor({ options, children }: { options: ShiftOption[]; children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [, start] = useTransition();
  const router = useRouter();
  const pick = (templateId: string | null) => {
    if (!target) return;
    const t = target;
    setTarget(null);
    setPendingKey(`${t.employeeId}:${t.date}`);
    start(async () => {
      const r = await setDayShift(t.employeeId, t.date, templateId);
      if (!r.ok) toast(r.error, "err");
      router.refresh();
      setPendingKey(null);
    });
  };
  const cur = target?.current ?? [];
  return (
    <Ctx.Provider value={{ open: setTarget, pendingKey }}>
      {children}
      <Sheet open={!!target} onClose={() => setTarget(null)} title={target?.name} sub={target?.dayText}>
        <div className="flex flex-col gap-2">
          {options.map((o) => {
            const on = cur.length === 1 && cur[0] === o.id;
            return (
              <button key={o.id} type="button" onClick={() => pick(o.id)} className={cx("flex min-h-14 items-center gap-3 rounded-[20px] border-[1.5px] px-4 text-left", on ? "border-yellow-line bg-yellow-soft" : "border-line-soft bg-surface")}>
                <span className={cx("t-title-sm inline-flex min-w-16 justify-center rounded-lg px-2 py-1.5", o.tone)}>{o.label}</span>
                <span className="t-body flex-1 tabular text-ink-2">{o.time}</span>
                {on && <Icon name="check" size={18} />}
              </button>
            );
          })}
          <button type="button" onClick={() => pick(null)} className={cx("flex min-h-14 items-center gap-3 rounded-[20px] border-[1.5px] px-4 text-left", cur.length === 0 ? "border-yellow-line bg-yellow-soft" : "border-line-soft bg-surface")}>
            <span className="t-title-sm inline-flex min-w-16 justify-center rounded-lg bg-subtle px-2 py-1.5 text-ink-2">Nghỉ</span>
            <span className="t-body flex-1 text-ink-2">Không xếp ca ngày này</span>
            {cur.length === 0 && <Icon name="check" size={18} />}
          </button>
        </div>
      </Sheet>
    </Ctx.Provider>
  );
}

/** Ô của lưới tuần — bấm để chọn ca. Nội dung (chip ca) do server render và truyền vào children. */
export function EditCell({ employeeId, name, date, dayText, current, className, children }: Target & { className?: string; children: ReactNode }) {
  const ctx = useContext(Ctx);
  const busy = ctx?.pendingKey === `${employeeId}:${date}`;
  return (
    <button type="button" role="cell" aria-label={`Xếp ca cho ${name}, ${dayText}`} onClick={() => ctx?.open({ employeeId, name, date, dayText, current })} className={cx(className, "relative active:bg-yellow-soft")}>
      {busy ? <span className="mx-auto block size-4 animate-spin rounded-full border-2 border-yellow-line border-t-transparent" /> : children}
    </button>
  );
}
