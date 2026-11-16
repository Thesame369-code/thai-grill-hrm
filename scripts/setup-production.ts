/**
 * Khởi tạo dữ liệu lần đầu cho Supabase THẬT (không có dữ liệu mẫu).
 * Chạy 1 lần sau khi đã `supabase db push`. Chạy lại an toàn (bỏ qua phần đã có).
 *
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   npx tsx scripts/setup-production.ts --owner-phone 09xxxxxxxx --owner-name "Họ Tên" \
 *     --lat 10.77 --lng 106.69 --address "39 Nguyễn Trãi, Q1"
 *
 * In ra mật khẩu tạm của chủ quán — đăng nhập lần đầu sẽ bắt đổi mật khẩu.
 */
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { normalizePhone, phoneToEmail } from "../src/lib/phone";

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Thiếu NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
const phone = normalizePhone(arg("owner-phone") ?? "");
const name = arg("owner-name")?.trim();
if (!phone || !name) throw new Error('Cần --owner-phone 09xxxxxxxx --owner-name "Họ Tên"');
const db = createClient(url, key, { auth: { persistSession: false } });

async function main() {
  // 1) Chi nhánh
  let { data: branch } = await db.from("branches").select("*").limit(1).maybeSingle();
  if (!branch) {
    const lat = Number(arg("lat") ?? NaN), lng = Number(arg("lng") ?? NaN);
    ({ data: branch } = await db.from("branches").insert({ name: arg("branch") ?? "Ghiền Thái", address: arg("address") ?? null, lat: Number.isFinite(lat) ? lat : null, lng: Number.isFinite(lng) ? lng : null, radius_m: 100 }).select().single());
    console.log("✓ Tạo chi nhánh", branch!.name, Number.isFinite(lat) ? "" : "(chưa có toạ độ — vào Cài đặt › Chấm công để đặt vị trí)");
  } else console.log("• Đã có chi nhánh", branch.name);

  // 2) Vị trí
  const { count: posCount } = await db.from("positions").select("id", { count: "exact", head: true });
  if (!posCount) {
    await db.from("positions").insert(["Quản lý ca", "Bếp nướng", "Phụ bếp", "Phục vụ", "Pha chế", "Thu ngân"].map((n) => ({ name: n })));
    console.log("✓ Tạo 6 vị trí");
  }

  // 3) Ca mẫu (sửa được trong app › Ca mẫu)
  const { count: tplCount } = await db.from("shift_templates").select("id", { count: "exact", head: true }).eq("branch_id", branch!.id);
  if (!tplCount) {
    await db.from("shift_templates").insert([
      { branch_id: branch!.id, name: "Ca trưa", start_time: "10:00", end_time: "14:00", unpaid_break_minutes: 0, color: "#facc15" },
      { branch_id: branch!.id, name: "Ca full", start_time: "10:00", end_time: "22:00", unpaid_break_minutes: 60, color: "#facc15" },
      { branch_id: branch!.id, name: "Ca tối", start_time: "17:00", end_time: "23:00", unpaid_break_minutes: 0, color: "#dc2626" },
    ]);
    console.log("✓ Tạo 3 ca mẫu");
  }

  // 4) Ngày lễ dương lịch cố định. Tết Âm lịch, Giỗ Tổ và ngày nghỉ liền kề 2/9 đổi theo năm → chủ quán thêm trong app.
  const years = [new Date().getFullYear(), new Date().getFullYear() + 1];
  await db.from("holidays").upsert(years.flatMap((y) => [
    { date: `${y}-01-01`, name: "Tết Dương lịch" }, { date: `${y}-04-30`, name: "Ngày Thống nhất" },
    { date: `${y}-05-01`, name: "Quốc tế Lao động" }, { date: `${y}-09-02`, name: "Quốc khánh" },
  ]), { onConflict: "date", ignoreDuplicates: true });
  console.log(`✓ Ngày lễ cố định ${years.join(", ")} — nhớ thêm Tết Nguyên Đán & Giỗ Tổ trong Cài đặt › Lương & ngày lễ`);

  // 5) Tài khoản chủ quán
  const { data: exist } = await db.from("employees").select("id").eq("phone", phone).maybeSingle();
  if (exist) return console.log("• Số", phone, "đã có tài khoản — bỏ qua");
  const pw = Array.from({ length: 4 }, () => "abcdefghjkmnpqrstuvwxyz"[randomInt(0, 23)]).join("") + randomInt(1000, 10000);
  const u = await db.auth.admin.createUser({ email: phoneToEmail(phone!), password: pw, email_confirm: true, user_metadata: { phone } });
  if (u.error) throw u.error;
  const { data: emp, error } = await db.from("employees").insert({ user_id: u.data.user.id, code: "CQ001", full_name: name, phone, role: "owner", pay_type: "monthly", monthly_salary: 0, must_change_password: true, status: "active" }).select("id").single();
  if (error) { await db.auth.admin.deleteUser(u.data.user.id); throw error; }
  await db.from("employee_branches").insert({ employee_id: emp!.id, branch_id: branch!.id });
  await db.from("employee_prefs").insert({ employee_id: emp!.id });
  console.log(`\n✓ Tài khoản chủ quán: ${phone} · mật khẩu tạm: ${pw}\n  (đăng nhập lần đầu sẽ được yêu cầu đổi mật khẩu)`);
}
main().catch((e) => { console.error("✗", e.message ?? e); process.exit(1); });
