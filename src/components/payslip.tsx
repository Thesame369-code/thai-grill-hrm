import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./icons";
import { cx, Note, Pill, type Tone } from "./ui";
import { ddmm, minutesLabel, vnd } from "@/lib/format";
import type { PayslipView } from "@/lib/server/payslip-data";

export const PAYSLIP_STATUS: Record<string, { label: string; tone: Tone; icon?: any }> = {
  estimate: { label: "Tạm tính", tone: "neutral" },
  draft: { label: "Nháp", tone: "neutral" },
  sent: { label: "Chờ bạn xác nhận", tone: "warning", icon: "clock" },
  confirmed: { label: "Đã xác nhận", tone: "info", icon: "check" },
  disputed: { label: "Đang xem xét", tone: "warning", icon: "alert" },
  paid: { label: "Đã nhận tiền", tone: "positive" },
};

export const monthLabel = (start: string) => `${Number(start.slice(5, 7))}/${start.slice(0, 4)}`;

/** Thẻ vàng: thực lĩnh + thanh cơ cấu + 4 ô số. */
export function PayHero({ v, compact }: { v: PayslipView; compact?: boolean }) {
  const st = PAYSLIP_STATUS[v.status];
  const parts = [
    { k: v.payType === "hourly" ? "Lương giờ" : "Lương ca", v: v.basePay, c: "bg-inverted" },
    { k: "Tăng ca", v: v.overtimePay, c: "bg-red" },
    { k: "Làm đêm", v: v.nightPay, c: "bg-[#2563eb]" },
    { k: "Phụ cấp & thưởng", v: v.allowances + v.bonuses, c: "bg-white" },
  ].filter((x) => x.v > 0);
  const sum = parts.reduce((t, x) => t + x.v, 0) || 1;
  return (
    <div className="rounded-[28px] bg-yellow p-5 shadow-[var(--shadow-mid)]">
      <div className="flex items-center gap-2">
        <p className="t-title-sm flex-1">{v.status === "estimate" ? "Tạm tính tháng " : "Thực lĩnh tháng "}{monthLabel(v.periodStart)}</p>
        <Pill tone="dark" icon={st.icon}>{st.label}</Pill>
      </div>
      <p className="t-display tabular mt-1">{vnd(v.net)}</p>
      <p className="t-caption opacity-70">Kỳ {ddmm(v.periodStart)} – {ddmm(v.periodEnd)} · {v.employeeName}{v.position ? ` · ${v.position}` : ""}</p>
      {!compact && (
        <>
          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-black/10">
            {parts.map((x) => <span key={x.k} className={x.c} style={{ width: `${(x.v / sum) * 100}%` }} />)}
          </div>
          <div className="t-caption mt-2 flex flex-wrap gap-x-3">
            {parts.map((x) => (
              <span key={x.k} className="flex items-center gap-1.5"><span className={cx("size-2 rounded-full", x.c)} />{x.k}</span>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {(v.payType === "hourly" ? [[String(v.workedShifts), "ca"], [minutesLabel(v.totalRegularMinutes + v.totalOvertimeMinutes), "giờ làm"], [minutesLabel(v.totalNightMinutes), "giờ đêm"], [String(v.lateCount), "lần trễ"]] : [[String(v.workedShifts), "ca"], [minutesLabel(v.totalRegularMinutes), "giờ ca"], [minutesLabel(v.totalOvertimeMinutes), "tăng ca"], [String(v.lateCount), "lần trễ"]]).map(([a, b]) => (
              <div key={b} className="rounded-[16px] bg-surface py-2.5 text-center">
                <p className="t-title tabular">{a}</p>
                <p className="t-caption text-ink-2">{b}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Section({ title, total, totalTone, rows }: { title: string; total: string; totalTone?: string; rows: { label: string; sub?: string; amount: string; red?: boolean; highlight?: ReactNode }[] }) {
  if (!rows.length) return null;
  return (
    <div className="rounded-[28px] bg-surface px-4 pt-4 pb-1 shadow-[var(--shadow-low)]">
      <div className="flex items-center border-b border-line-soft pb-3">
        <p className="t-title flex-1">{title}</p>
        <p className={cx("t-title tabular", totalTone)}>{total}</p>
      </div>
      {rows.map((r, i) => (
        <div key={r.label + i} className={cx("flex items-center gap-3 py-3", i < rows.length - 1 && "border-b border-line-soft")}>
          <div className="min-w-0 flex-1">
            <p className="t-body text-ink">{r.label}</p>
            {r.sub && <p className="t-caption text-ink-2">{r.sub}</p>}
            {r.highlight}
          </div>
          <p className={cx("t-title-sm tabular", r.red && "text-red")}>{r.amount}</p>
        </div>
      ))}
    </div>
  );
}

export function PayBreakdown({ v, highlightOt }: { v: PayslipView; highlightOt?: ReactNode }) {
  const hourly = v.payType === "per_shift" && v.shiftRate ? Math.round(v.shiftRate / v.standardShiftHours) : v.payType === "monthly" && v.monthlySalary ? Math.round(v.monthlySalary / 26 / 8) : v.hourlyRate ?? 0;
  // Đơn giá giờ thực tế từ từng ca (có thể nhiều mức khi đổi lương giữa kỳ)
  const rates = [...new Set(v.lines.map((l) => l.hourlyRate).filter(Boolean))];
  const rateText = rates.length > 1 ? `${rates.length} mức lương` : `${vnd(rates[0] ?? hourly)}/giờ`;
  const hours = minutesLabel(v.totalRegularMinutes + v.lateMinutes);
  const worked = minutesLabel(v.totalRegularMinutes);
  const baseLabel =
    v.payType === "per_shift" ? { label: "Lương ca", sub: `${v.workedShifts} ca · ${hours} × ${rateText}` }
    : v.payType === "hourly" ? { label: "Lương giờ", sub: `${worked} làm thực tế × ${rateText}${v.lateCount ? ` · ${v.lateCount} lần trễ/về sớm (không tính giờ đó)` : ""}` }
    : { label: "Lương tháng", sub: `${vnd(v.monthlySalary)} / 26 ngày công` };
  const income = [
    { ...baseLabel, amount: vnd(v.scheduledBasePay) },
    ...(v.overtimePay ? [{ label: v.payType === "hourly" ? "Làm thêm sau ca" : "Tăng ca (đã duyệt)", sub: `${minutesLabel(v.totalOvertimeMinutes)} × ${vnd(Math.round(v.overtimePay / (v.totalOvertimeMinutes / 60)))}/giờ`, amount: vnd(v.overtimePay), highlight: highlightOt }] : []),
    ...(v.nightPay ? [{ label: "Phụ cấp làm đêm", sub: `${minutesLabel(v.totalNightMinutes)} sau 22:00 × 30%`, amount: vnd(v.nightPay) }] : []),
  ];
  const extras = v.components.filter((c) => c.kind === "allowance" || c.kind === "bonus").map((c) => ({ label: c.label, sub: c.kind === "allowance" ? "Phụ cấp" : "Thưởng", amount: vnd(c.amount) }));
  const minus = [
    ...(v.lateDeduction ? [{ label: "Đi trễ / về sớm", sub: `${v.lateCount} lần · tổng ${v.lateMinutes} phút`, amount: vnd(-v.lateDeduction), red: true }] : []),
    ...v.components.filter((c) => c.kind === "penalty" || c.kind === "deduction").map((c) => ({ label: c.label, sub: c.kind === "penalty" ? "Phạt" : "Khấu trừ", amount: vnd(-c.amount), red: true })),
  ];
  const incomeTotal = v.scheduledBasePay + v.overtimePay + v.nightPay;
  const minusTotal = v.lateDeduction + v.penalties + v.deductions;
  return (
    <>
      <Section title="Thu nhập" total={vnd(incomeTotal)} rows={income} />
      <Section title="Phụ cấp & thưởng" total={vnd(v.allowances + v.bonuses)} rows={extras} />
      <Section title="Khấu trừ" total={vnd(-minusTotal)} totalTone="text-red" rows={minus} />
      <div className="rounded-[28px] bg-inverted p-5 text-white">
        <div className="t-body flex justify-between opacity-80"><span>Tổng thu nhập</span><span className="t-title-sm tabular">{vnd(incomeTotal + v.allowances + v.bonuses)}</span></div>
        <div className="t-body mt-1 flex justify-between opacity-80"><span>Tổng khấu trừ</span><span className="t-title-sm tabular text-red-subtle">{vnd(-minusTotal)}</span></div>
        <div className="mt-3 flex items-center justify-between border-t border-line-dark pt-3"><span className="t-title">Thực lĩnh</span><span className="t-heading tabular text-yellow-bright">{vnd(v.net)}</span></div>
      </div>
      {v.payType === "per_shift" && v.shiftRate && (
        <Note>Cách tính: lương ca quy ra giá giờ = {vnd(v.shiftRate)} ÷ {v.standardShiftHours}h = {vnd(hourly)}/h. Tăng ca và đi trễ tính theo giá giờ này.</Note>
      )}
    </>
  );
}

export function ShiftsLink({ href, count }: { href: string; count: number }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
      <span className="inline-flex size-10 items-center justify-center rounded-full bg-yellow-soft"><Icon name="calendar" size={20} /></span>
      <span className="flex-1">
        <span className="t-title-sm block">Xem công từng ca</span>
        <span className="t-caption text-ink-2">{count} ca · giờ vào/ra · tăng ca · giờ đêm</span>
      </span>
      <Icon name="chevronRight" size={18} className="text-ink-2" />
    </Link>
  );
}
