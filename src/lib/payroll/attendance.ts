/**
 * Tính công cho MỘT ca: so sánh giờ chấm công thực tế với ca đã xếp.
 * Hàm thuần, không đụng DB — mọi quy tắc nằm trong `AttendanceRules`.
 *
 * Quy ước thời gian: mọi mốc là Date (instant UTC). Ca qua nửa đêm
 * (vd 17:00 → 01:00) chỉ cần shiftEnd > shiftStart là đúng.
 * Giờ đêm tính theo giờ Việt Nam (UTC+7, không có giờ mùa hè).
 */

export interface AttendanceRules {
  /** Đi trễ trong ngưỡng này (phút) coi như đúng giờ, không trừ công. */
  lateGraceMinutes: number;
  /** Về sớm trong ngưỡng này (phút) coi như đủ giờ. */
  earlyLeaveGraceMinutes: number;
  /** Ở lại quá giờ ca ít nhất bấy nhiêu phút mới tính tăng ca. */
  overtimeMinThresholdMinutes: number;
  /** Làm tròn XUỐNG phút tăng ca theo bội số này (vd 15 → 0, 15, 30...). */
  overtimeRoundingMinutes: number;
  /** Khung giờ đêm theo giờ địa phương [bắt đầu, kết thúc), tính bằng giờ. */
  nightStartHour: number;
  nightEndHour: number;
}

/** Mặc định: Bộ luật Lao động 2019 — giờ đêm 22h–6h. Các ngưỡng khác là đề xuất, quán chỉnh được. */
export const DEFAULT_RULES: AttendanceRules = {
  lateGraceMinutes: 5,
  earlyLeaveGraceMinutes: 5,
  overtimeMinThresholdMinutes: 30,
  overtimeRoundingMinutes: 15,
  nightStartHour: 22,
  nightEndHour: 6,
};

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const MIN = 60 * 1000;

export interface ShiftInput {
  shiftStart: Date;
  shiftEnd: Date;
  /** Phút nghỉ giữa ca không lương (trừ vào giờ làm chính). */
  unpaidBreakMinutes?: number;
  checkIn: Date | null;
  checkOut: Date | null;
  /** Tăng ca chỉ được tính khi quản lý đã duyệt. */
  overtimeApproved?: boolean;
  /** Các lần chấm ra rồi vào lại giữa chừng — khoảng vắng mặt không tính công. */
  away?: { from: Date; to: Date }[];
}

export type AttendanceStatus = "ok" | "absent" | "missing_checkout";

export interface AttendanceResult {
  status: AttendanceStatus;
  scheduledMinutes: number;
  /** Phút làm trong khung ca (đã áp ân hạn, đã trừ nghỉ giữa ca). */
  regularMinutes: number;
  overtimeMinutes: number;
  /** Phút đi trễ thực tế (kể cả trong ân hạn) — để báo cáo. */
  lateMinutes: number;
  earlyLeaveMinutes: number;
  /** Có bị tính là đi trễ / về sớm không (vượt ân hạn). */
  isLate: boolean;
  isEarlyLeave: boolean;
  /** Phút giờ thường rơi vào khung giờ đêm. */
  nightRegularMinutes: number;
  /** Phút tăng ca (được tính) rơi vào khung giờ đêm. */
  nightOvertimeMinutes: number;
}

function minutesBetween(a: number, b: number): number {
  return Math.max(0, Math.floor((b - a) / MIN));
}

/** Số phút vắng mặt (ra ngoài rồi vào lại) rơi vào đoạn [start, end). */
function awayWithin(away: ShiftInput["away"], start: number, end: number): number {
  let t = 0;
  for (const g of away ?? []) t += minutesBetween(Math.max(start, g.from.getTime()), Math.min(end, g.to.getTime()));
  return t;
}

