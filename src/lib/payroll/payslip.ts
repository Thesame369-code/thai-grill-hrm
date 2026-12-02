/**
 * Tính phiếu lương của MỘT nhân viên trong MỘT kỳ, từ kết quả tính công từng ca.
 * Hàm thuần. Tiền là số nguyên VND.
 *
 * Hai loại lương:
 *  - hourly:    đơn giá theo giờ.
 *  - per_shift: đơn giá theo ca. Quy ra giá giờ tương đương = giá ca / số giờ ca,
 *               nên đi trễ/về sớm bị trừ theo tỷ lệ, tăng ca & giờ đêm tính như lương giờ.
 */
import type { AttendanceResult } from "./attendance";

export type PayType = "hourly" | "per_shift" | "monthly";
export type DayType = "normal" | "weekend" | "holiday";

export interface PayRules {
  /** Hệ số giờ thường theo loại ngày (vd làm ngày lễ = 3.0). */
  regularMultiplier: Record<DayType, number>;
  /** Hệ số tăng ca theo loại ngày. BLLĐ 2019 Đ.98: tối thiểu 150% / 200% / 300%. */
  overtimeMultiplier: Record<DayType, number>;
  /** Phụ cấp làm đêm: cộng thêm tỷ lệ này × giá giờ (BLLĐ: tối thiểu 30%). */
  nightPremium: number;
  /** Tăng ca vào ban đêm: cộng thêm tỷ lệ này × giá giờ ngày (BLLĐ: 20%). */
  nightOvertimeExtra: number;
  /** Làm tròn thực lĩnh xuống bội số này (1 = không làm tròn, 1000 = tròn nghìn). */
  netRoundingDown: number;
  /**
   * Giờ làm bình thường tối đa trong ngày (BLLĐ 2019 Đ.105: 8 giờ = 480 phút).
   * Giờ ở lại sau ca mà tổng chưa vượt mức này vẫn là giờ bình thường → tính lương giờ thường;
   * chỉ phần vượt mới nhân hệ số tăng ca. Bỏ trống = mọi phút sau ca đều nhân hệ số tăng ca.
   */
  normalDayMinutes?: number;
}

export const DEFAULT_PAY_RULES: PayRules = {
  regularMultiplier: { normal: 1, weekend: 1, holiday: 3 },
  overtimeMultiplier: { normal: 1.5, weekend: 2, holiday: 3 },
  nightPremium: 0.3,
  nightOvertimeExtra: 0.2,
  netRoundingDown: 1,
};

export interface EmployeePay {
  payType: PayType;
  /** Bắt buộc với hourly. */
  hourlyRate?: number;
  /** Giá ca mặc định với per_shift (ca có thể ghi đè qua `shiftRate`). */
  shiftRate?: number;
  /** Số giờ chuẩn của 1 ca (per_shift): giá giờ = giá ca ÷ số giờ này. Mặc định = độ dài ca. */
  standardShiftHours?: number;
  /** Lương tháng (monthly). */
  monthlySalary?: number;
  /** Số ngày nghỉ không lương trong kỳ (monthly) — trừ theo ngày công chuẩn. */
  unpaidLeaveDays?: number;
}

/** Lương tháng: 26 ngày công, 8 giờ/ngày để quy ra giá giờ (tăng ca, giờ đêm, đi trễ). */
export const MONTHLY_WORK_DAYS = 26;
export const MONTHLY_HOURS_PER_DAY = 8;

export interface ShiftLine {
  date: string; // YYYY-MM-DD, chỉ để hiển thị
  shiftName: string;
  dayType: DayType;
  /** Hệ số của ca mẫu (shift_templates.coefficient), mặc định 1. */
  shiftCoefficient?: number;
  /** Giá ca riêng cho ca này (per_shift). */
  shiftRate?: number;
  /** Mức lương có hiệu lực vào ngày của ca (khi lương đổi giữa kỳ). Không có → dùng mức của nhân viên. */
  pay?: Pick<EmployeePay, "payType" | "hourlyRate" | "shiftRate" | "standardShiftHours">;
  attendance: AttendanceResult;
}

export type ComponentKind = "allowance" | "bonus" | "penalty" | "deduction";

export interface PayComponent {
  kind: ComponentKind;
  label: string;
  /** Số dương. Penalty/deduction sẽ bị trừ. */
  amount: number;
}

