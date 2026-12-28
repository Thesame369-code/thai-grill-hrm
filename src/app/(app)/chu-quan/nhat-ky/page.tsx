import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { cx, EmptyState, FilterChips } from "@/components/ui";
import { hhmm, shortName } from "@/lib/format";
import { addDays, todayVN, weekdayLong } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Nhật ký thay đổi" };

const CATS: { key: string; label: string; icon: IconName }[] = [
  { key: "payroll", label: "Lương", icon: "wallet" }, { key: "attendance", label: "Chấm công", icon: "clock" }, { key: "schedule", label: "Lịch ca", icon: "calendar" },
  { key: "staff", label: "Nhân viên", icon: "users" }, { key: "request", label: "Đơn từ", icon: "leave" }, { key: "booking", label: "Đặt bàn", icon: "utensils" }, { key: "fund", label: "Ve chai", icon: "bottle" }, { key: "settings", label: "Cài đặt", icon: "settings" },
];
const PAGE = 50;

export default async function AuditLog({ searchParams }: { searchParams: Promise<{ loai?: string; trang?: string }> }) {
  const me = await requireMe(["owner"]);
  const q = await searchParams;
  const cat = CATS.some((c) => c.key === q.loai) ? q.loai! : "all";
  const page = Math.max(0, Number(q.trang ?? 0) || 0);
  let qq = admin().from("audit_logs").select("id, at, category, summary, detail, actor:employees!audit_logs_actor_employee_id_fkey(full_name)").not("summary", "is", null).order("at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE);
  if (cat !== "all") qq = qq.eq("category", cat);
  const { data, error } = await qq;
  const rows = ((data ?? []) as any[]).slice(0, PAGE);
  const more = (data ?? []).length > PAGE;
  const dayOf = (iso: string) => new Date(Date.parse(iso) + 7 * 3600e3).toISOString().slice(0, 10);
  const today = todayVN();
  const days = [...new Set(rows.map((r) => dayOf(r.at)))];
  const href = (k: string, p = 0) => `/chu-quan/nhat-ky?${new URLSearchParams({ ...(k !== "all" ? { loai: k } : {}), ...(p ? { trang: String(p) } : {}) })}`;
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/quan-ly" title="Nhật ký thay đổi" sub="Ai làm gì, lúc nào — không thể sửa hay xoá" />
        <div className="no-scrollbar -mx-4 mt-3 overflow-x-auto px-4"><FilterChips active={cat} items={[{ key: "all", label: "Tất cả", href: href("all") }, ...CATS.map((c) => ({ key: c.key, label: c.label, href: href(c.key) }))]} /></div>
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[120px] pt-4">
        {error && <p className="t-caption text-red">Không tải được nhật ký</p>}
        {rows.length === 0 && <EmptyState icon="history" title="Chưa có thay đổi nào">Mọi thao tác chốt lương, duyệt công, sửa lịch, cài đặt sẽ được ghi lại tại đây.</EmptyState>}
        {days.map((d) => (
          <section key={d} className="flex flex-col gap-2">
            <p className="t-title-sm text-ink-2">{d === today ? "Hôm nay" : d === addDays(today, -1) ? "Hôm qua" : weekdayLong(d)} · {d.slice(8)}/{d.slice(5, 7)}</p>
            <div className="overflow-hidden rounded-[24px] bg-surface shadow-[var(--shadow-low)]">
              {rows.filter((r) => dayOf(r.at) === d).map((r, i, a) => {
                const c = CATS.find((x) => x.key === r.category);
                return (
                  <div key={r.id} className={cx("flex gap-3 px-4 py-3", i < a.length - 1 && "border-b border-line-soft")}>
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-yellow-soft"><Icon name={c?.icon ?? "info"} size={16} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="t-body">{r.summary}</p>
                      {r.detail && <p className="t-caption text-ink-2">{r.detail}</p>}
                      <p className="t-caption text-ink-3"><span className="tabular">{hhmm(r.at)}</span> · {r.actor?.full_name ? shortName(r.actor.full_name) : "Hệ thống"}{c ? ` · ${c.label}` : ""}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        {(page > 0 || more) && (
          <div className="flex justify-between">
            {page > 0 ? <Link href={href(cat, page - 1)} className="t-title-sm rounded-full bg-surface px-4 py-2.5 shadow-[var(--shadow-low)]">← Mới hơn</Link> : <span />}
            {more && <Link href={href(cat, page + 1)} className="t-title-sm rounded-full bg-surface px-4 py-2.5 shadow-[var(--shadow-low)]">Cũ hơn →</Link>}
          </div>
        )}
      </div>
    </Page>
  );
}
