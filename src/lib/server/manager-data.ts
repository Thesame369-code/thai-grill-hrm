import "server-only";
import { cache } from "react";
import { admin } from "@/lib/supabase/admin";
import { addDays, todayVN } from "@/lib/schedule";

export const SELFIE_WINDOW_DAYS = 3;

/** Số việc chờ quản lý xử lý. */
export const pendingCounts = cache(async (branchId: string) => {
  const db = admin();
  const since = addDays(todayVN(), -SELFIE_WINDOW_DAYS);
  const head = { count: "exact" as const, head: true };
  const [ot, mp, selfie, leave, swap, open, disputes] = await Promise.all([
    db.from("attendance").select("id", head).eq("branch_id", branchId).eq("ot_status", "pending"),
    db.from("missed_punches").select("id, attendance!inner(branch_id)", head).eq("status", "pending").eq("attendance.branch_id", branchId),
    db.from("attendance").select("id", head).eq("branch_id", branchId).eq("selfie_review", "unreviewed").not("check_in_photo", "is", null).gte("check_in", `${since}T00:00:00+07:00`),
    db.from("leave_requests").select("id, employees!leave_requests_employee_id_fkey!inner(employee_branches!inner(branch_id))", head).eq("status", "pending").eq("employees.employee_branches.branch_id", branchId),
    db.from("swap_requests").select("id", head).eq("status", "pending_manager"),
    db.from("open_shifts").select("id", head).eq("branch_id", branchId).eq("status", "open").gte("work_date", todayVN()),
    db.from("payslip_disputes").select("id", head).eq("status", "open"),
  ]);
  const c = (r: { count: number | null }) => r.count ?? 0;
  return { ot: c(ot), missed: c(mp), selfie: c(selfie), leave: c(leave), swap: c(swap), open: c(open), disputes: c(disputes), attendance: c(ot) + c(mp) + c(selfie), requests: c(leave) + c(swap) };
});

export type BoardRow = { scheduleId: string; employeeId: string; name: string; phone: string | null; position: string | null; shift: string; startsAt: string; endsAt: string; checkIn: string | null; checkOut: string | null; late: number; state: "working" | "late" | "not_in" | "upcoming" | "done" | "absent" };

/** Bảng ca hôm nay: ai đang làm, ai muộn, ai chưa tới. */
export async function todayBoard(branchId: string, date = todayVN()): Promise<BoardRow[]> {
  const db = admin();
  const { data } = await db
    .from("schedules")
    .select("id, employee_id, starts_at, ends_at, shift_templates(name), employees!schedules_employee_id_fkey!inner(full_name, phone, positions(name)), attendance(check_in, check_out, late_minutes)")
    .eq("branch_id", branchId)
    .eq("work_date", date)
    .eq("status", "approved")
    .order("starts_at");
  const now = Date.now();
  return ((data ?? []) as any[]).map((s) => {
    const a = s.attendance?.[0];
    const started = Date.parse(s.starts_at) <= now, ended = Date.parse(s.ends_at) <= now;
    const state: BoardRow["state"] = a?.check_out ? "done" : a?.check_in ? (a.late_minutes > 0 ? "late" : "working") : ended ? "absent" : started ? "not_in" : "upcoming";
    return { scheduleId: s.id, employeeId: s.employee_id, name: s.employees.full_name, phone: s.employees.phone, position: s.employees.positions?.name ?? null, shift: s.shift_templates?.name ?? "Ca", startsAt: s.starts_at, endsAt: s.ends_at, checkIn: a?.check_in ?? null, checkOut: a?.check_out ?? null, late: a?.late_minutes ?? 0, state };
  });
}
