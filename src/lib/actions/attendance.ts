"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, getBranch, managersOf, notify, uploadDataUrl } from "@/lib/server/domain";
import { checkGeofence, formatDistance } from "@/lib/geo";
import { hhmm, minutesLong, shortName } from "@/lib/format";
import { punchDeadline, todayVN } from "@/lib/schedule";

export async function giveConsent(): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    await admin().from("employees").update({ photo_consent_at: new Date().toISOString() }).eq("id", me.id);
    await audit(me.id, "staff", `${me.fullName} đồng ý dùng ảnh selfie & vị trí khi chấm công`);
  });
}

export async function withdrawConsent(): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    await admin().from("employees").update({ photo_consent_at: null }).eq("id", me.id);
    await audit(me.id, "staff", `${me.fullName} rút lại đồng ý ảnh selfie`);
  }, "Đã rút lại đồng ý. Quản lý sẽ xác nhận thủ công khi bạn chấm công.");
}

type Pos = { lat: number; lng: number; accuracy: number };

async function loadShift(scheduleId: string, employeeId: string) {
  const { data: s } = await admin()
    .from("schedules")
    .select("id, employee_id, branch_id, work_date, starts_at, ends_at, status, shift_templates(name)")
    .eq("id", scheduleId)
    .single();
  if (!s || s.employee_id !== employeeId) throw new ActionError("Không tìm thấy ca của bạn");
  if (s.status !== "approved") throw new ActionError("Ca này chưa được quản lý duyệt");
  return s as any;
}

function validatePos(p: unknown): Pos {
  const o = p as Pos;
  if (!o || !Number.isFinite(o.lat) || !Number.isFinite(o.lng) || !Number.isFinite(o.accuracy)) throw new ActionError("Chưa lấy được vị trí");
  return o;
}

