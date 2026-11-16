import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { addDays, todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { shiftsWithAttendance, shiftName } from "@/lib/server/queries";
import { leaveLeft } from "@/lib/server/schedule-data";
import { admin } from "@/lib/supabase/admin";
import { LeaveForm } from "./leave-form";

export const metadata: Metadata = { title: "Tạo đơn nghỉ" };

export default async function NewLeave() {
  const me = await requireMe();
  const today = todayVN();
  const [rows, left, { data: leaves }, { data: swaps }] = await Promise.all([
    shiftsWithAttendance(me.id, addDays(today, -7), addDays(today, 60)),
    leaveLeft(me.id, me.annualLeaveDays),
    admin().from("leave_requests").select("from_date, to_date").eq("employee_id", me.id).in("status", ["pending", "approved"]).gte("to_date", addDays(today, -7)),
    admin().from("swap_requests").select("schedules!swap_requests_requester_schedule_id_fkey(work_date)").eq("requester_id", me.id).in("status", ["pending_target", "pending_manager"]),
  ]);
  const busy = new Set<string>();
  for (const l of leaves ?? []) for (let d = l.from_date; d <= l.to_date; d = addDays(d, 1)) busy.add(d);
  for (const s of (swaps ?? []) as any[]) if (s.schedules?.work_date) busy.add(s.schedules.work_date);
  return (
    <Page>
      <BrandBand variant="soft" height={140}>
        <TopBar back="/don-tu" title="Tạo đơn nghỉ" />
        <div className="h-4" />
      </BrandBand>
      <div className="mt-2 px-4">
        <LeaveForm today={today} left={left} quota={me.annualLeaveDays} busy={[...busy]} shifts={rows.filter((r) => r.shift.status === "approved").map((r) => ({ id: r.shift.id, date: r.shift.work_date, name: shiftName(r.shift), startsAt: r.shift.starts_at, endsAt: r.shift.ends_at, position: me.positionName }))} />
      </div>
    </Page>
  );
}
