import "server-only";
import { admin } from "@/lib/supabase/admin";

export type ReservationStatus = "confirmed" | "cancelled";

export interface Reservation {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  time: string;
  name: string;
  phone: string | null;
  guests: number;
  table: string | null;
  status: ReservationStatus;
  note: string | null;
  createdBy: string | null;
}

const COLS = "id, reserve_date, reserve_time, customer_name, phone, guests, table_label, status, note, creator:employees!reservations_created_by_fkey(full_name)";

const toRow = (r: any): Reservation => ({
  id: r.id, date: r.reserve_date, time: String(r.reserve_time).slice(0, 5), name: r.customer_name, phone: r.phone, guests: r.guests,
  table: r.table_label, status: r.status, note: r.note, createdBy: r.creator?.full_name ?? null,
});

/** Mọi lượt đặt của 1 ngày (cả đã hủy), theo giờ đến. */
export async function reservationsOn(branchId: string, date: string): Promise<Reservation[]> {
  const { data } = await admin().from("reservations").select(COLS).eq("branch_id", branchId).eq("reserve_date", date).order("reserve_time").order("created_at");
  return (data ?? []).map(toRow);
}

/** Các lượt đặt từ `from` trở đi (cả đã hủy), gần nhất trước. */
export async function reservationsFrom(branchId: string, from: string, limit = 200): Promise<Reservation[]> {
  const { data } = await admin().from("reservations").select(COLS).eq("branch_id", branchId).gte("reserve_date", from).order("reserve_date").order("reserve_time").limit(limit);
  return (data ?? []).map(toRow);
}

export async function reservationById(branchId: string, id: string): Promise<Reservation | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await admin().from("reservations").select(COLS).eq("branch_id", branchId).eq("id", id).maybeSingle();
  return data ? toRow(data) : null;
}

/** Số lượt đặt còn hiệu lực (đã xác nhận) từ hôm nay trở đi. */
export async function upcomingCount(branchId: string, today: string): Promise<number> {
  const { count } = await admin().from("reservations").select("id", { count: "exact", head: true }).eq("branch_id", branchId).eq("status", "confirmed").gte("reserve_date", today);
  return count ?? 0;
}

export const STATUS_LABEL: Record<ReservationStatus, string> = { confirmed: "Đã xác nhận", cancelled: "Đã hủy" };
