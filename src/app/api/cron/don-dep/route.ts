import { NextResponse, type NextRequest } from "next/server";
import { admin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Dọn dẹp hằng ngày (Vercel Cron): xoá ảnh selfie quá 90 ngày, ảnh việc ca quá 180 ngày,
 * mã OTP hết hạn. Bảo vệ bằng CRON_SECRET (Vercel tự gửi header Authorization: Bearer <CRON_SECRET>).
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = admin();
  const cutoff = new Date(Date.now() - 90 * 86400e3).toISOString();
  let selfies = 0;
  for (;;) {
    const { data } = await db.from("attendance").select("id, check_in_photo, check_out_photo").lt("check_in", cutoff).or("check_in_photo.not.is.null,check_out_photo.not.is.null").limit(200);
    if (!data?.length) break;
    const paths = data.flatMap((a) => [a.check_in_photo, a.check_out_photo]).filter(Boolean) as string[];
    if (paths.length) await db.storage.from("selfies").remove(paths);
    await db.from("attendance").update({ check_in_photo: null, check_out_photo: null }).in("id", data.map((a) => a.id));
    selfies += paths.length;
    if (data.length < 200) break;
  }
  const taskCut = new Date(Date.now() - 180 * 86400e3).toISOString().slice(0, 10);
  const { data: tl } = await db.from("task_logs").select("id, photo").lt("work_date", taskCut).not("photo", "is", null).limit(500);
  if (tl?.length) {
    await db.storage.from("task-photos").remove(tl.map((t) => t.photo!));
    await db.from("task_logs").update({ photo: null }).in("id", tl.map((t) => t.id));
  }
  // Mức lương hẹn ngày: tới ngày hiệu lực thì cập nhật "mức hiện tại" của nhân viên
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const { data: due } = await db.from("pay_rates").select("employee_id, effective_from, pay_type, hourly_rate, shift_rate, standard_shift_hours, monthly_salary").lte("effective_from", today).gt("effective_from", "2000-01-01").order("effective_from");
  const latest = new Map<string, any>();
  for (const r of due ?? []) latest.set(r.employee_id, r);
  let payUpdated = 0;
  for (const [empId, r] of latest) {
    const { error } = await db.from("employees").update({ pay_type: r.pay_type, hourly_rate: r.hourly_rate, shift_rate: r.shift_rate, standard_shift_hours: r.standard_shift_hours ?? 6, monthly_salary: r.monthly_salary }).eq("id", empId);
    if (!error) payUpdated++;
  }
  await db.from("password_resets").delete().lt("created_at", new Date(Date.now() - 86400e3).toISOString());
  return NextResponse.json({ ok: true, selfies, taskPhotos: tl?.length ?? 0, payUpdated });
}
