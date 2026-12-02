import { describe, expect, it } from "vitest";
import { computeAttendance, nightOverlapMinutes, type ShiftInput } from "./attendance";
import { computePayslip, DEFAULT_PAY_RULES as DEFAULT_PAY_RULES_FOR_TEST, type ShiftLine } from "./payslip";

/** Giờ Việt Nam → Date. vn("2026-11-16 17:00") */
const vn = (s: string) => new Date(s.replace(" ", "T") + ":00+07:00");

const eveningShift = (over: Partial<ShiftInput> = {}): ShiftInput => ({
  shiftStart: vn("2026-11-16 17:00"),
  shiftEnd: vn("2026-11-16 23:00"),
  checkIn: vn("2026-11-16 17:00"),
  checkOut: vn("2026-11-16 23:00"),
  ...over,
});

describe("computeAttendance", () => {
  it("đúng giờ: đủ 360 phút, 60 phút đêm (22h–23h)", () => {
    const r = computeAttendance(eveningShift());
    expect(r.status).toBe("ok");
    expect(r.regularMinutes).toBe(360);
    expect(r.nightRegularMinutes).toBe(60);
    expect(r.isLate).toBe(false);
  });

  it("đến sớm không được cộng công", () => {
    const r = computeAttendance(eveningShift({ checkIn: vn("2026-11-16 16:30") }));
    expect(r.regularMinutes).toBe(360);
  });

  it("trễ 4 phút: trong ân hạn, không trừ công", () => {
    const r = computeAttendance(eveningShift({ checkIn: vn("2026-11-16 17:04") }));
    expect(r.lateMinutes).toBe(4);
    expect(r.isLate).toBe(false);
    expect(r.regularMinutes).toBe(360);
  });

  it("trễ 20 phút: bị tính trễ, trừ 20 phút công", () => {
    const r = computeAttendance(eveningShift({ checkIn: vn("2026-11-16 17:20") }));
    expect(r.isLate).toBe(true);
    expect(r.regularMinutes).toBe(340);
  });

  it("về sớm 30 phút: trừ công", () => {
    const r = computeAttendance(eveningShift({ checkOut: vn("2026-11-16 22:30") }));
    expect(r.isEarlyLeave).toBe(true);
    expect(r.regularMinutes).toBe(330);
    expect(r.nightRegularMinutes).toBe(30);
  });

  it("ở lại 50 phút nhưng chưa duyệt tăng ca: không tính OT", () => {
    const r = computeAttendance(eveningShift({ checkOut: vn("2026-11-16 23:50") }));
    expect(r.overtimeMinutes).toBe(0);
    expect(r.nightOvertimeMinutes).toBe(0);
  });

  it("tăng ca đã duyệt 50 phút → làm tròn xuống 45 phút, toàn bộ là giờ đêm", () => {
    const r = computeAttendance(
      eveningShift({ checkOut: vn("2026-11-16 23:50"), overtimeApproved: true }),
    );
    expect(r.overtimeMinutes).toBe(45);
    expect(r.nightOvertimeMinutes).toBe(45);
  });

  it("tăng ca dưới ngưỡng 30 phút: không tính", () => {
    const r = computeAttendance(
      eveningShift({ checkOut: vn("2026-11-16 23:25"), overtimeApproved: true }),
    );
    expect(r.overtimeMinutes).toBe(0);
  });

  it("ca qua nửa đêm 18:00 → 02:00", () => {
    const r = computeAttendance({
      shiftStart: vn("2026-11-16 18:00"),
      shiftEnd: vn("2026-11-17 02:00"),
      checkIn: vn("2026-11-16 18:00"),
      checkOut: vn("2026-11-17 02:00"),
    });
    expect(r.regularMinutes).toBe(480);
    expect(r.nightRegularMinutes).toBe(240);
  });

  it("nghỉ giữa ca không lương 30 phút", () => {
    const r = computeAttendance({
      shiftStart: vn("2026-11-16 10:00"),
      shiftEnd: vn("2026-11-16 22:00"),
      unpaidBreakMinutes: 30,
      checkIn: vn("2026-11-16 10:00"),
      checkOut: vn("2026-11-16 22:00"),
    });
    expect(r.scheduledMinutes).toBe(690);
    expect(r.regularMinutes).toBe(690);
  });

  it("vắng mặt", () => {
    const r = computeAttendance(eveningShift({ checkIn: null, checkOut: null }));
    expect(r.status).toBe("absent");
    expect(r.regularMinutes).toBe(0);
  });

  it("quên chấm ra: không đoán giờ, chờ chấm bù", () => {
    const r = computeAttendance(eveningShift({ checkOut: null }));
    expect(r.status).toBe("missing_checkout");
    expect(r.regularMinutes).toBe(0);
  });

  it("checkOut trước checkIn → lỗi", () => {
    expect(() =>
      computeAttendance(eveningShift({ checkOut: vn("2026-11-16 16:00") })),
    ).toThrow();
  });
});

