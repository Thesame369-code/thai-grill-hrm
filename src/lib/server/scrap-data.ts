import "server-only";
import { admin } from "@/lib/supabase/admin";

export interface ScrapIncome { id: string; date: string; amount: number; note: string | null; by: string | null; createdAt: string }
export interface ScrapPayout { id: string; date: string; amount: number; perPerson: number; note: string | null; by: string | null; createdAt: string; recipients: { id: string; name: string; amount: number }[] }
export interface ScrapFund { incomes: ScrapIncome[]; payouts: ScrapPayout[]; totalIn: number; totalOut: number; balance: number }

const sum = (xs: { amount: number }[]) => xs.reduce((t, x) => t + x.amount, 0);

/** Toàn bộ thu/chi của quỹ ve chai (mới nhất trước) + số dư. */
export async function scrapFund(branchId: string): Promise<ScrapFund> {
  const db = admin();
  const [{ data: ins }, { data: outs }] = await Promise.all([
    db.from("scrap_incomes").select("id, income_date, amount, note, created_at, creator:employees!scrap_incomes_created_by_fkey(full_name)").eq("branch_id", branchId).order("income_date", { ascending: false }).order("created_at", { ascending: false }).limit(5000),
    db.from("scrap_payouts").select("id, payout_date, amount, per_person, note, created_at, creator:employees!scrap_payouts_created_by_fkey(full_name), scrap_payout_recipients(amount, employees(id, full_name))").eq("branch_id", branchId).order("payout_date", { ascending: false }).order("created_at", { ascending: false }).limit(5000),
  ]);
  const incomes: ScrapIncome[] = ((ins ?? []) as any[]).map((r) => ({ id: r.id, date: r.income_date, amount: r.amount, note: r.note, by: r.creator?.full_name ?? null, createdAt: r.created_at }));
  const payouts: ScrapPayout[] = ((outs ?? []) as any[]).map((r) => ({
    id: r.id, date: r.payout_date, amount: r.amount, perPerson: r.per_person, note: r.note, by: r.creator?.full_name ?? null, createdAt: r.created_at,
    recipients: ((r.scrap_payout_recipients ?? []) as any[]).map((x) => ({ id: x.employees?.id, name: x.employees?.full_name ?? "—", amount: x.amount })).sort((a, b) => a.name.localeCompare(b.name, "vi")),
  }));
  const totalIn = sum(incomes), totalOut = sum(payouts);
  return { incomes, payouts, totalIn, totalOut, balance: totalIn - totalOut };
}

/** Chỉ số dư (cho ô ở trang chủ quản lý và kiểm tra trước khi chia). */
export async function scrapBalance(branchId: string): Promise<number> {
  const db = admin();
  const [{ data: ins }, { data: outs }] = await Promise.all([
    db.from("scrap_incomes").select("amount").eq("branch_id", branchId).limit(10000),
    db.from("scrap_payouts").select("amount").eq("branch_id", branchId).limit(10000),
  ]);
  return sum((ins ?? []) as any[]) - sum((outs ?? []) as any[]);
}
