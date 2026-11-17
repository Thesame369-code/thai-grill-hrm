"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, managersOf, notify } from "@/lib/server/domain";
import { conflictFor, leaveLeft } from "@/lib/server/schedule-data";
import { todayVN } from "@/lib/schedule";
import { ddmm, hhmm, LEAVE_TYPE_LABEL, shortName } from "@/lib/format";

const MANAGE = ["owner", "manager"] as const;
const dayCount = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;

// ═════════════ Nghỉ phép ═════════════
export async function createLeave(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor();
    const type = String(fd.get("leave_type") ?? "") as "annual" | "sick" | "unpaid";
    const from = String(fd.get("from") ?? ""), to = String(fd.get("to") ?? "") || from;
    const reason = String(fd.get("reason") ?? "").trim();
    if (!["annual", "sick", "unpaid"].includes(type)) throw new ActionError("Chọn loại nghỉ");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || to < from) throw new ActionError("Chọn ngày nghỉ trên lịch");
    if (from < todayVN() && type !== "sick") throw new ActionError("Không xin nghỉ cho ngày đã qua (trừ nghỉ ốm)");
    if (reason.length < 10) throw new ActionError("Vui lòng nhập lý do (tối thiểu 10 ký tự)");
    const days = dayCount(from, to);
    if (days > 30) throw new ActionError("Mỗi đơn tối đa 30 ngày");
    const db = admin();
    const [{ data: overlap }, { data: swaps }] = await Promise.all([
      db.from("leave_requests").select("from_date, to_date").eq("employee_id", me.id).in("status", ["pending", "approved"]).lte("from_date", to).gte("to_date", from).limit(1),
      db.from("swap_requests").select("id, schedules!swap_requests_requester_schedule_id_fkey(work_date)").eq("requester_id", me.id).in("status", ["pending_target", "pending_manager"]),
    ]);
    if (overlap?.[0]) throw new ActionError(`Ngày ${ddmm(overlap[0].from_date)} đã có đơn nghỉ khác`);
    const clash = (swaps ?? []).find((s: any) => s.schedules?.work_date >= from && s.schedules?.work_date <= to);
    if (clash) throw new ActionError(`Ngày ${ddmm((clash as any).schedules.work_date)} đã có đơn đổi ca chờ duyệt. Huỷ đơn đó hoặc chọn ngày khác.`);
    if (type === "annual") {
      const left = await leaveLeft(me.id, me.annualLeaveDays);
      if (days > left) throw new ActionError(`Chỉ còn ${left} ngày phép năm. Chọn “Việc riêng (không lương)” cho số ngày còn lại.`);
    }
    const { data: r, error } = await db.from("leave_requests").insert({ employee_id: me.id, leave_type: type, from_date: from, to_date: to, days, reason }).select("id").single();
    if (error) throw new ActionError("Gửi đơn thất bại, thử lại");
    await notify(await managersOf(me.branchId), { kind: "leave", title: `${shortName(me.fullName)} xin ${LEAVE_TYPE_LABEL[type].toLowerCase()} ${days} ngày`, body: `${ddmm(from)}${to !== from ? ` – ${ddmm(to)}` : ""} · ${reason.slice(0, 60)}`, link: `/quan-ly/don-tu/nghi-${r!.id}` });
    return { redirect: `/don-tu/nghi-${r!.id}?toast=${encodeURIComponent("Đã gửi đơn · chờ quản lý duyệt")}` };
  });
}

export async function cancelLeave(id: string): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor();
    const { data: r } = await admin().from("leave_requests").select("employee_id, status").eq("id", id).single();
    if (!r || r.employee_id !== me.id) throw new ActionError("Không tìm thấy đơn");
    if (r.status !== "pending") throw new ActionError("Chỉ huỷ được đơn đang chờ duyệt");
    await admin().from("leave_requests").update({ status: "cancelled" }).eq("id", id);
    return { redirect: `/don-tu?toast=${encodeURIComponent("Đã huỷ đơn nghỉ")}` };
  });
}

