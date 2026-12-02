import { describe, expect, it } from "vitest";
import { attendanceFor } from "./build";

const R = { lateGraceMinutes: 5, earlyLeaveGraceMinutes: 5, overtimeMinThresholdMinutes: 30, overtimeRoundingMinutes: 15, nightStartHour: 22, nightEndHour: 6 };
const s = { id: "s", employee_id: "e", work_date: "2026-11-16", starts_at: "2026-11-16T03:00:00Z", ends_at: "2026-11-16T11:00:00Z", unpaid_break_minutes: 0, status: "approved", shift_template_id: null };
const a = (o: object) => ({ id: "a", schedule_id: "s", check_in: "2026-11-16T03:00:00Z", check_out: "2026-11-16T11:00:00Z", status: "pending" as const, ot_status: "none" as const, ot_approved_minutes: null, ...o });

describe("attendanceFor", () => {
  it("vào làm lại rồi quên chấm ra → tính tới lần chấm ra trước, không thành 0đ", () => {
    const r = attendanceFor(s, a({ check_out: null, away: [{ from: "2026-11-16T09:00:00Z", to: "2026-11-16T10:00:00Z" }] }), R);
    expect(r.status).toBe("ok");
    expect(r.regularMinutes).toBe(360);
  });
  it("công bị từ chối → không tính", () => {
    expect(attendanceFor(s, a({ status: "rejected" }), R).regularMinutes).toBe(0);
  });
  it("tăng ca duyệt 60p, ra thật 18:40 VN → tính 40p", () => {
    const r = attendanceFor(s, a({ check_out: "2026-11-16T11:40:00Z", ot_status: "approved", ot_approved_minutes: 60 }), R);
    expect(r.overtimeMinutes).toBe(40);
  });
});

describe("attendanceFor — lương giờ theo giờ chấm thực tế", () => {
  // Ca vệ sinh 14:00–14:55 (07:00–07:55Z), làm tới 22:00 (15:00Z)
  const sv = { ...s, work_date: "2026-12-01", starts_at: "2026-12-01T07:00:00Z", ends_at: "2026-12-01T07:55:00Z" };
  const av = (o: object) => a({ schedule_id: "s", check_in: "2026-12-01T07:00:00Z", check_out: "2026-12-01T15:00:00Z", ...o });
  it("ca 55 phút nhưng làm 14:00–22:00 → tính đủ 8 tiếng, không cần duyệt", () => {
    const r = attendanceFor(sv, av({}), R, { actualHours: true });
    expect(r.regularMinutes + r.overtimeMinutes).toBe(480);
  });
  it("đã duyệt 240p nhưng thực tế ở lại 4h13 → tính 4h13 (không theo số duyệt)", () => {
    const r = attendanceFor(sv, av({ check_in: "2026-12-01T07:01:00Z", check_out: "2026-12-01T12:08:00Z", ot_status: "approved", ot_approved_minutes: 240 }), R, { actualHours: true });
    expect(r.regularMinutes + r.overtimeMinutes).toBe(308);
  });
  it("không bật actualHours → ở lại sau ca không tính khi chưa duyệt", () => {
    const r = attendanceFor(sv, av({}), R);
    expect(r.regularMinutes + r.overtimeMinutes).toBe(55);
  });
});
