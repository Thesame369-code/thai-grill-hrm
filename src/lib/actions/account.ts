"use server";

import { createHash, randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { authClient } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { normalizePhone, phoneToEmail } from "@/lib/phone";
import { ActionError, getMe, run, type ActionResult } from "@/lib/server/auth";
import { managersOf, notify } from "@/lib/server/domain";
import { readChangeTicket } from "@/lib/server/change-token";

/** Có kênh gửi mã OTP không (SMS webhook, hoặc chế độ thử hiện mã trên màn hình). */
const smsEnabled = () => !!process.env.SMS_WEBHOOK_URL || process.env.OTP_DEV_MODE === "1";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const resetToken = (id: string) => hash(`${id}:${process.env.SUPABASE_SERVICE_ROLE_KEY}`);

export async function login(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const phone = normalizePhone(String(fd.get("phone") ?? ""));
    const password = String(fd.get("password") ?? "");
    if (!phone) throw new ActionError("Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)");
    if (password.length < 6) throw new ActionError("Mật khẩu tối thiểu 6 ký tự");
    const sb = await authClient();
    const { data, error } = await sb.auth.signInWithPassword({ email: phoneToEmail(phone), password });
    if (error?.code === "user_banned" || /banned/i.test(error?.message ?? "")) throw new ActionError("Tài khoản đang bị khoá. Liên hệ quản lý quán.");
    if (error || !data.user) throw new ActionError("Sai số điện thoại hoặc mật khẩu");
    const { data: emp } = await admin().from("employees").select("*").eq("user_id", data.user.id).maybeSingle();
    if (!emp || emp.status !== "active" || emp.locked_at) {
      await sb.auth.signOut();
      throw new ActionError(emp?.locked_at ? `Tài khoản đang bị khoá${emp.locked_reason ? `: ${emp.locked_reason}` : ""}. Liên hệ quản lý quán.` : "Tài khoản đã ngừng hoạt động. Liên hệ quản lý quán.");
    }
    if (emp.must_change_password) return { redirect: "/quen-mat-khau?b=moi" };
    return { redirect: emp.role === "staff" ? "/hom-nay" : "/quan-ly" };
  });
}

export async function logout(): Promise<ActionResult<{ redirect: string }>> {
  const sb = await authClient();
  await sb.auth.signOut();
  return { ok: true, data: { redirect: "/dang-nhap" } };
}

/** Bước 1: gửi mã OTP 6 số. Không tiết lộ SĐT có tồn tại hay không. */
export async function requestOtp(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const phone = normalizePhone(String(fd.get("phone") ?? ""));
    if (!phone) throw new ActionError("Số điện thoại chưa đúng");
    const db = admin();
    const { data: emp } = await db.from("employees").select("id, status, full_name, employee_branches(branch_id)").eq("phone", phone).maybeSingle();
    // Chưa có SMS: báo quản lý trong app để họ đặt lại mật khẩu tạm (không tiết lộ SĐT có tồn tại hay không).
    if (!smsEnabled()) {
      if (emp && emp.status === "active") {
        const since = new Date(Date.now() - 15 * 60000).toISOString();
        const { count } = await db.from("password_resets").select("id", { count: "exact", head: true }).eq("employee_id", emp.id).gte("created_at", since);
        if (!count) {
          await db.from("password_resets").insert({ employee_id: emp.id, code_hash: hash(String(randomInt(0, 1e9))), expires_at: new Date().toISOString() });
          const branchId = (emp as any).employee_branches?.[0]?.branch_id;
          if (branchId) await notify(await managersOf(branchId), { kind: "system", title: `${emp.full_name} quên mật khẩu`, body: "Mở hồ sơ → Đặt lại mật khẩu rồi gửi mật khẩu tạm cho bạn ấy", link: `/nhan-vien/${emp.id}` });
        }
      }
      return { redirect: "/quen-mat-khau?b=da-bao" };
    }
    let devCode: string | undefined;
    if (emp && emp.status === "active") {
      // Giới hạn: tối đa 3 mã / 15 phút
      const since = new Date(Date.now() - 15 * 60000).toISOString();
      const { count } = await db.from("password_resets").select("id", { count: "exact", head: true }).eq("employee_id", emp.id).gte("created_at", since);
      if ((count ?? 0) >= 3) throw new ActionError("Bạn đã yêu cầu quá nhiều mã. Thử lại sau 15 phút.");
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      await db.from("password_resets").insert({ employee_id: emp.id, code_hash: hash(code), expires_at: new Date(Date.now() + 5 * 60000).toISOString() });
      await sendSms(phone, `Ghien Thai: ma xac minh cua ban la ${code}. Het han sau 5 phut.`);
      if (process.env.OTP_DEV_MODE === "1") devCode = code;
    }
    return { redirect: `/quen-mat-khau?b=otp&p=${phone}${devCode ? `&dev=${devCode}` : ""}` };
  });
}

