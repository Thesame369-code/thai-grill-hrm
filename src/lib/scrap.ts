// Quỹ ve chai — hàm thuần (dùng được ở cả client và server, có test).

/** Tiền chia cho mỗi người được làm tròn xuống bội số này (đồng) để dễ đưa tiền mặt. */
export const SCRAP_ROUND = 1000;

export interface ScrapSplit {
  /** Mỗi người nhận. */
  perPerson: number;
  /** Tổng thực chia = perPerson × số người. */
  total: number;
  /** Phần lẻ không chia hết, ở lại quỹ. */
  rest: number;
}

/** Chia đều `amount` cho `people` người, làm tròn xuống nghìn đồng; phần lẻ ở lại quỹ. */
export function splitScrap(amount: number, people: number): ScrapSplit {
  const a = Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0;
  const n = Number.isInteger(people) && people > 0 ? people : 0;
  if (!a || !n) return { perPerson: 0, total: 0, rest: a };
  const perPerson = Math.floor(a / n / SCRAP_ROUND) * SCRAP_ROUND;
  const total = perPerson * n;
  return { perPerson, total, rest: a - total };
}

/** "1.100.000", "1,100,000đ", "1100000" → 1100000. Không hợp lệ → NaN. */
export function parseMoney(raw: unknown): number {
  const s = String(raw ?? "").replace(/[\s.,đdĐD₫]/g, "");
  if (!/^\d{1,12}$/.test(s)) return NaN;
  return Number(s);
}

/** Tổng thu theo tháng cho `months` tháng gần nhất tính tới `today` (YYYY-MM-DD), cũ → mới. */
export function monthlyTotals(rows: { date: string; amount: number }[], today: string, months = 6): { month: string; total: number }[] {
  const out: { month: string; total: number }[] = [];
  let y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  for (let i = 0; i < months; i++) {
    out.unshift({ month: `${y}-${String(m).padStart(2, "0")}`, total: 0 });
    if (--m === 0) { m = 12; y--; }
  }
  const idx = new Map(out.map((o, i) => [o.month, i]));
  for (const r of rows) {
    const i = idx.get(r.date.slice(0, 7));
    if (i != null) out[i].total += r.amount;
  }
  return out;
}
