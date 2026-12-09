// Tính công & lương từ dữ liệu DB. Không phụ thuộc Next (dùng được trong script seed).
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeAttendance, type AttendanceResult, type AttendanceRules } from "./attendance";
import { computePayslip, type DayType, type PayType, type PayComponent, type PayRules, type Payslip, type ShiftLine } from "./payslip";
import { addDays, todayVN, weekdayIndex } from "../schedule";

// ───────────────────────── Chi nhánh & quy tắc ─────────────────────────
export interface Branch {
  id: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  radius_m: number;
  require_selfie: boolean;
  max_gps_accuracy_m: number;
  late_grace_minutes: number;
  early_leave_grace_minutes: number;
  ot_min_minutes: number;
  ot_rounding_minutes: number;
  ot_multiplier_weekday: number;
  ot_multiplier_weekend: number;
  ot_multiplier_holiday: number;
  holiday_regular_multiplier: number;
  night_premium: number;
  night_ot_extra: number;
  payday_of_month: number;
}

export async function getBranch(db: SupabaseClient, id: string): Promise<Branch> {
  const { data, error } = await db.from("branches").select("*").eq("id", id).single();
  if (error) throw error;
  const num = (k: keyof Branch) => Number((data as any)[k]);
  return {
    ...(data as any),
    ot_multiplier_weekday: num("ot_multiplier_weekday"),
    ot_multiplier_weekend: num("ot_multiplier_weekend"),
    ot_multiplier_holiday: num("ot_multiplier_holiday"),
    holiday_regular_multiplier: num("holiday_regular_multiplier"),
    night_premium: num("night_premium"),
    night_ot_extra: num("night_ot_extra"),
  };
}

export function attendanceRules(b: Branch): AttendanceRules {
  return {
    lateGraceMinutes: b.late_grace_minutes,
    earlyLeaveGraceMinutes: b.early_leave_grace_minutes,
    overtimeMinThresholdMinutes: b.ot_min_minutes,
    overtimeRoundingMinutes: b.ot_rounding_minutes,
    nightStartHour: 22,
    nightEndHour: 6,
  };
}

export function payRules(b: Branch): PayRules {
  return {
    regularMultiplier: { normal: 1, weekend: 1, holiday: b.holiday_regular_multiplier },
    overtimeMultiplier: { normal: b.ot_multiplier_weekday, weekend: b.ot_multiplier_weekend, holiday: b.ot_multiplier_holiday },
    nightPremium: b.night_premium,
    nightOvertimeExtra: b.night_ot_extra,
    netRoundingDown: 1,
    normalDayMinutes: 480, // 8 giờ/ngày: ở lại sau ca mà chưa quá 8h → lương giờ thường
  };
}

export async function holidaySet(db: SupabaseClient, from: string, to: string): Promise<Map<string, string>> {
  const { data } = await db.from("holidays").select("date, name").gte("date", from).lte("date", to);
  return new Map((data ?? []).map((h: any) => [h.date, h.name]));
}

export function dayTypeOf(date: string, holidays: Map<string, string>): DayType {
  if (holidays.has(date)) return "holiday";
  return weekdayIndex(date) >= 5 ? "weekend" : "normal";
}

// ───────────────────────── Tính công 1 ca từ dữ liệu DB ─────────────────────────
export interface ScheduleRow {
  id: string;
  employee_id: string;
  work_date: string;
  starts_at: string;
  ends_at: string;
  unpaid_break_minutes: number;
  status: string;
  shift_template_id: string | null;
  shift_templates?: { name: string; coefficient: number; shift_rate: number | null } | null;
}
export interface AttendanceRow {
  id: string;
  schedule_id: string | null;
  check_in: string | null;
  check_out: string | null;
  status: "pending" | "approved" | "rejected";
  ot_status: "none" | "pending" | "approved" | "rejected";
  ot_approved_minutes: number | null;
  /** Các lần ra ngoài rồi vào lại: [{from, to}] (ISO). */
  away?: { from: string; to: string }[] | null;
}

