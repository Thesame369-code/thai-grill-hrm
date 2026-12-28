import { describe, expect, it } from "vitest";
import { monthlyTotals, parseMoney, splitScrap } from "./scrap";

describe("splitScrap", () => {
  it("chia đều, làm tròn xuống nghìn, phần lẻ ở lại quỹ", () => {
    expect(splitScrap(550_000, 6)).toEqual({ perPerson: 91_000, total: 546_000, rest: 4_000 });
  });
  it("chia hết thì không dư", () => {
    expect(splitScrap(600_000, 4)).toEqual({ perPerson: 150_000, total: 600_000, rest: 0 });
  });
  it("1 người nhận hết phần tròn nghìn", () => {
    expect(splitScrap(1_100_500, 1)).toEqual({ perPerson: 1_100_000, total: 1_100_000, rest: 500 });
  });
  it("tiền quá ít so với số người → không chia được", () => {
    expect(splitScrap(5_000, 6)).toEqual({ perPerson: 0, total: 0, rest: 5_000 });
  });
  it("không có người / số tiền không hợp lệ", () => {
    expect(splitScrap(500_000, 0)).toEqual({ perPerson: 0, total: 0, rest: 500_000 });
    expect(splitScrap(NaN, 3)).toEqual({ perPerson: 0, total: 0, rest: 0 });
    expect(splitScrap(-10, 3)).toEqual({ perPerson: 0, total: 0, rest: 0 });
  });
  it("tổng chia không bao giờ vượt số tiền", () => {
    for (const [a, n] of [[999_999, 7], [1_234_567, 13], [10_000, 3]] as const) {
      const s = splitScrap(a, n);
      expect(s.total).toBeLessThanOrEqual(a);
      expect(s.total + s.rest).toBe(a);
      expect(s.perPerson % 1000).toBe(0);
    }
  });
});

describe("parseMoney", () => {
  it("nhận số có dấu chấm, phẩy, chữ đ", () => {
    expect(parseMoney("1.100.000")).toBe(1_100_000);
    expect(parseMoney("1,100,000đ")).toBe(1_100_000);
    expect(parseMoney(" 250000 ")).toBe(250_000);
  });
  it("từ chối chuỗi không phải số", () => {
    expect(parseMoney("")).toBeNaN();
    expect(parseMoney("abc")).toBeNaN();
    expect(parseMoney("-5000")).toBeNaN();
    expect(parseMoney("1e9")).toBeNaN();
  });
});

describe("monthlyTotals", () => {
  it("gom theo tháng, đủ các tháng trống, qua năm", () => {
    const rows = [
      { date: "2026-12-26", amount: 1_100_000 }, { date: "2026-12-02", amount: 100_000 },
      { date: "2026-11-10", amount: 500_000 }, { date: "2027-01-03", amount: 300_000 }, { date: "2026-05-01", amount: 999 },
    ];
    expect(monthlyTotals(rows, "2027-01-15", 4)).toEqual([
      { month: "2026-10", total: 0 }, { month: "2026-11", total: 500_000 }, { month: "2026-12", total: 1_200_000 }, { month: "2027-01", total: 300_000 },
    ]);
  });
});
