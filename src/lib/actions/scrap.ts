"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, notify } from "@/lib/server/domain";
import { scrapBalance } from "@/lib/server/scrap-data";
import { parseMoney, splitScrap } from "@/lib/scrap";
import { vnd } from "@/lib/format";
import { todayVN } from "@/lib/schedule";

const MANAGE = ["owner", "manager"] as const;
const MAX = 1_000_000_000;
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function readDate(fd: FormData, key: string): string {
  const d = String(fd.get(key) ?? "") || todayVN();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(Date.parse(d + "T00:00:00Z"))) throw new ActionError("Ngày không hợp lệ");
  if (d > todayVN()) throw new ActionError("Không ghi trước cho ngày chưa tới");
  return d;
}

/** Ghi một phiếu thu tiền bán ve chai vào quỹ. */
export async function addScrapIncome(_: unknown, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const date = readDate(fd, "income_date");
    const amount = parseMoney(fd.get("amount"));
    if (!Number.isFinite(amount) || amount <= 0) throw new ActionError("Nhập số tiền thu");
    if (amount > MAX) throw new ActionError("Số tiền quá lớn");
    const note = String(fd.get("note") ?? "").trim().slice(0, 200) || null;
    const { error } = await admin().from("scrap_incomes").insert({ branch_id: me.branchId, income_date: date, amount, note, created_by: me.id });
    if (error) throw new ActionError("Không lưu được phiếu thu");
    await audit(me.id, "fund", `Thu ve chai ${vnd(amount)}`, `Ngày ${dm(date)}${note ? ` · ${note}` : ""}`);
  }, "Đã ghi thu vào quỹ");
}

/** Xoá phiếu thu ghi nhầm — chỉ chủ quán, và không được làm quỹ âm. */
export async function deleteScrapIncome(id: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor(["owner"]);
    const db = admin();
    const { data: row } = await db.from("scrap_incomes").select("id, amount, income_date").eq("id", id).eq("branch_id", me.branchId).maybeSingle();
    if (!row) throw new ActionError("Không tìm thấy phiếu thu");
    if ((await scrapBalance(me.branchId)) - row.amount < 0) throw new ActionError("Tiền này đã được chia rồi — xoá sẽ làm quỹ âm. Hãy xoá lần chia trước.");
    const { error } = await db.from("scrap_incomes").delete().eq("id", id).eq("branch_id", me.branchId);
    if (error) throw new ActionError("Không xoá được");
    await audit(me.id, "fund", `Xoá phiếu thu ve chai ${vnd(row.amount)}`, `Ngày ${dm(row.income_date)}`);
  }, "Đã xoá phiếu thu");
}

/**
 * Chia quỹ cho những người được chọn: chia đều, làm tròn xuống nghìn đồng, phần lẻ ở lại quỹ.
 * Số tiền mỗi người luôn tính lại ở server (không tin số từ trình duyệt).
 */
export async function payoutScrap(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const date = readDate(fd, "payout_date");
    const want = parseMoney(fd.get("amount"));
    if (!Number.isFinite(want) || want <= 0) throw new ActionError("Nhập số tiền muốn chia");
    const ids = [...new Set(fd.getAll("recipients").map(String).filter(Boolean))];
    if (!ids.length) throw new ActionError("Chọn ít nhất 1 người nhận");
    const note = String(fd.get("note") ?? "").trim().slice(0, 200) || null;

    const db = admin();
    const { data: emps } = await db.from("employees").select("id, full_name, employee_branches!inner(branch_id)").in("id", ids).eq("status", "active").eq("employee_branches.branch_id", me.branchId);
    if ((emps ?? []).length !== ids.length) throw new ActionError("Có người nhận không còn làm ở quán, hãy chọn lại");

    const balance = await scrapBalance(me.branchId);
    if (want > balance) throw new ActionError(`Quỹ chỉ còn ${vnd(balance)}`);
    const s = splitScrap(want, ids.length);
    if (s.perPerson <= 0) throw new ActionError("Số tiền quá ít để chia cho từng ấy người");

    const { data: p, error } = await db.from("scrap_payouts").insert({ branch_id: me.branchId, payout_date: date, amount: s.total, per_person: s.perPerson, note, created_by: me.id }).select("id").single();
    if (error || !p) throw new ActionError("Không lưu được lần chia");
    const { error: e2 } = await db.from("scrap_payout_recipients").insert(ids.map((employee_id) => ({ payout_id: p.id, employee_id, amount: s.perPerson })));
    if (e2) {
      await db.from("scrap_payouts").delete().eq("id", p.id); // không để lần chia thiếu người nhận
      throw new ActionError("Không lưu được danh sách người nhận");
    }
    await notify(ids, { kind: "system", title: `Bạn được chia ${vnd(s.perPerson)} tiền ve chai`, body: `Chia ngày ${dm(date)} cho ${ids.length} người${note ? ` · ${note}` : ""}` });
    await audit(me.id, "fund", `Chia quỹ ve chai ${vnd(s.total)}`, `${ids.length} người · ${vnd(s.perPerson)}/người · ${(emps ?? []).map((e: any) => e.full_name).join(", ")}`);
    return { redirect: "/quan-ly/ve-chai" };
  }, "Đã chia quỹ");
}

/** Xoá một lần chia ghi nhầm (tiền trở lại quỹ) — chỉ chủ quán. */
export async function deleteScrapPayout(id: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor(["owner"]);
    const db = admin();
    const { data: row } = await db.from("scrap_payouts").select("id, amount, payout_date").eq("id", id).eq("branch_id", me.branchId).maybeSingle();
    if (!row) throw new ActionError("Không tìm thấy lần chia");
    const { error } = await db.from("scrap_payouts").delete().eq("id", id).eq("branch_id", me.branchId);
    if (error) throw new ActionError("Không xoá được");
    await audit(me.id, "fund", `Xoá lần chia ve chai ${vnd(row.amount)}`, `Ngày ${dm(row.payout_date)} · tiền trở lại quỹ`);
  }, "Đã xoá lần chia, tiền trở lại quỹ");
}