/** Số phút của đoạn [start, end) rơi vào khung giờ đêm theo giờ VN. */
export function nightOverlapMinutes(
  start: number,
  end: number,
  rules: Pick<AttendanceRules, "nightStartHour" | "nightEndHour"> = DEFAULT_RULES,
): number {
  if (end <= start) return 0;
  let total = 0;
  // Duyệt theo từng ngày địa phương, bắt đầu từ ngày trước đó để bắt khung đêm vắt qua.
  const localStart = start + VN_OFFSET_MS;
  const dayMs = 24 * 60 * MIN;
  let dayStartLocal = Math.floor(localStart / dayMs) * dayMs - dayMs;
  const localEnd = end + VN_OFFSET_MS;
  while (dayStartLocal < localEnd) {
    const nStart = dayStartLocal + rules.nightStartHour * 60 * MIN;
    const nEnd =
      rules.nightEndHour <= rules.nightStartHour
        ? dayStartLocal + dayMs + rules.nightEndHour * 60 * MIN
        : dayStartLocal + rules.nightEndHour * 60 * MIN;
    const s = Math.max(localStart, nStart);
    const e = Math.min(localEnd, nEnd);
    if (e > s) total += Math.floor((e - s) / MIN);
    dayStartLocal += dayMs;
  }
  return total;
}

export function computeAttendance(
  input: ShiftInput,
  rules: AttendanceRules = DEFAULT_RULES,
): AttendanceResult {
  const sStart = input.shiftStart.getTime();
  const sEnd = input.shiftEnd.getTime();
  if (sEnd <= sStart) throw new Error("shiftEnd phải sau shiftStart");
  const breakMin = input.unpaidBreakMinutes ?? 0;
  const scheduledMinutes = Math.max(0, minutesBetween(sStart, sEnd) - breakMin);

  const empty = {
    scheduledMinutes,
    regularMinutes: 0,
    overtimeMinutes: 0,
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    isLate: false,
    isEarlyLeave: false,
    nightRegularMinutes: 0,
    nightOvertimeMinutes: 0,
  };

  if (!input.checkIn) return { status: "absent", ...empty };
  const cin = input.checkIn.getTime();
  if (!input.checkOut) {
    // Quên chấm ra: không tự đoán giờ — chờ quản lý chấm công bù.
    const lateMinutes = minutesBetween(sStart, cin);
    return {
      status: "missing_checkout",
      ...empty,
      lateMinutes,
      isLate: lateMinutes > rules.lateGraceMinutes,
    };
  }
  const cout = input.checkOut.getTime();
  if (cout <= cin) throw new Error("checkOut phải sau checkIn");

  const lateMinutes = minutesBetween(sStart, cin);
  const earlyLeaveMinutes = minutesBetween(cout, sEnd);
  const isLate = lateMinutes > rules.lateGraceMinutes;
  const isEarlyLeave = earlyLeaveMinutes > rules.earlyLeaveGraceMinutes;

  // Trong ân hạn thì coi như vào/ra đúng giờ ca. Đến sớm không được tính công.
  const effIn = isLate ? cin : sStart;
  const effOut = isEarlyLeave ? cout : sEnd;
  const regularStart = Math.max(effIn, sStart);
  const regularEnd = Math.min(effOut, sEnd);
  const presentMinutes = minutesBetween(regularStart, regularEnd);
  const regularMinutes = Math.max(0, presentMinutes - breakMin - awayWithin(input.away, regularStart, regularEnd));

  let overtimeMinutes = 0;
  let otEnd = sEnd;
  if (input.overtimeApproved && cout > sEnd) {
    const raw = minutesBetween(sEnd, cout) - awayWithin(input.away, sEnd, cout);
    if (raw >= rules.overtimeMinThresholdMinutes) {
      const r = Math.max(1, rules.overtimeRoundingMinutes);
      overtimeMinutes = Math.floor(raw / r) * r;
      otEnd = sEnd + overtimeMinutes * MIN;
    }
  }

  // Phần giờ đêm của giờ thường không vượt quá số phút giờ thường (đã trừ nghỉ giữa ca).
  const nightRegularMinutes = Math.min(
    regularMinutes,
    nightOverlapMinutes(regularStart, regularEnd, rules),
  );
  const nightOvertimeMinutes = nightOverlapMinutes(sEnd, otEnd, rules);

  return {
    status: "ok",
    scheduledMinutes,
    regularMinutes,
    overtimeMinutes,
    lateMinutes,
    earlyLeaveMinutes,
    isLate,
    isEarlyLeave,
    nightRegularMinutes,
    nightOvertimeMinutes,
  };
}
