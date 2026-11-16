import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { EmptyState, FilterChips } from "@/components/ui";
import { markAllRead, markRead } from "@/lib/actions/profile";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { todayVN, addDays } from "@/lib/schedule";
import { NotiItem, ReadAll } from "./items";

export const metadata: Metadata = { title: "Thông báo" };

const KIND_ICON: Record<string, { icon: string; tone: string }> = {
  shift: { icon: "calendar", tone: "yellowSoft" }, swap: { icon: "swap", tone: "yellowSoft" }, leave: { icon: "leave", tone: "greenSoft" },
  payslip: { icon: "wallet", tone: "greenSoft" }, attendance: { icon: "clock", tone: "amberSoft" }, task: { icon: "task", tone: "redSoft" }, system: { icon: "info", tone: "subtle" },
};

export default async function Notifications({ searchParams }: { searchParams: Promise<{ loc?: string }> }) {
  const me = await requireMe();
  const loc = (await searchParams).loc === "chua-doc" ? "unread" : "all";
  let q = admin().from("notifications").select("id, kind, title, body, link, read_at, created_at").eq("employee_id", me.id).order("created_at", { ascending: false }).limit(60);
  if (loc === "unread") q = q.is("read_at", null);
  const { data } = await q;
  const list = data ?? [];
  const today = todayVN(), yest = addDays(today, -1);
  const dayOf = (iso: string) => new Date(Date.parse(iso) + 7 * 3600e3).toISOString().slice(0, 10);
  const groups = [
    { label: "Hôm nay", items: list.filter((n) => dayOf(n.created_at) === today) },
    { label: "Hôm qua", items: list.filter((n) => dayOf(n.created_at) === yest) },
    { label: "Trước đó", items: list.filter((n) => dayOf(n.created_at) < yest) },
  ].filter((g) => g.items.length);
  const unread = list.some((n) => !n.read_at);
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/" title="Thông báo" right={unread ? <ReadAll action={markAllRead} /> : undefined} />
        <div className="mt-3"><FilterChips active={loc} items={[{ key: "all", label: "Tất cả", href: "/thong-bao" }, { key: "unread", label: "Chưa đọc", href: "/thong-bao?loc=chua-doc" }]} /></div>
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[120px] pt-4">
        {groups.length === 0 && <EmptyState icon="bell" title={loc === "unread" ? "Bạn đã đọc hết thông báo" : "Chưa có thông báo"}>Lịch ca, đơn từ và phiếu lương mới sẽ được báo tại đây.</EmptyState>}
        {groups.map((g) => (
          <section key={g.label} className="flex flex-col gap-2">
            <p className="t-title-sm text-ink-2">{g.label}</p>
            <div className="overflow-hidden rounded-[24px] bg-surface shadow-[var(--shadow-low)]">
              {g.items.map((n, i) => <NotiItem key={n.id} n={n} icon={(KIND_ICON[n.kind] ?? KIND_ICON.system) as any} last={i === g.items.length - 1} markRead={markRead} />)}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}