export interface PayslipLine {
  date: string;
  shiftName: string;
  regularMinutes: number;
  overtimeMinutes: number;
  nightMinutes: number;
  hourlyRate: number;
  /** Tiền nếu làm đủ giờ ca (để hiển thị "24 ca × 280.000đ"). 0 nếu vắng hoặc lương tháng. */
  scheduledPay: number;
  /** Phần bị trừ do đi trễ / về sớm (đã nằm trong chênh lệch scheduledPay − regularPay). */
  lateDeduction: number;
  regularPay: number;
  overtimePay: number;
  nightPay: number;
  total: number;
}

export interface Payslip {
  lines: PayslipLine[];
  totalRegularMinutes: number;
  totalOvertimeMinutes: number;
  totalNightMinutes: number;
  lateCount: number;
  earlyLeaveCount: number;
  absentCount: number;
  basePay: number; // tổng giờ thường (sau khi trừ trễ) — với lương tháng là lương tháng sau trừ nghỉ không lương
  /** Lương nếu làm đủ giờ các ca đã chấm (trước khi trừ trễ). */
  scheduledBasePay: number;
  /** Tổng trừ do đi trễ / về sớm. */
  lateDeduction: number;
  /** Số phút trễ + về sớm. */
  lateMinutes: number;
  /** Số ca có chấm công. */
  workedShifts: number;
  overtimePay: number;
  nightPay: number;
  allowances: number;
  bonuses: number;
  penalties: number;
  deductions: number;
  gross: number;
  net: number;
  /** Vấn đề chặn việc chốt lương (vd ca quên chấm ra chưa được chấm bù). */
  blockers: string[];
}

function money(x: number): number {
  return Math.round(x);
}

function hourlyRateFor(base: EmployeePay, line: ShiftLine): number {
  // Lương giờ / lương ca được phép đổi giữa kỳ theo ngày hiệu lực; lương tháng tính theo mức của cả kỳ.
  const emp: EmployeePay = line.pay && base.payType !== "monthly" && line.pay.payType !== "monthly" ? { ...base, ...line.pay } : base;
  const coef = line.shiftCoefficient ?? 1;
  if (emp.payType === "hourly") {
    if (emp.hourlyRate == null) throw new Error("Nhân viên lương giờ thiếu hourlyRate");
    return emp.hourlyRate * coef;
  }
  if (emp.payType === "monthly") {
    if (emp.monthlySalary == null) throw new Error("Nhân viên lương tháng thiếu monthlySalary");
    return (emp.monthlySalary / MONTHLY_WORK_DAYS / MONTHLY_HOURS_PER_DAY) * coef;
  }
  const scheduledHours = line.attendance.scheduledMinutes / 60;
  if (scheduledHours <= 0) throw new Error(`Ca ${line.shiftName} ngày ${line.date} có thời lượng 0`);
  // Giá riêng của ca mẫu → chia theo độ dài ca đó; giá ca của nhân viên → chia theo giờ chuẩn.
  if (line.shiftRate != null) return (line.shiftRate / scheduledHours) * coef;
  if (emp.shiftRate == null) throw new Error("Nhân viên lương ca thiếu shiftRate");
  const hours = emp.standardShiftHours && emp.standardShiftHours > 0 ? emp.standardShiftHours : scheduledHours;
  return (emp.shiftRate / hours) * coef;
}

