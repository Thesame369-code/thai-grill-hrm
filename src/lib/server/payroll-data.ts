import "server-only";
import { admin } from "@/lib/supabase/admin";
import { addDays, todayVN } from "@/lib/schedule";
import { buildPayslip, getBranch, holidaySet, monthPeriod } from "./domain";

export type Period = { id: string; period_start: string; period_end: string; status: "draft" | "locked" | "paid"; locked_at: string | null; total_net: number | null; payslip_count: number | null };

/** Kỳ cần chốt: kỳ nháp cũ nhất; nếu chưa có thì tạo kỳ tháng hiện tại. */
export async function periodToClose(branchId: string, id?: string): Promise<Period> {
  const db = admin();
  if (id) {
    const { data } = await db.from("payroll_periods").select("*").eq("id", id).eq("branch_id", branchId).maybeSingle();
    if (data) return data as Period;
  }
  // Mặc định: kỳ của tháng hiện tại (tạo nếu chưa có). Tháng cũ chưa chốt vẫn chọn được ở các tab.
  const per = monthPeriod(todayVN());
  const { data: cur } = await db.from("payroll_periods").select("*").eq("branch_id", branchId).eq("period_start", per.start).eq("period_end", per.end).maybeSingle();
  if (cur) return cur as Period;
  const { data: created } = await db.from("payroll_periods").upsert({ branch_id: branchId, period_start: per.start, period_end: per.end, status: "draft" }, { onConflict: "branch_id,period_start,period_end", ignoreDuplicates: false }).select("*").single();
  return created as Period;
}

export async function periods(branchId: string) {
  const { data } = await admin().from("payroll_periods").select("*").eq("branch_id", branchId).order("period_start", { ascending: false }).limit(12);
  return (data ?? []) as Period[];
}

export type Blocker = { key: string; label: string; count: number; href: string; items?: { label: string; href: string }[] };

/** Những thứ phải xử lý trước khi chốt (14.0). */
export async function blockers(branchId: string, start: string, end: string): Promise<Blocker[]> {
  const db = admin();
  const head = { count: "exact" as const, head: true };
  const from = `${start}T00:00:00+07:00`, to = `${addDays(end, 1)}T06:00:00+07:00`;
  const [ot, mp, noOut, leave] = await Promise.all([
    db.from("attendance").select("id", head).eq("branch_id", branchId).eq("ot_status", "pending").gte("check_in", from).lt("check_in", to),
    db.from("missed_punches").select("id, attendance!inner(branch_id, check_in)", head).eq("status", "pending").eq("attendance.branch_id", branchId),
    db.from("attendance").select("id, employee_id, check_in, employees!attendance_employee_id_fkey(full_name), schedules!inner(ends_at, work_date)").eq("branch_id", branchId).not("check_in", "is", null).is("check_out", null).gte("check_in", from).lt("check_in", new Date(Math.min(Date.parse(to), Date.now() - 14 * 3600e3)).toISOString()).lt("schedules.ends_at", new Date(Date.now() - 6 * 3600e3).toISOString()),
    db.from("leave_requests").select("id", head).eq("status", "pending").lte("from_date", end).gte("to_date", start),
  ]);
  return [
    { key: "ot", label: "tăng ca chờ duyệt", count: ot.count ?? 0, href: "/quan-ly/duyet-cong?tab=tang-ca" },
    { key: "mp", label: "chấm công bù chờ duyệt", count: mp.count ?? 0, href: "/quan-ly/duyet-cong?tab=bu" },
    {
      key: "out", label: "ca thiếu giờ ra — bấm từng ca để nhập giờ ra", count: (noOut.data ?? []).length, href: "/quan-ly/bang-cong",
      items: ((noOut.data ?? []) as any[]).map((r) => ({
        label: `${r.employees?.full_name ?? "Nhân viên"} · ${r.schedules.work_date.slice(8, 10)}/${r.schedules.work_date.slice(5, 7)} · vào ${new Date(Date.parse(r.check_in) + 7 * 3600e3).toISOString().slice(11, 16)}`,
        href: `/quan-ly/cham-cong-ho?nv=${r.employee_id}&d=${r.schedules.work_date}`,
      })),
    },
    { key: "leave", label: "đơn nghỉ chờ duyệt", count: leave.count ?? 0, href: "/quan-ly/don-tu" },
  ].filter((b) => b.count > 0);
}

const EMP = "id, code, full_name, role, pay_type, shift_rate, hourly_rate, monthly_salary, standard_shift_hours, bank_name, bank_account, positions(name), employee_branches!inner(branch_id)";

/** Tính thử lương cả quán cho 1 kỳ (14.2). */
export async function previewPayroll(branchId: string, p: Pick<Period, "period_start" | "period_end">) {
  const db = admin();
  const holidays = holidaySet(p.period_start, p.period_end); // dùng chung cho mọi người
  const [{ data: emps }, branch] = await Promise.all([
    db.from("employees").select(EMP).eq("employee_branches.branch_id", branchId).neq("role", "owner").or(`status.eq.active,last_working_day.gte.${p.period_start}`).order("full_name"),
    getBranch(branchId),
  ]);
  const rows = await Promise.all(((emps ?? []) as any[]).map(async (e) => ({ emp: e, built: await buildPayslip(e, p.period_start, p.period_end, branch, holidays) })));
  const withWork = rows.filter((r) => r.built.shifts.length || r.emp.pay_type === "monthly" || r.built.components.length);
  const total = withWork.reduce((t, r) => t + r.built.payslip.net, 0);
  return { rows: withWork, total, branch };
}
