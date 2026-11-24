"use server";

import { randomInt } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, notify } from "@/lib/server/domain";
import { normalizePhone, phoneToEmail } from "@/lib/phone";
import { ddmm, vnd } from "@/lib/format";
import { todayVN } from "@/lib/schedule";

const MANAGE = ["owner", "manager"] as const;

function tempPassword() {
  const a = "abcdefghjkmnpqrstuvwxyz";
  return Array.from({ length: 4 }, () => a[randomInt(0, a.length)]).join("") + String(randomInt(1000, 10000));
}

function readPay(fd: FormData) {
  const payType = String(fd.get("pay_type") ?? "per_shift");
  const num = (k: string) => { const v = String(fd.get(k) ?? "").replace(/\D/g, ""); return v ? Number(v) : null; };
  const pay: Record<string, unknown> = { pay_type: payType };
  if (payType === "per_shift") {
    pay.shift_rate = num("shift_rate");
    pay.standard_shift_hours = Number(String(fd.get("standard_shift_hours") ?? "6").replace(",", ".")) || 6;
    if (!pay.shift_rate) throw new ActionError("Nhập giá mỗi ca");
  } else if (payType === "hourly") {
    pay.hourly_rate = num("hourly_rate");
    if (!pay.hourly_rate) throw new ActionError("Nhập lương mỗi giờ");
  } else {
    pay.monthly_salary = num("monthly_salary");
    if (pay.monthly_salary == null) throw new ActionError("Nhập lương tháng");
  }
  return pay;
}

export async function createEmployee(_: unknown, fd: FormData): Promise<ActionResult<{ id: string; password: string; name: string; phone: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const name = String(fd.get("full_name") ?? "").trim();
    const phone = normalizePhone(String(fd.get("phone") ?? ""));
    const role = String(fd.get("role") ?? "staff");
    if (name.length < 2) throw new ActionError("Nhập họ tên");
    if (!phone) throw new ActionError("Số điện thoại chưa đúng");
    if (role !== "staff" && me.role !== "owner") throw new ActionError("Chỉ chủ quán mới tạo được tài khoản quản lý");
    if (fd.get("pay_type") === "monthly" && me.role !== "owner") throw new ActionError("Chỉ chủ quán đặt được lương tháng");
    const pay = readPay(fd);
    const db = admin();
    const { data: dup } = await db.from("employees").select("id").eq("phone", phone).maybeSingle();
    if (dup) throw new ActionError("Số điện thoại đã có người dùng");
    const { data: codes } = await db.from("employees").select("code").like("code", "NV%");
    const next = Math.max(0, ...(codes ?? []).map((c) => Number(c.code.replace(/\D/g, "")) || 0)) + 1;
    const password = tempPassword();
    const u = await db.auth.admin.createUser({ email: phoneToEmail(phone), password, email_confirm: true, user_metadata: { phone } });
    if (u.error) throw new ActionError(u.error.message.includes("already") ? "Số điện thoại đã có tài khoản" : "Không tạo được tài khoản");
    const { data: emp, error } = await db.from("employees").insert({
      user_id: u.data.user.id, code: `NV${String(next).padStart(3, "0")}`, full_name: name, phone, role,
      position_id: String(fd.get("position_id") || "") || null, hired_on: String(fd.get("hired_on") || "") || todayVN(),
      must_change_password: true, status: "active", ...pay,
    }).select("id").single();
    if (error || !emp) {
      await db.auth.admin.deleteUser(u.data.user.id);
      throw new ActionError("Không lưu được nhân viên");
    }
    await db.from("employee_branches").insert({ employee_id: emp.id, branch_id: me.branchId });
    await db.from("employee_prefs").insert({ employee_id: emp.id });
    await audit(me.id, "staff", `Thêm nhân viên ${name}`, `SĐT ${phone}`);
    return { id: emp.id, password, name, phone };
  });
}

async function target(id: string, me: { role: string }) {
  const { data } = await admin().from("employees").select("id, user_id, full_name, role, status").eq("id", id).single();
  if (!data) throw new ActionError("Không tìm thấy nhân viên");
  if (me.role !== "owner" && data.role !== "staff") throw new ActionError("Chỉ chủ quán mới sửa được tài khoản quản lý");
  return data;
}

