"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, getBranch, notify } from "@/lib/server/domain";
import { ddmm, hhmm, minutesLong, shortName } from "@/lib/format";

const MANAGE = ["owner", "manager"] as const;

/** Bản chấm công trong chi nhánh. Quản lý không tự duyệt công của mình hay của quản lý khác — chỉ chủ quán. */
async function loadAtt(id: string, me: { id: string; role: string; branchId: string }) {
  const { data } = await admin().from("attendance").select("id, employee_id, branch_id, schedule_id, check_in, check_out, ot_status, ot_requested_minutes, employees!attendance_employee_id_fkey(full_name, role), schedules(work_date, starts_at, ends_at, shift_templates(name))").eq("id", id).single();
  if (!data || data.branch_id !== me.branchId) throw new ActionError("Không tìm thấy bản chấm công");
  const d = data as any;
  if (me.role !== "owner" && (d.employee_id === me.id || d.employees?.role !== "staff")) throw new ActionError("Công của quản lý do chủ quán duyệt");
  return d;
}

/** Duyệt tăng ca với số phút (có thể ít hơn đề nghị). */
export async function approveOT(id: string, minutes: number, note?: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const a = await loadAtt(id, me);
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
    const a = await loadAtt(id, me);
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
    const a = await loadAtt(mp.attendance_id, me);
    if (approve) {
      const patch: Record<string, unknown> = { method: "manual", status: "approved", reviewed_by: me.id, reviewed_at: new Date().toISOString() };
      if (mp.kind === "check_out") patch.check_out = mp.requested_at;
      else {
        const b = await getBranch(me.branchId);
        if (a.check_in && Date.parse(a.check_in) <= Date.parse(mp.requested_at)) throw new ActionError(`Nhân viên đã chấm vào lúc ${hhmm(a.check_in)} — yêu cầu này không còn cần`);
        const late = Math.max(0, Math.floor((Date.parse(mp.requested_at) - Date.parse(a.schedules.starts_at)) / 60000));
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
    const a = await loadAtt(id, me);
    if (verdict === "suspicious" && (reason ?? "").trim().length < 3) throw new ActionError("Nhập lý do nghi vấn");
    await admin().from("attendance").update({ selfie_review: verdict, reject_reason: verdict === "suspicious" ? reason!.trim() : null, status: verdict === "suspicious" ? "rejected" : "approved", reviewed_by: me.id, reviewed_at: new Date().toISOString() }).eq("id", id);
    if (verdict === "suspicious") await notify(a.employee_id, { kind: "attendance", title: `Chấm công ${ddmm(a.schedules.work_date)} bị đánh dấu nghi vấn`, body: `${reason}. Liên hệ quản lý nếu có nhầm lẫn.`, link: "/cham-cong/lich-su" });
    await audit(me.id, "attendance", `${verdict === "valid" ? "Xác nhận" : "Đánh dấu nghi vấn"} selfie ${shortName(a.employees.full_name)} ${ddmm(a.schedules.work_date)}`, reason);
  }, verdict === "valid" ? "Đã xác nhận hợp lệ" : "Đã đánh dấu nghi vấn");
}

/**
 * Quản lý chấm công hộ (nhân viên quên chấm / không chấm được).
 * Chưa có ca trong lịch → tự xếp ca. Giờ vào sau giờ bắt đầu ca (quá thời gian cho phép) → ghi nhận ĐI TRỄ.
 */