export async function decideLeave(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const id = String(fd.get("id"));
    const approve = fd.get("decision") === "approve";
    const note = String(fd.get("note") ?? "").trim();
    const postOpen = fd.get("post_open") === "1";
    if (!approve && note.length < 3) throw new ActionError("Nhập lý do từ chối để gửi cho nhân viên");
    const db = admin();
    const { data: r } = await db.from("leave_requests").select("*, employees!leave_requests_employee_id_fkey(full_name, position_id)").eq("id", id).single();
    if (!r || r.status !== "pending") throw new ActionError("Đơn không còn chờ duyệt");
    await db.from("leave_requests").update({ status: approve ? "approved" : "rejected", decided_by: me.id, decided_at: new Date().toISOString(), decision_note: note || null }).eq("id", id);
    let removed = 0;
    if (approve) {
      const { data: shifts } = await db.from("schedules").select("id, branch_id, shift_template_id, work_date, starts_at, ends_at, unpaid_break_minutes").eq("employee_id", r.employee_id).eq("status", "approved").gte("work_date", r.from_date).lte("work_date", r.to_date);
      for (const s of shifts ?? []) {
        await db.from("schedules").update({ status: "cancelled" }).eq("id", s.id);
        removed++;
        if (postOpen) {
          const { error: oe } = await db.from("open_shifts").insert({ branch_id: s.branch_id, shift_template_id: s.shift_template_id, position_id: (r as any).employees?.position_id, work_date: s.work_date, starts_at: s.starts_at, ends_at: s.ends_at, unpaid_break_minutes: s.unpaid_break_minutes, reason: `${shortName((r as any).employees?.full_name)} nghỉ phép`, posted_by: me.id });
          if (oe) throw new ActionError("Đã duyệt nhưng không đăng được ca trống: " + oe.message);
        }
      }
    }
    await notify(r.employee_id, { kind: "leave", title: `Đơn nghỉ ${ddmm(r.from_date)}${r.to_date !== r.from_date ? `–${ddmm(r.to_date)}` : ""} ${approve ? "đã được duyệt" : "bị từ chối"}`, body: note ? `${shortName(me.fullName)}: “${note}”` : undefined, link: `/don-tu/nghi-${id}` });
    await audit(me.id, "request", `${approve ? "Duyệt" : "Từ chối"} đơn nghỉ của ${(r as any).employees?.full_name}`, approve ? `Gỡ ${removed} ca${postOpen ? ", đăng ca trống" : ""}` : note);
    return { redirect: `/quan-ly/don-tu?toast=${encodeURIComponent(approve ? `Đã duyệt · gỡ ${removed} ca khỏi lịch` : "Đã từ chối đơn")}` };
  });
}

// ═════════════ Đổi ca / nhường ca ═════════════
export async function createSwap(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor();
    const mine = String(fd.get("mine")), targetId = String(fd.get("target")), theirs = String(fd.get("theirs") || "") || null;
    const message = String(fd.get("message") ?? "").trim().slice(0, 200);
    const db = admin();
    const { data: a } = await db.from("schedules").select("id, employee_id, starts_at, ends_at, work_date, status, shift_templates(name)").eq("id", mine).single();
    if (!a || a.employee_id !== me.id || a.status !== "approved") throw new ActionError("Ca của bạn không hợp lệ");
    if (Date.parse(a.starts_at) - Date.now() < 12 * 3600e3) throw new ActionError("Chỉ đổi được ca còn hơn 12 giờ nữa mới bắt đầu");
    const { data: pend } = await db.from("swap_requests").select("id").eq("requester_schedule_id", mine).in("status", ["pending_target", "pending_manager"]).maybeSingle();
    if (pend) throw new ActionError("Ca này đã có yêu cầu đổi đang chờ");
    if (theirs) {
      const { data: b } = await db.from("schedules").select("employee_id, starts_at, ends_at, status").eq("id", theirs).single();
      if (!b || b.employee_id !== targetId || b.status !== "approved") throw new ActionError("Ca của đồng nghiệp không hợp lệ");
    } else {
      const c = await conflictFor(targetId, a.work_date, a.starts_at, a.ends_at);
      if (c) throw new ActionError(`Đồng nghiệp không nhận được: ${c}`);
    }
    const { data: r } = await db.from("swap_requests").insert({ requester_id: me.id, requester_schedule_id: mine, target_employee_id: targetId, target_schedule_id: theirs, message }).select("id").single();
    await notify(targetId, { kind: "swap", title: `${shortName(me.fullName)} muốn ${theirs ? "đổi ca" : "nhường ca"} với bạn`, body: `${(a as any).shift_templates?.name} ${ddmm(a.work_date)}${message ? ` · “${message}”` : ""}`, link: `/doi-ca/${r!.id}` });
    return { redirect: `/doi-ca/${r!.id}?toast=${encodeURIComponent("Đã gửi lời mời đổi ca")}` };
  });
}

