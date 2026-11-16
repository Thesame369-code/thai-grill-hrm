"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, notify } from "@/lib/server/domain";
import { blockers, previewPayroll } from "@/lib/server/payroll-data";
import { addDays } from "@/lib/schedule";
import { vnd } from "@/lib/format";

const OWNER = ["owner"] as const;
const monthLbl = (d: string) => `T${Number(d.slice(5, 7))}/${d.slice(0, 4)}`;

async function draftPeriod(id: string, branchId: string) {
  const { data } = await admin().from("payroll_periods").select("*").eq("id", id).eq("branch_id", branchId).single();
  if (!data) throw new ActionError("Không tìm thấy kỳ lương");
  return data;
}

export async function addComponent(_: unknown, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...OWNER]);
    const p = await draftPeriod(String(fd.get("period_id")), me.branchId);
    if (p.status !== "draft") throw new ActionError("Kỳ đã chốt, không thể thêm khoản");
    const kind = String(fd.get("kind"));
    if (!["allowance", "bonus", "penalty", "deduction"].includes(kind)) throw new ActionError("Loại khoản không hợp lệ");
    const amount = Number(String(fd.get("amount") ?? "").replace(/\D/g, ""));
    const label = String(fd.get("label") ?? "").trim();
    if (!amount || !label) throw new ActionError("Nhập tên khoản và số tiền");
    const employeeId = String(fd.get("employee_id"));
    await admin().from("pay_components").insert({ period_id: p.id, employee_id: employeeId, kind, label, amount });
    await audit(me.id, "payroll", `Thêm ${label} ${vnd(amount)}`, monthLbl(p.period_start));
  }, "Đã thêm khoản");
}

export async function removeComponent(id: string): Promise<ActionResult> {
  return run(async () => {
    await actor([...OWNER]);
    const { error } = await admin().from("pay_components").delete().eq("id", id);
    if (error) throw new ActionError("Kỳ đã chốt, không thể xoá");
  }, "Đã xoá khoản");
}

/** Chốt kỳ: tạo phiếu lương cho từng người, gửi & thông báo (14.3 → 14.4). */
export async function lockPeriod(periodId: string): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...OWNER]);
    const db = admin();
    const p = await draftPeriod(periodId, me.branchId);
    if (p.status !== "draft") throw new ActionError("Kỳ này đã chốt");
    const bl = await blockers(me.branchId, p.period_start, p.period_end);
    if (bl.length) throw new ActionError(`Còn ${bl.map((b) => `${b.count} ${b.label}`).join(", ")}`);
    const { rows, total, branch } = await previewPayroll(me.branchId, p);
    const now = new Date().toISOString();
    const payout = addDays(addDays(p.period_end, 1), branch.payday_of_month - 1);
    await db.from("payslips").delete().eq("period_id", p.id);
    const { error } = await db.from("payslips").insert(rows.map(({ emp, built }) => {
      const s = built.payslip;
      return {
        period_id: p.id, employee_id: emp.id,
        total_regular_minutes: s.totalRegularMinutes, total_overtime_minutes: s.totalOvertimeMinutes, total_night_minutes: s.totalNightMinutes,
        base_pay: s.basePay, overtime_pay: s.overtimePay, night_pay: s.nightPay, allowances: s.allowances, bonuses: s.bonuses, penalties: s.penalties, deductions: s.deductions, gross: s.gross, net: s.net,
        detail: { scheduledBasePay: s.scheduledBasePay, lateDeduction: s.lateDeduction, lateMinutes: s.lateMinutes, lateCount: s.lateCount, workedShifts: s.workedShifts, absentCount: s.absentCount, unpaidLeaveDays: built.unpaidLeaveDays, components: built.components, lines: built.shifts.map((x) => ({ ...x.line, scheduleId: x.schedule.id, checkIn: x.attendance?.check_in ?? null, checkOut: x.attendance?.check_out ?? null, late: x.result.lateMinutes, isLate: x.result.isLate })) },
        status: "sent", sent_at: now, payout_expected: payout,
      };
    }));
    if (error) throw new ActionError("Không tạo được phiếu lương: " + error.message);
    await db.from("payroll_periods").update({ status: "locked", locked_at: now, locked_by: me.id, total_net: total, payslip_count: rows.length, rules: { branch } }).eq("id", p.id);
    await notify(rows.map((r) => r.emp.id), { kind: "payslip", title: `Phiếu lương ${monthLbl(p.period_start)} đã sẵn sàng`, body: `Xem và xác nhận trước ngày ${payout.slice(8, 10)}/${payout.slice(5, 7)}`, link: "/phieu-luong" });
    await audit(me.id, "payroll", `Chốt lương ${monthLbl(p.period_start)}`, `${rows.length} phiếu · tổng ${vnd(total)}`);
    return { redirect: `/chu-quan/chot-luong?ky=${p.id}&toast=${encodeURIComponent(`Đã chốt & gửi ${rows.length} phiếu lương`)}` };
  });
}

