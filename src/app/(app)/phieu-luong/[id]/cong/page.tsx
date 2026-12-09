import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { monthLabel } from "@/components/payslip";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { cx, FilterChips, Note, Pill, SectionTitle } from "@/components/ui";
import { ddmm, hhmm, minutesLabel, vnd } from "@/lib/format";
import { mondayOf, weekdayShort } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { estimateView, payslipById } from "@/lib/server/payslip-data";

export const metadata: Metadata = { title: "Công từng ca" };

export default async function ShiftLines({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ loc?: string; nv?: string; m?: string }> }) {
  const { id } = await params;
  const { loc = "all", nv, m } = await searchParams;
  const me = await requireMe();
  const v = id === "tam-tinh" ? await estimateView(me, nv, m) : await payslipById(id, me);
  if (!v) notFound();
  const extra = id === "tam-tinh" && v.employeeId !== me.id ? `nv=${v.employeeId}&m=${v.periodStart.slice(0, 7)}` : "";
  const all = [...v.lines].sort((a, b) => b.date.localeCompare(a.date));
  const ot = all.filter((l) => l.overtimeMinutes > 0), late = all.filter((l) => l.isLate);
  const lines = loc === "tc" ? ot : loc === "tre" ? late : all;
  const weeks = new Map<string, typeof lines>();
  for (const l of lines) {
    const w = mondayOf(l.date);
    weeks.set(w, [...(weeks.get(w) ?? []), l]);
  }
  const base = `/phieu-luong/${id}/cong${extra ? `?${extra}` : ""}`;
  const join = extra ? "&" : "?";
  return (
    <Page>
      <BrandBand variant="soft" height={150}>
        <TopBar back={`/phieu-luong/${id}${extra ? `?${extra}` : ""}`} title={`Công từng ca · T${monthLabel(v.periodStart).split("/")[0]}`} />
        <div className="grid grid-cols-2 gap-2.5">
          {[
            ["clock", minutesLabel(v.totalRegularMinutes), "Giờ ca", "bg-yellow-soft"],
            ["flame", "+" + minutesLabel(v.totalOvertimeMinutes), "Tăng ca", "bg-red-soft text-red"],
            ["moon", minutesLabel(v.totalNightMinutes), "Giờ đêm", "bg-inverted text-yellow-bright"],
            ["alert", `${v.lateMinutes}p`, "Đi trễ", "bg-amber-soft text-amber"],
          ].map(([ic, val, lab, cls]) => (
            <div key={lab} className="flex items-center gap-3 rounded-[20px] bg-surface p-3 shadow-[var(--shadow-low)]">
              <span className={cx("inline-flex size-9 items-center justify-center rounded-full", cls)}><Icon name={ic as any} size={18} /></span>
              <span><span className="t-title tabular block">{val}</span><span className="t-caption text-ink-2">{lab}</span></span>
            </div>
          ))}
        </div>
      </BrandBand>
      <div className="mt-4 flex flex-col gap-4 px-4">
        <FilterChips active={loc} items={[{ key: "all", label: `Tất cả · ${all.length}`, href: base }, { key: "tc", label: `Có tăng ca · ${ot.length}`, href: base + join + "loc=tc" }, { key: "tre", label: `Đi trễ · ${late.length}`, href: base + join + "loc=tre" }]} />
        {[...weeks.entries()].map(([w, ls]) => (
          <section key={w} className="flex flex-col gap-2">
            <SectionTitle>Tuần {ddmm(w)} – {ddmm(new Date(Date.parse(w) + 6 * 86400000).toISOString().slice(0, 10))}</SectionTitle>
            <div className="rounded-[28px] bg-surface px-4 shadow-[var(--shadow-low)]">
              {ls.map((l, i) => (
                <div key={l.date + i} className={cx("py-3.5", i < ls.length - 1 && "border-b border-line-soft")}>
                  <div className="flex items-start">
                    <div className="flex-1">
                      <p className="t-title-sm">{weekdayShort(l.date)} {ddmm(l.date)} · {l.shiftName}</p>
                      <p className="t-caption text-ink-2">{l.checkIn ? `Vào ${hhmm(l.checkIn)} · Ra ${l.checkOut ? hhmm(l.checkOut) : "--:--"}` : "Vắng"}</p>
                    </div>
                    <p className="t-title-sm tabular">{vnd(l.total)}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {l.overtimeMinutes > 0 && <Pill tone="negative" dot>+{minutesLabel(l.overtimeMinutes)} tăng ca</Pill>}
                    {l.isLate && <Pill tone="warning" dot>Trễ {l.late}p</Pill>}
                    {l.nightMinutes > 0 && <Pill tone="dark" dot>{minutesLabel(l.nightMinutes)} đêm</Pill>}
                    {!l.checkIn && <Pill tone="neutral">Không có công</Pill>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
        {lines.length === 0 && <p className="t-body py-6 text-center text-ink-2">Không có ca nào.</p>}
        <Note>{v.payType === "hourly" ? "Lương giờ tính theo giờ chấm thực tế: từ giờ bắt đầu ca (hoặc lúc vào nếu trễ) tới lúc chấm ra, kể cả ở lại sau ca. Số tiền mỗi ca đã gồm phụ cấp đêm, chưa gồm phụ cấp, thưởng." : "Số tiền mỗi ca đã gồm tăng ca và phụ cấp đêm, chưa gồm phụ cấp, thưởng. Tăng ca chỉ tính khi quản lý đã duyệt, làm tròn xuống theo 15 phút."}</Note>
      </div>
    </Page>
  );
}
