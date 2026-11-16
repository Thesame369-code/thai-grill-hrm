import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { BrandBand, Page, StickyFooter, TopBar } from "@/components/shell";
import { Avatar, Card, KV, Note, Pill } from "@/components/ui";
import { decideLeave, decideSwap } from "@/lib/actions/requests";
import { ddmm, hhmm, LEAVE_TYPE_LABEL, minutesLabel, shortName, stamp } from "@/lib/format";
import { addDays, mondayOf, weekdayLong } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { LEAVE_STATUS, SWAP_STATUS } from "@/lib/server/requests-data";
import { leaveLeft } from "@/lib/server/schedule-data";
import { admin } from "@/lib/supabase/admin";
import { LeaveDecision, SwapDecision } from "./decide";

export const metadata: Metadata = { title: "Duyệt đơn" };

/** Người cùng vị trí rảnh trong khung giờ — gợi ý thay ca. */
async function freePeople(branchId: string, positionId: string | null, excludeId: string, s: { work_date: string; starts_at: string; ends_at: string }) {
  const db = admin();
  const [{ data: emps }, { data: busy }, { data: off }] = await Promise.all([
    db.from("employees").select("id, full_name, position_id, employee_branches!inner(branch_id)").eq("status", "active").eq("role", "staff").eq("employee_branches.branch_id", branchId).neq("id", excludeId),
    db.from("schedules").select("employee_id, starts_at, ends_at").eq("work_date", s.work_date).neq("status", "cancelled"),
    db.from("leave_requests").select("employee_id").eq("status", "approved").lte("from_date", s.work_date).gte("to_date", s.work_date),
  ]);
  const clash = new Set([...(busy ?? []).filter((b) => b.starts_at < s.ends_at && s.starts_at < b.ends_at).map((b) => b.employee_id), ...(off ?? []).map((o) => o.employee_id)]);
  return (emps ?? []).filter((e) => !clash.has(e.id)).sort((a, b) => Number(b.position_id === positionId) - Number(a.position_id === positionId)).slice(0, 3);
}

