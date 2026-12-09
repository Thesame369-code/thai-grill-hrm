import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/client";
import { Icon } from "@/components/icons";
import { BrandBand, Page, StickyFooter, TopBar } from "@/components/shell";
import { ButtonLink, Card, cx, KV, Note, Pill, ProgressBar } from "@/components/ui";
import { lockPeriod, markPaid } from "@/lib/actions/payroll";
import { ddmm, minutesLabel, stamp, vnd } from "@/lib/format";
import { addDays, todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { blockers, periods, periodToClose, previewPayroll } from "@/lib/server/payroll-data";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Chốt lương" };
const lbl = (d: string) => `Tháng ${Number(d.slice(5, 7))}/${d.slice(0, 4)}`;

export default async function ClosePayroll({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  const me = await requireMe(["owner"]);
  const ky = (await searchParams).ky;
  const p = await periodToClose(me.branchId, ky);
  const all = await periods(me.branchId);
  const today = todayVN();
  const olderDraft = all.filter((x) => x.status === "draft" && x.period_start < p.period_start).at(-1);
  const tabs = (
    <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
      {all.slice(0, 6).map((x) => (
        <Link key={x.id} replace href={`/chu-quan/chot-luong?ky=${x.id}`} className={cx("t-title-sm shrink-0 rounded-full px-3.5 py-2", x.id === p.id ? "bg-inverted text-white" : "bg-surface shadow-[var(--shadow-low)]")}>
          {lbl(x.period_start)} {x.status === "draft" ? "· nháp" : x.status === "paid" ? "· đã trả" : ""}
        </Link>
      ))}
    </div>
  );
  const olderNote = olderDraft && (
    <Link replace href={`/chu-quan/chot-luong?ky=${olderDraft.id}`} className="t-caption mt-2 block rounded-[16px] bg-red-soft px-3.5 py-2.5 text-red">
      {lbl(olderDraft.period_start)} chưa chốt lương — bấm để mở và chốt.
    </Link>
  );

  // ── Đã chốt (14.4) ──
  if (p.status !== "draft") {
    const { data: slips } = await admin().from("payslips").select("status, payslip_disputes(status)").eq("period_id", p.id);
    const list = (slips ?? []) as any[];
    const confirmed = list.filter((s) => s.status === "confirmed" || s.status === "paid").length;
    const disputed = list.filter((s) => s.status === "disputed").length;
    return (
      <Page>
        <BrandBand height={330}>
          <TopBar back="/quan-ly" title="Chốt lương" />
          {tabs}
          <div className="mt-4 rounded-[28px] bg-inverted p-5 text-white">
            <div className="flex items-center justify-between"><p className="t-title">{lbl(p.period_start)}</p><Pill tone={p.status === "paid" ? "positive" : "yellow"} icon="lock">{p.status === "paid" ? "Đã trả lương" : "Đã chốt"}</Pill></div>
            <p className="t-display mt-2 tabular text-yellow-bright">{vnd(p.total_net ?? 0)}</p>
            <p className="t-caption text-white/60">{p.payslip_count} phiếu · chốt {stamp(p.locked_at)}</p>
          </div>
        </BrandBand>
        <div className="flex flex-col gap-4 px-4 pb-[160px] pt-4">
          <Card>
            <div className="flex items-center justify-between"><p className="t-title-sm">Nhân viên xác nhận</p><p className="t-title-sm tabular">{confirmed}/{list.length}</p></div>
            <ProgressBar value={list.length ? (confirmed / list.length) * 100 : 0} tone="green" className="mt-2" />
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[16px] bg-subtle py-2"><p className="t-title tabular">{list.length - confirmed - disputed}</p><p className="t-caption text-ink-2">chưa xem</p></div>
              <div className="rounded-[16px] bg-green-soft py-2"><p className="t-title tabular text-green">{confirmed}</p><p className="t-caption text-ink-2">đã xác nhận</p></div>
              <Link href="/chu-quan/khieu-nai" className="rounded-[16px] bg-red-soft py-2"><p className="t-title tabular text-red">{disputed}</p><p className="t-caption text-ink-2">khiếu nại</p></Link>
            </div>
          </Card>
          <ButtonLink href={`/chu-quan/bang-luong?ky=${p.id}`} variant="outline" full><Icon name="list" size={18} />Xem bảng lương</ButtonLink>
          {disputed > 0 && <Note tone="red" icon="alert" title={`${disputed} khiếu nại cần xử lý`} action={<ButtonLink href="/chu-quan/khieu-nai" size="sm" variant="dark">Xử lý</ButtonLink>}>Trả lời trước ngày trả lương.</Note>}
        </div>
        {p.status === "locked" && <StickyFooter><ConfirmButton label="Đánh dấu đã chuyển khoản" variant="primary" tone="yellow" icon="money" title="Đã chuyển lương cho mọi người?" body={`Tất cả ${p.payslip_count} phiếu sẽ chuyển sang “Đã trả” và nhân viên được báo.`} confirmLabel="Đã chuyển khoản" cancelLabel="Chưa" action={markPaid} args={[p.id]} /></StickyFooter>}
      </Page>
    );
  }

  // ── Nháp: kiểm tra (14.0) / sẵn sàng (14.1) ──
  const [bl, preview] = await Promise.all([blockers(me.branchId, p.period_start, p.period_end), previewPayroll(me.branchId, p)]);
  const ended = p.period_end < today;
  const sum = (k: "basePay" | "overtimePay" | "nightPay" | "allowances" | "bonuses" | "penalties" | "deductions" | "lateDeduction") => preview.rows.reduce((t, r) => t + (r.built.payslip as any)[k], 0);
  const ready = bl.length === 0 && ended;
  return (
    <Page>
      <BrandBand height={330}>
        <TopBar back="/quan-ly" title="Chốt lương" />
        {tabs}
        {olderNote}
        <div className="mt-4 rounded-[28px] bg-inverted p-5 text-white">
          <div className="flex items-center justify-between"><p className="t-title">{lbl(p.period_start)}</p><Pill tone={ready ? "positive" : "warning"} dot>{ready ? "Sẵn sàng chốt" : ended ? "Cần xử lý" : "Đang trong kỳ"}</Pill></div>
          <p className="t-caption mt-2 text-white/60">{ended ? "Tổng lương thực nhận" : "Tạm tính tới hôm nay"}</p>
          <p className="t-display tabular text-yellow-bright">{vnd(preview.total)}</p>
          <p className="t-caption text-white/60">{preview.rows.length} người · {ddmm(p.period_start)} – {ddmm(p.period_end)}</p>
        </div>
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[160px] pt-4">
        {!ended && <Note tone="amber" icon="clock" title="Kỳ chưa kết thúc">Chốt được từ ngày {ddmm(addDays(p.period_end, 1))}. Số liệu bên dưới là tạm tính.</Note>}
        {bl.length > 0 && (
          <Card>
            <p className="t-title-sm mb-1 flex items-center gap-2"><Icon name="alert" size={18} className="text-red" />Cần xử lý trước khi chốt</p>
            {bl.map((b, i) => b.items?.length ? (
              <div key={b.key} className={cx("py-3", i < bl.length - 1 && "border-b border-line-soft")}>
                <p className="t-body"><span className="font-semibold tabular text-red">{b.count}</span> {b.label}</p>
                {b.items.map((it) => (
                  <Link key={it.href} href={it.href} className="mt-2 flex items-center justify-between gap-2 rounded-[16px] bg-red-soft px-3 py-2.5">
                    <span className="t-body min-w-0 truncate tabular">{it.label}</span><span className="t-title-xs shrink-0 rounded-full bg-yellow px-3 py-1.5">Nhập giờ ra</span>
                  </Link>
                ))}
              </div>
            ) : (
              <Link key={b.key} href={b.href} className={cx("flex items-center justify-between py-3", i < bl.length - 1 && "border-b border-line-soft")}>
                <span className="t-body"><span className="font-semibold tabular text-red">{b.count}</span> {b.label}</span><Icon name="chevronRight" size={18} className="text-ink-3" />
              </Link>
            ))}
          </Card>
        )}
        {bl.length === 0 && <Note tone="green" icon="checkCircle" title="Không còn mục nào chờ duyệt">Tăng ca, chấm bù và đơn nghỉ trong kỳ đã xử lý xong.</Note>}
        <Card>
          <KV label="Lương theo công">{vnd(sum("basePay"))}</KV>
          <KV label="Tăng ca">{vnd(sum("overtimePay"))}</KV>
          <KV label="Phụ cấp ca đêm">{vnd(sum("nightPay"))}</KV>
          <KV label="Phụ cấp & thưởng">{vnd(sum("allowances") + sum("bonuses"))}</KV>
          <KV label="Phạt & khấu trừ" tone={sum("penalties") + sum("deductions") ? "red" : undefined}>{sum("penalties") + sum("deductions") ? "−" : ""}{vnd(sum("penalties") + sum("deductions"))}</KV>
          <KV label="Trừ đi muộn" tone={sum("lateDeduction") ? "red" : undefined} last>{sum("lateDeduction") ? "−" : ""}{vnd(sum("lateDeduction"))}</KV>
        </Card>
        <Card className="!pb-1">
          <p className="t-title-sm mb-1">Lương từng người</p>
          <p className="t-caption mb-1 text-ink-2">Bấm vào tên để xem chi tiết: từng ca, giờ vào/ra, tiền mỗi ngày.</p>
          {[...preview.rows].sort((a, b) => a.emp.full_name.localeCompare(b.emp.full_name)).map(({ emp, built }, i, arr) => {
            const x = built.payslip;
            const noOut = built.shifts.filter((sh) => sh.result.status === "missing_checkout").length;
            return (
              <Link key={emp.id} href={`/phieu-luong/tam-tinh?nv=${emp.id}&m=${p.period_start.slice(0, 7)}`} className={cx("flex items-center gap-3 py-3", i < arr.length - 1 && "border-b border-line-soft")}>
                <span className="min-w-0 flex-1">
                  <span className="t-title-sm block truncate">{emp.full_name}</span>
                  <span className="t-caption tabular text-ink-2">{x.workedShifts} ca · {minutesLabel(x.totalRegularMinutes + x.totalOvertimeMinutes)}{noOut ? <span className="text-red"> · {noOut} ca thiếu giờ ra</span> : null}</span>
                </span>
                <span className="t-title-sm tabular">{vnd(x.net)}</span>
                <Icon name="chevronRight" size={16} className="text-ink-3" />
              </Link>
            );
          })}
        </Card>
        <ButtonLink href={`/chu-quan/bang-luong?ky=${p.id}`} variant="outline" full><Icon name="list" size={18} />Bảng lương · thêm phụ cấp, thưởng, phạt</ButtonLink>
      </div>
      <StickyFooter>
        {ready ? (
          <ConfirmButton label="Chốt & gửi phiếu lương" variant="primary" tone="yellow" icon="lock" title={`Chốt lương ${lbl(p.period_start)}?`} body={`${preview.rows.length} phiếu · tổng ${vnd(preview.total)}. Sau khi chốt, bảng công kỳ này bị khoá và nhân viên nhận phiếu để xác nhận.`} confirmLabel="Chốt & gửi" cancelLabel="Xem lại" action={lockPeriod} args={[p.id]} />
        ) : (
          <button disabled className="t-title h-14 w-full rounded-full bg-disabled text-disabled-ink">{ended ? `Còn ${bl.reduce((t, b) => t + b.count, 0)} mục cần xử lý` : `Chốt từ ${ddmm(addDays(p.period_end, 1))}`}</button>
        )}
      </StickyFooter>
    </Page>
  );
}