/**
 * Tính công 1 ca. Lương giờ (actualHours): tính đúng giờ chấm vào → ra, ở lại sau ca tự tính.
 * Loại lương khác: tăng ca dùng số phút quản lý duyệt, nhưng không vượt thời gian thực ở lại sau ca
 * (nếu giờ ra bị sửa sớm lại sau khi duyệt thì tăng ca tự giảm theo).
 * Đã vào làm lại mà chưa chấm ra lần nữa → tính tới lần chấm ra trước đó (không để cả ca thành 0đ).
 */
export function attendanceFor(s: ScheduleRow, a: AttendanceRow | undefined, rules: AttendanceRules, opts: { actualHours?: boolean } = {}): AttendanceResult {
  const away = (a?.away ?? []).map((g) => ({ from: new Date(g.from), to: new Date(g.to) }));
  const reopened = !!a?.check_in && !a.check_out && away.length > 0;
  const base = {
    shiftStart: new Date(s.starts_at),
    shiftEnd: new Date(s.ends_at),
    unpaidBreakMinutes: s.unpaid_break_minutes,
    away: reopened ? away.slice(0, -1) : away,
  };
  if (!a || a.status === "rejected") return computeAttendance({ ...base, checkIn: null, checkOut: null }, rules);
  const checkOut = a.check_out ? new Date(a.check_out) : reopened ? away[away.length - 1].from : null;
  if (opts.actualHours) {
    // Lương giờ = giờ chấm thực tế: ở lại sau ca là giờ làm bình thường (cùng đơn giá), không phải tăng ca,
    // không cần duyệt. Kéo giờ kết thúc ca tới lúc chấm ra để mọi phút đã làm đều là giờ thường.
    const shiftEnd = checkOut && checkOut > base.shiftEnd ? checkOut : base.shiftEnd;
    return computeAttendance({ ...base, shiftEnd, checkIn: a.check_in ? new Date(a.check_in) : null, checkOut, approvedOvertimeMinutes: 0 }, rules);
  }
  const approved = a.ot_status === "approved" && a.ot_approved_minutes ? a.ot_approved_minutes : undefined;
  return computeAttendance(
    { ...base, checkIn: a.check_in ? new Date(a.check_in) : null, checkOut, approvedOvertimeMinutes: approved },
    rules,
  );
}

// ───────────────────────── Phiếu lương 1 người / 1 kỳ ─────────────────────────
export interface EmployeePayRow {
  id: string;
  full_name: string;
  pay_type: "hourly" | "per_shift" | "monthly";
  hourly_rate: number | null;
  shift_rate: number | null;
  standard_shift_hours: number;
  monthly_salary: number | null;
}

export interface PayslipBuild {
  payslip: Payslip;
  shifts: { schedule: ScheduleRow; attendance: AttendanceRow | undefined; result: AttendanceResult; line: Payslip["lines"][number] }[];
  components: (PayComponent & { id: string })[];
  unpaidLeaveDays: number;
}