/** Chấm công vào ca: kiểm tra lại toàn bộ trên server (vị trí, giờ, ảnh) — không tin dữ liệu client. */
export async function checkIn(input: { scheduleId: string; pos: Pos; photo?: string; lateReason?: string; device?: string; forgotFrom?: string; forgotReason?: string }): Promise<ActionResult<{ at: string; late: number; forgotFrom?: string }>> {
  return run(async () => {
    const me = await actor();
    const s = await loadShift(input.scheduleId, me.id);
    const branch = await getBranch(s.branch_id);
    const now = Date.now();
    const start = Date.parse(s.starts_at), end = Date.parse(s.ends_at);
    const db = admin();
    const { data: existing } = await db.from("attendance").select("id, check_in, check_out").eq("schedule_id", s.id).maybeSingle();
    if (existing?.check_in && !existing.check_out) throw new ActionError(`Bạn đã chấm vào lúc ${hhmm(existing.check_in)}`);
    if (existing?.check_out) return reenter(me, s, branch, existing as { id: string; check_in: string | null; check_out: string }, input);
    if (now < start - 60 * 60000) throw new ActionError(`Chỉ chấm vào được từ ${hhmm(new Date(start - 3600000))} (trước ca 60 phút)`);
    if (now > end) throw new ActionError("Ca đã kết thúc. Vui lòng gửi yêu cầu chấm công bù.");
    const pos = validatePos(input.pos);
    const geo = checkGeofence({ lat: branch.lat, lng: branch.lng, radiusM: branch.radius_m, maxAccuracyM: branch.max_gps_accuracy_m }, pos);
    if (!geo.ok) {
      if (geo.reason === "outside") throw new ActionError(`Bạn đang ngoài khu vực quán (cách ${formatDistance(geo.distance)})`);
      if (geo.reason === "inaccurate") throw new ActionError(`GPS chưa chính xác (±${geo.accuracy} m). Bật Wi‑Fi và vị trí chính xác rồi thử lại.`);
      throw new ActionError("Quán chưa cài đặt vị trí chấm công. Báo chủ quán.");
    }
    const needPhoto = branch.require_selfie && !!me.photoConsentAt;
    if (needPhoto && !input.photo) throw new ActionError("Cần chụp ảnh selfie để chấm công");
    const late = Math.max(0, Math.floor((now - start) / 60000)); // cùng cách làm tròn với bảng lương
    // Quên chấm vào đầu ca: vẫn chấm GPS bây giờ (chứng minh có mặt) + gửi quản lý duyệt giờ vào thật
    let forgotAt: number | null = null;
    const forgotReason = (input.forgotReason ?? "").trim().slice(0, 200);
    if (input.forgotFrom) {
      if (!/^\d{2}:\d{2}$/.test(input.forgotFrom)) throw new ActionError("Giờ vào không hợp lệ");
      forgotAt = Date.parse(`${s.work_date}T${input.forgotFrom}:00+07:00`);
      if (forgotAt < start - 12 * 3600000) forgotAt += 86400000; // ca qua đêm
      if (forgotAt < start - 60 * 60000) throw new ActionError(`Giờ vào sớm nhất ${hhmm(new Date(start - 3600000))}`);
      if (forgotAt >= now) throw new ActionError("Giờ vào phải trước bây giờ");
      if (forgotReason.length < 5) throw new ActionError("Ghi rõ lý do quên chấm (tối thiểu 5 ký tự)");
    } else if (late > branch.late_grace_minutes && (input.lateReason ?? "").trim().length < 3) throw new ActionError("Vui lòng chọn hoặc nhập lý do đi trễ");


    let photoPath: string | null = null;
    if (input.photo) photoPath = await uploadDataUrl("selfies", `${me.id}/${s.work_date}-${s.id}-in-${now}.jpg`, input.photo);
    const at = new Date(now).toISOString();
    const row = {
      employee_id: me.id, branch_id: s.branch_id, schedule_id: s.id, check_in: at, method: "gps_selfie",
      check_in_photo: photoPath, check_in_lat: pos.lat, check_in_lng: pos.lng, check_in_distance_m: geo.distance,
      check_in_accuracy_m: Math.round(pos.accuracy), late_minutes: late > branch.late_grace_minutes ? late : 0, late_reason: forgotAt != null ? `Quên chấm vào — xin tính từ ${hhmm(new Date(forgotAt))}: ${forgotReason}` : late > branch.late_grace_minutes ? input.lateReason?.trim() : null,
      device: input.device?.slice(0, 80) ?? null, status: "pending",
    };
    if (existing) {
      await db.from("attendance").update(row).eq("id", existing.id);
      // Đã chấm vào được bằng GPS → huỷ yêu cầu chấm công bù giờ vào đang chờ (tránh duyệt đè giờ thật)
      await db.from("missed_punches").update({ status: "cancelled" }).eq("attendance_id", existing.id).eq("kind", "check_in").eq("status", "pending");
    }
    else {
      const { error } = await db.from("attendance").insert(row);
      if (error) throw new ActionError(error.code === "23505" ? "Bạn đã chấm vào ca này rồi" : "Không lưu được chấm công, thử lại");
    }
    if (forgotAt != null) {
      const { data: att } = await db.from("attendance").select("id").eq("schedule_id", s.id).single();
      const iso = new Date(forgotAt).toISOString();
      await db.from("missed_punches").insert({ attendance_id: att!.id, employee_id: me.id, kind: "check_in", requested_at: iso, reason: `Quên chấm vào đầu ca (đã chấm GPS lúc ${hhmm(at)}): ${forgotReason}` });
      await notify(await managersOf(s.branch_id), { kind: "attendance", title: `${shortName(me.fullName)} quên chấm vào — xin tính từ ${hhmm(iso)}`, body: `${s.shift_templates?.name ?? "Ca"} · chấm GPS lúc ${hhmm(at)} · ${forgotReason}`, link: "/quan-ly/duyet-cong?tab=bu" });
      return { at, late, forgotFrom: hhmm(iso) };
    }
    if (late > branch.late_grace_minutes) {
      await notify(await managersOf(s.branch_id), { kind: "attendance", title: `${shortName(me.fullName)} vào ca trễ ${late} phút`, body: `${s.shift_templates?.name} · lý do: ${input.lateReason}`, link: "/quan-ly" });
    }
    return { at, late };
  });
}

/**
 * Vào làm lại sau khi đã chấm ra (ra ngoài giữa chừng, hoặc về rồi quay lại làm tiếp).
 * Giữ giờ vào ban đầu, ghi khoảng vắng mặt (không tính công), mở lại để chấm ra lần nữa.
 */
