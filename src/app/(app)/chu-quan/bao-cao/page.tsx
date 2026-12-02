import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, Card, EmptyState } from "@/components/ui";
import { minutesLabel, shortName, vnd, vndShort } from "@/lib/format";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { periods, previewPayroll } from "@/lib/server/payroll-data";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Báo cáo" };

const shiftMonth = (m: string, d: number) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + d, 1)).toISOString().slice(0, 7); };
const lastDay = (m: string) => { const [y, mo] = m.split("-").map(Number); return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`; };

/** Thanh ngang một màu (độ lớn) — nhãn giá trị dùng màu chữ, không dùng màu dữ liệu. */
function Bars({ rows, fmt }: { rows: { label: string; value: number }[]; fmt: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex flex-col gap-2.5" role="table" aria-label="Biểu đồ">
      {rows.map((r) => (
        <div key={r.label} role="row" className="group grid grid-cols-[88px_1fr_auto] items-center gap-3" title={`${r.label}: ${fmt(r.value)}`}>
          <span role="cell" className="t-caption truncate text-ink-2">{r.label}</span>
          <span role="cell" className="h-3 rounded-r-[4px] bg-subtle"><span className="block h-full rounded-r-[4px] bg-yellow-ink transition group-hover:bg-ink" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span role="cell" className="t-title-sm tabular">{fmt(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

export default async function Reports({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const me = await requireMe(["owner"]);
  const today = todayVN(), cur = today.slice(0, 7);
  const qm = (await searchParams).m;
  const m = qm && /^\d{4}-\d{2}$/.test(qm) && qm <= cur ? qm : cur;
  const start = `${m}-01`, end = lastDay(m), until = end < today ? end : today;
  const db = admin();
  const all = await periods(me.branchId);
  const per = all.find((p) => p.period_start === start);
  const [{ data: sch }, cost] = await Promise.all([
    db.from("schedules").select("id, employee_id, starts_at, ends_at, unpaid_break_minutes, employees!schedules_employee_id_fkey!inner(full_name, positions(name)), attendance(check_in, check_out, late_minutes, ot_status, ot_approved_minutes, away)").eq("branch_id", me.branchId).eq("status", "approved").gte("work_date", start).lte("work_date", until),
    (async () => {
      if (per && per.status !== "draft") {
        const { data } = await db.from("payslips").select("net, overtime_pay, employees(positions(name))").eq("period_id", per.id);
        return { estimate: false, total: (data ?? []).reduce((t, s) => t + s.net, 0), ot: (data ?? []).reduce((t, s) => t + s.overtime_pay, 0), byPos: (data ?? []).map((s: any) => ({ pos: s.employees?.positions?.name ?? "Khác", net: s.net })) };
      }
      const { rows, total } = await previewPayroll(me.branchId, { period_start: start, period_end: end });
      return { estimate: true, total, ot: rows.reduce((t, r) => t + r.built.payslip.overtimePay, 0), byPos: rows.map((r) => ({ pos: r.emp.positions?.name ?? "Khác", net: r.built.payslip.net })) };
    })(),
  ]);
  const shifts = ((sch ?? []) as any[]).filter((s) => Date.parse(s.ends_at) < Date.now());
  const worked = shifts.filter((s) => s.attendance?.[0]?.check_in);
  const late = worked.filter((s) => s.attendance[0].late_minutes > 0);
  const absent = shifts.length - worked.length;
  const minutes = worked.reduce((t, s) => { const a = s.attendance[0]; const out = (a.away ?? []).reduce((m: number, g: { from: string; to: string }) => m + Math.max(0, Date.parse(g.to) - Date.parse(g.from)) / 6e4, 0); return t + (a.check_out ? Math.max(0, (Date.parse(a.check_out) - Date.parse(a.check_in)) / 6e4 - Math.max(s.unpaid_break_minutes, out)) : 0); }, 0);
  const otMin = worked.reduce((t, s) => t + (s.attendance[0].ot_status === "approved" ? s.attendance[0].ot_approved_minutes ?? 0 : 0), 0);
  const posMap = new Map<string, number>();
  for (const r of cost.byPos) posMap.set(r.pos, (posMap.get(r.pos) ?? 0) + r.net);
  const byPos = [...posMap.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const lateBy = new Map<string, { name: string; n: number; min: number }>();
  for (const s of late) { const k = s.employee_id; const v = lateBy.get(k) ?? { name: s.employees.full_name, n: 0, min: 0 }; v.n++; v.min += s.attendance[0].late_minutes; lateBy.set(k, v); }
  const topLate = [...lateBy.values()].sort((a, b) => b.n - a.n || b.min - a.min).slice(0, 3);
  const trend = all.filter((p) => p.status !== "draft" && p.total_net).slice(0, 5).reverse().map((p) => ({ label: `T${Number(p.period_start.slice(5, 7))}`, value: p.total_net! }));
  if (cost.estimate && m === cur) trend.push({ label: `T${Number(m.slice(5))} (tạm)`, value: cost.total });
  const onTime = worked.length ? Math.round(((worked.length - late.length) / worked.length) * 100) : 0;
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={290}>
        <TopBar back="/quan-ly" title="Báo cáo" />
        <div className="mt-2 flex items-center justify-between rounded-full bg-surface p-1.5 shadow-[var(--shadow-low)]">
          <Link replace href={`?m=${shiftMonth(m, -1)}`} aria-label="Tháng trước" className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="chevronLeft" size={18} /></Link>
          <span className="t-title">Tháng {Number(m.slice(5))}/{m.slice(0, 4)}</span>
          {m < cur ? <Link replace href={`?m=${shiftMonth(m, 1)}`} aria-label="Tháng sau" className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="chevronRight" size={18} /></Link> : <span className="size-9" />}
        </div>
        <div className="mt-3 rounded-[28px] bg-inverted p-5 text-white">
          <p className="t-caption text-white/60">Chi phí nhân sự {cost.estimate ? "· tạm tính" : "· đã chốt"}</p>
          <p className="t-display tabular text-yellow-bright">{vnd(cost.total)}</p>
          <p className="t-caption text-white/60">Trong đó tăng ca {vnd(cost.ot)}</p>
        </div>
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[120px] pt-4">
        <div className="grid grid-cols-2 gap-3">
          {[[minutesLabel(Math.round(minutes)), "giờ công thực tế"], [minutesLabel(otMin), "giờ tăng ca duyệt"], [`${onTime}%`, `đúng giờ · ${late.length} lần muộn`], [`${absent}`, "ca vắng / thiếu công"]].map(([v, l]) => (
            <div key={l} className="rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]"><p className="t-heading tabular">{v}</p><p className="t-caption text-ink-2">{l}</p></div>
          ))}
        </div>
        {byPos.length > 0 && <Card><p className="t-title-sm mb-3">Chi phí theo vị trí</p><Bars rows={byPos} fmt={vndShort} /></Card>}
        {trend.length > 1 && <Card><p className="t-title-sm mb-3">Chi phí nhân sự các tháng</p><Bars rows={trend} fmt={vndShort} /></Card>}
        <Card>
          <p className="t-title-sm mb-2">Đi muộn nhiều nhất</p>
          {topLate.length === 0 ? <p className="t-body text-ink-2">Không ai đi muộn tháng này 🎉</p> : topLate.map((t, i) => (
            <div key={t.name} className={`flex items-center gap-3 py-2.5 ${i < topLate.length - 1 ? "border-b border-line-soft" : ""}`}>
              <Avatar name={t.name} size={34} /><span className="t-body flex-1">{shortName(t.name)}</span><span className="t-title-sm tabular">{t.n} lần · {minutesLabel(t.min)}</span>
            </div>
          ))}
        </Card>
        {shifts.length === 0 && <EmptyState icon="chart" title="Chưa có dữ liệu tháng này" />}
      </div>
    </Page>
  );
}
