import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { BrandBand, Page, PageTitle } from "@/components/shell";
import { ButtonLink, cx, EmptyState, LinkTabs, Pill } from "@/components/ui";
import { requireMe } from "@/lib/server/auth";
import { myRequests } from "@/lib/server/requests-data";
import { leaveLeft } from "@/lib/server/schedule-data";

export const metadata: Metadata = { title: "Đơn từ" };

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMe();
  const { tab = "all" } = await searchParams;
  const [items, left] = await Promise.all([myRequests(me.id), leaveLeft(me.id, me.annualLeaveDays)]);
  const pending = items.filter((i) => i.pending);
  const list = tab === "pending" ? pending : tab === "done" ? items.filter((i) => !i.pending) : items;
  const groups = new Map<string, typeof list>();
  for (const i of list) {
    const k = `Tháng ${Number(i.createdAt.slice(5, 7))}/${i.createdAt.slice(0, 4)}`;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={items.length ? 290 : 240}>
        <PageTitle caption="Nghỉ phép · đổi ca" title="Đơn từ" right={<Link href="/don-tu/nghi/moi" aria-label="Tạo đơn" className="inline-flex size-11 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]"><Icon name="plus" size={22} /></Link>} />
        {items.length > 0 && (
          <div className="mb-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-[20px] bg-yellow-bright/70 p-3"><p className="t-heading-sm tabular">{left}/{me.annualLeaveDays}</p><p className="t-caption">ngày phép năm còn lại</p></div>
            <div className="rounded-[20px] bg-surface p-3 shadow-[var(--shadow-low)]"><p className="t-heading-sm tabular">{pending.length}</p><p className="t-caption text-ink-2">đơn đang chờ xử lý</p></div>
          </div>
        )}
        <LinkTabs active={tab} tabs={[{ key: "all", label: "Tất cả", href: "/don-tu" }, { key: "pending", label: "Chờ duyệt", href: "/don-tu?tab=pending" }, { key: "done", label: "Đã xử lý", href: "/don-tu?tab=done" }]} />
      </BrandBand>
      <div className="mt-6 flex flex-col gap-3 px-4">
        {items.length === 0 ? (
          <EmptyState icon="leave" title="Chưa có đơn nào" action={<><ButtonLink href="/don-tu/nghi/moi" size="md">Xin nghỉ</ButtonLink><ButtonLink href="/doi-ca" variant="outline" size="md">Đổi ca</ButtonLink></>}>Khi cần nghỉ hoặc đổi ca, tạo đơn tại đây. Quản lý sẽ nhận thông báo ngay.</EmptyState>
        ) : list.length === 0 ? (
          <p className="t-body py-8 text-center text-ink-2">Không có đơn nào trong mục này.</p>
        ) : (
          [...groups.entries()].map(([g, rows]) => (
            <section key={g} className="flex flex-col gap-2">
              <p className="t-caption text-ink-2">{g}</p>
              {rows.map((i) => (
                <Link key={i.key} href={i.href} className="flex items-center gap-3 rounded-[24px] bg-surface p-3.5 shadow-[var(--shadow-low)]">
                  <span className={cx("inline-flex size-10 shrink-0 items-center justify-center rounded-full", i.kind === "swap" ? "bg-yellow-soft" : i.status === "approved" ? "bg-green-soft text-green" : i.status === "rejected" ? "bg-red-soft text-red" : "bg-yellow-soft")}><Icon name={i.kind === "swap" ? "swap" : "leave"} size={18} /></span>
                  <span className="min-w-0 flex-1"><span className="t-title-sm block truncate">{i.title}</span><span className="t-caption block truncate text-ink-2">{i.sub}</span></span>
                  <Pill tone={i.tone} dot>{i.label}</Pill>
                </Link>
              ))}
            </section>
          ))
        )}
      </div>
    </Page>
  );
}