export function computePayslip(
  emp: EmployeePay,
  shifts: ShiftLine[],
  components: PayComponent[] = [],
  rules: PayRules = DEFAULT_PAY_RULES,
): Payslip {
  const lines: PayslipLine[] = [];
  const blockers: string[] = [];
  let lateCount = 0;
  let earlyLeaveCount = 0;
  let absentCount = 0;

  for (const s of shifts) {
    const a = s.attendance;
    if (a.status === "missing_checkout") {
      blockers.push(`${s.date} ${s.shiftName}: quên chấm ra, cần chấm công bù`);
    }
    if (a.status === "absent") absentCount++;
    if (a.isLate) lateCount++;
    if (a.isEarlyLeave) earlyLeaveCount++;

    const rate = hourlyRateFor(emp, s);
    const perMin = rate / 60;
    const monthly = emp.payType === "monthly";
    const attended = a.status === "ok";
    const fullPay = attended ? money(perMin * a.scheduledMinutes * rules.regularMultiplier[s.dayType]) : 0;
    const workedPay = money(perMin * a.regularMinutes * rules.regularMultiplier[s.dayType]);
    // Lương giờ: trả đúng số giờ làm thực tế — không ghi "đủ ca rồi trừ trễ" (dễ hiểu nhầm là bị phạt).
    const byHour = (s.pay?.payType ?? emp.payType) === "hourly";
    const lateDeduction = attended && !byHour ? Math.max(0, fullPay - workedPay) : 0;
    // Lương tháng: giờ thường đã nằm trong lương tháng, chỉ trừ trễ & cộng tăng ca/giờ đêm.
    const regularPay = monthly ? (s.dayType === "holiday" ? money(perMin * a.regularMinutes * (rules.regularMultiplier.holiday - 1)) : 0) : workedPay;
    // Phút ở lại sau ca: phần còn trong giới hạn giờ bình thường/ngày tính lương thường, phần vượt mới là tăng ca.
    const baseOt = rules.normalDayMinutes != null ? Math.max(0, Math.min(a.overtimeMinutes, rules.normalDayMinutes - a.regularMinutes)) : 0;
    const premiumOt = a.overtimeMinutes - baseOt;
    const overtimePay = money(perMin * baseOt * rules.regularMultiplier[s.dayType] + perMin * premiumOt * rules.overtimeMultiplier[s.dayType]);
    // Giờ đêm nằm ở cuối ca → các phút vượt giới hạn rơi vào giờ đêm trước.
    const nightPremiumOt = Math.min(a.nightOvertimeMinutes, premiumOt);
    const nightPay = money(
      perMin * (a.nightRegularMinutes + a.nightOvertimeMinutes - nightPremiumOt) * rules.nightPremium +
        perMin * nightPremiumOt * (rules.nightPremium + rules.nightOvertimeExtra),
    );
    lines.push({
      date: s.date,
      shiftName: s.shiftName,
      regularMinutes: a.regularMinutes,
      overtimeMinutes: a.overtimeMinutes,
      nightMinutes: a.nightRegularMinutes + a.nightOvertimeMinutes,
      hourlyRate: money(rate),
      scheduledPay: monthly ? 0 : byHour ? workedPay : fullPay,
      lateDeduction,
      regularPay,
      overtimePay,
      nightPay,
      total: regularPay + overtimePay + nightPay,
    });
  }

  const sum = (xs: number[]) => xs.reduce((t, x) => t + x, 0);
  const byKind = (k: ComponentKind) =>
    sum(
      components
        .filter((c) => c.kind === k)
        .map((c) => {
          if (c.amount < 0) throw new Error(`Khoản "${c.label}" phải là số dương`);
          return money(c.amount);
        }),
    );

  let basePay = sum(lines.map((l) => l.regularPay));
  let scheduledBasePay = sum(lines.map((l) => l.scheduledPay));
  const lateDeduction = sum(lines.map((l) => l.lateDeduction));
  if (emp.payType === "monthly") {
    const salary = emp.monthlySalary ?? 0;
    const unpaid = money((salary / MONTHLY_WORK_DAYS) * (emp.unpaidLeaveDays ?? 0));
    scheduledBasePay = salary - unpaid + basePay;
    basePay = scheduledBasePay - lateDeduction;
  }
  const overtimePay = sum(lines.map((l) => l.overtimePay));
  const nightPay = sum(lines.map((l) => l.nightPay));
  const allowances = byKind("allowance");
  const bonuses = byKind("bonus");
  const penalties = byKind("penalty");
  const deductions = byKind("deduction");
  const gross = basePay + overtimePay + nightPay + allowances + bonuses;
  const rawNet = gross - penalties - deductions;
  if (rawNet < 0) blockers.push("Thực lĩnh âm: khoản trừ lớn hơn thu nhập");
  const step = Math.max(1, rules.netRoundingDown);
  const net = rawNet <= 0 ? rawNet : Math.floor(rawNet / step) * step;

  return {
    lines,
    totalRegularMinutes: sum(lines.map((l) => l.regularMinutes)),
    totalOvertimeMinutes: sum(lines.map((l) => l.overtimeMinutes)),
    totalNightMinutes: sum(lines.map((l) => l.nightMinutes)),
    scheduledBasePay,
    lateDeduction,
    lateMinutes: sum(shifts.map((x) => (x.attendance.status === "ok" ? Math.max(0, x.attendance.scheduledMinutes - x.attendance.regularMinutes) : 0))),
    workedShifts: shifts.filter((x) => x.attendance.status === "ok").length,
    lateCount,
    earlyLeaveCount,
    absentCount,
    basePay,
    overtimePay,
    nightPay,
    allowances,
    bonuses,
    penalties,
    deductions,
    gross,
    net,
    blockers,
  };
}
