import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, ButtonLink, Card, KV, Pill } from "@/components/ui";
import { resolveDispute } from "@/lib/actions/payroll";
import { minutesLabel, stamp, vnd } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { ResolveForm } from "./resolve";

export const metadata: Metadata = { title: "Xử lý khiếu nại" };

export default async function Dispute({ params }: { params: Promise<{ id: string }> }) {
  await requireMe(["owner"]);
  const { id } = await params;
  const { data } = await admin().from("payslip_disputes").select("*, employees!payslip_disputes_employee_id_fkey(full_name, positions(name)), payslips(id, net, base_pay, overtime_pay, total_regular_minutes, total_overtime_minutes, detail, payroll_periods(period_start))").eq("id", id).maybeSingle();
  if (!data) notFound();
  const d = data as any, s = d.payslips;
  return (
    <Page>
      <BrandBand variant="soft" height={120}><TopBar back="/chu-quan/khieu-nai" title="Khiếu nại lương" right={<Pill tone={d.status === "open" ? "negative" : "positive"} dot>{d.status === "open" ? "Chờ xử lý" : "Đã xử lý"}</Pill>} /></BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[40px] pt-2">
        <div className="flex items-center gap-3"><Avatar name={d.employees.full_name} size={48} /><div><p className="t-title">{d.employees.full_name}</p><p className="t-caption text-ink-2">{d.employees.positions?.name} · gửi {stamp(d.created_at)}</p></div></div>
        <Card>
          <p className="t-caption text-ink-2">Mục bị sai: <b className="text-ink">{d.category}</b></p>
          <p className="t-body mt-1">“{d.description}”</p>
        </Card>
        <Card>
          <p className="t-title-sm mb-1">Phiếu tháng {Number(s.payroll_periods.period_start.slice(5, 7))}</p>
          <KV label="Số ca · giờ công">{s.detail?.workedShifts ?? 0} ca · {minutesLabel(s.total_regular_minutes)}</KV>
          <KV label="Lương theo công">{vnd(s.base_pay)}</KV>
          <KV label="Tăng ca">{minutesLabel(s.total_overtime_minutes)} · {vnd(s.overtime_pay)}</KV>
          {s.detail?.lateDeduction ? <KV label="Trừ đi muộn" tone="red">−{vnd(s.detail.lateDeduction)}</KV> : null}
          <KV label="Thực nhận" last>{vnd(s.net)}</KV>
          <ButtonLink href={`/phieu-luong/${s.id}/cong`} variant="ghost" size="sm" full>Xem chi tiết từng ca</ButtonLink>
        </Card>
        {d.status === "open" ? <ResolveForm id={d.id} action={resolveDispute} /> : (
          <Card><p className="t-caption text-ink-2">Đã phản hồi {stamp(d.resolved_at)}{d.adjustment_amount ? ` · điều chỉnh ${vnd(d.adjustment_amount)}` : ""}</p><p className="t-body mt-1">“{d.response}”</p></Card>
        )}
      </div>
    </Page>
  );
}
