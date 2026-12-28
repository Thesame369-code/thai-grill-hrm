"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icons";
import { cx, fieldBox } from "@/components/ui";

/** Chọn ngày xem sổ đặt bàn: lùi / tới 1 ngày, chọn ngày bất kỳ, về hôm nay. */
export function DateNav({ date, today, prev, next, filter }: { date: string; today: string; prev: string; next: string; filter: string }) {
  const router = useRouter();
  const href = (d: string) => `/dat-ban?${new URLSearchParams({ d, ...(filter !== "all" ? { tt: filter } : {}) })}`;
  const arrow = "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]";
  return (
    <div className="flex items-center gap-2">
      <Link href={href(prev)} replace scroll={false} aria-label="Ngày trước" className={arrow}><Icon name="chevronLeft" size={20} /></Link>
      <label className={cx(fieldBox, "flex min-w-0 flex-1 items-center gap-2 !rounded-full !py-1.5")}>
        <Icon name="calendar" size={18} className="shrink-0 text-ink-2" />
        <input
          type="date"
          aria-label="Ngày xem"
          value={date}
          onChange={(e) => e.target.value && router.replace(href(e.target.value), { scroll: false })}
          className="t-title-sm h-8 w-full min-w-0 bg-transparent tabular outline-none"
        />
      </label>
      <Link href={href(next)} replace scroll={false} aria-label="Ngày sau" className={arrow}><Icon name="chevronRight" size={20} /></Link>
      {date !== today && (
        <Link href={href(today)} replace scroll={false} className="t-title-sm inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-yellow px-3.5">Hôm nay</Link>
      )}
    </div>
  );
}
