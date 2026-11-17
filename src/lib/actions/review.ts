"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, getBranch, notify } from "@/lib/server/domain";
import { ddmm, hhmm, minutesLong, shortName } from "@/lib/format";

const MANAGE = ["owner", "manager"] as const;

async function loadAtt(id: string, branchId: string) {
  const { data } = await admin().from("attendance").select("id, employee_id, branch_id, schedule_id, check_in, check_out, ot_status, ot_requested_minutes, employees!attendance_employee_id_fkey(full_name), schedules(work_date, starts_at, ends_at, shift_templates(name))").eq("id", id).single();
  if (!data || data.branch_id !== branchId) throw new ActionError("Không tìm thấy bản chấm công");
  return data as any;
}

/** Duyệt tăng ca với số phút (có thể ít hơn đề nghị). */
export async function approveOT(id: string, minutes: number, note?: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const a = await loadAtt(id, me.branchId);
    if (a.ot_status !== "pending") throw new ActionError("Yêu cầu tăng ca đã được xử lý");
    const b = await getBranch(me.branchId);
    const max = a.ot_requested_minutes ?? 0;
    const m = Math.floor(Math.min(Math.max(0, minutes), max) / b.ot_rounding_minutes) * b.ot_rounding_minutes;
    if (m < b.ot_min_minutes) throw new ActionError(`Tăng ca tối thiểu ${b.ot_min_minutes} phút`);
    await admin().from("attendance").update({ ot_status: "approved", ot_approved_minutes: m, reviewed_by: me.id, reviewed_at: new Date().toISOString() }).eq("id", id);
    const name = a.schedules?.shift_templates?.name ?? "Ca";
    await notify(a.employee_id, { kind: "attendance", title: `Đã duyệt tăng ca ${minutesLong(m)}`, body: `${name} ${ddmm(a.schedules.work_date)}${m < max ? ` · đề nghị ${minutesLong(max)}` : ""}${note ? ` · ${note}` : ""}`, link: "/cham-cong/lich-su" });
    await audit(me.id, "attendance", `Duyệt tăng ca ${a.employees.full_name} ${minutesLong(m)}`, `${name} ${ddmm(a.schedules.work_date)}`);
  }, "Đã duyệt tăng ca");
}

export async function rejectOT(id: string, reason: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    if (reason.trim().length < 3) throw new ActionError("Nhập lý do từ chối");
    const a = await loadAtt(id, me.branchId);
    if (a.ot_status !== "pending") throw new ActionError("Yêu cầu tăng ca đã được xử lý");
    await admin().from("attendance").update({ ot_status: "rejected", ot_approved_minutes: 0, reject_reason: reason.trim() }).eq("id", id);
    await notify(a.employee_id, { kind: "attendance", title: "Tăng ca không được duyệt", body: reason.trim(), link: "/cham-cong/lich-su" });
    await audit(me.id, "attendance", `Từ chối tăng ca ${a.employees.full_name}`, reason.trim());
  }, "Đã từ chối tăng ca");
}

export async function decideMissedPunch(id: string, approve: boolean, note?: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const db = admin();
    const { data: mp } = await db.from("missed_punches").select("id, attendance_id, employee_id, kind, requested_at, status").eq("id", id).single();
    if (!mp || mp.status !== "pending") throw new ActionError("Yêu cầu đã được xử lý");
    if (!approve && (note ?? "").trim().length < 3) throw new ActionError("Nhập lý do từ chối");
    const a = await loadAtt(mp.attendance_id, me.branchId);
    if (approve) {
      const patch: Record<string, unknown> = { method: "manual", status: "approved", reviewed_by: me.id, reviewed_at: new Date().toISOString() };
      if (mp.kind === "check_out") patch.check_out = mp.requested_at;
      else {
        const b = await getBranch(me.branchId);
        const late = Math.round((Date.parse(mp.requested_at) - Date.parse(a.schedules.starts_at)) / 60000);
        patch.check_in = mp.requested_at;
        patch.late_minutes = late > b.late_grace_minutes ? late : 0;
      }
      const { error } = await db.from("attendance").update(patch).eq("id", a.id);
      if (error) throw new ActionError("Không cập nhật được bảng công");
    }
    await db.from("missed_punches").update({ status: approve ? "approved" : "rejected", decided_by: me.id, decided_at: new Date().toISOString(), decision_note: note?.trim() || null }).eq("id", id);
    const what = `${mp.kind === "check_out" ? "giờ ra" : "giờ vào"} ${hhmm(mp.requested_at)} · ${a.schedules.shift_templates?.name} ${ddmm(a.schedules.work_date)}`;
    await notify(mp.employee_id, { kind: "attendance", title: approve ? "Chấm công bù đã được duyệt" : "Chấm công bù bị từ chối", body: approve ? what : `${what} · ${note}`, link: "/cham-cong/lich-su" });
    await audit(me.id, "attendance", `${approve ? "Duyệt" : "Từ chối"} chấm công bù ${a.employees.full_name}`, what);
  }, approve ? "Đã duyệt chấm công bù" : "Đã từ chối");
}

export async function reviewSelfie(id: string, verdict: "valid" | "suspicious", reason?: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const a = await loadAtt(id, me.branchId);
    if (verdict === "suspicious" && (reason ?? "").trim().length < 3) throw new ActionError("Nhập lý do nghi vấn");
    await admin().from("attendance").update({ selfie_review: verdict, reject_reason: verdict === "suspicious" ? reason!.trim() : null, status: verdict === "suspicious" ? "rejected" : "approved", reviewed_by: me.id, reviewed_at: new Date().toISOString() }).eq("id", id);
    if (verdict === "suspicious") await notify(a.employee_id, { kind: "attendance", title: `Chấm công ${ddmm(a.schedules.work_date)} bị đánh dấu nghi vấn`, body: `${reason}. Liên hệ quản lý nếu có nhầm lẫn.`, link: "/cham-cong/lich-su" });
    await audit(me.id, "attendance", `${verdict === "valid" ? "Xác nhận" : "Đánh dấu nghi vấn"} selfie ${shortName(a.employees.full_name)} ${ddmm(a.schedules.work_date)}`, reason);
  }, verdict === "valid" ? "Đã xác nhận hợp lệ" : "Đã đánh dấu nghi vấn");
}
