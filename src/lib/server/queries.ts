import "server-only";
import { cache } from "react";
import { admin } from "@/lib/supabase/admin";
import { addDays, punchDeadline, todayVN } from "@/lib/schedule";
import type { Me } from "./auth";

export const SCHEDULE_COLS =
  "id, employee_id, branch_id, work_date, starts_at, ends_at, unpaid_break_minutes, status, shift_template_id, shift_templates(id, name, start_time, end_time, coefficient, shift_rate)";

export type ShiftRow = {
  id: string;
  employee_id: string;
  branch_id: string;
  work_date: string;
  starts_at: string;
  ends_at: string;
  unpaid_break_minutes: number;
  status: "registered" | "approved" | "cancelled";
  shift_template_id: string | null;
  shift_templates: { id: string; name: string; start_time: string; end_time: string; coefficient: number; shift_rate: number | null } | null;
};

export type AttRow = {
  id: string;
  schedule_id: string | null;
  employee_id: string;
  check_in: string | null;
  check_out: string | null;
  status: "pending" | "approved" | "rejected";
  late_minutes: number;
  late_reason: string | null;
  ot_status: "none" | "pending" | "approved" | "rejected";
  ot_requested_minutes: number | null;
  ot_approved_minutes: number | null;
  check_in_photo: string | null;
  check_out_photo: string | null;
  check_in_distance_m: number | null;
  check_in_accuracy_m: number | null;
  device: string | null;
};

export const ATT_COLS =
  "id, schedule_id, employee_id, check_in, check_out, status, late_minutes, late_reason, ot_status, ot_requested_minutes, ot_approved_minutes, check_in_photo, check_out_photo, check_in_distance_m, check_in_accuracy_m, device, away";

export const shiftName = (s: Pick<ShiftRow, "shift_templates">) => s.shift_templates?.name ?? "Ca";

/** Các ca của một người trong khoảng ngày (kèm chấm công). */
export async function shiftsWithAttendance(employeeId: string, from: string, to: string) {
  // Nhúng attendance vào cùng truy vấn: 1 lượt gọi DB thay vì 2 lượt nối tiếp.
  const { data } = await admin()
    .from("schedules")
    .select(`${SCHEDULE_COLS}, attendance(${ATT_COLS})`)
    .eq("employee_id", employeeId)
    .neq("status", "cancelled")
    .gte("work_date", from)
    .lte("work_date", to)
    .order("starts_at");
  return ((data ?? []) as any[]).map(({ attendance, ...shift }) => ({ shift: shift as ShiftRow, att: ((attendance as AttRow[] | null)?.[0] ?? null) as AttRow | null }));
}

/**
 * Ca "hiện tại" để chấm công: ca đang mở (đã vào, chưa ra) → ca hôm nay chưa xong → ca kế tiếp trong 2 ngày.
 * Cho phép chấm vào sớm tối đa 60 phút.
 */
export const currentShift = cache(async (me: Pick<Me, "id">) => {
  const today = todayVN();
  const rows = await shiftsWithAttendance(me.id, addDays(today, -1), addDays(today, 2));
  const now = Date.now();
  const open = rows.find((r) => r.att?.check_in && !r.att.check_out && punchDeadline(r.shift.ends_at, r.att.check_in) > now);
  if (open) return { ...open, state: "in" as const };
  const todays = rows.filter((r) => r.shift.status === "approved" && Date.parse(r.shift.ends_at) > now - 0 && !r.att?.check_out);
  if (todays[0]) return { ...todays[0], state: "before" as const };
  const doneToday = rows.filter((r) => r.shift.work_date === today && r.att?.check_out).at(-1);
  if (doneToday) return { ...doneToday, state: "done" as const };
  return null;
});

/** Ca đã chấm ra gần nhất mà còn được vào làm lại (trong 6 giờ sau giờ kết thúc ca). */
export const reentryShift = cache(async (me: Pick<Me, "id">) => {
  const today = todayVN();
  const rows = await shiftsWithAttendance(me.id, addDays(today, -1), addDays(today, 1));
  const now = Date.now();
  return rows.filter((r) => r.att?.check_in && r.att.check_out && r.att.status !== "rejected" && Date.parse(r.att.check_out) <= now && punchDeadline(r.shift.ends_at, r.att.check_in) > now).at(-1) ?? null;
});

export const unreadCount = cache(async (employeeId: string) => {
  const { count } = await admin().from("notifications").select("id", { count: "exact", head: true }).eq("employee_id", employeeId).is("read_at", null);
  return count ?? 0;
});

type TeamRow = { id: string; date: string; name: string; position: string | undefined; starts_at: string; ends_at: string; shift: string };

/** Lịch cả quán trong vài ngày — tải 1 lần, lọc theo ca sau (chạy song song với các truy vấn khác). */
export async function teamDays(branchId: string, from: string, to: string): Promise<TeamRow[]> {
  const { data } = await admin()
    .from("schedules")
    .select("id, employee_id, work_date, starts_at, ends_at, shift_templates(name), employees!schedules_employee_id_fkey!inner(full_name, positions(name))")
    .eq("branch_id", branchId)
    .gte("work_date", from)
    .lte("work_date", to)
    .eq("status", "approved")
    .order("starts_at");
  return ((data ?? []) as any[]).map((r) => ({ id: r.employee_id, date: r.work_date, name: r.employees.full_name, position: r.employees.positions?.name, starts_at: r.starts_at, ends_at: r.ends_at, shift: r.shift_templates?.name }));
}

export function pickTeam(rows: TeamRow[], date: string, around?: { starts_at: string; ends_at: string }, excludeId?: string) {
  return rows.filter((r) => r.date === date && r.id !== excludeId && (!around || (r.starts_at < around.ends_at && around.starts_at < r.ends_at)));
}

/** Ai làm cùng ca / cùng ngày. */
export async function teammates(branchId: string, date: string, around?: { starts_at: string; ends_at: string }, excludeId?: string) {
  const { data } = await admin()
    .from("schedules")
    .select("id, employee_id, starts_at, ends_at, shift_templates(name), employees!schedules_employee_id_fkey!inner(full_name, positions(name))")
    .eq("branch_id", branchId)
    .eq("work_date", date)
    .eq("status", "approved")
    .order("starts_at");
  return ((data ?? []) as any[])
    .filter((r) => r.employee_id !== excludeId)
    .filter((r) => !around || (r.starts_at < around.ends_at && around.starts_at < r.ends_at))
    .map((r) => ({ id: r.employee_id, name: r.employees.full_name as string, position: r.employees.positions?.name as string | undefined, starts_at: r.starts_at as string, ends_at: r.ends_at as string, shift: r.shift_templates?.name as string }));
}
