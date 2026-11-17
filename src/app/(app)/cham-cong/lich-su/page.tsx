import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { cx, EmptyState, Pill, type Tone } from "@/components/ui";
import { hhmm, minutesLabel } from "@/lib/format";
import { todayVN, weekdayShort } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { attendanceHistory, type DayState } from "@/lib/server/history-data";

export const metadata: Metadata = { title: "Lịch sử chấm công" };

const STATE: Record<DayState, { label: string; tone: Tone }> = {
  ok: { label: "Đúng giờ", tone: "positive" }, late: { label: "Đi muộn", tone: "warning" }, missing_out: { label: "Thiếu giờ ra", tone: "negative" },
  missing_in: { label: "Chưa chấm vào", tone: "negative" }, absent: { label: "Vắng", tone: "negative" }, upcoming: { label: "Sắp tới", tone: "neutral" },
  in_progress: { label: "Đang trong ca", tone: "yellow" }, pending_fix: { label: "Chờ duyệt bù", tone: "info" }, leave: { label: "Nghỉ phép", tone: "neutral" },
};

function monthRange(m: string) {
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${m}-01`, to: `${m}-${String(last).padStart(2, "0")}` };
}
const shiftMonth = (m: string, d: number) => { const [y, mo] = m.split("-").map(Number); const t = new Date(Date.UTC(y, mo - 1 + d, 1)); return t.toISOString().slice(0, 7); };

export default async function History({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const me = await requireMe();
  const today = todayVN();
  const cur = today.slice(0, 7);
  const m = /^\d{4}-\d{2}$/.test((await searchParams).m ?? "") ? (await searchParams).m! : cur;
  const { from, to } = monthRange(m);
  const rows = (await attendanceHistory(me.id, from, to < today ? to : today)).reverse();
  const done = rows.filter((r) => r.att?.check_in && r.att.check_out);
  const worked = done.reduce((t, r) => t + Math.max(0, (Date.parse(r.att!.check_out!) - Date.parse(r.att!.check_in!)) / 6e4 - r.shift.unpaid_break_minutes), 0);
  const late = rows.filter((r) => (r.att?.late_minutes ?? 0) > 0).length;
  const issues = rows.filter((r) => ["missing_out", "absent", "missing_in"].includes(r.state)).length;
  return (
    <Page>
      <BrandBand variant="soft" height={240}>
        <TopBar back="/toi" title="Lịch sử chấm công" />
        <div className="mt-2 flex items-center justify-between rounded-full bg-surface p-1.5 shadow-[var(--shadow-low)]">
          <Link replace href={`?m=${shiftMonth(m, -1)}`} aria-label="Tháng trước" className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="chevronLeft" size={18} /></Link>
          <span className="t-title">Tháng {m.slice(5)}/{m.slice(0, 4)}</span>
          {m < cur ? <Link replace href={`?m=${shiftMonth(m, 1)}`} aria-label="Tháng sau" className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="chevronRight" size={18} /></Link> : <span className="size-9" />}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[[`${done.length}`, "ca đã làm"], [minutesLabel(Math.round(worked)), "giờ làm"], [`${late}`, "lần đi muộn"]].map(([v, l]) => (
            <div key={l} className="rounded-[20px] bg-surface px-3 py-2.5 text-center shadow-[var(--shadow-low)]"><p className="t-title tabular">{v}</p><p className="t-caption text-ink-2">{l}</p></div>
          ))}
        </div>
      </BrandBand>
      <div className="flex flex-col gap-2.5 px-4 pb-[120px] pt-4">
        {issues > 0 && <Link href="/cham-cong/bu" className="flex items-center gap-3 rounded-[24px] bg-red-soft p-4"><Icon name="alert" size={20} className="text-red" /><span className="t-title-sm flex-1">{issues} ca thiếu giờ chấm — gửi chấm công bù</span><Icon name="chevronRight" size={18} /></Link>}
        {rows.length === 0 && <EmptyState icon="history" title="Chưa có ca nào trong tháng">Ca bạn đã làm sẽ hiện ở đây.</EmptyState>}
        {rows.map(({ shift, att, state }) => {
          const st = STATE[state];
          const fixable = state === "missing_out" || state === "absent" || state === "missing_in";
          const inner = (
            <>
              <div className="w-11 shrink-0 text-center"><p className="t-caption text-ink-2">{weekdayShort(shift.work_date)}</p><p className="t-heading-sm tabular leading-6">{shift.work_date.slice(8)}</p></div>
              <div className="min-w-0 flex-1">
                <p className="t-title-sm">{shift.shift_templates?.name ?? "Ca"} <span className="font-normal text-ink-2 tabular">{hhmm(shift.starts_at)}–{hhmm(shift.ends_at)}</span></p>
                <p className="t-caption tabular text-ink-2">
                  Vào <span className={cx(att?.late_minutes ? "font-semibold text-amber" : "text-ink")}>{att?.check_in ? hhmm(att.check_in) : "--:--"}</span> · Ra <span className={cx(state === "missing_out" ? "font-semibold text-red" : "text-ink")}>{att?.check_out ? hhmm(att.check_out) : "--:--"}</span>
                  {att?.late_minutes ? ` · muộn ${minutesLabel(att.late_minutes)}` : ""}
                </p>
              </div>
              <Pill tone={st.tone} dot>{st.label}</Pill>
            </>
          );
          return fixable ? (
            <Link key={shift.id} href={`/cham-cong/bu?ca=${shift.id}`} className="flex items-center gap-3 rounded-[24px] bg-surface p-3.5 shadow-[var(--shadow-low)] ring-[1.5px] ring-red/30">{inner}</Link>
          ) : (
            <div key={shift.id} className="flex items-center gap-3 rounded-[24px] bg-surface p-3.5 shadow-[var(--shadow-low)]">{inner}</div>
          );
        })}
      </div>
    </Page>
  );
}
