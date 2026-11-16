import type { Metadata } from "next";
import Link from "next/link";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { ButtonLink, cx, EmptyState, Note } from "@/components/ui";
import { Icon } from "@/components/icons";
import { claimOpenShift } from "@/lib/actions/requests";
import { ddmm, hhmm, minutesLabel } from "@/lib/format";
import { addDays, todayVN, weekdayLong } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { ClaimButton } from "./claim";

export const metadata: Metadata = { title: "Ca trống" };

export default async function OpenShifts() {
  const me = await requireMe();
  const today = todayVN();
  const [{ data }, { data: mineSch }, { data: myLeaves }] = await Promise.all([
    admin()
    .from("open_shifts")
    .select("id, work_date, starts_at, ends_at, unpaid_break_minutes, slots, reason, position_id, positions(name), shift_templates(name, shift_rate)")
    .eq("branch_id", me.branchId)
    .eq("status", "open")
    .gt("slots", 0)
    .gte("work_date", today)
    .lte("work_date", addDays(today, 14))
    .order("starts_at"),
    admin().from("schedules").select("starts_at, ends_at, shift_templates(name)").eq("employee_id", me.id).neq("status", "cancelled").gte("work_date", addDays(today, -1)).lte("work_date", addDays(today, 15)),
    admin().from("leave_requests").select("from_date, to_date").eq("employee_id", me.id).eq("status", "approved").gte("to_date", today),
  ]);
  const clashOf = (o: any): string | null => {
    if ((myLeaves ?? []).some((l) => l.from_date <= o.work_date && l.to_date >= o.work_date)) return "Bạn đã được duyệt nghỉ ngày này";
    const m = ((mineSch ?? []) as any[]).find((m) => m.starts_at < o.ends_at && o.starts_at < m.ends_at);
    return m ? `Trùng ${m.shift_templates?.name?.toLowerCase()} bạn đã có (${hhmm(m.starts_at)}–${hhmm(m.ends_at)})` : null;
  };
  const list = ((data ?? []) as any[]).filter((o) => Date.parse(o.starts_at) > Date.now());
  const mine = list.filter((o) => !o.position_id || o.position_id === me.positionId);
  const others = list.length - mine.length;
  const days = [...new Set(mine.map((o) => o.work_date))];
  const pay = (o: any) => {
    const min = (Date.parse(o.ends_at) - Date.parse(o.starts_at)) / 6e4 - o.unpaid_break_minutes;
    if (me.payType === "per_shift" && me.shiftRate) return `+${Math.round((o.shift_templates?.shift_rate ?? me.shiftRate) / 1000)}k`;
    if (me.payType === "hourly" && me.hourlyRate) return `+${Math.round((me.hourlyRate * min) / 60 / 1000)}k`;
    return minutesLabel(min);
  };
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/lich" title="Ca trống" sub={`${mine.length} ca hợp với vị trí ${me.positionName ?? "của bạn"}`} />
        <div className="mt-3 flex rounded-full bg-subtle p-1">
          <Link href="/doi-ca" className="t-title-sm flex-1 py-2.5 text-center text-ink-2">Đổi / nhường ca</Link>
          <span className="t-title-sm flex-1 rounded-full bg-surface py-2.5 text-center shadow-[var(--shadow-low)]">Nhận ca trống</span>
        </div>
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[120px] pt-4">
        {mine.length === 0 ? (
          <EmptyState icon="calendar" title="Chưa có ca trống" action={<ButtonLink href="/lich" variant="outline">Xem lịch của tôi</ButtonLink>}>
            Khi có người nghỉ hoặc nhường ca, ca trống sẽ hiện ở đây và bạn sẽ nhận được thông báo.
          </EmptyState>
        ) : (
          days.map((d) => (
            <section key={d} className="flex flex-col gap-2.5">
              <p className="t-title-sm text-ink-2">{d === today ? "Hôm nay" : d === addDays(today, 1) ? "Ngày mai" : weekdayLong(d)} · {ddmm(d)}</p>
              {mine.filter((o) => o.work_date === d).map((o) => {
                const soon = Date.parse(o.starts_at) - Date.now() < 24 * 3600e3;
                const clash = clashOf(o);
                return (
                  <div key={o.id} className="rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
                    <div className="flex items-start gap-3">
                      <span className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-full", soon ? "bg-red-soft text-red" : "bg-yellow-soft")}><Icon name={Number(hhmm(o.starts_at).slice(0, 2)) >= 17 ? "moon" : "sun"} size={20} /></span>
                      <div className="min-w-0 flex-1">
                        <p className="t-title">{o.shift_templates?.name ?? "Ca"} <span className="tabular">{hhmm(o.starts_at)}–{hhmm(o.ends_at)}</span></p>
                        <p className="t-caption text-ink-2">{o.positions?.name ?? "Mọi vị trí"} · {o.reason ?? "Cần thêm người"}{o.slots > 1 ? ` · còn ${o.slots} chỗ` : ""}</p>
                      </div>
                      <span className="t-title-sm shrink-0 rounded-full bg-green-soft px-2.5 py-1 text-green tabular">{pay(o)}</span>
                    </div>
                    {clash && <p className="t-caption mt-2 rounded-[14px] bg-amber-soft px-3 py-1.5 text-amber">{clash}</p>}
                    <div className="mt-3"><ClaimButton id={o.id} label={`${o.shift_templates?.name ?? "Ca"} ${ddmm(o.work_date)} · ${hhmm(o.starts_at)}–${hhmm(o.ends_at)}`} claim={claimOpenShift} /></div>
                  </div>
                );
              })}
            </section>
          ))
        )}
        {others > 0 && <Note icon="info">{others} ca trống khác dành cho vị trí khác — không hiển thị.</Note>}
      </div>
    </Page>
  );
}
