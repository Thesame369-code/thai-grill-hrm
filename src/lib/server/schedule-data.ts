import "server-only";
import { admin } from "@/lib/supabase/admin";
import { addDays } from "@/lib/schedule";
import { hhmm } from "@/lib/format";

/** Lý do không xếp được 1 người vào ca (null = xếp được). Dùng chung cho gợi ý & kiểm tra khi lưu. */
export async function conflictFor(employeeId: string, workDate: string, startsAt: string, endsAt: string): Promise<string | null> {
  const db = admin();
  const [{ data: overlap }, { data: leave }] = await Promise.all([
    db.from("schedules").select("starts_at, ends_at, shift_templates(name)").eq("employee_id", employeeId).neq("status", "cancelled")
      .lt("starts_at", endsAt).gt("ends_at", startsAt).limit(1),
    db.from("leave_requests").select("leave_type").eq("employee_id", employeeId).eq("status", "approved").lte("from_date", workDate).gte("to_date", workDate).limit(1),
  ]);
  if (overlap?.[0]) {
    const o: any = overlap[0];
    return `Trùng ${o.shift_templates?.name ?? "ca"} ${hhmm(o.starts_at)}–${hhmm(o.ends_at)}`;
  }
  if (leave?.[0]) return "Đã được duyệt nghỉ ngày này";
  return null;
}

/** Xem trước copy tuần: số ca sẽ tạo / bỏ qua. */
export async function previewCopyWeek(fromMonday: string, toMonday: string, branchId: string) {
  const db = admin();
  const [{ data: src }, { data: dst }, { data: leaves }] = await Promise.all([
    db.from("schedules").select("employee_id, shift_template_id, work_date").eq("branch_id", branchId).eq("status", "approved").gte("work_date", fromMonday).lte("work_date", addDays(fromMonday, 6)),
    db.from("schedules").select("employee_id, work_date").eq("branch_id", branchId).neq("status", "cancelled").gte("work_date", toMonday).lte("work_date", addDays(toMonday, 6)),
    db.from("leave_requests").select("employee_id, from_date, to_date").eq("status", "approved").lte("from_date", addDays(toMonday, 6)).gte("to_date", toMonday),
  ]);
  const shift = (d: string) => addDays(d, Math.round((Date.parse(toMonday) - Date.parse(fromMonday)) / 86400000));
  // Người đã có ca ở ngày đích → copy sẽ bỏ qua (không ghi đè)
  const taken = new Set((dst ?? []).map((x) => `${x.employee_id}:${x.work_date}`));
  let skipLeave = 0, skipExisting = 0;
  for (const s of src ?? []) {
    const d = shift(s.work_date);
    if ((leaves ?? []).some((l) => l.employee_id === s.employee_id && l.from_date <= d && l.to_date >= d)) skipLeave++;
    else if (taken.has(`${s.employee_id}:${d}`)) skipExisting++;
  }
  return { total: (src ?? []).length, create: (src ?? []).length - skipLeave - skipExisting, skipLeave, skipExisting, existing: (dst ?? []).length };
}


/** Số ngày phép năm còn lại (trừ cả đơn đang chờ). */
export async function leaveLeft(employeeId: string, quota: number): Promise<number> {
  const y = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10).slice(0, 4);
  const { data } = await admin().from("leave_requests").select("days").eq("employee_id", employeeId).eq("leave_type", "annual").in("status", ["approved", "pending"]).gte("from_date", `${y}-01-01`).lte("from_date", `${y}-12-31`);
  return quota - (data ?? []).reduce((t, r) => t + Number(r.days), 0);
}

