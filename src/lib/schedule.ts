/**
 * Logic xếp ca thuần (không đụng DB / UI): ngày giờ theo giờ VN, trùng ca, copy tuần.
 */
import type { Schedule, ShiftTemplate } from "./types";

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Ngày hôm nay theo giờ VN, dạng YYYY-MM-DD. */
export function todayVN(now: Date = new Date()): string {
  return new Date(now.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

function parseDate(d: string): number {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
}

export function addDays(d: string, n: number): string {
  return new Date(parseDate(d) + n * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Thứ 2 … 6 = Chủ nhật. */
export function weekdayIndex(d: string): number {
  return (new Date(parseDate(d)).getUTCDay() + 6) % 7;
}

/** Thứ 2 của tuần chứa ngày d. */
export function mondayOf(d: string): string {
  return addDays(d, -weekdayIndex(d));
}

export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

const WEEKDAY_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WEEKDAY_LONG = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"];

export function weekdayShort(d: string): string {
  return WEEKDAY_SHORT[weekdayIndex(d)];
}
export function weekdayLong(d: string): string {
  return WEEKDAY_LONG[weekdayIndex(d)];
}
/** "16/11" */
export function dayMonth(d: string): string {
  const [, m, day] = d.split("-");
  return `${day}/${m}`;
}
/** "16/11/2026" */
export function fullDate(d: string): string {
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
}

function hm(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function isOvernight(tpl: Pick<ShiftTemplate, "startTime" | "endTime">): boolean {
  return hm(tpl.endTime) <= hm(tpl.startTime);
}

/** Thời lượng ca (phút), chưa trừ nghỉ giữa ca. */
export function templateMinutes(tpl: Pick<ShiftTemplate, "startTime" | "endTime">): number {
  const s = hm(tpl.startTime);
  let e = hm(tpl.endTime);
  if (e <= s) e += 24 * 60;
  return e - s;
}

/** Ghép ngày + ca mẫu → mốc bắt đầu / kết thúc (ISO, UTC). */
export function shiftInstants(
  workDate: string,
  tpl: Pick<ShiftTemplate, "startTime" | "endTime">,
): { startsAt: string; endsAt: string } {
  const base = parseDate(workDate) - VN_OFFSET_MS; // 00:00 giờ VN
  const start = base + hm(tpl.startTime) * 60_000;
  const end = start + templateMinutes(tpl) * 60_000;
  return { startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString() };
}

/** "17:00" theo giờ VN từ chuỗi ISO. */
export function timeVN(iso: string): string {
  return new Date(new Date(iso).getTime() + VN_OFFSET_MS).toISOString().slice(11, 16);
}

export function formatHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/** Hai đoạn [a, b) có chồng nhau không (chạm mép thì không tính). */
function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return Date.parse(aStart) < Date.parse(bEnd) && Date.parse(bStart) < Date.parse(aEnd);
}

/** Các ca (chưa huỷ) của cùng nhân viên chồng giờ với ca ứng viên. */
export function findConflicts(
  candidate: Pick<Schedule, "employeeId" | "startsAt" | "endsAt"> & { id?: string },
  existing: Schedule[],
): Schedule[] {
  return existing.filter(
    (s) =>
      s.status !== "cancelled" &&
      s.employeeId === candidate.employeeId &&
      s.id !== candidate.id &&
      overlaps(candidate.startsAt, candidate.endsAt, s.startsAt, s.endsAt),
  );
}

/**
 * Sao chép lịch của tuần nguồn sang tuần đích (cùng thứ trong tuần).
 * Bỏ qua ca đã huỷ, ca mẫu đã tắt, và ca sẽ trùng với lịch đã có ở tuần đích.
 * Trả về các ca mới (chưa có id) và các ca bị bỏ qua vì trùng.
 */
export function copyWeek(
  fromMonday: string,
  toMonday: string,
  schedules: Schedule[],
  templates: ShiftTemplate[],
): { toAdd: Omit<Schedule, "id">[]; skipped: Schedule[] } {
  const offset = Math.round((parseDate(toMonday) - parseDate(fromMonday)) / DAY_MS);
  const fromEnd = addDays(fromMonday, 7);
  const tplById = new Map(templates.map((t) => [t.id, t]));
  const toAdd: Omit<Schedule, "id">[] = [];
  const skipped: Schedule[] = [];
  const working: Schedule[] = [...schedules];

  for (const s of schedules) {
    if (s.status === "cancelled") continue;
    if (s.workDate < fromMonday || s.workDate >= fromEnd) continue;
    const tpl = tplById.get(s.shiftTemplateId);
    if (!tpl || !tpl.active) continue;
    const workDate = addDays(s.workDate, offset);
    const { startsAt, endsAt } = shiftInstants(workDate, tpl);
    const draft = {
      employeeId: s.employeeId,
      branchId: s.branchId,
      shiftTemplateId: s.shiftTemplateId,
      workDate,
      startsAt,
      endsAt,
      unpaidBreakMinutes: tpl.unpaidBreakMinutes,
      status: "approved" as const,
    };
    if (findConflicts(draft, working).length) {
      skipped.push(s);
      continue;
    }
    toAdd.push(draft);
    working.push({ ...draft, id: `pending-${toAdd.length}` });
  }
  return { toAdd, skipped };
}

/**
 * Hạn chót chấm ra / vào làm lại một ca: 6 giờ sau giờ kết thúc ca, hoặc 14 giờ sau giờ vào —
 * lấy mốc muộn hơn (ca bị xếp ngắn hơn giờ làm thật, vd ca vệ sinh 14:00–14:55 nhưng làm tới 22:00).
 */
export function punchDeadline(endsAt: string, checkIn?: string | null): number {
  return Math.max(Date.parse(endsAt) + 6 * 3600_000, checkIn ? Date.parse(checkIn) + 14 * 3600_000 : 0);
}
