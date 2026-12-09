import "server-only";
import { admin } from "@/lib/supabase/admin";
import { buildPayslip, getBranch, monthPeriod } from "./domain";
import { todayVN } from "@/lib/schedule";
import type { Me } from "./auth";

export interface PayLine {
  date: string;
  shiftName: string;
  regularMinutes: number;
  overtimeMinutes: number;
  nightMinutes: number;
  hourlyRate: number;
  scheduledPay: number;
  lateDeduction: number;
  regularPay: number;
  overtimePay: number;
  nightPay: number;
  total: number;
  checkIn: string | null;
  checkOut: string | null;
  late: number;
  isLate: boolean;
}

export interface PayslipView {
  id: string | null; // null = tạm tính
  status: "estimate" | "draft" | "sent" | "confirmed" | "disputed" | "paid";
  periodStart: string;
  periodEnd: string;
  employeeName: string;
  employeeId: string;
  position: string | null;
  payType: string;
  shiftRate: number | null;
  hourlyRate: number | null;
  monthlySalary: number | null;
  standardShiftHours: number;
  basePay: number;
  scheduledBasePay: number;
  lateDeduction: number;
  lateMinutes: number;
  lateCount: number;
  workedShifts: number;
  overtimePay: number;
  nightPay: number;
  allowances: number;
  bonuses: number;
  penalties: number;
  deductions: number;
  gross: number;
  net: number;
  totalRegularMinutes: number;
  totalOvertimeMinutes: number;
  totalNightMinutes: number;
  components: { kind: string; label: string; amount: number }[];
  lines: PayLine[];
  sentAt: string | null;
  confirmedAt: string | null;
  paidAt: string | null;
  payoutExpected: string | null;
  lockedAt: string | null;
}

function fromRow(r: any, emp: any): PayslipView {
  const d = r.detail ?? {};
  return {
    id: r.id,
    status: r.status,
    periodStart: r.payroll_periods.period_start,
    periodEnd: r.payroll_periods.period_end,
    employeeName: emp.full_name,
    employeeId: emp.id,
    position: emp.positions?.name ?? null,
    payType: emp.pay_type,
    shiftRate: emp.shift_rate,
    hourlyRate: emp.hourly_rate,
    monthlySalary: emp.monthly_salary,
    standardShiftHours: Number(emp.standard_shift_hours ?? 6),
    basePay: r.base_pay,
    scheduledBasePay: d.scheduledBasePay ?? r.base_pay,
    lateDeduction: d.lateDeduction ?? 0,
    lateMinutes: d.lateMinutes ?? 0,
    lateCount: d.lateCount ?? 0,
    workedShifts: d.workedShifts ?? (d.lines?.length ?? 0),
    overtimePay: r.overtime_pay,
    nightPay: r.night_pay,
    allowances: r.allowances,
    bonuses: r.bonuses,
    penalties: r.penalties,
    deductions: r.deductions,
    gross: r.gross,
    net: r.net,
    totalRegularMinutes: r.total_regular_minutes,
    totalOvertimeMinutes: r.total_overtime_minutes,
    totalNightMinutes: r.total_night_minutes,
    components: d.components ?? [],
    lines: d.lines ?? [],
    sentAt: r.sent_at,
    confirmedAt: r.confirmed_at,
    paidAt: r.paid_at,
    payoutExpected: r.payout_expected,
    lockedAt: r.payroll_periods.locked_at,
  };
}

const EMP_COLS = "id, full_name, pay_type, shift_rate, hourly_rate, monthly_salary, standard_shift_hours, positions(name)";

export async function payslipById(id: string, viewer: Me): Promise<PayslipView | null> {
  const db = admin();
  const { data: r } = await db.from("payslips").select("*, payroll_periods(period_start, period_end, locked_at, branch_id)").eq("id", id).maybeSingle();
  if (!r) return null;
  const isOwnerOrManager = viewer.role !== "staff";
  if (r.employee_id !== viewer.id && !isOwnerOrManager) return null;
  if (r.status === "draft" && r.employee_id === viewer.id && !isOwnerOrManager) return null;
  const { data: emp } = await db.from("employees").select(EMP_COLS).eq("id", r.employee_id).single();
  return fromRow(r, emp);
}

