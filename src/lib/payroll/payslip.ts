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

export type PayType = "hourly" | "per_shift";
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
}

export interface ShiftLine {
  date: string; // YYYY-MM-DD, chỉ để hiển thị
  shiftName: string;
  dayType: DayType;
  /** Hệ số của ca mẫu (shift_templates.coefficient), mặc định 1. */
  shiftCoefficient?: number;
  /** Giá ca riêng cho ca này (per_shift). */
  shiftRate?: number;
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
  basePay: number; // tổng giờ thường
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

function hourlyRateFor(emp: EmployeePay, line: ShiftLine): number {
  const coef = line.shiftCoefficient ?? 1;
  if (emp.payType === "hourly") {
    if (emp.hourlyRate == null) throw new Error("Nhân viên lương giờ thiếu hourlyRate");
    return emp.hourlyRate * coef;
  }
  const shiftRate = line.shiftRate ?? emp.shiftRate;
  if (shiftRate == null) throw new Error("Nhân viên lương ca thiếu shiftRate");
  const hours = line.attendance.scheduledMinutes / 60;
  if (hours <= 0) throw new Error(`Ca ${line.shiftName} ngày ${line.date} có thời lượng 0`);
  return (shiftRate / hours) * coef;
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
    const regularPay = money(perMin * a.regularMinutes * rules.regularMultiplier[s.dayType]);
    const overtimePay = money(perMin * a.overtimeMinutes * rules.overtimeMultiplier[s.dayType]);
    const nightPay = money(
      perMin * a.nightRegularMinutes * rules.nightPremium +
        perMin * a.nightOvertimeMinutes * (rules.nightPremium + rules.nightOvertimeExtra),
    );
    lines.push({
      date: s.date,
      shiftName: s.shiftName,
      regularMinutes: a.regularMinutes,
      overtimeMinutes: a.overtimeMinutes,
      nightMinutes: a.nightRegularMinutes + a.nightOvertimeMinutes,
      hourlyRate: money(rate),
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

  const basePay = sum(lines.map((l) => l.regularPay));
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