export async function buildPayslip(db: SupabaseClient, emp: EmployeePayRow, periodStart: string, periodEnd: string, branchIn: Branch | Promise<Branch>, holidaysIn?: Promise<Map<string, string>> | Map<string, string>): Promise<PayslipBuild> {
  const today = todayVN();
  const lastDay = periodEnd < today ? periodEnd : addDays(today, -1);
  const schCols = "id, employee_id, work_date, starts_at, ends_at, unpaid_break_minutes, status, shift_template_id, shift_templates(name, coefficient, shift_rate), attendance(id, schedule_id, check_in, check_out, status, ot_status, ot_approved_minutes%AWAY%)";
  const schQuery = (away: boolean) => db.from("schedules").select(schCols.replace("%AWAY%", away ? ", away" : ""))
    .eq("employee_id", emp.id).eq("status", "approved").gte("work_date", periodStart).lte("work_date", periodEnd).order("starts_at");
  const [schRes, { data: comps }, { data: leaves }, holidays, { data: rateRows }] = await Promise.all([
    // Cột away (ra ngoài rồi vào lại) có thể chưa có trên DB cũ → truy vấn lại không có cột đó
    schQuery(true).then((r) => (r.error ? schQuery(false) : r)),
    db.from("pay_components").select("id, kind, label, amount, payroll_periods!inner(period_start, period_end)").eq("employee_id", emp.id)
      .eq("payroll_periods.period_start", periodStart).eq("payroll_periods.period_end", periodEnd),
    db.from("leave_requests").select("from_date, to_date, days, leave_type").eq("employee_id", emp.id).eq("status", "approved").eq("leave_type", "unpaid")
      .lte("from_date", periodEnd).gte("to_date", periodStart),
    holidaysIn ?? holidaySet(db, periodStart, periodEnd),
    // Lịch sử mức lương (bảng có thể chưa tồn tại trên DB cũ → data null, tính như trước)
    db.from("pay_rates").select("effective_from, pay_type, hourly_rate, shift_rate, standard_shift_hours").eq("employee_id", emp.id).lte("effective_from", periodEnd).order("effective_from"),
  ]);
  const sch = schRes.data;
  const rates = (rateRows ?? []) as { effective_from: string; pay_type: PayType; hourly_rate: number | null; shift_rate: number | null; standard_shift_hours: number | null }[];
  const payOn = (date: string) => {
    const r = [...rates].reverse().find((x) => x.effective_from <= date);
    return r ? { payType: r.pay_type, hourlyRate: r.hourly_rate ?? undefined, shiftRate: r.shift_rate ?? undefined, standardShiftHours: r.standard_shift_hours != null ? Number(r.standard_shift_hours) : undefined } : undefined;
  };
  // attendance được nhúng trong cùng truy vấn schedules (bớt 1 lượt gọi DB nối tiếp)
  const schedules = (sch ?? []) as unknown as (ScheduleRow & { attendance?: AttendanceRow[] })[];
  const byScheduleId = new Map(schedules.filter((s) => s.attendance?.[0]).map((s) => [s.id, s.attendance![0]]));
  const branch = await branchIn;
  const rules = attendanceRules(branch);

  const lines: ShiftLine[] = [];
  const kept: { schedule: ScheduleRow; attendance: AttendanceRow | undefined; result: AttendanceResult }[] = [];
  for (const s of schedules) {
    const a = byScheduleId.get(s.id);
    // Ca chưa tới (hoặc hôm nay chưa kết thúc mà chưa có công) thì chưa tính.
    if (s.work_date > lastDay && !a?.check_out) continue;
    const result = attendanceFor(s, a, rules, { actualHours: (payOn(s.work_date)?.payType ?? emp.pay_type) === "hourly" });
    kept.push({ schedule: s, attendance: a, result });
    lines.push({
      date: s.work_date,
      shiftName: s.shift_templates?.name ?? "Ca",
      dayType: dayTypeOf(s.work_date, holidays),
      shiftCoefficient: Number(s.shift_templates?.coefficient ?? 1),
      shiftRate: s.shift_templates?.shift_rate ?? undefined,
      pay: payOn(s.work_date),
      attendance: result,
    });
  }
  const unpaidLeaveDays = (leaves ?? []).reduce((t: number, l: any) => t + Number(l.days), 0);
  const components = (comps ?? []).map((c: any) => ({ id: c.id, kind: c.kind, label: c.label, amount: c.amount }));
  const payslip = computePayslip(
    {
      payType: emp.pay_type,
      hourlyRate: emp.hourly_rate ?? undefined,
      shiftRate: emp.shift_rate ?? undefined,
      standardShiftHours: Number(emp.standard_shift_hours ?? 6),
      monthlySalary: emp.monthly_salary ?? undefined,
      unpaidLeaveDays,
    },
    lines,
    components,
    payRules(branch),
  );
  return {
    payslip,
    shifts: kept.map((k, i) => ({ ...k, line: payslip.lines[i] })),
    components,
    unpaidLeaveDays,
  };
}

/** Kỳ lương theo tháng dương lịch. */
export function monthPeriod(date: string): { start: string; end: string; label: string } {
  const [y, m] = date.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { start, end, label: `T${m}/${y}` };
}

