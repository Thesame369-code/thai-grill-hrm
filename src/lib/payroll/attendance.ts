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
  /** Số phút tăng ca quản lý đã duyệt: tính min(số duyệt, thời gian thực ở lại), không làm tròn lại. */
  approvedOvertimeMinutes?: number;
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

/** Các đoạn có mặt trong [start, end) sau khi bỏ các khoảng ra ngoài (ra rồi vào lại). */
function presentSegments(away: ShiftInput["away"], start: number, end: number): [number, number][] {
  let segs: [number, number][] = end > start ? [[start, end]] : [];
  for (const g of away ?? []) {
    const f = g.from.getTime(), t = g.to.getTime();
    if (t <= f) continue;
    segs = segs.flatMap(([a, b]): [number, number][] => (t <= a || f >= b ? [[a, b]] : [...(f > a ? [[a, f] as [number, number]] : []), ...(t < b ? [[t, b] as [number, number]] : [])]));
  }
  return segs;
}

/** Số phút vắng mặt (ra ngoài rồi vào lại) rơi vào đoạn [start, end). */
function awayWithin(away: ShiftInput["away"], start: number, end: number): number {
  const present = presentSegments(away, start, end).reduce((t, [a, b]) => t + minutesBetween(a, b), 0);
  return Math.max(0, minutesBetween(start, end) - present);
}

/** Lấy N phút có mặt đầu tiên từ các đoạn (theo thứ tự thời gian). */
function firstMinutes(segs: [number, number][], n: number): [number, number][] {
  const out: [number, number][] = [];
  let left = n * MIN;
  for (const [a, b] of segs) {
    if (left <= 0) break;
    const e = Math.min(b, a + left);
    out.push([a, e]);
    left -= e - a;
  }
  return out;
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
  // Ra ngoài giữa ca được coi là giờ nghỉ: nghỉ không lương chỉ trừ phần còn thiếu (không trừ 2 lần).
  const awayIn = awayWithin(input.away, regularStart, regularEnd);
  const regularMinutes = Math.max(0, presentMinutes - Math.max(breakMin, awayIn));

  let overtimeMinutes = 0;
  const afterShift = presentSegments(input.away, sEnd, Math.max(sEnd, cout));
  const raw = afterShift.reduce((t, [a, b]) => t + minutesBetween(a, b), 0);
  if (input.approvedOvertimeMinutes != null) {
    overtimeMinutes = Math.max(0, Math.min(input.approvedOvertimeMinutes, raw));
  } else if (input.overtimeApproved && cout > sEnd) {
    if (raw >= rules.overtimeMinThresholdMinutes) {
      const r = Math.max(1, rules.overtimeRoundingMinutes);
      overtimeMinutes = Math.floor(raw / r) * r;
    }
  }

  // Giờ đêm chỉ tính trên thời gian thực có mặt (bỏ các khoảng ra ngoài), không vượt số phút được tính.
  const nightOf = (segs: [number, number][]) => segs.reduce((t, [a, b]) => t + nightOverlapMinutes(a, b, rules), 0);
  const nightRegularMinutes = Math.min(regularMinutes, nightOf(presentSegments(input.away, regularStart, regularEnd)));
  const nightOvertimeMinutes = Math.min(overtimeMinutes, nightOf(firstMinutes(afterShift, overtimeMinutes)));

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
