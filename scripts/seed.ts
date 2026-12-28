/**
 * Dữ liệu mẫu cho môi trường DEV (Supabase local). KHÔNG chạy trên production.
 *   npx tsx scripts/seed.ts
 * Tất cả tài khoản mẫu dùng mật khẩu: ghienthai123
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { addDays, mondayOf, shiftInstants, todayVN } from "../src/lib/schedule";
import { buildPayslip, getBranch, monthPeriod } from "../src/lib/payroll/build";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/127\.0\.0\.1|localhost/.test(URL) && !process.argv.includes("--force")) {
  console.error("Từ chối seed vào Supabase không phải local. Thêm --force nếu thật sự muốn.");
  process.exit(1);
}
const db = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
// Bulk insert: cột thiếu dùng DEFAULT của DB thay vì NULL.
const rawFrom = db.from.bind(db);
(db as any).from = (t: string) => {
  const q: any = rawFrom(t);
  const ins = q.insert.bind(q);
  q.insert = (v: any, o?: any) => ins(v, { defaultToNull: false, ...(o ?? {}) });
  return q;
};
const PASSWORD = "ghienthai123";
const today = todayVN();
const VN = 7 * 3600_000;
const at = (date: string, hm: string, plusDays = 0) => new Date(Date.parse(`${addDays(date, plusDays)}T${hm}:00+07:00`)).toISOString();
const inst = (d: string, t: { startTime: string; endTime: string }) => { const r = shiftInstants(d, t); return { starts_at: r.startsAt, ends_at: r.endsAt }; };
const must = <T>(r: { data: T; error: any }, what: string): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

/** Yêu cầu chạy sau `supabase db reset` (bảng trống). Chỉ xoá tài khoản auth cũ. */
async function reset() {
  const { count } = await db.from("employees").select("id", { count: "exact", head: true });
  if (count) throw new Error("DB đã có dữ liệu. Chạy: npm run db:reset");
  const { data: users } = await db.auth.admin.listUsers({ perPage: 1000 });
  for (const u of users?.users ?? []) await db.auth.admin.deleteUser(u.id);
}