async function weekMinutes(empId: string, date: string) {
  const mon = mondayOf(date);
  const { data } = await admin().from("schedules").select("starts_at, ends_at, unpaid_break_minutes").eq("employee_id", empId).eq("status", "approved").gte("work_date", mon).lte("work_date", addDays(mon, 6));
  return (data ?? []).reduce((t, s) => t + (Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 6e4 - s.unpaid_break_minutes, 0);
}

export default async function Decide({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMe(["owner", "manager"]);
  const { id: raw } = await params;
  const [kind, ...rest] = raw.split("-");
  const id = rest.join("-");
  const db = admin();

  if (kind === "nghi") {
    const { data: r } = await db.from("leave_requests").select("*, employees!leave_requests_employee_id_fkey(id, full_name, position_id, annual_leave_days, positions(name)), decider:employees!leave_requests_decided_by_fkey(full_name)").eq("id", id).maybeSingle();
    if (!r) notFound();
    const x = r as any;
    const [{ data: shifts }, left] = await Promise.all([
      db.from("schedules").select("id, work_date, starts_at, ends_at, shift_templates(name)").eq("employee_id", x.employee_id).eq("status", "approved").gte("work_date", x.from_date).lte("work_date", x.to_date).order("starts_at"),
      leaveLeft(x.employee_id, x.employees.annual_leave_days),
    ]);
    const list = await Promise.all((shifts ?? []).map(async (s: any) => ({ s, free: x.status === "pending" ? await freePeople(me.branchId, x.employees.position_id, x.employee_id, s) : [] })));
    const st = LEAVE_STATUS[x.status];
    const short = Date.parse(x.from_date) - Date.parse(x.created_at) < 3 * 86400e3;
    return (
      <Page>
        <BrandBand variant="soft" height={120}><TopBar back="/quan-ly/don-tu" title="Đơn nghỉ" right={<Pill tone={st.tone} dot>{st.label}</Pill>} /></BrandBand>
        <div className="flex flex-col gap-4 px-4 pb-[200px] pt-2">
          <div className="flex items-center gap-3">
            <Avatar name={x.employees.full_name} size={52} />
            <div><p className="t-title">{x.employees.full_name}</p><p className="t-caption text-ink-2">{x.employees.positions?.name} · gửi {stamp(x.created_at)}</p></div>
          </div>
          <Card>
            <KV label="Loại nghỉ">{LEAVE_TYPE_LABEL[x.leave_type]}</KV>
            <KV label="Thời gian">{ddmm(x.from_date)}{x.to_date !== x.from_date ? ` – ${ddmm(x.to_date)}` : ""} · {Number(x.days)} ngày</KV>
            {x.leave_type === "annual" && <KV label="Phép năm còn">{left}/{x.employees.annual_leave_days} ngày</KV>}
            <KV label="Lý do" last>{x.reason}</KV>
          </Card>
          {short && x.status === "pending" && <Note tone="amber" icon="alert">Đơn gửi trước dưới 3 ngày.</Note>}
          {list.length > 0 && (
            <section className="flex flex-col gap-2">
              <p className="t-title-sm text-ink-2">{list.length} ca bị ảnh hưởng</p>
              {list.map(({ s, free }) => (
                <Card key={s.id}>
                  <p className="t-title-sm">{weekdayLong(s.work_date)} {ddmm(s.work_date)} · {s.shift_templates?.name} <span className="font-normal tabular text-ink-2">{hhmm(s.starts_at)}–{hhmm(s.ends_at)}</span></p>
                  {x.status === "pending" && (free.length ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5"><span className="t-caption text-ink-2">Có thể thay:</span>{free.map((f: any) => <span key={f.id} className="t-caption inline-flex items-center gap-1 rounded-full bg-green-soft px-2 py-0.5 text-green"><Avatar name={f.full_name} size={16} />{shortName(f.full_name)}</span>)}</div>
                  ) : <p className="t-caption mt-1 text-red">Chưa có ai rảnh cùng vị trí</p>)}
                </Card>
              ))}
            </section>
          )}
          {x.status !== "pending" && x.decided_at && <Card><p className="t-caption text-ink-2">{x.decider?.full_name ?? "Quản lý"} · {stamp(x.decided_at)}</p>{x.decision_note && <p className="t-body mt-1">“{x.decision_note}”</p>}</Card>}
        </div>
        {x.status === "pending" && <StickyFooter><LeaveDecision id={x.id} hasShifts={list.length > 0} action={decideLeave} /></StickyFooter>}
      </Page>
    );
  }

  if (kind !== "doi") notFound();
  const { data: r } = await db.from("swap_requests").select("*, requester:employees!swap_requests_requester_id_fkey(id, full_name, positions(name)), target:employees!swap_requests_target_employee_id_fkey(id, full_name, positions(name)), a:schedules!swap_requests_requester_schedule_id_fkey(work_date, starts_at, ends_at, shift_templates(name)), b:schedules!swap_requests_target_schedule_id_fkey(work_date, starts_at, ends_at, shift_templates(name))").eq("id", id).maybeSingle();
  if (!r) notFound();
  const x = r as any;
  const st = SWAP_STATUS[x.status];
  const len = (s: any) => (s ? (Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 6e4 : 0);
  const [wa, wb] = await Promise.all([weekMinutes(x.requester.id, x.a.work_date), weekMinutes(x.target.id, x.a.work_date)]);
  const afterB = wb + len(x.a) - len(x.b);
  const Side = ({ who, s, label }: { who: any; s: any; label: string }) => (
    <div className="min-w-0 flex-1 rounded-[20px] bg-surface p-3 shadow-[var(--shadow-low)]">
      <div className="flex items-center gap-2"><Avatar name={who.full_name} size={28} /><p className="t-title-sm truncate">{shortName(who.full_name)}</p></div>
      <p className="t-caption mt-2 text-ink-2">{label}</p>
      {s ? <><p className="t-title-sm">{s.shift_templates?.name} {ddmm(s.work_date)}</p><p className="t-caption tabular text-ink-2">{hhmm(s.starts_at)}–{hhmm(s.ends_at)}</p></> : <p className="t-title-sm">Không đưa ca</p>}
    </div>
  );
  return (
    <Page>
      <BrandBand variant="soft" height={120}><TopBar back="/quan-ly/don-tu" title={x.b ? "Đổi ca" : "Nhường ca"} right={<Pill tone={st.tone} dot>{st.label}</Pill>} /></BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[160px] pt-2">
        <div className="rounded-[28px] bg-yellow-soft p-3">
          <div className="flex items-center gap-2">
            <Side who={x.requester} s={x.a} label="Đưa ca" />
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-yellow"><Icon name={x.b ? "swap" : "arrowRight"} size={18} /></span>
            <Side who={x.target} s={x.b} label={x.b ? "Đưa ca" : "Nhận ca"} />
          </div>
        </div>
        {x.message && <Card><p className="t-caption text-ink-2">Lời nhắn của {shortName(x.requester.full_name)}</p><p className="t-body">“{x.message}”</p></Card>}
        <Card>
          <p className="t-title-sm mb-1">Sau khi đổi (tuần {ddmm(mondayOf(x.a.work_date))})</p>
          <KV label={shortName(x.requester.full_name)}>{minutesLabel(Math.round(wa))} → {minutesLabel(Math.round(wa - len(x.a) + len(x.b)))}</KV>
          <KV label={shortName(x.target.full_name)} last>{minutesLabel(Math.round(wb))} → <span className={afterB > 48 * 60 ? "text-red" : ""}>{minutesLabel(Math.round(afterB))}</span></KV>
          {x.requester.positions?.name !== x.target.positions?.name && <p className="t-caption mt-2 text-amber">Khác vị trí: {x.requester.positions?.name} ⇄ {x.target.positions?.name}</p>}
        </Card>
        <Card><p className="t-caption text-ink-2">{shortName(x.target.full_name)} đã đồng ý {x.target_responded_at ? stamp(x.target_responded_at) : ""}</p></Card>
        {afterB > 48 * 60 && <Note tone="red" icon="alert">{shortName(x.target.full_name)} sẽ làm quá 48 giờ trong tuần.</Note>}
      </div>
      {x.status === "pending_manager" && <StickyFooter><SwapDecision id={x.id} action={decideSwap} /></StickyFooter>}
    </Page>
  );
}
