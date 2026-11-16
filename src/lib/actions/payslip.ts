"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, managersOf, notify } from "@/lib/server/domain";
import { shortName } from "@/lib/format";

async function own(id: string, employeeId: string) {
  const { data } = await admin().from("payslips").select("id, employee_id, status, period_id, payroll_periods(period_start, branch_id)").eq("id", id).single();
  if (!data || data.employee_id !== employeeId) throw new ActionError("Không tìm thấy phiếu lương");
  return data as any;
}

export async function confirmPayslip(id: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    const p = await own(id, me.id);
    if (p.status !== "sent") throw new ActionError("Phiếu này không ở trạng thái chờ xác nhận");
    await admin().from("payslips").update({ status: "confirmed", confirmed_at: new Date().toISOString() }).eq("id", id);
    await audit(me.id, "payroll", `${me.fullName} xác nhận phiếu lương`);
  }, "Đã xác nhận phiếu lương");
}

export async function disputePayslip(_: unknown, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    const id = String(fd.get("id"));
    const category = String(fd.get("category") ?? "");
    const description = String(fd.get("description") ?? "").trim();
    if (!category) throw new ActionError("Chọn mục bị sai");
    if (description.length < 10) throw new ActionError("Mô tả tối thiểu 10 ký tự");
    const p = await own(id, me.id);
    if (!["sent", "confirmed"].includes(p.status)) throw new ActionError("Phiếu này không thể báo sai sót");
    const db = admin();
    await db.from("payslip_disputes").insert({ payslip_id: id, employee_id: me.id, category, description });
    await db.from("payslips").update({ status: "disputed", dispute_note: description }).eq("id", id);
    await notify(await managersOf(p.payroll_periods.branch_id, { ownersOnly: true }), { kind: "payslip", title: `${shortName(me.fullName)} báo sai sót phiếu lương`, body: `${category}: ${description.slice(0, 80)}`, link: "/chu-quan/khieu-nai" });
  }, "Đã gửi báo sai sót. Chủ quán sẽ phản hồi sớm.");
}

export async function cancelDispute(id: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    const p = await own(id, me.id);
    if (p.status !== "disputed") throw new ActionError("Không có khiếu nại đang mở");
    const db = admin();
    await db.from("payslip_disputes").update({ status: "cancelled" }).eq("payslip_id", id).eq("status", "open");
    await db.from("payslips").update({ status: "sent", dispute_note: null }).eq("id", id);
  }, "Đã huỷ báo sai sót");
}
