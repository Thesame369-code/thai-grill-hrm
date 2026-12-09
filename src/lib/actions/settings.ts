"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit } from "@/lib/server/domain";
import { ddmm } from "@/lib/format";

const OWNER = ["owner"] as const;
const num = (fd: FormData, k: string) => Number(String(fd.get(k) ?? "").replace(",", "."));

export async function saveLocation(_: unknown, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...OWNER]);
    const lat = num(fd, "lat"), lng = num(fd, "lng"), radius = Math.round(num(fd, "radius_m")), acc = Math.round(num(fd, "max_gps_accuracy_m"));
    if (!(lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110)) throw new ActionError("Toạ độ không nằm ở Việt Nam");
    if (!(radius >= 30 && radius <= 500)) throw new ActionError("Bán kính 30–500 m");
    if (!(acc >= 10 && acc <= 200)) throw new ActionError("Độ chính xác 10–200 m");
    await admin().from("branches").update({ lat, lng, radius_m: radius, max_gps_accuracy_m: acc, require_selfie: fd.get("require_selfie") !== null, address: String(fd.get("address") ?? "").trim() || null }).eq("id", me.branchId);
    await audit(me.id, "settings", "Cập nhật vị trí chấm công", `${lat.toFixed(5)}, ${lng.toFixed(5)} · bán kính ${radius} m · GPS ±${acc} m${fd.get("require_selfie") !== null ? " · bắt buộc selfie" : ""}`);
  }, "Đã lưu cài đặt chấm công");
}

export async function saveRules(_: unknown, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...OWNER]);
    const pct = (k: string) => num(fd, k) / 100;
    const row = {
      ot_multiplier_weekday: pct("ot_weekday"), ot_multiplier_weekend: pct("ot_weekend"), ot_multiplier_holiday: pct("ot_holiday"), holiday_regular_multiplier: pct("holiday_regular"),
      night_premium: pct("night_premium"), late_grace_minutes: Math.round(num(fd, "late_grace")), ot_min_minutes: Math.round(num(fd, "ot_min")), ot_rounding_minutes: Math.round(num(fd, "ot_rounding")), payday_of_month: Math.round(num(fd, "payday")),
    };
    // Mặc định của quán: mọi giờ = lương giờ của từng người (không hệ số, không phụ cấp đêm). Chủ quán tắt mới dùng hệ số riêng.
    const flatOt = fd.get("flat_ot") !== null;
    const extra: Record<string, number> = { night_ot_extra: 0 };
    if (flatOt) Object.assign(row, { ot_multiplier_weekday: 1, ot_multiplier_weekend: 1, ot_multiplier_holiday: 1, holiday_regular_multiplier: 1, night_premium: 0 });
    if (row.ot_multiplier_weekday < 1 || row.ot_multiplier_weekend < 1 || row.ot_multiplier_holiday < 1) throw new ActionError("Hệ số không được dưới 100%");
    if (Object.values(row).some((v) => !Number.isFinite(v) || v < 0)) throw new ActionError("Giá trị không hợp lệ");
    if (row.payday_of_month < 1 || row.payday_of_month > 28) throw new ActionError("Ngày trả lương 1–28");
    if (![5, 10, 15, 30].includes(row.ot_rounding_minutes)) throw new ActionError("Làm tròn tăng ca 5/10/15/30 phút");
    await admin().from("branches").update({ ...row, ...extra }).eq("id", me.branchId);
    await audit(me.id, "settings", "Cập nhật hệ số lương", `${flatOt ? "Mọi giờ = lương giờ · " : ""}TC ${Math.round(row.ot_multiplier_weekday * 100)}/${Math.round(row.ot_multiplier_weekend * 100)}/${Math.round(row.ot_multiplier_holiday * 100)}% · đêm +${Math.round(row.night_premium * 100)}%`);
  }, "Đã lưu quy tắc tính lương");
}

export async function addHoliday(_: unknown, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...OWNER]);
    const date = String(fd.get("date") ?? ""), name = String(fd.get("name") ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !name) throw new ActionError("Nhập ngày và tên ngày lễ");
    const { error } = await admin().from("holidays").upsert({ date, name });
    if (error) throw new ActionError("Không lưu được");
    await audit(me.id, "settings", `Thêm ngày lễ ${name} ${ddmm(date)}`);
  }, "Đã thêm ngày lễ");
}

export async function removeHoliday(date: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...OWNER]);
    await admin().from("holidays").delete().eq("date", date);
    await audit(me.id, "settings", `Xoá ngày lễ ${ddmm(date)}`);
  }, "Đã xoá ngày lễ");
}