export async function respondSwap(id: string, accept: boolean, note?: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    const db = admin();
    const { data: r } = await db.from("swap_requests").select("*, requester:employees!swap_requests_requester_id_fkey(full_name), a:schedules!swap_requests_requester_schedule_id_fkey(work_date, starts_at, ends_at, branch_id)").eq("id", id).single();
    if (!r || r.target_employee_id !== me.id) throw new ActionError("Không tìm thấy lời mời");
    if (r.status !== "pending_target") throw new ActionError("Lời mời đã được xử lý");
    if (accept && !r.target_schedule_id) {
      const c = await conflictFor(me.id, (r as any).a.work_date, (r as any).a.starts_at, (r as any).a.ends_at);
      if (c) throw new ActionError(`Bạn không nhận được: ${c}`);
    }
    await db.from("swap_requests").update({ target_status: accept ? "accepted" : "declined", target_note: note ?? null, target_responded_at: new Date().toISOString(), status: accept ? "pending_manager" : "declined" }).eq("id", id);
    await notify(r.requester_id, { kind: "swap", title: `${shortName(me.fullName)} ${accept ? "đồng ý" : "từ chối"} đổi ca`, body: accept ? "Đang chờ quản lý duyệt" : note, link: `/doi-ca/${id}` });
    if (accept) await notify(await managersOf((r as any).a.branch_id), { kind: "swap", title: `Đổi ca chờ duyệt: ${shortName((r as any).requester.full_name)} ⇄ ${shortName(me.fullName)}`, link: `/quan-ly/don-tu/doi-${id}` });
  }, accept ? "Đã đồng ý · chờ quản lý duyệt" : "Đã từ chối");
}

export async function cancelSwap(id: string): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor();
    const { data: r } = await admin().from("swap_requests").select("requester_id, status").eq("id", id).single();
    if (!r || r.requester_id !== me.id) throw new ActionError("Không tìm thấy yêu cầu");
    if (!["pending_target", "pending_manager"].includes(r.status)) throw new ActionError("Yêu cầu đã được xử lý");
    await admin().from("swap_requests").update({ status: "cancelled" }).eq("id", id);
    return { redirect: `/don-tu?toast=${encodeURIComponent("Đã huỷ yêu cầu đổi ca")}` };
  });
}

export async function decideSwap(id: string, approve: boolean, note?: string): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const db = admin();
    const { data: r } = await db.from("swap_requests").select("*").eq("id", id).single();
    if (!r || r.status !== "pending_manager") throw new ActionError("Yêu cầu không còn chờ duyệt");
    if (approve) {
      // Đổi người giữa 2 ca. Ca A tạm huỷ để tránh vướng ràng buộc trùng giờ khi hoán đổi.
      await db.from("schedules").update({ status: "cancelled" }).eq("id", r.requester_schedule_id);
      if (r.target_schedule_id) {
        const e1 = await db.from("schedules").update({ employee_id: r.requester_id }).eq("id", r.target_schedule_id);
        if (e1.error) { await db.from("schedules").update({ status: "approved" }).eq("id", r.requester_schedule_id); throw new ActionError("Không đổi được: lịch bị trùng"); }
      }
      const e2 = await db.from("schedules").update({ employee_id: r.target_employee_id, status: "approved" }).eq("id", r.requester_schedule_id);
      if (e2.error) {
        if (r.target_schedule_id) await db.from("schedules").update({ employee_id: r.target_employee_id }).eq("id", r.target_schedule_id);
        await db.from("schedules").update({ status: "approved" }).eq("id", r.requester_schedule_id);
        throw new ActionError("Không đổi được: lịch bị trùng");
      }
    }
    await db.from("swap_requests").update({ status: approve ? "approved" : "rejected", decided_by: me.id, decided_at: new Date().toISOString(), decision_note: note ?? null }).eq("id", id);
    await notify([r.requester_id, r.target_employee_id], { kind: "swap", title: approve ? "Đổi ca thành công · lịch đã cập nhật" : "Quản lý không duyệt đổi ca", body: note, link: `/doi-ca/${id}` });
    await audit(me.id, "schedule", `${approve ? "Duyệt" : "Từ chối"} đổi ca`);
    return { redirect: `/quan-ly/don-tu?toast=${encodeURIComponent(approve ? "Đã duyệt đổi ca · lịch đã cập nhật" : "Đã từ chối đổi ca")}` };
  });
}

