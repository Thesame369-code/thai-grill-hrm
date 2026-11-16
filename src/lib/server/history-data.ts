import "server-only";
import { admin } from "@/lib/supabase/admin";
import { shiftsWithAttendance } from "./queries";

export type DayState = "ok" | "late" | "missing_out" | "missing_in" | "absent" | "upcoming" | "in_progress" | "pending_fix" | "leave";

/** Lịch sử chấm công trong khoảng ngày + trạng thái từng ca + yêu cầu bù. */
export async function attendanceHistory(employeeId: string, from: string, to: string) {
  const rows = await shiftsWithAttendance(employeeId, from, to);
  const attIds = rows.map((r) => r.att?.id).filter(Boolean) as string[];
  const [{ data: fixes }, { data: leaves }] = await Promise.all([
    attIds.length ? admin().from("missed_punches").select("id, attendance_id, kind, requested_at, status, created_at").in("attendance_id", attIds).order("created_at", { ascending: false }) : Promise.resolve({ data: [] as any[] }),
    admin().from("leave_requests").select("from_date, to_date").eq("employee_id", employeeId).eq("status", "approved").lte("from_date", to).gte("to_date", from),
  ]);
  const now = Date.now();
  return rows.map(({ shift, att }) => {
    const fix = (fixes ?? []).find((f: any) => f.attendance_id === att?.id) as any;
    const onLeave = (leaves ?? []).some((l) => l.from_date <= shift.work_date && l.to_date >= shift.work_date);
    let state: DayState;
    const ended = Date.parse(shift.ends_at) < now;
    if (fix?.status === "pending") state = "pending_fix";
    else if (onLeave && !att?.check_in) state = "leave";
    else if (!ended && !att?.check_out) state = att?.check_in ? "in_progress" : Date.parse(shift.starts_at) > now ? "upcoming" : "missing_in";
    else if (!att?.check_in) state = "absent";
    else if (!att.check_out) state = "missing_out";
    else state = att.late_minutes > 0 ? "late" : "ok";
    return { shift, att, fix: fix ?? null, state };
  });
}
