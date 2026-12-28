import type { Metadata } from "next";
import { ConfirmButton } from "@/components/client";
import { Icon } from "@/components/icons";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { ButtonLink, buttonClass, cx, EmptyState, IconCircle, SectionTitle } from "@/components/ui";
import { addScrapIncome, deleteScrapIncome, deleteScrapPayout } from "@/lib/actions/scrap";
import { ddmmyyyy, shortName, vnd, vndShort } from "@/lib/format";
import { monthlyTotals } from "@/lib/scrap";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { scrapFund } from "@/lib/server/scrap-data";
import { IncomeSheet } from "./fund-client";

export const metadata: Metadata = { title: "Quỹ ve chai" };

const SHOWN = 40;

export default async function ScrapFundPage() {
  const me = await requireMe(["owner", "manager"]);
  const owner = me.role === "owner";
  const today = todayVN();
  const f = await scrapFund(me.branchId);
  const month = today.slice(0, 7);
  const monthIn = f.incomes.filter((r) => r.date.startsWith(month)).reduce((t, r) => t + r.amount, 0);
  const chart = monthlyTotals(f.incomes, today, 6);
  const peak = Math.max(1, ...chart.map((c) => c.total));
  const canSplit = f.balance >= 1000;

  const entries = [
    ...f.incomes.map((r) => ({ kind: "in" as const, key: `i${r.id}`, date: r.date, at: r.createdAt, row: r })),
    ...f.payouts.map((r) => ({ kind: "out" as const, key: `o${r.id}`, date: r.date, at: r.createdAt, row: r })),
  ].sort((a, b) => (a.date === b.date ? b.at.localeCompare(a.at) : b.date.localeCompare(a.date)));
  const shown = entries.slice(0, SHOWN);

  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={310}>
        <TopBar back="/quan-ly" title="Quỹ ve chai" sub="Tiền bán ve chai để chia cho anh em" />
        <div className="mt-2 rounded-[28px] bg-inverted p-5 text-white shadow-[var(--shadow-mid)]">
          <p className="t-caption text-white/60">Quỹ hiện còn</p>
          <p className="t-display tabular text-yellow-bright">{vnd(f.balance)}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {([["Tổng thu", f.totalIn], ["Đã chia", f.totalOut], [`Thu tháng ${Number(month.slice(5))}`, monthIn]] as [string, number][]).map(([l, v]) => (
              <div key={l} className="rounded-[18px] bg-inverted-2 px-1 py-2.5">
                <p className="t-title-sm tabular">{vndShort(v)}</p>
                <p className="t-caption text-white/60">{l}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <IncomeSheet action={addScrapIncome} today={today} />
            {canSplit ? (
              <ButtonLink href="/quan-ly/ve-chai/chia" variant="outline" size="md" full className="border-line-dark bg-transparent text-white hover:bg-white/10"><Icon name="users" size={18} />Chia quỹ</ButtonLink>
            ) : (
              <span aria-disabled className={cx(buttonClass("outline", "md", true), "border-line-dark bg-transparent text-white/40")}><Icon name="users" size={18} />Chia quỹ</span>
            )}
          </div>
        </div>
      </BrandBand>

      <div className="flex flex-col gap-5 px-4 pb-[120px] pt-4">
        {entries.length === 0 ? (
          <EmptyState icon="bottle" title="Quỹ ve chai chưa có khoản nào">Mỗi lần bán ve chai, bấm “Ghi thu” để cộng vào quỹ. Khi muốn chia, chọn những ai được nhận — app tự chia đều.</EmptyState>
        ) : (
          <>
            <section>
              <SectionTitle>Thu theo tháng</SectionTitle>
              <div className="mt-3 rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
                <div className="flex h-[150px] items-end gap-2">
                  {chart.map((c) => (
                    <div key={c.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      <span className="t-caption tabular text-ink-2">{c.total ? vndShort(c.total) : ""}</span>
                      <div className={cx("w-full max-w-[44px] rounded-t-[10px]", !c.total ? "bg-emphasized" : c.month === month ? "bg-green" : "bg-green-bright/70")} style={{ height: c.total ? `${Math.max(6, (c.total / peak) * 100)}px` : "3px" }} />
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex gap-2 border-t border-line-soft pt-2">
                  {chart.map((c) => <span key={c.month} className={cx("t-caption min-w-0 flex-1 text-center", c.month === month ? "font-semibold text-ink" : "text-ink-2")}>Thg {Number(c.month.slice(5))}</span>)}
                </div>
              </div>
            </section>

            <section>
              <SectionTitle>Lịch sử thu · chia</SectionTitle>
              <div className="mt-3 overflow-hidden rounded-[24px] bg-surface shadow-[var(--shadow-low)]">
                {shown.map((e, i) => (
                  <div key={e.key} className={cx("flex items-start gap-3 px-4 py-3", i < shown.length - 1 && "border-b border-line-soft")}>
                    <IconCircle icon={e.kind === "in" ? "plus" : "users"} tone={e.kind === "in" ? "greenSoft" : "yellowSoft"} size={38} />
                    <div className="min-w-0 flex-1">
                      {e.kind === "in" ? (
                        <>
                          <p className="t-title-sm">Thu ve chai</p>
                          <p className="t-caption text-ink-2">{ddmmyyyy(e.row.date)}{e.row.by ? ` · ${shortName(e.row.by)} ghi` : ""}</p>
                          {e.row.note && <p className="t-caption text-ink">{e.row.note}</p>}
                        </>
                      ) : (
                        <>
                          <p className="t-title-sm">Chia cho {e.row.recipients.length} người · <span className="tabular">{vnd(e.row.perPerson)}</span>/người</p>
                          <p className="t-caption text-ink-2">{ddmmyyyy(e.row.date)}{e.row.by ? ` · ${shortName(e.row.by)} chia` : ""}</p>
                          <p className="t-caption text-ink">{e.row.recipients.map((x) => shortName(x.name)).join(", ")}</p>
                          {e.row.note && <p className="t-caption text-ink-2">{e.row.note}</p>}
                        </>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className={cx("t-title-sm tabular", e.kind === "in" ? "text-green" : "text-ink")}>{e.kind === "in" ? "+" : "−"}{vnd(e.row.amount)}</span>
                      {owner && (
                        <ConfirmButton
                          label={<><Icon name="trash" size={14} />Xoá</>} variant="ghost" size="sm" full={false}
                          title={e.kind === "in" ? `Xoá phiếu thu ${vnd(e.row.amount)}?` : `Xoá lần chia ${vnd(e.row.amount)}?`}
                          body={e.kind === "in" ? "Chỉ xoá khi ghi nhầm. Số tiền này sẽ bị trừ khỏi quỹ." : "Chỉ xoá khi ghi nhầm. Số tiền này sẽ trở lại quỹ."}
                          confirmLabel="Xoá" action={e.kind === "in" ? deleteScrapIncome : deleteScrapPayout} args={[e.row.id]}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {entries.length > SHOWN && <p className="t-caption mt-2 text-center text-ink-2">Đang hiện {SHOWN} dòng gần nhất trên tổng {entries.length} dòng.</p>}
            </section>
          </>
        )}
      </div>
    </Page>
  );
}