/** Tạm tính tháng hiện tại từ dữ liệu chấm công thật. */
export async function estimateFor(employeeId: string, branchId: string, date = todayVN(), me?: Me): Promise<PayslipView> {
  const db = admin();
  const per = monthPeriod(date);
  // Có sẵn hồ sơ người xem (me) thì khỏi truy vấn lại; chi nhánh tải song song với dữ liệu công.
  const emp = me && me.id === employeeId
    ? { id: me.id, full_name: me.fullName, pay_type: me.payType, shift_rate: me.shiftRate, hourly_rate: me.hourlyRate, monthly_salary: me.monthlySalary, standard_shift_hours: me.standardShiftHours, positions: { name: me.positionName } }
    : (await db.from("employees").select(EMP_COLS).eq("id", employeeId).single()).data;
  const b = await buildPayslip(emp as any, per.start, per.end, getBranch(branchId));
  const p = b.payslip;
  return {
    id: null,
    status: "estimate",
    periodStart: per.start,
    periodEnd: per.end,
    employeeName: (emp as any).full_name,
    employeeId,
    position: (emp as any).positions?.name ?? null,
    payType: (emp as any).pay_type,
    shiftRate: (emp as any).shift_rate,
    hourlyRate: (emp as any).hourly_rate,
    monthlySalary: (emp as any).monthly_salary,
    standardShiftHours: Number((emp as any).standard_shift_hours ?? 6),
    basePay: p.basePay,
    scheduledBasePay: p.scheduledBasePay,
    lateDeduction: p.lateDeduction,
    lateMinutes: p.lateMinutes,
    lateCount: p.lateCount,
    workedShifts: p.workedShifts,
    overtimePay: p.overtimePay,
    nightPay: p.nightPay,
    allowances: p.allowances,
    bonuses: p.bonuses,
    penalties: p.penalties,
    deductions: p.deductions,
    gross: p.gross,
    net: p.net,
    totalRegularMinutes: p.totalRegularMinutes,
    totalOvertimeMinutes: p.totalOvertimeMinutes,
    totalNightMinutes: p.totalNightMinutes,
    components: b.components,
    lines: b.shifts.map((s) => ({ ...s.line, checkIn: s.attendance?.check_in ?? null, checkOut: s.attendance?.check_out ?? null, late: s.result.lateMinutes, isLate: s.result.isLate })),
    sentAt: null,
    confirmedAt: null,
    paidAt: null,
    payoutExpected: null,
    lockedAt: null,
  };
}

export async function myPayslips(employeeId: string) {
  const { data } = await admin()
    .from("payslips")
    .select("id, net, status, sent_at, payout_expected, detail, total_regular_minutes, payroll_periods!inner(period_start, period_end)")
    .eq("employee_id", employeeId)
    .neq("status", "draft")
    .order("payroll_periods(period_start)", { ascending: false })
    .limit(12);
  return ((data ?? []) as any[]).sort((a, b) => b.payroll_periods.period_start.localeCompare(a.payroll_periods.period_start));
}

/**
 * Tạm tính để xem: của chính mình, hoặc (chủ quán) của 1 nhân viên trong quán theo tháng `m` (YYYY-MM).
 * Trả null nếu không có quyền xem.
 */
export async function estimateView(me: Me, nv?: string, m?: string): Promise<PayslipView | null> {
  const date = m && /^\d{4}-\d{2}$/.test(m) && m <= todayVN().slice(0, 7) ? `${m}-01` : undefined;
  if (!nv || nv === me.id) return estimateFor(me.id, me.branchId, date, me);
  if (me.role !== "owner") return null;
  const { data } = await admin().from("employee_branches").select("employee_id").eq("employee_id", nv).eq("branch_id", me.branchId).maybeSingle();
  if (!data) return null;
  return estimateFor(nv, me.branchId, date);
}