describe("nightOverlapMinutes", () => {
  it("ca sáng không có giờ đêm", () => {
    expect(nightOverlapMinutes(vn("2026-11-16 08:00").getTime(), vn("2026-11-16 16:00").getTime())).toBe(0);
  });
  it("05:00 → 07:00 có 60 phút đêm", () => {
    expect(nightOverlapMinutes(vn("2026-11-16 05:00").getTime(), vn("2026-11-16 07:00").getTime())).toBe(60);
  });
});

const line = (over: Partial<ShiftLine> & Pick<ShiftLine, "attendance">): ShiftLine => ({
  date: "2026-11-16",
  shiftName: "Ca tối",
  dayType: "normal",
  ...over,
});

describe("computePayslip", () => {
  it("lương giờ 30.000đ: ca 6h đúng giờ, 1h đêm", () => {
    const a = computeAttendance(eveningShift());
    const p = computePayslip({ payType: "hourly", hourlyRate: 30_000 }, [line({ attendance: a })]);
    expect(p.basePay).toBe(180_000);
    expect(p.nightPay).toBe(9_000); // 60 phút × 30% × 30.000
    expect(p.net).toBe(189_000);
    expect(p.blockers).toEqual([]);
  });

  it("lương giờ + tăng ca đêm 45 phút", () => {
    const a = computeAttendance(
      eveningShift({ checkOut: vn("2026-11-16 23:50"), overtimeApproved: true }),
    );
    const p = computePayslip({ payType: "hourly", hourlyRate: 30_000 }, [line({ attendance: a })]);
    expect(p.overtimePay).toBe(33_750); // 0.75h × 30.000 × 1.5
    expect(p.nightPay).toBe(9_000 + 11_250); // 1h×30% + 0.75h×(30%+20%)
  });

  it("lương ca 200.000đ, đi trễ 30 phút → trừ theo tỷ lệ", () => {
    const a = computeAttendance(eveningShift({ checkIn: vn("2026-11-16 17:30") }));
    const p = computePayslip({ payType: "per_shift", shiftRate: 200_000 }, [
      line({ attendance: a }),
    ]);
    expect(p.lateCount).toBe(1);
    // 330/360 × 200.000
    expect(p.basePay).toBe(183_333);
  });

  it("làm ngày lễ: giờ thường ×3", () => {
    const a = computeAttendance({
      shiftStart: vn("2026-09-02 10:00"),
      shiftEnd: vn("2026-09-02 14:00"),
      checkIn: vn("2026-09-02 10:00"),
      checkOut: vn("2026-09-02 14:00"),
    });
    const p = computePayslip({ payType: "hourly", hourlyRate: 25_000 }, [
      line({ attendance: a, dayType: "holiday" }),
    ]);
    expect(p.basePay).toBe(300_000);
  });

  it("phụ cấp, thưởng, phạt, làm tròn nghìn", () => {
    const a = computeAttendance(eveningShift());
    const p = computePayslip(
      { payType: "hourly", hourlyRate: 30_500 },
      [line({ attendance: a })],
      [
        { kind: "allowance", label: "Gửi xe", amount: 50_000 },
        { kind: "bonus", label: "Thưởng doanh số", amount: 100_000 },
        { kind: "penalty", label: "Làm vỡ ly", amount: 20_000 },
      ],
      {
        regularMultiplier: { normal: 1, weekend: 1, holiday: 3 },
        overtimeMultiplier: { normal: 1.5, weekend: 2, holiday: 3 },
        nightPremium: 0.3,
        nightOvertimeExtra: 0.2,
        netRoundingDown: 1000,
      },
    );
    // 183.000 + 9.150 + 50.000 + 100.000 − 20.000 = 322.150 → 322.000
    expect(p.gross).toBe(342_150);
    expect(p.net).toBe(322_000);
  });

  it("ca quên chấm ra chặn chốt lương", () => {
    const a = computeAttendance(eveningShift({ checkOut: null }));
    const p = computePayslip({ payType: "hourly", hourlyRate: 30_000 }, [line({ attendance: a })]);
    expect(p.blockers).toHaveLength(1);
  });
});