async function reenter(me: Awaited<ReturnType<typeof actor>>, s: any, branch: Awaited<ReturnType<typeof getBranch>>, a: { id: string; check_in: string | null; check_out: string }, input: { pos: Pos; photo?: string; device?: string }) {
  const now = Date.now();
  if (now > punchDeadline(s.ends_at, a.check_in)) throw new ActionError("Đã quá hạn vào làm lại ca này. Báo quản lý chấm công hộ.");
  const pos = validatePos(input.pos);
  const geo = checkGeofence({ lat: branch.lat, lng: branch.lng, radiusM: branch.radius_m, maxAccuracyM: branch.max_gps_accuracy_m }, pos);
  if (!geo.ok) {
    if (geo.reason === "outside") throw new ActionError(`Bạn đang ngoài khu vực quán (cách ${formatDistance(geo.distance)})`);
    if (geo.reason === "inaccurate") throw new ActionError(`GPS chưa chính xác (±${geo.accuracy} m). Bật Wi‑Fi và vị trí chính xác rồi thử lại.`);
    throw new ActionError("Quán chưa cài đặt vị trí chấm công. Báo chủ quán.");
  }
  if (branch.require_selfie && me.photoConsentAt && !input.photo) throw new ActionError("Cần chụp ảnh selfie để chấm công");
  const db = admin();
  const { data: cur, error: re } = await db.from("attendance").select("away, status").eq("id", a.id).single();
  if (re) throw new ActionError("Hệ thống chưa cập nhật để vào làm lại — báo chủ quán chạy file SQL cập nhật.");
  if (cur.status === "rejected") throw new ActionError("Công ca này đã bị quản lý từ chối — liên hệ quản lý.");
  const at = new Date(now).toISOString();
  const away = [...((cur?.away as { from: string; to: string }[] | null) ?? []), { from: a.check_out, to: at }];
  if (input.photo) await uploadDataUrl("selfies", `${me.id}/${s.work_date}-${s.id}-back-${now}.jpg`, input.photo);
  const { error } = await db.from("attendance").update({
    check_out: null, check_out_photo: null, check_out_lat: null, check_out_lng: null, check_out_distance_m: null, check_out_accuracy_m: null,
    ot_status: "none", ot_requested_minutes: null, ot_reason: null, status: "pending", away,
  }).eq("id", a.id);
  if (error) throw new ActionError("Không lưu được, thử lại");
  const gap = Math.round((now - Date.parse(a.check_out)) / 60000);
  await notify(await managersOf(s.branch_id), { kind: "attendance", title: `${shortName(me.fullName)} vào làm lại`, body: `${s.shift_templates?.name ?? "Ca"} · đã ra ngoài ${minutesLong(gap)} (không tính công)`, link: "/quan-ly" });
  return { at, late: 0 };
}

/** Chấm công ra. Ở lại quá giờ ≥ ngưỡng → có thể gửi yêu cầu tăng ca (chờ duyệt). */
export async function checkOut(input: { scheduleId: string; pos: Pos; photo?: string; requestOt?: boolean; otReason?: string; device?: string }): Promise<ActionResult<{ at: string; otMinutes: number }>> {
  return run(async () => {
    const me = await actor();
    const s = await loadShift(input.scheduleId, me.id);
    const branch = await getBranch(s.branch_id);
    const db = admin();
    const { data: a } = await db.from("attendance").select("id, check_in, check_out").eq("schedule_id", s.id).maybeSingle();
    if (!a?.check_in) throw new ActionError("Bạn chưa chấm vào ca này");
    if (a.check_out) throw new ActionError(`Bạn đã chấm ra lúc ${hhmm(a.check_out)}`);
    const now = Date.now();
    const end = Date.parse(s.ends_at);
    if (now > punchDeadline(s.ends_at, a.check_in)) throw new ActionError("Đã quá hạn chấm ra ca này. Vui lòng gửi chấm công bù.");
    const pos = validatePos(input.pos);
    const geo = checkGeofence({ lat: branch.lat, lng: branch.lng, radiusM: branch.radius_m, maxAccuracyM: branch.max_gps_accuracy_m }, pos);
    if (!geo.ok) {
      if (geo.reason === "outside") throw new ActionError(`Bạn đang ngoài khu vực quán (cách ${formatDistance(geo.distance)})`);
      if (geo.reason === "inaccurate") throw new ActionError(`GPS chưa chính xác (±${geo.accuracy} m). Bật Wi‑Fi và vị trí chính xác rồi thử lại.`);
      throw new ActionError("Quán chưa cài đặt vị trí chấm công.");
    }
    const needPhoto = branch.require_selfie && !!me.photoConsentAt;
    if (needPhoto && !input.photo) throw new ActionError("Cần chụp ảnh selfie để chấm công");
    // Khoảng ra ngoài sau giờ kết thúc ca không tính vào thời gian ở lại (cột away có thể chưa có trên DB cũ → bỏ qua)
    const { data: aw } = await db.from("attendance").select("away").eq("id", a.id).maybeSingle();
    const awayAfter = ((aw?.away as { from: string; to: string }[] | null) ?? []).reduce((t, g) => t + Math.max(0, Math.min(now, Date.parse(g.to)) - Math.max(end, Date.parse(g.from))), 0);
    const stay = Math.max(0, Math.floor((now - end - awayAfter) / 60000));
    const otMinutes = stay >= branch.ot_min_minutes ? Math.floor(stay / branch.ot_rounding_minutes) * branch.ot_rounding_minutes : 0;
    // Lương giờ: ở lại sau ca tự tính theo giờ chấm thực tế → không cần gửi duyệt tăng ca
    const wantOt = me.payType !== "hourly" && !!input.requestOt && otMinutes > 0;
    if (wantOt && (input.otReason ?? "").trim().length < 3) throw new ActionError("Nhập lý do tăng ca");
    let photoPath: string | null = null;
    if (input.photo) photoPath = await uploadDataUrl("selfies", `${me.id}/${s.work_date}-${s.id}-out-${now}.jpg`, input.photo);
    const at = new Date(now).toISOString();
    await db.from("attendance").update({
      check_out: at, check_out_photo: photoPath, check_out_lat: pos.lat, check_out_lng: pos.lng, check_out_distance_m: geo.distance,
      check_out_accuracy_m: Math.round(pos.accuracy),
      ...(wantOt ? { ot_status: "pending", ot_requested_minutes: otMinutes, ot_reason: input.otReason!.trim() } : {}),
    }).eq("id", a.id);
    if (wantOt) {
      await notify(await managersOf(s.branch_id), { kind: "attendance", title: `${shortName(me.fullName)} xin duyệt tăng ca ${minutesLong(otMinutes)}`, body: input.otReason, link: "/quan-ly/duyet-cong" });
    }
    return { at, otMinutes: wantOt ? otMinutes : 0 };
  });
}

