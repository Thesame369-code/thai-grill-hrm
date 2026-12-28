"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit } from "@/lib/server/domain";
import { todayVN } from "@/lib/schedule";

const MANAGE = ["owner", "manager"] as const;
const STATUSES = ["confirmed", "cancelled"] as const;
type Status = (typeof STATUSES)[number];

const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function isRealDate(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(d + "T00:00:00Z");
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
}

/** Thêm / sửa một lượt đặt bàn — chỉ chủ quán và quản lý. Nhân viên chỉ xem. */
export async function saveReservation(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const id = String(fd.get("id") ?? "");
    const date = String(fd.get("reserve_date") ?? "");
    const time = String(fd.get("reserve_time") ?? "").slice(0, 5);
    const name = String(fd.get("customer_name") ?? "").trim().replace(/\s+/g, " ");
    const phone = String(fd.get("phone") ?? "").replace(/[\s.\-()]/g, "");
    const guests = Number(String(fd.get("guests") ?? "").trim() || "2");
    const table = String(fd.get("table_label") ?? "").trim();
    const note = String(fd.get("note") ?? "").trim();
    const status = String(fd.get("status") ?? "confirmed") as Status;

    if (!isRealDate(date)) throw new ActionError("Chọn ngày đến");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new ActionError("Chọn giờ đến");
    if (name.length < 2) throw new ActionError("Nhập tên khách hàng");
    if (name.length > 80) throw new ActionError("Tên khách hàng quá dài");
    if (phone && !/^\+?\d{8,15}$/.test(phone)) throw new ActionError("Số điện thoại không hợp lệ");
    if (!Number.isInteger(guests) || guests < 1 || guests > 500) throw new ActionError("Số lượng khách phải từ 1 đến 500");
    if (!STATUSES.includes(status)) throw new ActionError("Trạng thái không hợp lệ");
    if (!id && date < todayVN()) throw new ActionError("Ngày đến đã qua, hãy chọn hôm nay hoặc ngày sau");

    const row = {
      reserve_date: date, reserve_time: time, customer_name: name, phone: phone || null, guests,
      table_label: table.slice(0, 60) || null, note: note.slice(0, 300) || null, status,
    };
    const db = admin();
    if (id) {
      const { data, error } = await db.from("reservations").update({ ...row, updated_by: me.id, updated_at: new Date().toISOString() }).eq("id", id).eq("branch_id", me.branchId).select("id");
      if (error) throw new ActionError("Không lưu được đặt bàn");
      if (!data?.length) throw new ActionError("Không tìm thấy lượt đặt bàn này");
      await audit(me.id, "booking", `Sửa đặt bàn: ${name}`, `${time} ${dm(date)} · ${guests} khách${row.table_label ? ` · ${row.table_label}` : ""}${status === "cancelled" ? " · đã hủy" : ""}`);
    } else {
      const { error } = await db.from("reservations").insert({ ...row, branch_id: me.branchId, created_by: me.id, updated_by: me.id });
      if (error) throw new ActionError("Không lưu được đặt bàn");
      await audit(me.id, "booking", `Thêm đặt bàn: ${name}`, `${time} ${dm(date)} · ${guests} khách${row.table_label ? ` · ${row.table_label}` : ""}`);
    }
    return { redirect: `/dat-ban?d=${date}` };
  }, "Đã lưu đặt bàn");
}

/** Đổi nhanh trạng thái ngay trên danh sách: Đã xác nhận ↔ Đã hủy. */
export async function setReservationStatus(id: string, status: Status): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    if (!STATUSES.includes(status)) throw new ActionError("Trạng thái không hợp lệ");
    const { data, error } = await admin().from("reservations").update({ status, updated_by: me.id, updated_at: new Date().toISOString() }).eq("id", id).eq("branch_id", me.branchId).select("customer_name, reserve_date, reserve_time");
    if (error) throw new ActionError("Không cập nhật được");
    const r = data?.[0];
    if (!r) throw new ActionError("Không tìm thấy lượt đặt bàn này");
    await audit(me.id, "booking", `${status === "cancelled" ? "Hủy đặt bàn" : "Xác nhận lại đặt bàn"}: ${r.customer_name}`, `${String(r.reserve_time).slice(0, 5)} ${dm(r.reserve_date)}`);
  }, status === "cancelled" ? "Đã hủy đặt bàn" : "Đã xác nhận lại");
}