export async function manualAttendance(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor(["owner", "manager"]);
    const db = admin();
    const employeeId = String(fd.get("employee_id") || "");
    const date = String(fd.get("date") || "");
    const templateId = String(fd.get("template_id") || "");
    const tin = String(fd.get("time_in") || ""), tout = String(fd.get("time_out") || "");
    const note = String(fd.get("note") ?? "").trim().slice(0, 200);
    if (!employeeId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !templateId) throw new ActionError("Chọn nhân viên, ngày và ca");
    if (!/^\d{2}:\d{2}$/.test(tin)) throw new ActionError("Nhập giờ vào");
    if (tout && !/^\d{2}:\d{2}$/.test(tout)) throw new ActionError("Giờ ra chưa hợp lệ");
    const [{ data: emp }, { data: t }, branch] = await Promise.all([
      db.from("employees").select("id, full_name, role, status, employee_branches!inner(branch_id)").eq("id", employeeId).eq("employee_branches.branch_id", me.branchId).maybeSingle(),
      db.from("shift_templates").select("id, branch_id, name, start_time, end_time, unpaid_break_minutes").eq("id", templateId).single(),
      getBranch(me.branchId),
    ]);
    if (!emp || emp.status !== "active") throw new ActionError("Không tìm thấy nhân viên đang làm");
    if (me.role !== "owner" && emp.role !== "staff") throw new ActionError("Chỉ chủ quán chấm hộ được cho quản lý");
    if (!t || t.branch_id !== me.branchId) throw new ActionError("Ca mẫu không hợp lệ");

    // Giờ VN → ISO; giờ ra nhỏ hơn giờ vào = qua ngày hôm sau
    const at = (hm: string, base = date) => Date.parse(`${base}T${hm}:00+07:00`);
    const startT = t.start_time.slice(0, 5), endT = t.end_time.slice(0, 5);
    const shiftStart = at(startT);
    let shiftEnd = at(endT); if (shiftEnd <= shiftStart) shiftEnd += 86400e3;
    const cin = at(tin);
    let cout = tout ? at(tout) : null; if (cout != null && cout <= cin) cout += 86400e3;
    if (cin > Date.now()) throw new ActionError("Giờ vào chưa tới — không chấm trước được");
    if (cout != null && cout > Date.now()) cout = null; // chưa tới giờ ra → để trống, nhân viên tự chấm ra

    // Tìm ca trong lịch (đúng ca mẫu, ngày đó); chưa có thì xếp luôn
    let { data: s } = await db.from("schedules").select("id, starts_at, ends_at").eq("employee_id", employeeId).eq("work_date", date).eq("shift_template_id", t.id).neq("status", "cancelled").maybeSingle();
    if (!s) {
      const { data: created, error } = await db.from("schedules").insert({ employee_id: employeeId, branch_id: me.branchId, shift_template_id: t.id, work_date: date, starts_at: new Date(shiftStart).toISOString(), ends_at: new Date(shiftEnd).toISOString(), unpaid_break_minutes: t.unpaid_break_minutes, status: "approved", created_by: me.id }).select("id, starts_at, ends_at").single();
      if (error) throw new ActionError(error.code === "23P01" ? "Người này đã có ca khác trùng giờ ngày đó" : "Không xếp được ca");
      s = created;
    } else await db.from("schedules").update({ status: "approved" }).eq("id", s.id);

    const lateRaw = Math.floor((cin - Date.parse(s!.starts_at)) / 60000);
    const late = lateRaw > branch.late_grace_minutes ? lateRaw : 0;
    const lateNote = late ? `Đi trễ ${minutesLong(late)}${note ? ` · ${note}` : ""}` : null;
    const { data: existing } = await db.from("attendance").select("id, check_out").eq("schedule_id", s!.id).maybeSingle();
    // Để trống giờ ra mà bản cũ đã có giờ ra → giữ giờ ra cũ (không xoá nhầm)
    if (cout == null && existing?.check_out && Date.parse(existing.check_out) > cin) cout = Date.parse(existing.check_out);
    // Quản lý tự nhập giờ ra sau giờ hết ca → coi như đã duyệt tăng ca theo quy tắc làm tròn của quán
    const stay = cout != null ? Math.floor((cout - Date.parse(s!.ends_at)) / 60000) : 0;
    const otMin = stay >= branch.ot_min_minutes ? Math.floor(stay / branch.ot_rounding_minutes) * branch.ot_rounding_minutes : 0;
    const row = {
      employee_id: employeeId, branch_id: me.branchId, schedule_id: s!.id, method: "manual", status: "approved",
      check_in: new Date(cin).toISOString(), check_out: cout != null ? new Date(cout).toISOString() : null, away: [],
      ot_status: otMin ? "approved" : "none", ot_requested_minutes: otMin || null, ot_approved_minutes: otMin || null, ot_reason: otMin ? "Quản lý chấm hộ" : null,
      late_minutes: late, late_reason: lateNote, note: `Quản lý chấm hộ${note ? `: ${note}` : ""}`,
      selfie_review: "valid", reviewed_by: me.id, reviewed_at: new Date().toISOString(),
    };
    const { error: ae } = existing ? await db.from("attendance").update(row).eq("id", existing.id) : await db.from("attendance").insert(row);
    if (ae) throw new ActionError("Không lưu được chấm công: " + ae.message);

    const what = `${t.name} ${ddmm(date)} · vào ${tin}${cout != null ? ` · ra ${hhmm(new Date(cout))}` : ""}${otMin ? ` · tăng ca ${minutesLong(otMin)}` : ""}`;
    await notify(employeeId, { kind: "attendance", title: `Quản lý đã chấm công hộ ${t.name} ${ddmm(date)}`, body: `${what}${late ? ` · ghi nhận đi trễ ${minutesLong(late)}` : ""}`, link: "/cham-cong/lich-su" });
    await audit(me.id, "attendance", `Chấm công hộ ${emp.full_name}`, `${what}${late ? ` · trễ ${late}′` : " · đúng giờ"}${note ? ` · ${note}` : ""}`);
    return { redirect: `/quan-ly/cham-cong-ho?toast=${encodeURIComponent(`Đã chấm công cho ${shortName(emp.full_name)}${late ? ` · đi trễ ${minutesLong(late)}` : " · đúng giờ"}`)}` };
  });
}