describe("computePayslip — giờ chuẩn ca, lương tháng, khấu trừ trễ", () => {
  it("lương ca 280.000đ / 6h chuẩn: đúng ví dụ thiết kế (đi trễ 12 phút = −9.333đ)", () => {
    const a = computeAttendance(eveningShift({ checkIn: vn("2026-11-16 17:12") }));
    const p = computePayslip({ payType: "per_shift", shiftRate: 280_000, standardShiftHours: 6 }, [line({ attendance: a })]);
    expect(p.scheduledBasePay).toBe(280_000);
    expect(p.lateDeduction).toBe(9_333);
    expect(p.basePay).toBe(270_667);
    expect(p.lateMinutes).toBe(12);
  });
  it("ca full 11h với lương ca 6h chuẩn → trả theo giờ (≈ 513.333đ)", () => {
    const a = computeAttendance({ shiftStart: vn("2026-11-16 10:00"), shiftEnd: vn("2026-11-16 22:00"), unpaidBreakMinutes: 60, checkIn: vn("2026-11-16 10:00"), checkOut: vn("2026-11-16 22:00") });
    const p = computePayslip({ payType: "per_shift", shiftRate: 280_000, standardShiftHours: 6 }, [line({ attendance: a })]);
    expect(p.basePay).toBe(513_333);
  });
  it("lương tháng 12tr: trừ 1 ngày nghỉ không lương, tăng ca theo giá giờ (12tr/26/8)", () => {
    const a = computeAttendance(eveningShift({ checkOut: vn("2026-11-16 23:45"), overtimeApproved: true }));
    const p = computePayslip({ payType: "monthly", monthlySalary: 12_000_000, unpaidLeaveDays: 1 }, [line({ attendance: a })]);
    // 12.000.000 − 461.538 = 11.538.462
    expect(p.basePay).toBe(11_538_462);
    // 45p × 57.692,3đ/h × 1.5 = 64.904
    expect(p.overtimePay).toBe(64_904);
  });
});

describe("computePayslip — đổi mức lương giữa kỳ theo ngày hiệu lực", () => {
  it("thử việc 22k/giờ, từ ngày đổi lên 25k: mỗi ca tính đúng mức của ngày đó", () => {
    const a = computeAttendance(eveningShift()); // 6h, có 1h đêm
    const p = computePayslip({ payType: "hourly", hourlyRate: 25_000 }, [
      line({ date: "2026-11-28", attendance: a, pay: { payType: "hourly", hourlyRate: 22_000 } }),
      line({ date: "2026-12-01", attendance: a, pay: { payType: "hourly", hourlyRate: 25_000 } }),
    ]);
    expect(p.lines[0].hourlyRate).toBe(22_000);
    expect(p.lines[1].hourlyRate).toBe(25_000);
    expect(p.basePay).toBe(22_000 * 6 + 25_000 * 6);
    expect(p.nightPay).toBe(Math.round(22_000 * 0.3) + Math.round(25_000 * 0.3));
  });

  it("không có lịch sử → dùng mức hiện tại của nhân viên", () => {
    const a = computeAttendance(eveningShift());
    const p = computePayslip({ payType: "hourly", hourlyRate: 25_000 }, [line({ attendance: a })]);
    expect(p.basePay).toBe(150_000);
  });

  it("lương tháng không bị ghi đè theo ca", () => {
    const a = computeAttendance(eveningShift());
    const p = computePayslip({ payType: "monthly", monthlySalary: 7_800_000 }, [line({ attendance: a, pay: { payType: "hourly", hourlyRate: 99_000 } })]);
    expect(p.lines[0].hourlyRate).toBe(37_500); // 7.8tr ÷ 26 ÷ 8
  });
});

describe("computePayslip — ở lại sau ca trong giới hạn 8 giờ/ngày", () => {
  const rules = { ...DEFAULT_PAY_RULES_FOR_TEST, normalDayMinutes: 480 };
  it("ca 6h + ở lại 45p (tổng < 8h) → tính lương giờ thường 25k, không nhân 150%", () => {
    const a = computeAttendance(eveningShift({ checkOut: vn("2026-11-16 23:50"), overtimeApproved: true }));
    const p = computePayslip({ payType: "hourly", hourlyRate: 25_000 }, [line({ attendance: a })], [], rules);
    expect(a.overtimeMinutes).toBe(45);
    expect(p.overtimePay).toBe(18_750); // 0.75h × 25.000 × 100%
    expect(p.nightPay).toBe(Math.round(25_000 * 0.3) + Math.round(25_000 * 0.75 * 0.3)); // chỉ phụ cấp đêm 30%, không cộng 20% tăng ca đêm
  });
  it("vượt 8h: phần vượt mới × 150%", () => {
    const a = { ...computeAttendance(eveningShift()), regularMinutes: 420, overtimeMinutes: 120, nightRegularMinutes: 0, nightOvertimeMinutes: 0 };
    const p = computePayslip({ payType: "hourly", hourlyRate: 30_000 }, [line({ attendance: a as any })], [], rules);
    // 60p trong giới hạn × 100% + 60p vượt × 150%
    expect(p.overtimePay).toBe(30_000 + 45_000);
  });
});