/** Gửi chấm công bù (quên chấm ra / chấm vào ngoài khu vực). */
export async function requestMissedPunch(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor();
    const scheduleId = String(fd.get("scheduleId") ?? "");
    const kind = fd.get("kind") === "check_in" ? "check_in" : "check_out";
    const hh = Number(fd.get("hh")), mm = Number(fd.get("mm"));
    const reason = String(fd.get("reason") ?? "").trim();
    if (!Number.isInteger(hh) || hh < 0 || hh > 23 || !Number.isInteger(mm) || mm < 0 || mm > 59) throw new ActionError("Giờ không hợp lệ");
    if (reason.length < 10) throw new ActionError("Lý do tối thiểu 10 ký tự");
    const db = admin();
    const { data: s } = await db.from("schedules").select("id, employee_id, branch_id, work_date, starts_at, ends_at, status, shift_templates(name)").eq("id", scheduleId).single();
    if (!s || s.employee_id !== me.id) throw new ActionError("Không tìm thấy ca");
    if (s.status !== "approved") throw new ActionError("Ca này chưa được quản lý duyệt");
    // Giờ ra sau nửa đêm (vd 00:20) thuộc ngày hôm sau nếu ca kết thúc qua đêm hoặc giờ nhỏ hơn giờ bắt đầu ca
    let at = Date.parse(`${s.work_date}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00+07:00`);
    if (kind === "check_out" && at < Date.parse(s.starts_at)) at += 86400000;
    if (at > Date.now()) throw new ActionError("Không chọn giờ trong tương lai");
    let { data: a } = await db.from("attendance").select("id, check_in, check_out").eq("schedule_id", s.id).maybeSingle();
    if (kind === "check_out") {
      if (!a?.check_in) throw new ActionError("Ca này chưa có giờ vào");
      if (a.check_out) throw new ActionError("Ca này đã có giờ ra");
      if (at <= Date.parse(a.check_in)) throw new ActionError("Giờ ra phải sau giờ vào " + hhmm(a.check_in));
      // Đã vào làm lại → giờ ra phải sau lần vào lại gần nhất
      const { data: aw } = await db.from("attendance").select("away").eq("id", a.id).maybeSingle();
      const lastBack = ((aw?.away as { to: string }[] | null) ?? []).at(-1)?.to;
      if (lastBack && at <= Date.parse(lastBack)) throw new ActionError("Giờ ra phải sau lúc vào làm lại " + hhmm(lastBack));
    } else {
      if (a?.check_in) throw new ActionError("Ca này đã có giờ vào");
      if (!a) {
        const ins = await db.from("attendance").insert({ employee_id: me.id, branch_id: s.branch_id, schedule_id: s.id, method: "manual", status: "pending" }).select("id, check_in, check_out").single();
        a = ins.data;
      }
    }
    const { data: dup } = await db.from("missed_punches").select("id").eq("attendance_id", a!.id).eq("status", "pending").maybeSingle();
    if (dup) throw new ActionError("Ca này đã có yêu cầu chấm công bù đang chờ duyệt");
    const iso = new Date(at).toISOString();
    await db.from("missed_punches").insert({ attendance_id: a!.id, employee_id: me.id, kind, requested_at: iso, requested_check_out: kind === "check_out" ? iso : null, reason });
    await notify(await managersOf(s.branch_id), { kind: "attendance", title: `${shortName(me.fullName)} gửi chấm công bù`, body: `${(s as any).shift_templates?.name} ${s.work_date.slice(8, 10)}/${s.work_date.slice(5, 7)} · ${kind === "check_out" ? "giờ ra" : "giờ vào"} ${hhmm(iso)}`, link: "/quan-ly/duyet-cong?tab=bu" });
    return { redirect: `/cham-cong/bu/da-gui?ca=${s.id}` };
  });
}

export async function todayIs() {
  return todayVN();
}