async function sendSms(phone: string, message: string) {
  const url = process.env.SMS_WEBHOOK_URL;
  if (!url) return;
  await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone, message }) }).catch(() => {});
}

/** Bước 2: kiểm tra mã. Sai 3 lần → khoá mã đó. */
export async function verifyOtp(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const phone = normalizePhone(String(fd.get("phone") ?? ""));
    const code = String(fd.get("code") ?? "").replace(/\D/g, "");
    if (!phone || code.length !== 6) throw new ActionError("Nhập đủ 6 số");
    const db = admin();
    const { data: emp } = await db.from("employees").select("id").eq("phone", phone).maybeSingle();
    if (!emp) throw new ActionError("Mã không đúng");
    const { data: r } = await db.from("password_resets").select("*").eq("employee_id", emp.id).is("used_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!r || Date.parse(r.expires_at) < Date.now()) throw new ActionError("Mã đã hết hạn. Bấm “Gửi lại mã”.");
    if (r.attempts >= 3) throw new ActionError("Sai quá 3 lần. Bấm “Gửi lại mã”.");
    if (r.code_hash !== hash(code)) {
      await db.from("password_resets").update({ attempts: r.attempts + 1 }).eq("id", r.id);
      const left = 2 - r.attempts;
      throw new ActionError(left > 0 ? `Mã không đúng. Bạn còn ${left} lần thử.` : "Sai quá 3 lần. Bấm “Gửi lại mã”.");
    }
    const token = resetToken(r.id);
    await db.from("password_resets").update({ verified_at: new Date().toISOString() }).eq("id", r.id);
    return { redirect: `/quen-mat-khau?b=moi&r=${r.id}&t=${token}` };
  });
}

function checkStrength(pw: string, phone?: string | null) {
  if (pw.length < 8) throw new ActionError("Mật khẩu ít nhất 8 ký tự");
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) throw new ActionError("Mật khẩu cần có cả chữ và số");
  if (phone && pw.includes(phone.slice(-6))) throw new ActionError("Không dùng 6 số cuối số điện thoại");
}

/** Bước 3: đặt mật khẩu mới (qua OTP đã xác minh, hoặc khi đang đăng nhập & bắt buộc đổi). */
export async function setNewPassword(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const pw = String(fd.get("password") ?? "");
    if (pw !== String(fd.get("confirm") ?? "")) throw new ActionError("Hai mật khẩu chưa khớp");
    const db = admin();
    const resetId = String(fd.get("r") ?? "");
    let empRow: { id: string; user_id: string; phone: string | null } | null = null;
    if (resetId) {
      if (String(fd.get("t") ?? "") !== resetToken(resetId)) throw new ActionError("Phiên đặt lại không hợp lệ, vui lòng làm lại");
      const { data: r } = await db.from("password_resets").select("id, employee_id, verified_at, used_at, created_at").eq("id", resetId).maybeSingle();
      if (!r || !r.verified_at || r.used_at || Date.now() - Date.parse(r.verified_at) > 15 * 60000) throw new ActionError("Phiên đặt lại đã hết hạn, vui lòng làm lại");
      const { data: e } = await db.from("employees").select("id, user_id, phone").eq("id", r.employee_id).single();
      empRow = e;
      await db.from("password_resets").update({ used_at: new Date().toISOString() }).eq("id", r.id);
    } else {
      const me = await getMe();
      if (me) empRow = { id: me.id, user_id: me.userId, phone: me.phone };
      else {
        // Mất phiên giữa chừng: dùng vé cấp lúc mở màn đổi mật khẩu tạm.
        const empId = readChangeTicket(String(fd.get("k") ?? ""));
        if (!empId) throw new ActionError("Phiên đăng nhập đã hết, vui lòng đăng nhập lại bằng mật khẩu tạm");
        const { data: e } = await db.from("employees").select("id, user_id, phone, must_change_password, status, locked_at").eq("id", empId).single();
        if (!e || !e.must_change_password || e.status !== "active" || e.locked_at) throw new ActionError("Phiên đăng nhập đã hết, vui lòng đăng nhập lại");
        empRow = e;
      }
    }
    checkStrength(pw, empRow!.phone);
    const { error } = await db.auth.admin.updateUserById(empRow!.user_id, { password: pw });
    if (error) throw new ActionError("Không đặt được mật khẩu: " + error.message);
    await db.from("employees").update({ must_change_password: false }).eq("id", empRow!.id);
    // Đăng xuất mọi thiết bị khác
    await db.auth.admin.signOut(empRow!.user_id, "others").catch(() => {});
    return { redirect: "/quen-mat-khau?b=xong" };
  });
}

export async function goHome() {
  redirect("/");
}