export async function claimOpenShift(id: string): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor();
    const db = admin();
    const { data: o } = await db.from("open_shifts").select("*, shift_templates(name)").eq("id", id).single();
    if (!o || o.status !== "open" || o.slots < 1) throw new ActionError("Ca này đã có người nhận");
    if (o.position_id && o.position_id !== me.positionId) throw new ActionError("Ca này dành cho vị trí khác");
    if (Date.parse(o.starts_at) < Date.now()) throw new ActionError("Ca đã bắt đầu");
    const c = await conflictFor(me.id, o.work_date, o.starts_at, o.ends_at);
    if (c) throw new ActionError(`CONFLICT:${c}`);
    let error: any = null;
    if (o.source_schedule_id) {
      const { data: src } = await db.from("schedules").select("id, employee_id, status").eq("id", o.source_schedule_id).maybeSingle();
      if (src && src.status === "approved") {
        ({ error } = await db.from("schedules").update({ employee_id: me.id }).eq("id", src.id));
        if (!error) await notify(src.employee_id, { kind: "shift", title: `${shortName(me.fullName)} đã nhận ca bạn nhường`, body: `${(o as any).shift_templates?.name} ${ddmm(o.work_date)} không còn trong lịch của bạn`, link: "/lich" });
      } else ({ error } = await db.from("schedules").insert({ employee_id: me.id, branch_id: o.branch_id, shift_template_id: o.shift_template_id, work_date: o.work_date, starts_at: o.starts_at, ends_at: o.ends_at, unpaid_break_minutes: o.unpaid_break_minutes, status: "approved", created_by: me.id }));
    } else ({ error } = await db.from("schedules").insert({ employee_id: me.id, branch_id: o.branch_id, shift_template_id: o.shift_template_id, work_date: o.work_date, starts_at: o.starts_at, ends_at: o.ends_at, unpaid_break_minutes: o.unpaid_break_minutes, status: "approved", created_by: me.id }));
    if (error) throw new ActionError(error.code === "23P01" ? "CONFLICT:Trùng giờ với ca bạn đã có" : "Không nhận được ca");
    const left = o.slots - 1;
    await db.from("open_shifts").update({ slots: left, status: left ? "open" : "filled" }).eq("id", id);
    await notify(await managersOf(o.branch_id), { kind: "shift", title: `${shortName(me.fullName)} đã nhận ca trống`, body: `${(o as any).shift_templates?.name} ${ddmm(o.work_date)} · ${hhmm(o.starts_at)}–${hhmm(o.ends_at)}`, link: `/lich?d=${o.work_date}` });
    return { redirect: `/lich?d=${o.work_date}&toast=${encodeURIComponent("Đã nhận ca · lịch của bạn đã cập nhật")}` };
  });
}

export async function postOpenShift(scheduleId: string): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor();
    const db = admin();
    const { data: s } = await db.from("schedules").select("*").eq("id", scheduleId).single();
    if (!s || s.employee_id !== me.id) throw new ActionError("Không tìm thấy ca");
    const { data: dup } = await db.from("open_shifts").select("id").eq("source_schedule_id", scheduleId).eq("status", "open").maybeSingle();
    if (dup) throw new ActionError("Ca này đã được đăng ca trống");
    await db.from("open_shifts").insert({ branch_id: s.branch_id, shift_template_id: s.shift_template_id, position_id: me.positionId, work_date: s.work_date, starts_at: s.starts_at, ends_at: s.ends_at, unpaid_break_minutes: s.unpaid_break_minutes, reason: `${shortName(me.fullName)} nhường`, posted_by: me.id, source_schedule_id: s.id });
    await notify(await managersOf(s.branch_id), { kind: "shift", title: `${shortName(me.fullName)} đăng ca ${ddmm(s.work_date)} thành ca trống`, body: "Ca vẫn thuộc bạn tới khi có người nhận và quản lý duyệt", link: `/lich?d=${s.work_date}` });
    return { redirect: `/ca-trong?toast=${encodeURIComponent("Đã đăng ca trống")}` };
  });
}

