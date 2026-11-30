import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PAYSLIP_STATUS, monthLabel } from "@/components/payslip";
import { BrandBand, Page, PageTitle } from "@/components/shell";
import { ButtonLink, cx, EmptyState, Pill, SectionTitle } from "@/components/ui";
import { ddmm, PAY_TYPE_LABEL, stamp, vnd, vndShort } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { estimateFor, myPayslips } from "@/lib/server/payslip-data";

export const metadata: Metadata = { title: "Phiếu lương" };

export default async function PayslipsPage() {
  const me = await requireMe();
  const [list, est] = await Promise.all([myPayslips(me.id), estimateFor(me.id, me.branchId, undefined, me)]);
  const pending = list.find((p) => p.status === "sent" || p.status === "disputed");
  const chart = [...list.slice(0, 4).reverse().map((p) => ({ m: `T${Number(p.payroll_periods.period_start.slice(5, 7))}`, v: p.net, cur: false })), { m: `T${Number(est.periodStart.slice(5, 7))}`, v: est.net, cur: true }];
  const max = Math.max(...chart.map((c) => c.v), 1);
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={250}>
        <PageTitle caption={`${me.fullName} · Lương ${PAY_TYPE_LABEL[me.payType].toLowerCase()}`} title="Phiếu lương" />
        <div className="rounded-[28px] bg-inverted p-5 text-white shadow-[var(--shadow-mid)]">
          {pending ? (
            <>
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <p className="t-title">Tháng {monthLabel(pending.payroll_periods.period_start)}</p>
                  <p className="t-caption opacity-60">{ddmm(pending.payroll_periods.period_start)} – {ddmm(pending.payroll_periods.period_end)} · gửi lúc {stamp(pending.sent_at)}</p>
                </div>
                <Pill tone="yellow" icon={PAYSLIP_STATUS[pending.status].icon}>{PAYSLIP_STATUS[pending.status].label}</Pill>
              </div>
              <p className="t-display tabular mt-2 text-yellow-bright">{vnd(pending.net)}</p>
            </>
          ) : (
            <>
              <div className="flex items-start gap-2">
                <div className="flex-1"><p className="t-title">Tháng {monthLabel(est.periodStart)}</p><p className="t-caption opacity-60">Tạm tính đến hôm nay · {est.workedShifts} ca</p></div>
                <Pill tone="dark">Tạm tính</Pill>
              </div>
              <p className="t-display tabular mt-2 text-yellow-bright">{vnd(est.net)}</p>
            </>
          )}
          <div className="mt-3 flex h-[96px] items-end gap-3">
            {chart.map((c) => (
              <div key={c.m} className="flex flex-1 flex-col items-center gap-1">
                <span className={cx("t-caption font-semibold tabular", c.cur ? "text-yellow-bright" : "opacity-60")}>{vndShort(c.v)}</span>
                <span className={cx("w-9 rounded-t-[6px] rounded-b-[3px]", c.cur ? "bg-yellow" : "bg-line-dark")} style={{ height: Math.max(8, (c.v / max) * 52) }} />
                <span className="t-caption opacity-60">{c.m}{c.cur ? " · tạm" : ""}</span>
              </div>
            ))}
          </div>
          {pending ? (
            <>
              {pending.payout_expected && pending.status === "sent" && <p className="t-caption mt-2 opacity-80">Vui lòng xác nhận trước ngày chi trả {ddmm(pending.payout_expected)}</p>}
              <ButtonLink href={`/phieu-luong/${pending.id}`} variant="primary" size="md" full className="mt-3">{pending.status === "sent" ? "Xem & xác nhận" : "Xem tiến trình"}</ButtonLink>
            </>
          ) : (
            <ButtonLink href="/phieu-luong/tam-tinh" variant="primary" size="md" full className="mt-3">Xem tạm tính tháng này</ButtonLink>
          )}
        </div>
      </BrandBand>
      <div className="mt-5 flex flex-col gap-3 px-4">
        {pending && (
          <Link href="/phieu-luong/tam-tinh" className="flex items-center gap-3 rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-yellow-soft"><Icon name="chart" size={20} /></span>
            <span className="flex-1"><span className="t-title-sm block">Tạm tính tháng {monthLabel(est.periodStart)}</span><span className="t-caption text-ink-2">{est.workedShifts} ca đến hôm nay</span></span>
            <span className="t-title-sm tabular">{vnd(est.net)}</span>
          </Link>
        )}
        <SectionTitle>Các tháng trước</SectionTitle>
        {list.length === 0 ? (
          <EmptyState icon="wallet" title="Chưa có phiếu lương">Phiếu lương đầu tiên sẽ có sau khi chủ quán chốt kỳ lương.</EmptyState>
        ) : (
          <div className="rounded-[28px] bg-surface px-4 shadow-[var(--shadow-low)]">
            {list.map((p, i) => (
              <Link key={p.id} href={`/phieu-luong/${p.id}`} className={cx("flex items-center gap-3 py-3.5", i < list.length - 1 && "border-b border-line-soft")}>
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-green-soft text-green"><Icon name="wallet" size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="t-title-sm block">Tháng {monthLabel(p.payroll_periods.period_start)}</span>
                  <span className="t-caption text-ink-2">{p.detail?.workedShifts ?? "—"} ca · {Math.round(p.total_regular_minutes / 60)}h</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="t-title-sm tabular">{vnd(p.net)}</span>
                  <Pill tone={PAYSLIP_STATUS[p.status].tone} dot>{PAYSLIP_STATUS[p.status].label}</Pill>
                </span>
                <Icon name="chevronRight" size={18} className="text-ink-2" />
              </Link>
            ))}
          </div>
        )}
      </div>
    </Page>
  );
}
