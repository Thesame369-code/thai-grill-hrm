"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, notify } from "@/lib/server/domain";
import { conflictFor } from "@/lib/server/schedule-data";
import { addDays, shiftInstants } from "@/lib/schedule";
import { ddmm, hhmm, shortName } from "@/lib/format";

const MANAGE = ["owner", "manager"] as const;

async function template(id: string) {
  const { data } = await admin().from("shift_templates").select("id, branch_id, name, start_time, end_time, unpaid_break_minutes, active").eq("id", id).single();
  if (!data) throw new ActionError("Không tìm thấy ca mẫu");
  return data;
}

export async function addToShift(employeeId: string, templateId: string, workDate: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const t = await template(templateId);
    const inst = shiftInstants(workDate, { startTime: t.start_time.slice(0, 5), endTime: t.end_time.slice(0, 5) });
    const c = await conflictFor(employeeId, workDate, inst.startsAt, inst.endsAt);
    if (c) throw new ActionError(c);
    const { error } = await admin().from("schedules").insert({
      employee_id: employeeId, branch_id: t.branch_id, shift_template_id: t.id, work_date: workDate,
      starts_at: inst.startsAt, ends_at: inst.endsAt, unpaid_break_minutes: t.unpaid_break_minutes, status: "approved", created_by: me.id,
    });
    if (error) throw new ActionError(error.code === "23P01" ? "Người này đã có ca trùng giờ" : "Không lưu được lịch");
    const { data: e } = await admin().from("employees").select("full_name").eq("id", employeeId).single();
    await notify(employeeId, { kind: "shift", title: `Bạn được xếp ${t.name} ${ddmm(workDate)}`, body: `${hhmm(inst.startsAt)} – ${hhmm(inst.endsAt)}`, link: `/lich?d=${workDate}` });
    await audit(me.id, "schedule", `Xếp ${e?.full_name} vào ${t.name} ${ddmm(workDate)}`);
  }, "Đã thêm vào ca");
}

export async function removeFromShift(scheduleId: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const db = admin();
    const { data: s } = await db.from("schedules").select("id, employee_id, work_date, starts_at, shift_templates(name), employees!schedules_employee_id_fkey(full_name)").eq("id", scheduleId).single();
    if (!s) throw new ActionError("Không tìm thấy ca");
    const { data: a } = await db.from("attendance").select("id").eq("schedule_id", scheduleId).not("check_in", "is", null).maybeSingle();
    if (a) throw new ActionError("Ca đã có chấm công, không thể bỏ khỏi lịch");
    await db.from("schedules").update({ status: "cancelled" }).eq("id", scheduleId);
    await notify(s.employee_id, { kind: "shift", title: `Lịch thay đổi: bạn được bỏ khỏi ${(s as any).shift_templates?.name} ${ddmm(s.work_date)}`, link: `/lich?d=${s.work_date}` });
    await audit(me.id, "schedule", `Bỏ ${(s as any).employees?.full_name} khỏi ${(s as any).shift_templates?.name} ${ddmm(s.work_date)}`);
  }, "Đã bỏ khỏi ca");
}

export async function decideRegistered(scheduleId: string, approve: boolean): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const db = admin();
    const { data: s } = await db.from("schedules").select("id, employee_id, work_date, status, shift_templates(name)").eq("id", scheduleId).single();
    if (!s || s.status !== "registered") throw new ActionError("Yêu cầu không còn chờ duyệt");
    await db.from("schedules").update({ status: approve ? "approved" : "cancelled" }).eq("id", scheduleId);
    await notify(s.employee_id, { kind: "shift", title: `${approve ? "Đã duyệt" : "Không duyệt"} đăng ký ${(s as any).shift_templates?.name} ${ddmm(s.work_date)}`, link: `/lich?d=${s.work_date}` });
    await audit(me.id, "schedule", `${approve ? "Duyệt" : "Từ chối"} đăng ký ca ${ddmm(s.work_date)}`);
  }, approve ? "Đã duyệt" : "Đã từ chối");
}

export async function copyWeek(fromMonday: string, toMonday: string, notifyStaff: boolean): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const db = admin();
    const offset = Math.round((Date.parse(toMonday) - Date.parse(fromMonday)) / 86400000);
    const [{ data: src }, { data: leaves }] = await Promise.all([
      db.from("schedules").select("employee_id, branch_id, shift_template_id, work_date, unpaid_break_minutes, shift_templates(start_time, end_time, active)").eq("branch_id", me.branchId).eq("status", "approved").gte("work_date", fromMonday).lte("work_date", addDays(fromMonday, 6)),
      db.from("leave_requests").select("employee_id, from_date, to_date").eq("status", "approved").lte("from_date", addDays(toMonday, 6)).gte("to_date", toMonday),
    ]);
    let added = 0, skipped = 0;
    const people = new Set<string>();
    for (const s of (src ?? []) as any[]) {
      const d = addDays(s.work_date, offset);
      if (!s.shift_templates?.active || (leaves ?? []).some((l) => l.employee_id === s.employee_id && l.from_date <= d && l.to_date >= d)) { skipped++; continue; }
      const inst = shiftInstants(d, { startTime: s.shift_templates.start_time.slice(0, 5), endTime: s.shift_templates.end_time.slice(0, 5) });
      const { error } = await db.from("schedules").insert({ employee_id: s.employee_id, branch_id: s.branch_id, shift_template_id: s.shift_template_id, work_date: d, starts_at: inst.startsAt, ends_at: inst.endsAt, unpaid_break_minutes: s.unpaid_break_minutes, status: "approved", created_by: me.id });
      if (error) skipped++;
      else { added++; people.add(s.employee_id); }
    }
    if (notifyStaff && people.size) await notify([...people], { kind: "shift", title: `Lịch tuần ${ddmm(toMonday)} – ${ddmm(addDays(toMonday, 6))} đã có`, body: "Mở Lịch ca để xem ca của bạn", link: `/lich?w=${toMonday}` });
    await audit(me.id, "schedule", `Copy lịch tuần ${ddmm(fromMonday)} → ${ddmm(toMonday)}`, `${added} ca mới, bỏ qua ${skipped}`);
    return { added, skipped, people: people.size };
  }, undefined);
}