export async function markPaid(periodId: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...OWNER]);
    const db = admin();
    const p = await draftPeriod(periodId, me.branchId);
    if (p.status !== "locked") throw new ActionError("Chỉ đánh dấu đã trả cho kỳ đã chốt");
    const { count } = await db.from("payslip_disputes").select("id, payslips!inner(period_id)", { count: "exact", head: true }).eq("status", "open").eq("payslips.period_id", p.id);
    if (count) throw new ActionError(`Còn ${count} khiếu nại chưa xử lý`);
    const now = new Date().toISOString();
    const { data: slips } = await db.from("payslips").update({ status: "paid", paid_at: now }).eq("period_id", p.id).select("employee_id");
    await db.from("payroll_periods").update({ status: "paid" }).eq("id", p.id);
    await notify((slips ?? []).map((s) => s.employee_id), { kind: "payslip", title: `Lương ${monthLbl(p.period_start)} đã được chuyển khoản`, link: "/phieu-luong" });
    await audit(me.id, "payroll", `Đánh dấu đã trả lương ${monthLbl(p.period_start)}`);
  }, "Đã đánh dấu đã trả lương");
}

/** Xử lý khiếu nại (14.6): chấp nhận kèm điều chỉnh, hoặc giữ nguyên. */
export async function resolveDispute(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...OWNER]);
    const db = admin();
    const id = String(fd.get("id"));
    const accept = fd.get("decision") === "accept";
    const response = String(fd.get("response") ?? "").trim();
    const sign = fd.get("sign") === "-" ? -1 : 1;
    const adj = accept ? sign * Number(String(fd.get("adjustment") ?? "").replace(/\D/g, "") || 0) : 0;
    if (response.length < 5) throw new ActionError("Nhập phản hồi cho nhân viên");
    const { data: d } = await db.from("payslip_disputes").select("id, status, employee_id, payslip_id, payslips(id, net, gross, bonuses, deductions, detail, payroll_periods(period_start))").eq("id", id).single();
    if (!d || d.status !== "open") throw new ActionError("Khiếu nại đã được xử lý");
    const s = (d as any).payslips;
    const patch: Record<string, unknown> = { status: "sent", sent_at: new Date().toISOString(), confirmed_at: null };
    if (adj) {
      const comp = { kind: adj > 0 ? "bonus" : "deduction", label: "Điều chỉnh sau khiếu nại", amount: Math.abs(adj) };
      Object.assign(patch, { net: s.net + adj, gross: s.gross + (adj > 0 ? adj : 0), bonuses: s.bonuses + (adj > 0 ? adj : 0), deductions: s.deductions + (adj < 0 ? -adj : 0), detail: { ...s.detail, components: [...(s.detail?.components ?? []), comp] } });
    }
    await db.from("payslips").update(patch).eq("id", s.id);
    await db.from("payslip_disputes").update({ status: accept ? "accepted" : "rejected", response, adjustment_amount: adj || null, resolved_by: me.id, resolved_at: new Date().toISOString() }).eq("id", id);
    await notify(d.employee_id, { kind: "payslip", title: accept ? `Khiếu nại lương được chấp nhận${adj ? ` · ${adj > 0 ? "+" : "−"}${vnd(Math.abs(adj))}` : ""}` : "Khiếu nại lương: giữ nguyên", body: response, link: `/phieu-luong/${s.id}` });
    await audit(me.id, "payroll", `${accept ? "Chấp nhận" : "Từ chối"} khiếu nại lương`, adj ? `Điều chỉnh ${vnd(adj)}` : response);
    return { redirect: `/chu-quan/khieu-nai?toast=${encodeURIComponent("Đã phản hồi khiếu nại")}` };
  });
}