export async function updateEmployee(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const id = String(fd.get("id"));
    const t = await target(id, me);
    const name = String(fd.get("full_name") ?? "").trim();
    const phone = normalizePhone(String(fd.get("phone") ?? ""));
    if (name.length < 2 || !phone) throw new ActionError("Kiểm tra lại họ tên và số điện thoại");
    const role = String(fd.get("role") ?? t.role);
    if (role !== t.role && me.role !== "owner") throw new ActionError("Chỉ chủ quán đổi được vai trò");
    const pay = readPay(fd);
    const db = admin();
    const { data: dup } = await db.from("employees").select("id").eq("phone", phone).neq("id", id).maybeSingle();
    if (dup) throw new ActionError("Số điện thoại đã có người dùng");
    await db.from("employees").update({ full_name: name, phone, role, position_id: String(fd.get("position_id") || "") || null, hired_on: String(fd.get("hired_on") || "") || null, bank_name: String(fd.get("bank_name") || "") || null, bank_account: String(fd.get("bank_account") || "") || null, ...pay }).eq("id", id);
    if (t.user_id) await db.auth.admin.updateUserById(t.user_id, { email: phoneToEmail(phone) });
    await audit(me.id, "staff", `Sửa hồ sơ ${name}`, pay.shift_rate ? `Lương ca ${vnd(pay.shift_rate as number)}` : undefined);
    return { redirect: `/nhan-vien/${id}?toast=${encodeURIComponent("Đã lưu thay đổi")}` };
  });
}

export async function terminateEmployee(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const id = String(fd.get("id"));
    const last = String(fd.get("last_day") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(last)) throw new ActionError("Chọn ngày làm việc cuối");
    const t = await target(id, me);
    if (t.id === me.id) throw new ActionError("Không thể tự cho mình nghỉ việc");
    const db = admin();
    // Ca sau ngày cuối → huỷ và đăng thành ca trống
    const { data: future } = await db.from("schedules").select("id, branch_id, shift_template_id, work_date, starts_at, ends_at, unpaid_break_minutes, employees!schedules_employee_id_fkey(position_id)").eq("employee_id", id).eq("status", "approved").gt("work_date", last);
    for (const s of (future ?? []) as any[]) {
      await db.from("schedules").update({ status: "cancelled" }).eq("id", s.id);
      await db.from("open_shifts").insert({ branch_id: s.branch_id, shift_template_id: s.shift_template_id, position_id: s.employees?.position_id, work_date: s.work_date, starts_at: s.starts_at, ends_at: s.ends_at, unpaid_break_minutes: s.unpaid_break_minutes, reason: `${t.full_name} nghỉ việc`, posted_by: me.id });
    }
    await db.from("employees").update({ status: "inactive", last_working_day: last }).eq("id", id);
    if (t.user_id) await db.auth.admin.updateUserById(t.user_id, { ban_duration: "876000h" });
    await audit(me.id, "staff", `Cho ${t.full_name} nghỉ việc từ ${ddmm(last)}`, `${future?.length ?? 0} ca được đăng thành ca trống`);
    return { redirect: `/nhan-vien?toast=${encodeURIComponent(`Đã cho ${t.full_name} nghỉ việc · ${future?.length ?? 0} ca thành ca trống`)}` };
  });
}

export async function reactivateEmployee(id: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const t = await target(id, me);
    await admin().from("employees").update({ status: "active", last_working_day: null }).eq("id", id);
    if (t.user_id) await admin().auth.admin.updateUserById(t.user_id, { ban_duration: "none" });
    await audit(me.id, "staff", `Cho ${t.full_name} đi làm lại`);
  }, "Đã mở lại tài khoản");
}

export async function resetPassword(id: string): Promise<ActionResult<{ password: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const t = await target(id, me);
    if (!t.user_id) throw new ActionError("Nhân viên chưa có tài khoản");
    const password = tempPassword();
    await admin().auth.admin.updateUserById(t.user_id, { password });
    await admin().from("employees").update({ must_change_password: true }).eq("id", id);
    await audit(me.id, "staff", `Đặt lại mật khẩu cho ${t.full_name}`);
    return { password };
  });
}

export async function upsertTemplate(_: unknown, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const id = String(fd.get("id") || "");
    const name = String(fd.get("name") ?? "").trim();
    const start = String(fd.get("start_time") ?? ""), end = String(fd.get("end_time") ?? "");
    if (!name) throw new ActionError("Nhập tên ca");
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end) || start === end) throw new ActionError("Giờ bắt đầu/kết thúc chưa hợp lệ");
    const price = String(fd.get("shift_rate") ?? "").replace(/\D/g, "");
    const row = { branch_id: me.branchId, name, start_time: start, end_time: end, unpaid_break_minutes: Number(fd.get("unpaid_break_minutes") || 0), shift_rate: price ? Number(price) : null, active: fd.get("active") !== null || !id };
    const db = admin();
    if (id) await db.from("shift_templates").update(row).eq("id", id).eq("branch_id", me.branchId);
    else await db.from("shift_templates").insert({ ...row, coefficient: 1 });
    await audit(me.id, "schedule", `${id ? "Sửa" : "Tạo"} ca mẫu ${name} (${start}–${end})`);
  }, "Đã lưu ca mẫu");
}