/** Nhân viên tự đăng ký ca (chờ quản lý duyệt). */
export async function registerShift(templateId: string, workDate: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    const t = await template(templateId);
    const inst = shiftInstants(workDate, { startTime: t.start_time.slice(0, 5), endTime: t.end_time.slice(0, 5) });
    if (Date.parse(inst.startsAt) < Date.now()) throw new ActionError("Ca đã bắt đầu");
    const c = await conflictFor(me.id, workDate, inst.startsAt, inst.endsAt);
    if (c) throw new ActionError(c);
    const { error } = await admin().from("schedules").insert({ employee_id: me.id, branch_id: t.branch_id, shift_template_id: t.id, work_date: workDate, starts_at: inst.startsAt, ends_at: inst.endsAt, unpaid_break_minutes: t.unpaid_break_minutes, status: "registered", created_by: me.id });
    if (error) throw new ActionError("Không đăng ký được");
    await audit(me.id, "schedule", `${shortName(me.fullName)} đăng ký ${t.name} ${ddmm(workDate)}`);
  }, "Đã đăng ký · chờ quản lý duyệt");
}

/**
 * Xếp nhanh trên bảng tuần: đặt ca của 1 người trong 1 ngày (thay ca cũ), hoặc null = nghỉ.
 * Không gửi thông báo từng ô (tránh spam khi xếp cả tuần) — dùng notifyWeek sau khi xếp xong.
 */
export async function setDayShift(employeeId: string, workDate: string, templateId: string | null): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) throw new ActionError("Ngày không hợp lệ");
    const db = admin();
    const { data: existing } = await db.from("schedules").select("id, shift_template_id, attendance(check_in)").eq("employee_id", employeeId).eq("work_date", workDate).neq("status", "cancelled");
    const rows = (existing ?? []) as any[];
    if (templateId && rows.length === 1 && rows[0].shift_template_id === templateId) return;
    if (rows.some((r) => r.attendance?.[0]?.check_in)) throw new ActionError("Ngày này người đó đã chấm công, không đổi ca được");
    const t = templateId ? await template(templateId) : null;
    if (t && t.branch_id !== me.branchId) throw new ActionError("Ca mẫu không thuộc quán");
    if (rows.length) await db.from("schedules").update({ status: "cancelled" }).in("id", rows.map((r) => r.id));
    if (t) {
      const inst = shiftInstants(workDate, { startTime: t.start_time.slice(0, 5), endTime: t.end_time.slice(0, 5) });
      const c = await conflictFor(employeeId, workDate, inst.startsAt, inst.endsAt);
      const fail = async (msg: string) => {
        if (rows.length) await db.from("schedules").update({ status: "approved" }).in("id", rows.map((r) => r.id)); // hoàn tác
        throw new ActionError(msg);
      };
      if (c) await fail(c);
      const { error } = await db.from("schedules").insert({ employee_id: employeeId, branch_id: t.branch_id, shift_template_id: t.id, work_date: workDate, starts_at: inst.startsAt, ends_at: inst.endsAt, unpaid_break_minutes: t.unpaid_break_minutes, status: "approved", created_by: me.id });
      if (error) await fail(error.code === "23P01" ? "Trùng giờ với ca khác của người này" : "Không lưu được lịch");
    }
  });
}

/** Báo lịch tuần cho mọi người có ca (sau khi xếp xong trên bảng). */
export async function notifyWeek(monday: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const { data } = await admin().from("schedules").select("employee_id").eq("branch_id", me.branchId).eq("status", "approved").gte("work_date", monday).lte("work_date", addDays(monday, 6));
    const ids = [...new Set((data ?? []).map((r) => r.employee_id))];
    if (!ids.length) throw new ActionError("Tuần này chưa xếp ca cho ai");
    await notify(ids, { kind: "shift", title: `Lịch tuần ${ddmm(monday)} – ${ddmm(addDays(monday, 6))} đã có`, body: "Mở Lịch ca để xem ca của bạn", link: `/lich?w=${monday}&v=tuan` });
    await audit(me.id, "schedule", `Báo lịch tuần ${ddmm(monday)} cho ${ids.length} người`);
  }, "Đã gửi thông báo lịch tuần");
}