async function main() {
  console.log("Seed ngày", today);
  await reset();

  const branch = must(
    await db.from("branches").insert({
      name: "Ghiền Thái",
      address: "39 Nguyễn Trãi, Q.1, TP.HCM",
      lat: 10.7712,
      lng: 106.6935,
      radius_m: 100,
    }).select().single(),
    "branch",
  ) as any;

  const posNames = ["Bếp", "Pha chế", "Phục vụ", "Thu ngân", "Quản lý ca"];
  const positions = must(await db.from("positions").insert(posNames.map((name) => ({ name }))).select(), "positions") as any[];
  const pos = (n: string) => positions.find((p) => p.name === n).id;

  const tpl = must(
    await db.from("shift_templates").insert([
      { branch_id: branch.id, name: "Ca sáng", start_time: "08:00", end_time: "15:00", unpaid_break_minutes: 0, color: "#facc15" },
      { branch_id: branch.id, name: "Ca tối", start_time: "15:00", end_time: "22:00", unpaid_break_minutes: 0, color: "#dc2626" },
      { branch_id: branch.id, name: "Ca lẻ", start_time: "17:30", end_time: "22:00", unpaid_break_minutes: 0, color: "#15803d" },
    ]).select(),
    "templates",
  ) as any[];
  const T = Object.fromEntries(tpl.map((t) => [t.name, t]));

  type E = { code: string; name: string; phone: string; role: string; pos?: string; pay: any; hired: string; status?: string };
  const people: E[] = [
    { code: "CQ001", name: "Trần Minh Quân", phone: "0900000001", role: "owner", pay: { pay_type: "monthly", monthly_salary: 0 }, hired: "2024-01-01" },
    { code: "QL001", name: "Nguyễn Thu Hạnh", phone: "0901234500", role: "manager", pos: "Quản lý ca", pay: { pay_type: "monthly", monthly_salary: 12000000 }, hired: "2024-03-01" },
    { code: "NV003", name: "Nguyễn Văn An", phone: "0901234503", role: "staff", pos: "Bếp", pay: { pay_type: "per_shift", shift_rate: 280000, standard_shift_hours: 6 }, hired: "2025-03-02" },
    { code: "NV004", name: "Trần Thị Cúc", phone: "0901234504", role: "staff", pos: "Bếp", pay: { pay_type: "per_shift", shift_rate: 270000, standard_shift_hours: 6 }, hired: "2025-04-10" },
    { code: "NV005", name: "Lê Gia Huy", phone: "0901234505", role: "staff", pos: "Phục vụ", pay: { pay_type: "hourly", hourly_rate: 28000 }, hired: "2025-05-01" },
    { code: "NV006", name: "Phạm Phú Cường", phone: "0901234506", role: "staff", pos: "Bếp", pay: { pay_type: "per_shift", shift_rate: 290000, standard_shift_hours: 6 }, hired: "2025-01-15" },
    { code: "NV007", name: "Võ Lan Ngọc", phone: "0907112845", role: "staff", pos: "Phục vụ", pay: { pay_type: "hourly", hourly_rate: 27000 }, hired: "2025-06-01" },
    { code: "NV008", name: "Hồ Ngọc Hà", phone: "0901234508", role: "staff", pos: "Phục vụ", pay: { pay_type: "hourly", hourly_rate: 25000 }, hired: "2025-07-01" },
    { code: "NV009", name: "Châu Minh Phát", phone: "0901234509", role: "staff", pos: "Pha chế", pay: { pay_type: "hourly", hourly_rate: 26000 }, hired: "2025-08-01" },
    { code: "NV010", name: "Đặng Mai Khanh", phone: "0901234510", role: "staff", pos: "Phục vụ", pay: { pay_type: "hourly", hourly_rate: 25000 }, hired: "2025-09-01" },
    { code: "NV011", name: "Bùi Đức Thịnh", phone: "0901234511", role: "staff", pos: "Bếp", pay: { pay_type: "hourly", hourly_rate: 26000 }, hired: "2025-09-15" },
    { code: "NV012", name: "Lý Bảo Ngọc", phone: "0901234512", role: "staff", pos: "Thu ngân", pay: { pay_type: "hourly", hourly_rate: 27000 }, hired: "2025-10-01" },
    { code: "NV013", name: "Tạ Thanh Tâm", phone: "0901234513", role: "staff", pos: "Phục vụ", pay: { pay_type: "hourly", hourly_rate: 24000 }, hired: "2025-02-01", status: "inactive" },
  ];
  const emp: Record<string, any> = {};
  for (const p of people) {
    const u = await db.auth.admin.createUser({ email: `${p.phone}@nv.ghienthai.app`, password: PASSWORD, email_confirm: true, user_metadata: { phone: p.phone } });
    if (u.error) throw u.error;
    const row = must(
      await db.from("employees").insert({
        user_id: u.data.user.id,
        code: p.code,
        full_name: p.name,
        phone: p.phone,
        role: p.role,
        position_id: p.pos ? pos(p.pos) : null,
        status: p.status ?? "active",
        hired_on: p.hired,
        photo_consent_at: p.code === "NV003" ? null : "2026-11-01T02:00:00Z",
        bank_name: "Vietcombank",
        bank_account: "0071000" + p.phone.slice(-6),
        ...p.pay,
      }).select().single(),
      "employee " + p.code,
    );
    emp[p.code] = row;
  }
  await db.from("employee_branches").insert(Object.values(emp).map((e: any) => ({ employee_id: e.id, branch_id: branch.id })));
  await db.from("employee_prefs").insert(Object.values(emp).map((e: any) => ({ employee_id: e.id })));

  // Ngày lễ
  await db.from("holidays").insert([
    { date: "2026-09-01", name: "Quốc khánh" },
    { date: "2026-09-02", name: "Quốc khánh" },
    { date: "2027-01-01", name: "Tết Dương lịch" },
    ...["2027-02-05", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09"].map((date) => ({ date, name: "Tết Nguyên Đán" })),
  ]);

  // ── Lịch: từ đầu tháng trước tới hết tuần sau. Mẫu theo thứ (T2..CN) ──
  const plan: Record<string, (string | null)[]> = {
    QL001: ["Ca sáng", "Ca sáng", null, "Ca sáng", "Ca sáng", "Ca sáng", null],
    NV003: ["Ca tối", "Ca tối", "Ca tối", "Ca tối", "Ca tối", "Ca tối", null],
    NV004: ["Ca tối", "Ca tối", null, "Ca sáng", "Ca tối", "Ca tối", "Ca tối"],
    NV005: ["Ca tối", null, "Ca tối", "Ca tối", "Ca tối", "Ca lẻ", "Ca tối"],
    NV006: ["Ca tối", "Ca sáng", "Ca tối", null, "Ca tối", "Ca sáng", "Ca sáng"],
    NV007: ["Ca lẻ", "Ca lẻ", null, "Ca lẻ", "Ca lẻ", "Ca tối", "Ca sáng"],
    NV008: ["Ca sáng", "Ca sáng", "Ca sáng", null, "Ca sáng", "Ca sáng", null],
    NV009: ["Ca tối", "Ca tối", "Ca tối", "Ca tối", null, "Ca tối", "Ca tối"],
    NV010: [null, "Ca tối", "Ca tối", "Ca tối", "Ca lẻ", "Ca tối", "Ca tối"],
    NV011: ["Ca sáng", null, "Ca sáng", "Ca sáng", "Ca sáng", "Ca sáng", "Ca sáng"],
    NV012: ["Ca sáng", "Ca sáng", "Ca sáng", null, "Ca sáng", "Ca sáng", null],
  };
  const prevMonth = monthPeriod(addDays(today.slice(0, 8) + "01", -1));
  const from = prevMonth.start;
  const to = addDays(mondayOf(today), 13);
  const schedules: any[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const wd = (new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7;
    for (const [code, days] of Object.entries(plan)) {
      const name = days[wd];
      if (!name) continue;
      const t = T[name];
      schedules.push({
        employee_id: emp[code].id,
        branch_id: branch.id,
        shift_template_id: t.id,
        work_date: d,
        ...inst(d, { startTime: t.start_time.slice(0, 5), endTime: t.end_time.slice(0, 5) }),
        unpaid_break_minutes: t.unpaid_break_minutes,
        status: "approved",
      });
    }
  }
  const sch = must(await db.from("schedules").insert(schedules).select(), "schedules") as any[];
  const codeOf = new Map(Object.entries(emp).map(([c, e]: any) => [e.id, c]));
  const nowMs = Date.now();

  // ── Chấm công cho các ca đã diễn ra ──
  const d1 = addDays(today, -1), d2 = addDays(today, -2), d3 = addDays(today, -3);
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 9301 + 49297) % 233280; return Math.floor((seed / 233280) * n); };
  const att: any[] = [];
  for (const s of sch) {
    const code = codeOf.get(s.employee_id)!;
    const start = Date.parse(s.starts_at), end = Date.parse(s.ends_at);
    if (start > nowMs) continue;
    if (s.work_date === today && ["NV003", "NV007"].includes(code)) continue; // An chưa vào ca, Lan Ngọc vắng chưa báo
    let cin = start - (1 + rnd(5)) * 60000;
    let cout: number | null = end + rnd(5) * 60000;
    const row: any = { employee_id: s.employee_id, branch_id: branch.id, schedule_id: s.id, method: "gps_selfie", check_in_lat: 10.7714, check_in_lng: 106.6936, check_in_distance_m: 18 + rnd(20), check_in_accuracy_m: 6 + rnd(8), device: "iPhone · Safari" };
    // Kịch bản theo thiết kế
    if (code === "NV003" && s.work_date === d3) { cout = end + 80 * 60000; row.ot_status = "pending"; row.ot_reason = "Dọn bếp sau tiệc 20 khách"; row.ot_requested_minutes = 75; }
    if (code === "NV003" && s.work_date === d2) { cin = start + 2 * 60000; cout = null; }
    if (code === "NV005" && s.work_date === d1) { cout = end + 45 * 60000; row.ot_status = "pending"; row.ot_reason = "Khách ngồi muộn"; row.ot_requested_minutes = 45; }
    if (code === "NV003" && [addDays(today, -4), addDays(today, -9)].includes(s.work_date)) { cin = start + (s.work_date === addDays(today, -4) ? 12 : 15) * 60000; row.late_reason = "Kẹt xe đoạn Nguyễn Trãi"; }
    if (code === "NV006" && s.work_date === today) cin = start + 6 * 60000;
    if (code === "NV003" && s.work_date === addDays(today, -7)) { cout = end + 45 * 60000; row.ot_status = "approved"; row.ot_requested_minutes = 45; row.ot_approved_minutes = 45; }
    if (cout && cout > nowMs) cout = null; // ca đang diễn ra
    row.check_in = new Date(cin).toISOString();
    row.check_out = cout ? new Date(cout).toISOString() : null;
    if (cout) { row.check_out_lat = 10.7713; row.check_out_lng = 106.6935; row.check_out_distance_m = 15 + rnd(20); }
    row.late_minutes = Math.max(0, Math.round((cin - start) / 60000));
    row.status = s.work_date < d3 ? "approved" : "pending";
    att.push(row);
  }
  const attRows = must(await db.from("attendance").insert(att).select("id, employee_id, schedule_id, check_in"), "attendance") as any[];
  const anMissing = attRows.find((a) => a.employee_id === emp.NV003.id && sch.find((s) => s.id === a.schedule_id)?.work_date === d2);

  // ── Kỳ lương tháng trước: đã khoá, phiếu đã gửi; An chưa xác nhận ──
  const b = await getBranch(db, branch.id);
  const p10 = must(await db.from("payroll_periods").insert({ branch_id: branch.id, period_start: prevMonth.start, period_end: prevMonth.end, status: "draft" }).select().single(), "period") as any;
  await db.from("pay_components").insert([
    { period_id: p10.id, employee_id: emp.NV003.id, kind: "allowance", label: "Gửi xe", amount: 150000 },
    { period_id: p10.id, employee_id: emp.NV003.id, kind: "bonus", label: "Thưởng doanh số", amount: 300000 },
    { period_id: p10.id, employee_id: emp.NV003.id, kind: "penalty", label: "Làm vỡ ly", amount: 20000 },
    { period_id: p10.id, employee_id: emp.NV004.id, kind: "allowance", label: "Gửi xe", amount: 150000 },
  ]);
  let total = 0, count = 0;
  const payout = addDays(addDays(prevMonth.end, 1), b.payday_of_month - 1);
  for (const [code, e] of Object.entries(emp)) {
    if (e.role === "owner" || e.status !== "active") continue;
    const built = await buildPayslip(db, e, prevMonth.start, prevMonth.end, b);
    const p = built.payslip;
    total += p.net; count++;
    const sentAt = new Date(Date.parse(prevMonth.end + "T00:00:00Z") + 86400000 + 1 * 3600000).toISOString();
    await db.from("payslips").insert({
      period_id: p10.id, employee_id: e.id,
      total_regular_minutes: p.totalRegularMinutes, total_overtime_minutes: p.totalOvertimeMinutes, total_night_minutes: p.totalNightMinutes,
      base_pay: p.basePay, overtime_pay: p.overtimePay, night_pay: p.nightPay, allowances: p.allowances, bonuses: p.bonuses,
      penalties: p.penalties, deductions: p.deductions, gross: p.gross, net: p.net,
      detail: { scheduledBasePay: p.scheduledBasePay, lateDeduction: p.lateDeduction, lateMinutes: p.lateMinutes, lateCount: p.lateCount, workedShifts: p.workedShifts, absentCount: p.absentCount, components: built.components, lines: built.shifts.map((s) => ({ ...s.line, scheduleId: s.schedule.id, checkIn: s.attendance?.check_in ?? null, checkOut: s.attendance?.check_out ?? null, late: s.result.lateMinutes, isLate: s.result.isLate })) },
      status: code === "NV003" ? "sent" : code === "NV004" ? "confirmed" : "paid",
      sent_at: sentAt,
      confirmed_at: code === "NV003" ? null : sentAt,
      payout_expected: payout,
    });
  }
  await db.from("payroll_periods").update({ status: "locked", locked_at: new Date(Date.parse(prevMonth.end + "T14:40:00Z")).toISOString(), locked_by: emp.CQ001.id, total_net: total, payslip_count: count }).eq("id", p10.id);
  // Kỳ hiện tại (nháp) + khoản cố định
  const cur = monthPeriod(today);
  const pCur = must(await db.from("payroll_periods").insert({ branch_id: branch.id, period_start: cur.start, period_end: cur.end, status: "draft" }).select().single(), "period cur") as any;
  await db.from("pay_components").insert([
    { period_id: pCur.id, employee_id: emp.NV003.id, kind: "allowance", label: "Gửi xe", amount: 150000 },
    { period_id: pCur.id, employee_id: emp.NV003.id, kind: "bonus", label: "Thưởng doanh số", amount: 300000 },
    { period_id: pCur.id, employee_id: emp.NV003.id, kind: "penalty", label: "Làm vỡ ly", amount: 20000 },
  ]);

  // ── Chấm công bù đang chờ cho ca quên chấm ra ──
  if (anMissing) {
    const s = sch.find((x) => x.id === anMissing.schedule_id);
    await db.from("missed_punches").insert({ attendance_id: anMissing.id, employee_id: emp.NV003.id, requested_check_out: new Date(Date.parse(s.ends_at) + 10 * 60000).toISOString(), requested_at: new Date(Date.parse(s.ends_at) + 10 * 60000).toISOString(), kind: "check_out", reason: "Hết ca đông khách, em dọn xong vội về quên bấm" });
  }

  // ── Đơn từ ──
  const nextFri = addDays(mondayOf(today), 4), nextSat = addDays(mondayOf(today), 5);
  await db.from("leave_requests").insert([
    { employee_id: emp.NV003.id, leave_type: "annual", from_date: nextFri, to_date: nextSat, days: 2, reason: "Về quê dự đám cưới em gái", created_at: at(today, "09:12") },
    { employee_id: emp.NV003.id, leave_type: "sick", from_date: addDays(today, -8), to_date: addDays(today, -8), days: 1, reason: "Sốt, có giấy khám", status: "approved", decided_by: emp.QL001.id, decided_at: at(today, "08:00", -9) },
    { employee_id: emp.NV003.id, leave_type: "unpaid", from_date: addDays(prevMonth.start, 25), to_date: addDays(prevMonth.start, 25), days: 1, reason: "Việc gia đình", status: "rejected", decided_by: emp.QL001.id, decided_at: at(prevMonth.start, "10:20", 20), decision_note: "Cuối tuần thiếu người bếp nướng. Em đổi sang ngày khác được không?" },
    { employee_id: emp.NV007.id, leave_type: "sick", from_date: addDays(today, 2), to_date: addDays(today, 2), days: 1, reason: "Khám răng", created_at: at(today, "07:30") },
  ]);
  const schOf = (code: string, date: string) => sch.find((s) => s.employee_id === emp[code].id && s.work_date === date);
  const wed = addDays(mondayOf(today), 2), thu = addDays(mondayOf(today), 3);
  const anWed = schOf("NV003", wed), cucThu = schOf("NV004", thu);
  if (anWed && cucThu && wed > today) {
    await db.from("swap_requests").insert({ requester_id: emp.NV003.id, requester_schedule_id: anWed.id, target_employee_id: emp.NV004.id, target_schedule_id: cucThu.id, message: "Tối thứ 4 em có lịch học, Cúc đổi giúp em nhé 🙏", target_status: "accepted", target_responded_at: at(today, "11:02"), status: "pending_manager", created_at: at(today, "09:40") });
  }
  // Ca trống
  const sat = addDays(mondayOf(today), 5), sun = addDays(mondayOf(today), 6);
  await db.from("open_shifts").insert([
    { branch_id: branch.id, shift_template_id: T["Ca tối"].id, position_id: pos("Bếp"), work_date: sat, ...inst(sat, { startTime: "15:00", endTime: "22:00" }), reason: "Gia Huy nhường", posted_by: emp.QL001.id },
    { branch_id: branch.id, shift_template_id: T["Ca lẻ"].id, position_id: pos("Bếp"), work_date: sun, ...inst(sun, { startTime: "17:30", endTime: "22:00" }), reason: "Thiếu 1 người", posted_by: emp.QL001.id },
    { branch_id: branch.id, shift_template_id: T["Ca sáng"].id, position_id: pos("Phục vụ"), work_date: addDays(mondayOf(today), 7), ...inst(addDays(mondayOf(today), 7), { startTime: "08:00", endTime: "15:00" }), reason: "Thiếu 1 người", posted_by: emp.QL001.id },
  ]);

  // ── Việc ca ──
  const tasks = must(await db.from("tasks").insert([
    { branch_id: branch.id, title: "Nhóm than, kiểm tra bếp", phase: "open", due_time: "15:30", requires_photo: true, shift_template_ids: [T["Ca tối"].id], position_id: pos("Bếp"), instructions: "1. Nhóm than trước 17:15.\n2. Kiểm tra vỉ, kẹp, quạt hút.", created_by: emp.QL001.id },
    { branch_id: branch.id, title: "Sơ chế 5 kg ba chỉ, 3 kg mực", phase: "open", due_time: "15:30", shift_template_ids: [T["Ca tối"].id], position_id: pos("Bếp"), created_by: emp.QL001.id },
    { branch_id: branch.id, title: "Kiểm tra nhiệt độ tủ mát (≤ 5°C)", phase: "open", due_time: "15:30", requires_photo: true, shift_template_ids: [T["Ca tối"].id], position_id: pos("Bếp"), created_by: emp.QL001.id },
    { branch_id: branch.id, title: "Thay dầu chiên lúc 20:00", phase: "during", due_time: "20:00", shift_template_ids: [T["Ca tối"].id], position_id: pos("Bếp"), created_by: emp.QL001.id },
    { branch_id: branch.id, title: "Bổ sung nước chấm Thái", phase: "during", shift_template_ids: [T["Ca tối"].id], position_id: pos("Bếp"), instructions: "Khi còn dưới 1/3 hũ.", created_by: emp.QL001.id },
    { branch_id: branch.id, title: "Vệ sinh bếp & khay than", phase: "close", due_time: "22:00", requires_photo: true, shift_template_ids: [T["Ca tối"].id], position_id: pos("Bếp"), instructions: "1. Đổ than nguội vào thùng kim loại.\n2. Cạo sạch vỉ nướng, ngâm nước rửa 10 phút.\n3. Lau khô mặt bếp, không để dầu mỡ đọng.", created_by: emp.QL001.id },
    { branch_id: branch.id, title: "Đổ rác, khoá gas", phase: "close", due_time: "22:00", requires_photo: true, shift_template_ids: [T["Ca tối"].id], position_id: pos("Bếp"), created_by: emp.QL001.id },
    { branch_id: branch.id, title: "Lau kính mặt tiền", phase: "during", due_time: "21:00", shift_template_ids: [T["Ca tối"].id, T["Ca lẻ"].id], position_id: pos("Phục vụ"), created_by: emp.QL001.id },
  ]).select(), "tasks") as any[];
  const tk = (title: string) => tasks.find((t) => t.title.startsWith(title)).id;
  await db.from("task_logs").insert([
    { task_id: tk("Nhóm than"), employee_id: emp.NV006.id, work_date: today, done_at: at(today, "17:08") },
    { task_id: tk("Sơ chế"), employee_id: emp.NV006.id, work_date: today, done_at: at(today, "17:25") },
    { task_id: tk("Kiểm tra nhiệt độ"), employee_id: emp.NV006.id, work_date: today, done_at: at(today, "17:26") },
  ]);

  // ── Đặt bàn & quỹ ve chai ──
  const tomorrow = addDays(today, 1);
  await db.from("reservations").insert([
    { branch_id: branch.id, reserve_date: today, reserve_time: "18:30", customer_name: "Anh Tuấn", phone: "0903111222", guests: 6, table_label: "Bàn 12", note: "Sinh nhật, chuẩn bị nến", created_by: emp.QL001.id },
    { branch_id: branch.id, reserve_date: today, reserve_time: "19:00", customer_name: "Chị Mai", phone: "0912333444", guests: 4, table_label: "Sân ngoài", created_by: emp.QL001.id },
    { branch_id: branch.id, reserve_date: today, reserve_time: "20:15", customer_name: "Công ty Hoàng Long", guests: 12, table_label: "Bàn 5 + 6", status: "cancelled", note: "Khách báo dời lịch", created_by: emp.CQ001.id },
    { branch_id: branch.id, reserve_date: tomorrow, reserve_time: "18:00", customer_name: "Anh Khoa", phone: "0987555666", guests: 8, table_label: "Phòng lạnh", created_by: emp.QL001.id },
    { branch_id: branch.id, reserve_date: addDays(today, 3), reserve_time: "19:30", customer_name: "Chị Hằng", guests: 2, created_by: emp.CQ001.id },
  ]);
  const monthsAgo = (n: number, day: string) => { const d = new Date(Date.parse(today.slice(0, 8) + "01T00:00:00Z")); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 8) + day; };
  await db.from("scrap_incomes").insert([
    { branch_id: branch.id, income_date: monthsAgo(3, "12"), amount: 1_450_000, note: "Lon bia + thùng giấy", created_by: emp.CQ001.id },
    { branch_id: branch.id, income_date: monthsAgo(2, "09"), amount: 1_280_000, note: "Lon bia", created_by: emp.QL001.id },
    { branch_id: branch.id, income_date: monthsAgo(1, "15"), amount: 1_120_000, note: "Chai nhựa, lon", created_by: emp.QL001.id },
    { branch_id: branch.id, income_date: today.slice(0, 8) + "01", amount: 650_000, note: "Thùng giấy", created_by: emp.QL001.id },
  ]);
  const scrapPayout = must(await db.from("scrap_payouts").insert({ branch_id: branch.id, payout_date: monthsAgo(1, "28"), amount: 3_000_000, per_person: 500_000, note: "Chia cuối tháng", created_by: emp.CQ001.id }).select().single(), "scrap payout") as any;
  await db.from("scrap_payout_recipients").insert(["NV003", "NV004", "NV006", "NV007", "NV008", "NV009"].map((c) => ({ payout_id: scrapPayout.id, employee_id: emp[c].id, amount: 500_000 })));

  // ── Thông báo ──
  await db.from("notifications").insert([
    { employee_id: emp.NV003.id, kind: "payslip", title: `Phiếu lương ${prevMonth.label} đã sẵn sàng`, body: `Xác nhận trước ngày ${payout.slice(8, 10)}/${payout.slice(5, 7)}`, link: "/phieu-luong", created_at: at(today, "08:00") },
    { employee_id: emp.NV003.id, kind: "shift", title: "Ca trống: Ca lẻ " + sun.slice(8, 10) + "/" + sun.slice(5, 7), body: "Bếp · 17:30 – 22:00 · thiếu 1 người", link: "/ca-trong", created_at: at(today, "07:30") },
    { employee_id: emp.NV003.id, kind: "attendance", title: `Bạn chưa chấm công ra ca ${d2.slice(8, 10)}/${d2.slice(5, 7)}`, body: "Gửi chấm công bù để không bị chặn chốt lương", link: "/cham-cong/lich-su", created_at: at(d2, "23:30"), read_at: at(d1, "08:00") },
    { employee_id: emp.NV003.id, kind: "swap", title: "Thị Cúc đồng ý đổi ca", body: "Đang chờ quản lý duyệt", link: "/doi-ca", created_at: at(today, "11:02"), read_at: at(today, "11:10") },
  ]);
  console.log("Xong. Tài khoản mẫu (mật khẩu: " + PASSWORD + "):");
  for (const p of people) console.log(`  ${p.role.padEnd(8)} ${p.phone}  ${p.name}${p.status ? " (đã nghỉ)" : ""}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
