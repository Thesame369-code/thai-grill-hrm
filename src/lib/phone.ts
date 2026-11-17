/** Chuẩn hoá SĐT Việt Nam về dạng 0xxxxxxxxx. Trả về null nếu không hợp lệ. */
export function normalizePhone(input: string): string | null {
  let d = (input || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+84")) d = "0" + d.slice(3);
  else if (d.startsWith("84") && d.length === 11) d = "0" + d.slice(2);
  d = d.replace(/\D/g, "");
  return /^0\d{9}$/.test(d) ? d : null;
}

/** Email nội bộ dùng cho Supabase Auth (đăng nhập bằng SĐT + mật khẩu, không cần SMS). */
export function phoneToEmail(phone: string): string {
  return `${phone}@nv.ghienthai.app`;
}

/** 0901234503 → "0901 234 503" */
export function formatPhone(p?: string | null): string {
  if (!p) return "—";
  return p.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");
}

/** 0901234503 → "0901 ••• 503" */
export function maskPhone(p: string): string {
  return p.replace(/^(\d{4})\d{3}(\d{3})$/, "$1 ••• $2");
}
