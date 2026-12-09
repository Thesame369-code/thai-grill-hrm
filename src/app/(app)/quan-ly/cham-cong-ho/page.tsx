import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, Card, Pill } from "@/components/ui";
import { manualAttendance } from "@/lib/actions/review";
import { ddmm, hhmm, minutesLabel, shortName } from "@/lib/format";
import { addDays, todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { getBranch } from "@/lib/server/domain";
import { byPosition } from "@/lib/positions";
import { admin } from "@/lib/supabase/admin";
import { ManualForm } from "./manual-form";

export const metadata: Metadata = { title: "Chấm công hộ" };

export default async function ManualAttendancePage({ searchParams }: { searchParams: Promise<{ nv?: string; d?: string }> }) {
  const me = await requireMe(["owner", "manager"]);
  const q = await searchParams;
  const today = todayVN();
  const date = q.d && /^\d{4}-\d{2}-\d{2}$/.test(q.d) ? q.d : today;
  const db = admin();
  const [{ data: emps }, { data: tpls }, { data: sch }, { data: recent }, branch] = await Promise.all([
    db.from("employees").select("id, full_name, role, positions(name), employee_branches!inner(branch_id)").eq("status", "active").neq("role", "owner").eq("employee_branches.branch_id", me.branchId),
    db.from("shift_templates").select("id, name, start_time, end_time").eq("branch_id", me.branchId).eq("active", true).order("start_time"),
    // Ca đã xếp trong 7 ngày gần đây (để chọn người → tự gợi ý ca của họ)
    db.from("schedules").select("employee_id, work_date, shift_template_id").eq("branch_id", me.branchId).eq("status", "approved").gte("work_date", addDays(today, -7)).lte("work_date", today),
    db.from("attendance").select("id, check_in, check_out, late_minutes, employees!attendance_employee_id_fkey(full_name), schedules(work_date, shift_templates(name))").eq("branch_id", me.branchId).eq("method", "manual").order("reviewed_at", { ascending: false, nullsFirst: false }).limit(8),
    getBranch(me.branchId),
  ]);
  const people = ((emps ?? []) as any[]).filter((e) => me.role === "owner" || e.role === "staff").map((e) => ({ id: e.id, name: e.full_name, position: e.positions?.name ?? null })).sort(byPosition((x) => x.position));
  const templates = (tpls ?? []).map((t) => ({ id: t.id, name: t.name, start: t.start_time.slice(0, 5), end: t.end_time.slice(0, 5) }));
  const scheduled = (sch ?? []).map((s) => ({ employeeId: s.employee_id, date: s.work_date, templateId: s.shift_template_id }));
  // Mở từ Bảng công / Chốt lương (nv + d): lấy đúng ca đó (kể cả cũ hơn 7 ngày) và giờ vào/ra đã chấm để điền sẵn
  let preIn: string | undefined, preOut: string | undefined;
  if (q.nv && q.d) {
    const { data: one } = await db.from("schedules").select("employee_id, work_date, shift_template_id, attendance(check_in, check_out)").eq("branch_id", me.branchId).eq("employee_id", q.nv).eq("work_date", date).eq("status", "approved").order("starts_at").limit(1).maybeSingle();
    if (one) {
      if (!scheduled.some((x) => x.employeeId === one.employee_id && x.date === one.work_date)) scheduled.push({ employeeId: one.employee_id, date: one.work_date, templateId: one.shift_template_id });
      const att = (Array.isArray(one.attendance) ? one.attendance[0] : one.attendance) as { check_in: string | null; check_out: string | null } | null;
      if (att?.check_in) preIn = hhmm(att.check_in);
      if (att?.check_out) preOut = hhmm(att.check_out);
    }
  }
  return (
    <Page>
      <BrandBand variant="soft" height={140}>
        <TopBar back="/quan-ly" title="Chấm công hộ" sub="Nhân viên quên chấm hoặc không chấm được" />
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[40px] pt-2">
        <ManualForm action={manualAttendance} people={people} templates={templates} scheduled={scheduled} today={today} minDate={addDays(today, -31)} initial={{ employeeId: q.nv ?? "", date, tin: preIn, tout: preOut }} graceMinutes={branch.late_grace_minutes} />
        {(recent ?? []).length > 0 && (
          <section className="flex flex-col gap-2">
            <p className="t-title-sm text-ink-2">Chấm hộ gần đây</p>
            <Card className="!px-4 !py-1">
              {((recent ?? []) as any[]).map((a, i, all) => (
                <div key={a.id} className={`flex items-center gap-3 py-3 ${i < all.length - 1 ? "border-b border-line-soft" : ""}`}>
                  <Avatar name={a.employees?.full_name ?? ""} size={34} />
                  <div className="min-w-0 flex-1">
                    <p className="t-title-sm truncate">{shortName(a.employees?.full_name ?? "")} · {a.schedules?.shift_templates?.name} {a.schedules ? ddmm(a.schedules.work_date) : ""}</p>
                    <p className="t-caption tabular text-ink-2">Vào {hhmm(a.check_in)}{a.check_out ? ` · Ra ${hhmm(a.check_out)}` : " · chưa có giờ ra"}</p>
                  </div>
                  {a.late_minutes ? <Pill tone="warning" dot>Trễ {minutesLabel(a.late_minutes)}</Pill> : <Pill tone="positive" dot>Đúng giờ</Pill>}
                </div>
              ))}
            </Card>
          </section>
        )}
      </div>
    </Page>
  );
}
