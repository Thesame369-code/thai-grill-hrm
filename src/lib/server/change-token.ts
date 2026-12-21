import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Vé đổi mật khẩu tạm: cấp lúc mở màn "Tạo mật khẩu mới" (đang đăng nhập bằng mật khẩu tạm),
 *  để bước Lưu vẫn chạy được nếu phiên đăng nhập bị mất (trình duyệt Zalo/Facebook, để màn hình lâu…). */
const TTL = 6 * 3600_000;
const sign = (empId: string, ts: number) => createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").update(`chg:${empId}:${ts}`).digest("hex");

export function changeTicket(empId: string) {
  const ts = Date.now();
  return `${empId}.${ts}.${sign(empId, ts)}`;
}

export function readChangeTicket(ticket: string): string | null {
  const [empId, tsRaw, sig] = ticket.split(".");
  const ts = Number(tsRaw);
  if (!empId || !ts || !sig || Date.now() - ts > TTL) return null;
  const want = Buffer.from(sign(empId, ts)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? empId : null;
}
