// Định dạng dùng chung (client + server). Giờ Việt Nam UTC+7.
const VN = 7 * 3600_000;

export function vnd(n: number | null | undefined, opts: { sign?: boolean } = {}): string {
  if (n == null) return "—";
  const s = Math.abs(Math.round(n)).toLocaleString("vi-VN") + "đ";
  if (n < 0) return "−" + s;
  return opts.sign && n > 0 ? "+" + s : s;
}

/** 118543333 → "118,5tr" */
export function vndShort(n: number): string {
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(".", ",").replace(",0", "") + "tr";
  if (Math.abs(n) >= 1000) return Math.round(n / 1000) + "k";
  return String(n);
}

export function minutesLabel(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m}p`;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

export function minutesLong(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m} phút`;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}

/** ISO → "17:00" giờ VN */
export function hhmm(iso: string | Date | null | undefined): string {
  if (!iso) return "--:--";
  const t = typeof iso === "string" ? Date.parse(iso) : iso.getTime();
  return new Date(t + VN).toISOString().slice(11, 16);
}

/** ISO → "16/11" */
export function ddmm(iso: string | Date): string {
  const t = typeof iso === "string" ? (iso.length === 10 ? Date.parse(iso + "T00:00:00Z") - VN : Date.parse(iso)) : iso.getTime();
  const d = new Date(t + VN).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)}`;
}

/** ISO → "16/11/2026" */
export function ddmmyyyy(iso: string | Date): string {
  const t = typeof iso === "string" ? (iso.length === 10 ? Date.parse(iso + "T00:00:00Z") - VN : Date.parse(iso)) : iso.getTime();
  const d = new Date(t + VN).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}

/** ISO timestamp → "09:12, 16/11" */
export function stamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  return `${hhmm(iso)}, ${ddmm(iso)}`;
}

/** "Hôm nay" / "Hôm qua" / "16/11" */
export function relativeDay(iso: string, today: string): string {
  const d = new Date(Date.parse(iso) + VN).toISOString().slice(0, 10);
  if (d === today) return "Hôm nay";
  const y = new Date(Date.parse(today + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
  if (d === y) return "Hôm qua";
  return ddmm(iso);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  // Tên gọi + chữ đầu họ: "Nguyễn Văn An" → "AN", "Nguyễn Thu Hạnh" → "HN"
  return ((parts.at(-1)?.[0] ?? "") + (parts[0]?.[0] ?? "")).toUpperCase();
}

/** "Nguyễn Văn An" → "Văn An" */
export function shortName(name: string): string {
  const p = name.trim().split(/\s+/);
  return p.length >= 2 ? p.slice(-2).join(" ") : name;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/).at(-1) ?? name;
}

export function greeting(now = new Date()): string {
  const h = (now.getUTCHours() + 7) % 24;
  if (h < 11) return "Chào buổi sáng,";
  if (h < 14) return "Chào buổi trưa,";
  if (h < 18) return "Chào buổi chiều,";
  return "Chào buổi tối,";
}

export const LEAVE_TYPE_LABEL: Record<string, string> = { annual: "Nghỉ phép năm", sick: "Nghỉ ốm", unpaid: "Việc riêng (không lương)" };
export const ROLE_LABEL: Record<string, string> = { owner: "Chủ quán", manager: "Quản lý", staff: "Nhân viên" };
export const PAY_TYPE_LABEL: Record<string, string> = { hourly: "Theo giờ", per_shift: "Theo ca", monthly: "Theo tháng" };
