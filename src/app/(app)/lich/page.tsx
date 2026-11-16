import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { BrandBand, Page, PageTitle } from "@/components/shell";
import { ActionButton } from "@/components/client";
import { Avatar, ButtonLink, cx, EmptyState, FilterChips, SectionTitle } from "@/components/ui";
import { decideRegistered } from "@/lib/actions/schedule";
import { ddmm, ddmmyyyy, hhmm, shortName } from "@/lib/format";
import { addDays, mondayOf, todayVN, weekDays, weekdayLong, weekdayShort } from "@/lib/schedule";
import { isManager, requireMe } from "@/lib/server/auth";
import { previewCopyWeek } from "@/lib/server/schedule-data";
import { admin } from "@/lib/supabase/admin";
import { CopyWeekButton, ShiftCard, type Emp, type Leave, type Sch, type Tpl } from "./schedule-client";

export const metadata: Metadata = { title: "Lịch ca" };

function iconFor(start: string, end: string): Tpl["icon"] {
  const s = Number(start.slice(0, 2)), e = Number(end.slice(0, 2));
  if (e - s >= 9 || (e < s && s < 12)) return "clock";
  if (s < 15) return "sun";
  if (s >= 19 || e < s) return "moon";
  return "flame";
}

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ w?: string; d?: string; v?: string }> }) {
  const me = await requireMe();
  const q = await searchParams;
  const today = todayVN();
  const monday = q.w ?? mondayOf(q.d ?? today);
  const days = weekDays(monday);
  const day = q.d && days.includes(q.d) ? q.d : days.includes(today) ? today : monday;
  const view = q.v ?? "ngay";
  const manage = isManager(me);
  const db = admin();
  const [{ data: tpls }, { data: sch }, { data: leaves }, { data: emps }, { count: pendingCount }, preview] = await Promise.all([
    db.from("shift_templates").select("id, name, start_time, end_time, unpaid_break_minutes").eq("branch_id", me.branchId).eq("active", true).order("start_time"),
    db.from("schedules").select("id, employee_id, shift_template_id, work_date, starts_at, ends_at, status, unpaid_break_minutes, employees!schedules_employee_id_fkey!inner(full_name, positions(name))").eq("branch_id", me.branchId).neq("status", "cancelled").gte("work_date", addDays(monday, -1)).lte("work_date", addDays(monday, 6)).order("starts_at"),
    db.from("leave_requests").select("employee_id, from_date, to_date").eq("status", "approved").lte("from_date", addDays(monday, 6)).gte("to_date", monday),
    manage ? db.from("employees").select("id, full_name, role, positions(name), employee_branches!inner(branch_id)").eq("status", "active").neq("role", "owner").eq("employee_branches.branch_id", me.branchId).order("full_name") : Promise.resolve({ data: [] as any[] }),
    manage ? db.from("schedules").select("id", { count: "exact", head: true }).eq("branch_id", me.branchId).eq("status", "registered").gte("work_date", today) : Promise.resolve({ count: 0 }),
    manage ? previewCopyWeek(monday, addDays(monday, 7), me.branchId) : Promise.resolve(null),
  ]);
  const templates: Tpl[] = (tpls ?? []).map((t) => ({ id: t.id, name: t.name, start: t.start_time.slice(0, 5), end: t.end_time.slice(0, 5), breakMin: t.unpaid_break_minutes, icon: iconFor(t.start_time, t.end_time), tone: "" }));
  const all: Sch[] = ((sch ?? []) as any[]).map((s) => ({ id: s.id, employeeId: s.employee_id, name: s.employees.full_name, position: s.employees.positions?.name ?? null, templateId: s.shift_template_id, date: s.work_date, startsAt: s.starts_at, endsAt: s.ends_at, status: s.status, breakMin: s.unpaid_break_minutes }));
  const week = all.filter((s) => s.date >= monday);
  const L: Leave[] = (leaves ?? []).map((l) => ({ employeeId: l.employee_id, from: l.from_date, to: l.to_date }));
  const E: Emp[] = ((emps ?? []) as any[]).map((e) => ({ id: e.id, name: e.full_name, position: e.positions?.name ?? null }));
  const link = (o: Record<string, string>) => "/lich?" + new URLSearchParams({ w: monday, d: day, v: view, ...o }).toString();
  const myWeek = week.filter((s) => s.employeeId === me.id);

  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={330}>
        <PageTitle
          caption={manage ? `Tuần ${ddmm(monday)} – ${ddmm(days[6])} · ${week.length} ca` : `Tuần này bạn có ${myWeek.length} ca`}
          title="Lịch ca"
          right={manage && preview ? <CopyWeekButton from={monday} to={addDays(monday, 7)} preview={preview} /> : <Link href="/ca-trong" className="t-title-sm inline-flex h-11 items-center gap-1.5 rounded-full bg-inverted px-4 text-white"><Icon name="plus" size={16} />Ca trống</Link>}
        />
        <div className="flex items-center gap-2 rounded-full bg-surface p-1.5 shadow-[var(--shadow-low)]">
          <Link href={link({ w: addDays(monday, -7), d: addDays(monday, -7) })} aria-label="Tuần trước" className="inline-flex size-11 items-center justify-center rounded-full bg-subtle"><Icon name="chevronLeft" size={20} /></Link>
          <div className="flex-1 text-center">
            <p className="t-title tabular">{ddmm(monday)} – {ddmm(days[6])}</p>
            <p className="t-caption text-ink-2">{monday === mondayOf(today) ? "Tuần này" : monday > today ? "Tuần sau" : "Tuần trước"} · {week.length} ca</p>
          </div>
          <Link href={link({ w: addDays(monday, 7), d: addDays(monday, 7) })} aria-label="Tuần sau" className="inline-flex size-11 items-center justify-center rounded-full bg-subtle"><Icon name="chevronRight" size={20} /></Link>
        </div>
        <div className="mt-3">
          <FilterChips
            active={view}
            items={[
              { key: "ngay", label: "Theo ngày", href: link({ v: "ngay" }) },
              { key: "tuan", label: manage ? "Cả tuần" : "Ca của tôi", href: link({ v: "tuan" }) },
              ...(manage ? [{ key: "duyet", label: `Chờ duyệt · ${pendingCount ?? 0}`, href: link({ v: "duyet" }) }] : [{ key: "doi", label: "Đổi ca", href: "/doi-ca" }]),
            ]}
          />
        </div>
        {view === "ngay" && (
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
            {days.map((d) => {
              const n = week.filter((s) => s.date === d).length;
              const on = d === day;
              const mine = week.some((s) => s.date === d && s.employeeId === me.id);
              return (
                <Link key={d} href={link({ d })} replace scroll={false} className={cx("flex min-w-[46px] flex-1 flex-col items-center rounded-[18px] py-2.5", on ? "bg-inverted text-white" : "bg-surface shadow-[var(--shadow-low)]")}>
                  <span className={cx("t-caption", on ? "text-white/70" : "text-ink-2")}>{weekdayShort(d)}</span>
                  <span className={cx("t-title tabular", on && "text-yellow-bright", d === today && !on && "text-red")}>{d.slice(8)}</span>
                  <span className={cx("my-0.5 h-1 w-4 rounded-full", mine || (manage && n) ? "bg-yellow" : "bg-transparent")} />
                  <span className={cx("t-caption", on ? "text-white/70" : "text-ink-2")}>{n} ca</span>
                </Link>
              );
            })}
          </div>
        )}
      </BrandBand>

      <div className="mt-4 flex flex-col gap-3 px-4">
        {view === "ngay" && (
          <>
            <SectionTitle>{weekdayLong(day)}, {ddmmyyyy(day)}</SectionTitle>
            {templates.map((t) => (
              <ShiftCard key={t.id} tpl={t} date={day} people={week.filter((s) => s.date === day && s.templateId === t.id)} canManage={manage} meId={me.id} emps={E} week={all} leaves={L} past={day < today} />
            ))}
            {templates.length === 0 && <EmptyState icon="clock" title="Chưa có ca mẫu" action={manage ? <ButtonLink href="/ca-mau" size="md">Tạo ca mẫu</ButtonLink> : undefined}>Quản lý cần tạo ca mẫu trước khi xếp lịch.</EmptyState>}
          </>
        )}

        {view === "tuan" && manage && (
          <div className="overflow-x-auto rounded-[28px] bg-surface shadow-[var(--shadow-low)]">
            <table className="w-full min-w-[620px] text-left">
              <thead>
                <tr className="border-b border-line-soft">
                  <th className="t-title-xs sticky left-0 bg-surface px-3 py-3">Nhân viên</th>
                  {days.map((d) => <th key={d} className={cx("t-title-xs px-1 py-3 text-center", d === today && "text-red")}>{weekdayShort(d)}<br />{d.slice(8)}</th>)}
                </tr>
              </thead>
              <tbody>
                {E.map((e) => (
                  <tr key={e.id} className="border-b border-line-soft last:border-0">
                    <td className="sticky left-0 bg-surface px-3 py-2"><span className="t-title-xs block max-w-[90px] truncate">{shortName(e.name)}</span><span className="t-caption block truncate text-ink-2">{e.position}</span></td>
                    {days.map((d) => {
                      const c = week.filter((s) => s.employeeId === e.id && s.date === d);
                      return (
                        <td key={d} className="px-0.5 py-1.5 text-center">
                          {c.map((s) => <Link key={s.id} href={link({ v: "ngay", d })} className={cx("t-caption mb-0.5 block rounded-lg px-1 leading-4", s.status === "registered" ? "bg-amber-soft" : "bg-yellow-soft")}>{hhmm(s.startsAt)}<br />{hhmm(s.endsAt)}</Link>)}
                          {!c.length && L.some((l) => l.employeeId === e.id && l.from <= d && l.to >= d) && <span className="t-caption text-amber">Nghỉ</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {view === "tuan" && !manage && (
          <>
            <SectionTitle>Ca của tôi · tuần {ddmm(monday)}</SectionTitle>
            {myWeek.length === 0 ? <EmptyState icon="calendar" title="Tuần này chưa có ca" action={<ButtonLink href="/ca-trong" size="md">Xem ca trống</ButtonLink>}>Bạn có thể đăng ký ca ở chế độ “Theo ngày” hoặc nhận ca trống.</EmptyState> : (
              <div className="rounded-[28px] bg-surface px-4 shadow-[var(--shadow-low)]">
                {myWeek.map((s, i) => {
                  const t = templates.find((x) => x.id === s.templateId);
                  return (
                    <Link key={s.id} href={link({ v: "ngay", d: s.date })} className={cx("flex items-center gap-3 py-3", i < myWeek.length - 1 && "border-b border-line-soft")}>
                      <span className="flex w-11 flex-col items-center rounded-[14px] bg-yellow-soft py-1"><span className="t-caption text-ink-2">{weekdayShort(s.date)}</span><span className="t-title">{s.date.slice(8)}</span></span>
                      <span className="flex-1"><span className="t-title-sm block">{t?.name ?? "Ca"}</span><span className="t-caption text-ink-2">{hhmm(s.startsAt)} – {hhmm(s.endsAt)}</span></span>
                      {s.status === "registered" ? <span className="t-title-xs rounded-full bg-amber-soft px-2.5 py-1 text-amber">Chờ duyệt</span> : <Icon name="chevronRight" size={18} className="text-ink-2" />}
                    </Link>
                  );
                })}
              </div>
            )}
          </>
        )}

        {view === "duyet" && manage && <PendingList branchId={me.branchId} today={today} />}
      </div>
    </Page>
  );
}

async function PendingList({ branchId, today }: { branchId: string; today: string }) {
  const { data } = await admin().from("schedules").select("id, work_date, starts_at, ends_at, shift_templates(name), employees!schedules_employee_id_fkey!inner(full_name, positions(name))").eq("branch_id", branchId).eq("status", "registered").gte("work_date", today).order("starts_at");
  const rows = (data ?? []) as any[];
  if (!rows.length) return <EmptyState icon="check" title="Không có ca chờ duyệt">Khi nhân viên tự đăng ký ca, yêu cầu sẽ hiện ở đây.</EmptyState>;
  return (
    <>
      {rows.map((r) => (
        <div key={r.id} className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
          <div className="flex items-center gap-3">
            <Avatar name={r.employees.full_name} size={40} />
            <div className="flex-1"><p className="t-title-sm">{r.employees.full_name}</p><p className="t-caption text-ink-2">{r.employees.positions?.name} · {weekdayLong(r.work_date)} {ddmm(r.work_date)} · {r.shift_templates?.name} {hhmm(r.starts_at)}–{hhmm(r.ends_at)}</p></div>
          </div>
          <div className="mt-3 flex gap-2">
            <ActionButton action={decideRegistered} args={[r.id, false]} variant="outline" full>Từ chối</ActionButton>
            <ActionButton action={decideRegistered} args={[r.id, true]} variant="primary" full>Duyệt</ActionButton>
          </div>
        </div>
      ))}
    </>
  );
}