export async function notifyStaff(employeeId: string, title: string, body?: string): Promise<ActionResult> {
  return run(async () => {
    await actor([...MANAGE]);
    await notify(employeeId, { kind: "task", title, body, link: "/viec-ca" });
  }, "Đã gửi nhắc nhở");
}

const NEED_SQL = "Database chưa được cập nhật: chạy file supabase/production/3-khoa-nhan-vien.sql trong Supabase SQL Editor rồi thử lại";

/** Khoá tạm: chặn đăng nhập ngay (mọi lượt mở trang đều kiểm tra), giữ nguyên hồ sơ, lịch, lương. */
export async function lockEmployee(_: unknown, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const id = String(fd.get("id"));
    const preset = String(fd.get("preset") ?? ""), more = String(fd.get("more") ?? "").trim();
    const reason = [preset && preset !== "Khác" ? preset : "", more].filter(Boolean).join(" · ").slice(0, 120);
    const t = await target(id, me);
    if (t.id === me.id) throw new ActionError("Không thể tự khoá tài khoản của mình");
    if (t.role === "owner") throw new ActionError("Không thể khoá tài khoản chủ quán");
    const { error } = await admin().from("employees").update({ locked_at: new Date().toISOString(), locked_reason: reason || null, locked_by: me.id }).eq("id", id);
    if (error) throw new ActionError(error.code === "42703" || error.code === "PGRST204" ? NEED_SQL : "Không khoá được tài khoản");
    await audit(me.id, "staff", `Khoá tài khoản ${t.full_name}`, reason || undefined);
  }, "Đã khoá tài khoản");
}

export async function unlockEmployee(id: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const t = await target(id, me);
    const { error } = await admin().from("employees").update({ locked_at: null, locked_reason: null, locked_by: null }).eq("id", id);
    if (error) throw new ActionError(error.code === "42703" || error.code === "PGRST204" ? NEED_SQL : "Không mở khoá được");
    await audit(me.id, "staff", `Mở khoá tài khoản ${t.full_name}`);
  }, "Đã mở khoá tài khoản");
}

/**
 * Xoá hẳn — chỉ cho tài khoản tạo nhầm / chưa có dữ liệu công & lương.
 * Người đã đi làm phải dùng "Cho nghỉ việc" để giữ lịch sử chấm công, phiếu lương (luật yêu cầu lưu).
 */
export async function deleteEmployee(id: string): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const t = await target(id, me);
    if (t.id === me.id) throw new ActionError("Không thể tự xoá tài khoản của mình");
    if (t.role === "owner") throw new ActionError("Không thể xoá tài khoản chủ quán");
    const db = admin();
    const head = { count: "exact" as const, head: true };
    const [att, slips, logs] = await Promise.all([
      db.from("attendance").select("id", head).eq("employee_id", id).not("check_in", "is", null),
      db.from("payslips").select("id", head).eq("employee_id", id),
      db.from("task_logs").select("id", head).eq("employee_id", id),
    ]);
    if ((att.count ?? 0) + (slips.count ?? 0) + (logs.count ?? 0) > 0)
      throw new ActionError(`${t.full_name} đã có dữ liệu chấm công / lương nên không xoá hẳn được. Dùng "Cho nghỉ việc" để khoá và giữ lịch sử.`);
    // Lịch chưa làm: huỷ và xoá (không có công nên không ảnh hưởng lương)
    await db.from("schedules").delete().eq("employee_id", id);
    const { error } = await db.from("employees").delete().eq("id", id);
    if (error) throw new ActionError(error.code === "23503" ? `${t.full_name} còn dữ liệu liên quan (đơn từ, việc ca…). Dùng "Cho nghỉ việc" thay vì xoá.` : "Không xoá được nhân viên");
    if (t.user_id) await db.auth.admin.deleteUser(t.user_id);
    await audit(me.id, "staff", `Xoá tài khoản ${t.full_name}`, "Tài khoản tạo nhầm / chưa có dữ liệu");
    return { redirect: `/nhan-vien?toast=${encodeURIComponent(`Đã xoá ${t.full_name}`)}` };
  });
}
