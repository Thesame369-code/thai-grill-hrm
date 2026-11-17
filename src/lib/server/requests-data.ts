import "server-only";
import { admin } from "@/lib/supabase/admin";
import type { Tone } from "@/components/ui";

export const LEAVE_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Chờ duyệt", tone: "neutral" },
  approved: { label: "Đã duyệt", tone: "positive" },
  rejected: { label: "Từ chối", tone: "negative" },
  cancelled: { label: "Đã huỷ", tone: "neutral" },
};
export const SWAP_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending_target: { label: "Chờ đồng nghiệp", tone: "warning" },
  pending_manager: { label: "Chờ quản lý", tone: "warning" },
  approved: { label: "Đã duyệt", tone: "positive" },
  declined: { label: "Bị từ chối", tone: "negative" },
  rejected: { label: "Từ chối", tone: "negative" },
  cancelled: { label: "Đã huỷ", tone: "neutral" },
};

export type ReqItem = { key: string; kind: "leave" | "swap"; href: string; title: string; sub: string; status: string; label: string; tone: Tone; createdAt: string; pending: boolean };

export async function myRequests(employeeId: string): Promise<ReqItem[]> {
  const db = admin();
  const [{ data: leaves }, { data: swaps }] = await Promise.all([
    db.from("leave_requests").select("id, leave_type, from_date, to_date, days, reason, status, created_at").eq("employee_id", employeeId).order("created_at", { ascending: false }).limit(50),
    db.from("swap_requests").select("id, status, created_at, requester_id, target_schedule_id, requester:employees!swap_requests_requester_id_fkey(full_name), target:employees!swap_requests_target_employee_id_fkey(full_name), a:schedules!swap_requests_requester_schedule_id_fkey(work_date, shift_templates(name)), b:schedules!swap_requests_target_schedule_id_fkey(work_date, shift_templates(name))").or(`requester_id.eq.${employeeId},target_employee_id.eq.${employeeId}`).order("created_at", { ascending: false }).limit(30),
  ]);
  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const TYPE: Record<string, string> = { annual: "Nghỉ phép năm", sick: "Nghỉ ốm", unpaid: "Việc riêng" };
  const items: ReqItem[] = [];
  for (const l of leaves ?? []) {
    const st = LEAVE_STATUS[l.status];
    items.push({ key: "l" + l.id, kind: "leave", href: `/don-tu/nghi-${l.id}`, title: `${TYPE[l.leave_type]} · ${Number(l.days)} ngày`, sub: `${dm(l.from_date)}${l.to_date !== l.from_date ? ` – ${dm(l.to_date)}` : ""} · ${l.reason.slice(0, 40)}`, status: l.status, label: st.label, tone: st.tone, createdAt: l.created_at, pending: l.status === "pending" });
  }
  for (const s of (swaps ?? []) as any[]) {
    const mine = s.requester_id === employeeId;
    const other = mine ? s.target?.full_name : s.requester?.full_name;
    const st = SWAP_STATUS[s.status];
    const short = (n: string) => n?.split(" ").slice(-2).join(" ");
    items.push({
      key: "s" + s.id, kind: "swap", href: `/doi-ca/${s.id}`,
      title: s.target_schedule_id ? `Đổi ca với ${short(other)}` : mine ? `Nhường ca cho ${short(other)}` : `${short(other)} nhường ca cho bạn`,
      sub: `${s.a?.shift_templates?.name} ${s.a ? dm(s.a.work_date) : ""}${s.b ? ` ⇄ ${s.b.shift_templates?.name} ${dm(s.b.work_date)}` : ""}`,
      status: s.status, label: s.status === "pending_target" && !mine ? "Chờ bạn trả lời" : st.label, tone: s.status === "pending_target" && !mine ? "accent" : st.tone, createdAt: s.created_at, pending: s.status.startsWith("pending"),
    });
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
