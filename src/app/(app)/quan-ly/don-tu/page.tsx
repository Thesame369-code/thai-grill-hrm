import type { Metadata } from "next";
import Link from "next/link";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, EmptyState, LinkTabs, Pill } from "@/components/ui";
import { Icon } from "@/components/icons";
import { ddmm, LEAVE_TYPE_LABEL, shortName, stamp } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { LEAVE_STATUS, SWAP_STATUS } from "@/lib/server/requests-data";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Duyệt đơn từ" };

type Item = { key: string; href: string; name: string; title: string; sub: string; created: string; label: string; tone: any; urgent: boolean; kind: "leave" | "swap" };

export default async function ManagerRequests({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMe(["owner", "manager"]);
  const tab = (await searchParams).tab === "da-xu-ly" ? "done" : "pending";
  const db = admin();
  const pend = tab === "pending";
  let lq = db.from("leave_requests").select("id, leave_type, from_date, to_date, days, reason, status, created_at, employees!leave_requests_employee_id_fkey!inner(full_name, employee_branches!inner(branch_id))").eq("employees.employee_branches.branch_id", me.branchId).order("created_at", { ascending: false }).limit(40);
  let sq = db.from("swap_requests").select("id, status, created_at, target_schedule_id, requester:employees!swap_requests_requester_id_fkey(full_name), target:employees!swap_requests_target_employee_id_fkey(full_name), a:schedules!swap_requests_requester_schedule_id_fkey!inner(work_date, branch_id, shift_templates(name)), b:schedules!swap_requests_target_schedule_id_fkey(work_date, shift_templates(name))").eq("a.branch_id", me.branchId).order("created_at", { ascending: false }).limit(40);
  lq = pend ? lq.eq("status", "pending") : lq.neq("status", "pending");
  sq = pend ? sq.eq("status", "pending_manager") : sq.in("status", ["approved", "rejected"]);
  const [{ data: leaves }, { data: swaps }] = await Promise.all([lq, sq]);
  const soon = (d: string) => Date.parse(d) - Date.now() < 3 * 86400e3;
  const items: Item[] = [
    ...((leaves ?? []) as any[]).map((l) => ({ key: "l" + l.id, href: `/quan-ly/don-tu/nghi-${l.id}`, name: l.employees.full_name, kind: "leave" as const, title: `${LEAVE_TYPE_LABEL[l.leave_type]} · ${Number(l.days)} ngày`, sub: `${ddmm(l.from_date)}${l.to_date !== l.from_date ? ` – ${ddmm(l.to_date)}` : ""} · ${l.reason}`, created: l.created_at, label: LEAVE_STATUS[l.status].label, tone: LEAVE_STATUS[l.status].tone, urgent: pend && soon(l.from_date) })),
    ...((swaps ?? []) as any[]).map((s) => ({ key: "s" + s.id, href: `/quan-ly/don-tu/doi-${s.id}`, name: s.requester.full_name, kind: "swap" as const, title: s.target_schedule_id ? `Đổi ca với ${shortName(s.target.full_name)}` : `Nhường ca cho ${shortName(s.target.full_name)}`, sub: `${s.a.shift_templates?.name} ${ddmm(s.a.work_date)}${s.b ? ` ⇄ ${s.b.shift_templates?.name} ${ddmm(s.b.work_date)}` : ""}`, created: s.created_at, label: SWAP_STATUS[s.status].label, tone: SWAP_STATUS[s.status].tone, urgent: pend && soon(s.a.work_date) })),
  ].sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.created.localeCompare(a.created));
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/quan-ly" title="Đơn từ" sub={pend ? `${items.length} đơn chờ duyệt` : "Đã xử lý gần đây"} />
        <div className="mt-3"><LinkTabs active={tab} tabs={[{ key: "pending", label: "Chờ duyệt", href: "/quan-ly/don-tu" }, { key: "done", label: "Đã xử lý", href: "/quan-ly/don-tu?tab=da-xu-ly" }]} /></div>
      </BrandBand>
      <div className="flex flex-col gap-2.5 px-4 pb-[120px] pt-4">
        {items.length === 0 && <EmptyState icon="checkCircle" title={pend ? "Không có đơn nào chờ duyệt" : "Chưa có đơn đã xử lý"}>Đơn nghỉ phép và đổi ca của nhân viên sẽ hiện tại đây.</EmptyState>}
        {items.map((it) => (
          <Link key={it.key} href={it.href} className="flex items-center gap-3 rounded-[24px] bg-surface p-3.5 shadow-[var(--shadow-low)]">
            <div className="relative"><Avatar name={it.name} size={42} /><span className="absolute -bottom-1 -right-1 inline-flex size-5 items-center justify-center rounded-full bg-yellow ring-2 ring-white"><Icon name={it.kind === "leave" ? "leave" : "swap"} size={11} /></span></div>
            <div className="min-w-0 flex-1">
              <p className="t-title-sm truncate">{shortName(it.name)} · {it.title}</p>
              <p className="t-caption truncate text-ink-2">{it.sub}</p>
              <p className="t-caption text-ink-3">{stamp(it.created)}</p>
            </div>
            {it.urgent ? <Pill tone="negative" dot>Gấp</Pill> : <Pill tone={it.tone} dot>{it.label}</Pill>}
          </Link>
        ))}
      </div>
    </Page>
  );
}
