import { notFound } from "next/navigation";
import { monthLabel } from "@/components/payslip";
import { PrintButton } from "./print-button";
import { ddmm, minutesLabel, vnd } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { payslipById } from "@/lib/server/payslip-data";

/** Bản in / lưu PDF của phiếu lương (trình duyệt: In → Lưu thành PDF). */
export default async function PrintPayslip({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMe();
  const v = await payslipById(id, me);
  if (!v) notFound();
  const rows: [string, string][] = [
    [v.payType === "hourly" ? "Lương giờ (giờ làm thực tế)" : "Lương cơ bản (đủ giờ ca)", vnd(v.scheduledBasePay)],
    ["Tăng ca", vnd(v.overtimePay)],
    ["Phụ cấp làm đêm", vnd(v.nightPay)],
    ...v.components.filter((c) => c.kind === "allowance" || c.kind === "bonus").map((c) => [c.label, vnd(c.amount)] as [string, string]),
    ["Trừ đi trễ / về sớm", vnd(-v.lateDeduction)],
    ...v.components.filter((c) => c.kind === "penalty" || c.kind === "deduction").map((c) => [c.label, vnd(-c.amount)] as [string, string]),
  ];
  return (
    <main className="min-h-dvh bg-white p-8 text-ink print:p-0">
      <div className="flex items-center gap-3 border-b border-line pb-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/app-icon.svg" alt="" width={48} height={48} className="rounded-xl" />
        <div className="flex-1">
          <p className="font-logo text-xl font-extrabold text-brand-red">GHIỀN THÁI</p>
          <p className="t-caption text-ink-2">Phiếu lương tháng {monthLabel(v.periodStart)} · kỳ {ddmm(v.periodStart)}–{ddmm(v.periodEnd)}</p>
        </div>
        <PrintButton />
      </div>
      <p className="t-title mt-4">{v.employeeName}</p>
      <p className="t-caption text-ink-2">{v.position} · {v.workedShifts} ca · {minutesLabel(v.totalRegularMinutes)} giờ ca · tăng ca {minutesLabel(v.totalOvertimeMinutes)}</p>
      <table className="t-body mt-4 w-full">
        <tbody>
          {rows.map(([a, b]) => (
            <tr key={a} className="border-b border-line-soft"><td className="py-2">{a}</td><td className="py-2 text-right tabular">{b}</td></tr>
          ))}
          <tr><td className="t-title pt-3">Thực lĩnh</td><td className="t-heading pt-3 text-right tabular">{vnd(v.net)}</td></tr>
        </tbody>
      </table>
      <p className="t-caption mt-6 text-ink-2">Trạng thái: {v.status} · Tạo bởi ứng dụng nhân sự Ghiền Thái</p>
    </main>
  );
}
