import type { Metadata } from "next";
import Link from "next/link";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, EmptyState, LinkTabs, Pill } from "@/components/ui";
import { stamp, vnd } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Khiếu nại lương" };

export default async function Disputes({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMe(["owner"]);
  const open = (await searchParams).tab !== "da-xu-ly";
  let q = admin().from("payslip_disputes").select("id, category, description, status, created_at, adjustment_amount, employees!payslip_disputes_employee_id_fkey(full_name), payslips!inner(net, payroll_periods!inner(period_start, branch_id))").eq("payslips.payroll_periods.branch_id", me.branchId).order("created_at", { ascending: false }).limit(40);
  q = open ? q.eq("status", "open") : q.in("status", ["accepted", "rejected"]);
  const { data } = await q;
  const list = (data ?? []) as any[];
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/quan-ly" title="Khiếu nại lương" sub={open ? `${list.length} chờ phản hồi` : "Đã xử lý"} />
        <div className="mt-3"><LinkTabs active={open ? "open" : "done"} tabs={[{ key: "open", label: "Chờ xử lý", href: "/chu-quan/khieu-nai" }, { key: "done", label: "Đã xử lý", href: "/chu-quan/khieu-nai?tab=da-xu-ly" }]} /></div>
      </BrandBand>
      <div className="flex flex-col gap-2.5 px-4 pb-[120px] pt-4">
        {list.length === 0 && <EmptyState icon="checkCircle" title={open ? "Không có khiếu nại nào" : "Chưa có khiếu nại đã xử lý"}>Khi nhân viên báo sai sót phiếu lương, yêu cầu sẽ hiện ở đây.</EmptyState>}
        {list.map((d) => (
          <Link key={d.id} href={`/chu-quan/khieu-nai/${d.id}`} className="flex items-start gap-3 rounded-[24px] bg-surface p-3.5 shadow-[var(--shadow-low)]">
            <Avatar name={d.employees.full_name} size={40} />
            <div className="min-w-0 flex-1">
              <p className="t-title-sm">{d.employees.full_name} · <span className="font-normal">{d.category}</span></p>
              <p className="t-caption line-clamp-2 text-ink-2">{d.description}</p>
              <p className="t-caption text-ink-3">Phiếu T{Number(d.payslips.payroll_periods.period_start.slice(5, 7))} · {vnd(d.payslips.net)} · {stamp(d.created_at)}</p>
            </div>
            {d.status === "open" ? <Pill tone="negative" dot>Chờ</Pill> : <Pill tone={d.status === "accepted" ? "positive" : "neutral"}>{d.status === "accepted" ? (d.adjustment_amount ? `${d.adjustment_amount > 0 ? "+" : "−"}${vnd(Math.abs(d.adjustment_amount))}` : "Chấp nhận") : "Giữ nguyên"}</Pill>}
          </Link>
        ))}
      </div>
    </Page>
  );
}
