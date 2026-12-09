import { describe, expect, it } from "vitest";
import {
  addDays,
  punchDeadline,
  copyWeek,
  findConflicts,
  mondayOf,
  shiftInstants,
  templateMinutes,
  timeVN,
  todayVN,
  weekdayShort,
} from "./schedule";
import type { Schedule, ShiftTemplate } from "./types";

const tpl = (over: Partial<ShiftTemplate> = {}): ShiftTemplate => ({
  id: "toi",
  branchId: "b",
  name: "Ca tối",
  startTime: "17:00",
  endTime: "23:00",
  unpaidBreakMinutes: 0,
  coefficient: 1,
  color: "#f97316",
  active: true,
  ...over,
});

const sched = (workDate: string, t: ShiftTemplate, over: Partial<Schedule> = {}): Schedule => ({
  id: `${workDate}-${t.id}-${over.employeeId ?? "e1"}`,
  employeeId: "e1",
  branchId: "b",
  shiftTemplateId: t.id,
  workDate,
  ...shiftInstants(workDate, t),
  unpaidBreakMinutes: 0,
  status: "approved",
  ...over,
});

describe("ngày tháng", () => {
  it("todayVN: 20:00 UTC đã là ngày hôm sau ở VN", () => {
    expect(todayVN(new Date("2026-11-16T20:00:00Z"))).toBe("2026-11-17");
  });
  it("mondayOf", () => {
    expect(mondayOf("2026-11-16")).toBe("2026-11-16"); // Thứ 2
    expect(mondayOf("2026-11-22")).toBe("2026-11-16"); // CN
    expect(weekdayShort("2026-11-22")).toBe("CN");
  });
  it("addDays qua tháng", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
  });
});

describe("shiftInstants", () => {
  it("ca tối 17:00–23:00 giờ VN", () => {
    const r = shiftInstants("2026-11-16", tpl());
    expect(r.startsAt).toBe("2026-11-16T10:00:00.000Z");
    expect(timeVN(r.endsAt)).toBe("23:00");
  });
  it("ca qua nửa đêm 18:00–02:00 kết thúc ngày hôm sau", () => {
    const t = tpl({ startTime: "18:00", endTime: "02:00" });
    expect(templateMinutes(t)).toBe(480);
    expect(shiftInstants("2026-11-16", t).endsAt).toBe("2026-11-16T19:00:00.000Z");
  });
});

describe("findConflicts", () => {
  const toi = tpl();
  const trua = tpl({ id: "trua", startTime: "10:00", endTime: "14:00" });
  const gay = tpl({ id: "gay", startTime: "13:00", endTime: "18:00" });
  const existing = [sched("2026-11-16", toi)];

  it("ca không chồng giờ: không trùng", () => {
    expect(findConflicts(sched("2026-11-16", trua), existing)).toHaveLength(0);
  });
  it("ca chồng giờ: trùng", () => {
    expect(findConflicts(sched("2026-11-16", gay), existing)).toHaveLength(1);
  });
  it("người khác cùng giờ: không trùng", () => {
    expect(findConflicts(sched("2026-11-16", toi, { employeeId: "e2" }), existing)).toHaveLength(0);
  });
  it("ca đã huỷ không tính", () => {
    const cancelled = [sched("2026-11-16", toi, { status: "cancelled" })];
    expect(findConflicts(sched("2026-11-16", gay), cancelled)).toHaveLength(0);
  });
  it("ca đêm hôm trước kéo sang sáng hôm sau", () => {
    const dem = tpl({ id: "dem", startTime: "22:00", endTime: "06:00" });
    const sang = tpl({ id: "sang", startTime: "05:00", endTime: "10:00" });
    expect(
      findConflicts(sched("2026-11-17", sang), [sched("2026-11-16", dem)]),
    ).toHaveLength(1);
  });
});

describe("copyWeek", () => {
  const toi = tpl();
  it("chép sang tuần sau, bỏ ca trùng và ca đã huỷ", () => {
    const src = [
      sched("2026-11-16", toi),
      sched("2026-11-17", toi, { status: "cancelled" }),
      sched("2026-11-18", toi, { employeeId: "e2" }),
    ];
    const existingNextWeek = sched("2026-11-25", toi, { employeeId: "e2" });
    const r = copyWeek("2026-11-16", "2026-11-23", [...src, existingNextWeek], [toi]);
    expect(r.toAdd.map((s) => s.workDate)).toEqual(["2026-11-23"]);
    expect(r.skipped).toHaveLength(1);
  });
  it("bỏ qua ca mẫu đã tắt", () => {
    const off = tpl({ active: false });
    const r = copyWeek("2026-11-16", "2026-11-23", [sched("2026-11-16", off)], [off]);
    expect(r.toAdd).toHaveLength(0);
  });
});

describe("punchDeadline", () => {
  it("ca vệ sinh 14:00–14:55, vào 14:00 → chấm ra được tới 04:00 hôm sau (không chặn lúc 21:00)", () => {
    const d = punchDeadline("2026-12-08T07:55:00Z", "2026-12-08T07:00:00Z");
    expect(d).toBe(Date.parse("2026-12-08T21:00:00Z"));
    expect(Date.parse("2026-12-08T14:00:00Z") < d).toBe(true);
  });
  it("ca dài → vẫn 6 giờ sau giờ kết thúc", () => {
    expect(punchDeadline("2026-12-08T17:00:00Z", "2026-12-08T03:00:00Z")).toBe(Date.parse("2026-12-08T23:00:00Z"));
  });
});