describe("Vào làm lại & lương giờ theo giờ thực tế", () => {
  it("ra ngoài 1 tiếng giữa ca rồi vào lại → trừ 1 tiếng", () => {
    const a = computeAttendance(eveningShift({ away: [{ from: vn("2026-11-16 19:00"), to: vn("2026-11-16 20:00") }] }));
    expect(a.regularMinutes).toBe(300);
  });

  it("về lúc hết ca, quay lại làm thêm → phần vắng không tính vào tăng ca", () => {
    const a = computeAttendance(
      eveningShift({ checkOut: vn("2026-11-17 01:00"), overtimeApproved: true, away: [{ from: vn("2026-11-16 23:00"), to: vn("2026-11-17 00:00") }] }),
      { lateGraceMinutes: 5, earlyLeaveGraceMinutes: 5, overtimeMinThresholdMinutes: 30, overtimeRoundingMinutes: 15, nightStartHour: 22, nightEndHour: 6 },
    );
    expect(a.regularMinutes).toBe(360);
    expect(a.overtimeMinutes).toBe(60);
  });

  it("lương giờ: vào trễ không hiện khoản trừ, chỉ trả giờ thực làm", () => {
    const a = computeAttendance(eveningShift({ checkIn: vn("2026-11-16 22:05") }));
    const p = computePayslip({ payType: "hourly", hourlyRate: 30_000 }, [line({ attendance: a })]);
    expect(a.regularMinutes).toBe(55);
    expect(p.lateDeduction).toBe(0);
    expect(p.scheduledBasePay).toBe(27_500);
    expect(p.net).toBe(27_500 + 27_500 * 0.3);
  });
});

describe("Rà soát: vào làm lại + tăng ca đã duyệt + nghỉ giữa ca + giờ đêm", () => {
  const R = { lateGraceMinutes: 5, earlyLeaveGraceMinutes: 5, overtimeMinThresholdMinutes: 30, overtimeRoundingMinutes: 15, nightStartHour: 22, nightEndHour: 6 };
  const shift = (a: string, b: string, over: Partial<ShiftInput> = {}): ShiftInput => ({ shiftStart: vn(a), shiftEnd: vn(b), checkIn: vn(a), checkOut: vn(b), ...over });

  it("tăng ca đã duyệt 120p (đã trừ 1h ra ngoài) → trả đủ 120p, không trừ 2 lần", () => {
    const a = computeAttendance(shift("2026-11-16 10:00", "2026-11-16 18:00", { checkOut: vn("2026-11-16 21:00"), away: [{ from: vn("2026-11-16 18:00"), to: vn("2026-11-16 19:00") }], approvedOvertimeMinutes: 120 }), R);
    expect(a.overtimeMinutes).toBe(120);
  });

  it("tăng ca đã duyệt nhưng giờ ra bị sửa về đúng giờ hết ca → không còn tăng ca", () => {
    const a = computeAttendance(shift("2026-11-16 10:00", "2026-11-16 18:00", { approvedOvertimeMinutes: 120 }), R);
    expect(a.overtimeMinutes).toBe(0);
  });

  it("ra ngoài 1h giữa ca có 60p nghỉ không lương → chỉ trừ 1h", () => {
    const a = computeAttendance(shift("2026-11-16 10:00", "2026-11-16 22:00", { unpaidBreakMinutes: 60, away: [{ from: vn("2026-11-16 14:00"), to: vn("2026-11-16 15:00") }] }), R);
    expect(a.regularMinutes).toBe(660);
  });

  it("ra ngoài trong giờ đêm → giờ đêm chỉ tính phần thực có mặt", () => {
    const a = computeAttendance(shift("2026-11-16 18:00", "2026-11-17 02:00", { away: [{ from: vn("2026-11-16 22:00"), to: vn("2026-11-17 01:00") }] }), R);
    expect(a.regularMinutes).toBe(300);
    expect(a.nightRegularMinutes).toBe(60);
  });
});
