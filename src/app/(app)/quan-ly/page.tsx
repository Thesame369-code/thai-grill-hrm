import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { BrandBand, Page, PageTitle, RoundIconLink } from "@/components/shell";
import { Avatar, cx, EmptyState, Pill, SectionTitle, SeeAll, type Tone } from "@/components/ui";
import { firstName, greeting, hhmm, minutesLabel, shortName, vnd } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { reservationsOn } from "@/lib/server/booking-data";
import { pendingCounts, todayBoard, type BoardRow } from "@/lib/server/manager-data";
import { scrapBalance } from "@/lib/server/scrap-data";
import { unreadCount } from "@/lib/server/queries";
import { todayTaskSummary } from "@/lib/server/tasks-data";
import { todayVN } from "@/lib/schedule";

export const metadata: Metadata = { title: "Quản lý" };

const STATE: Record<BoardRow["state"], { label: string; tone: Tone }> = {
  working: { label: "Đang làm", tone: "positive" }, late: { label: "Đi muộn", tone: "warning" }, not_in: { label: "Chưa chấm", tone: "negative" },
  upcoming: { label: "Sắp vào", tone: "neutral" }, done: { label: "Đã ra ca", tone: "neutral" }, absent: { label: "Vắng", tone: "negative" },
};

function Tile({ href, icon, label, count, sub, idle }: { href: string; icon: IconName; label: string; count: number; sub: string; idle?: string }) {
  return (
    <Link href={href} className={cx("flex flex-col gap-2 rounded-[24px] p-4 shadow-[var(--shadow-low)]", count ? "bg-surface" : "bg-surface/70")}>
      <div className="flex items-center justify-between">
        <span className={cx("inline-flex size-10 items-center justify-center rounded-full", count ? "bg-yellow" : "bg-subtle")}><Icon name={icon} size={19} /></span>
        {count > 0 && <span className="t-title-sm inline-flex min-w-7 items-center justify-center rounded-full bg-red px-2 py-0.5 text-white tabular">{count}</span>}
      </div>
      <div><p className="t-title-sm">{label}</p><p className="t-caption text-ink-2">{count ? sub : idle ?? "Không có gì chờ"}</p></div>
    </Link>
  );
}

export default async function ManagerHome() {
  const me = await requireMe(["owner", "manager"]);
  const [p, board, unread, tasks, bookings, fund] = await Promise.all([pendingCounts(me.branchId), todayBoard(me.branchId), unreadCount(me.id), todayTaskSummary(me.branchId, todayVN()), reservationsOn(me.branchId, todayVN()), scrapBalance(me.branchId)]);
  const tables = bookings.filter((b) => b.status === "confirmed");
  const on = board.filter((b) => b.state === "working" || b.state === "late").length;
  const problems = board.filter((b) => b.state === "not_in" || b.state === "absent" || b.state === "late");
  const owner = me.role === "owner";
  const shown = [...problems, ...board.filter((b) => !problems.includes(b) && b.state !== "done")].slice(0, 6);
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={290}>
        <PageTitle caption={greeting()} title={firstName(me.fullName)} right={<div className="flex items-center gap-2"><RoundIconLink href="/thong-bao" icon="bell" label="Thông báo" dot={unread > 0} /><Link href="/toi" aria-label="Tôi — trang cá nhân"><Avatar name={me.fullName} size={44} /></Link></div>} />
        <div className="mt-4 rounded-[28px] bg-inverted p-4 text-white">
          <p className="t-caption text-white/60">Hôm nay · {board.length} lượt ca</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            {[[on, "đang làm", "text-yellow-bright"], [board.filter((b) => b.state === "late").length, "đi muộn", "text-amber-bg"], [board.filter((b) => b.state === "not_in" || b.state === "absent").length, "chưa chấm", "text-[#fca5a5]"]].map(([v, l, c]) => (
              <div key={l as string} className="rounded-[18px] bg-inverted-2 py-2.5"><p className={cx("t-heading tabular", c as string)}>{v as number}</p><p className="t-caption text-white/60">{l as string}</p></div>
            ))}
          </div>
        </div>
      </BrandBand>
      <div className="flex flex-col gap-5 px-4 pb-[120px] pt-4">
        <section>
          <SectionTitle>Cần bạn xử lý</SectionTitle>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Tile href="/quan-ly/duyet-cong" icon="clock" label="Duyệt công" count={p.attendance} sub={[p.ot && `${p.ot} tăng ca`, p.missed && `${p.missed} bù`, p.selfie && `${p.selfie} selfie`].filter(Boolean).join(" · ")} />
            <Tile href="/quan-ly/don-tu" icon="leave" label="Đơn từ" count={p.requests} sub={[p.leave && `${p.leave} nghỉ`, p.swap && `${p.swap} đổi ca`].filter(Boolean).join(" · ")} />
            <Tile href="/lich?v=duyet" icon="calendar" label="Ca trống" count={p.open} sub={`${p.open} ca chưa có người`} />
            {owner ? <Tile href="/chu-quan/khieu-nai" icon="money" label="Khiếu nại lương" count={p.disputes} sub={`${p.disputes} phiếu cần xem`} /> : <Tile href="/quan-ly/viec-ca" icon="task" label="Việc ca" count={tasks.overdue} sub={`${tasks.overdue} việc quá hạn · ${tasks.done}/${tasks.total} xong`} idle={tasks.total ? `${tasks.done}/${tasks.total} việc đã xong` : "Chưa giao việc hôm nay"} />}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Link href="/dat-ban" className="flex flex-col gap-2 rounded-[24px] bg-inverted p-4 text-white shadow-[var(--shadow-low)]">
              <div className="flex items-center justify-between">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-yellow text-ink"><Icon name="utensils" size={19} /></span>
                <span className="t-title-xs inline-flex items-center gap-1 text-yellow-bright">Xem <Icon name="arrowRight" size={12} /></span>
              </div>
              <div><p className="t-title-sm">Đặt bàn hôm nay</p><p className="t-caption tabular text-white/60">{tables.length ? `${tables.length} bàn · ${tables.reduce((t, b) => t + b.guests, 0)} khách` : "Chưa có bàn đặt"}</p></div>
            </Link>
            <Link href="/quan-ly/ve-chai" className="flex flex-col gap-2 rounded-[24px] bg-green p-4 text-white shadow-[var(--shadow-low)]">
              <div className="flex items-center justify-between">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-white/20"><Icon name="bottle" size={19} /></span>
                <span className="t-title-xs inline-flex items-center gap-1">Chia <Icon name="arrowRight" size={12} /></span>
              </div>
              <div><p className="t-title-sm">Quỹ ve chai</p><p className="t-caption tabular text-white/80">Còn {vnd(fund)}</p></div>
            </Link>
          </div>
        </section>

        <section>
          <SectionTitle right={<SeeAll href="/lich">Lịch hôm nay</SeeAll>}>Ca hôm nay</SectionTitle>
          <div className="mt-3 overflow-hidden rounded-[24px] bg-surface shadow-[var(--shadow-low)]">
            {shown.length === 0 && <div className="py-6"><EmptyState icon="calendar" title="Không còn ca nào hôm nay" /></div>}
            {shown.map((b, i) => (
              <div key={b.scheduleId} className={cx("flex items-center gap-3 px-4 py-3", i < shown.length - 1 && "border-b border-line-soft")}>
                <Avatar name={b.name} size={38} tone={b.state === "not_in" || b.state === "absent" ? "red" : "soft"} />
                <div className="min-w-0 flex-1">
                  <p className="t-title-sm truncate">{shortName(b.name)} <span className="font-normal text-ink-2">· {b.position}</span></p>
                  <p className="t-caption tabular text-ink-2">{b.shift} {hhmm(b.startsAt)}–{hhmm(b.endsAt)}{b.checkIn ? ` · vào ${hhmm(b.checkIn)}` : ""}{b.late ? ` · muộn ${minutesLabel(b.late)}` : ""}</p>
                </div>
                {b.state === "not_in" || b.state === "absent" ? (
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Link href={`/quan-ly/cham-cong-ho?nv=${b.employeeId}&d=${todayVN()}`} className="t-title-xs rounded-full bg-yellow px-3 py-2">Chấm hộ</Link>
                    {b.phone && <a href={`tel:${b.phone}`} aria-label={`Gọi ${b.name}`} className="inline-flex size-9 items-center justify-center rounded-full bg-red-soft text-red"><Icon name="phone" size={16} /></a>}
                  </span>
                ) : <Pill tone={STATE[b.state].tone} dot>{STATE[b.state].label}</Pill>}
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle>Lối tắt</SectionTitle>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {([
              ["/quan-ly/cham-cong-ho", "scan", "Chấm hộ"], ["/quan-ly/bang-cong", "clock", "Bảng công"], ["/nhan-vien", "users", "Nhân viên"], ["/quan-ly/viec-ca", "task", "Việc ca"],
              ...(owner ? [["/chu-quan/chot-luong", "wallet", "Chốt lương"], ["/chu-quan/bao-cao", "chart", "Báo cáo"], ["/chu-quan/cai-dat/vi-tri", "settings", "Cài đặt"], ["/chu-quan/nhat-ky", "history", "Nhật ký"]] : []),
            ] as [string, IconName, string][]).map(([href, icon, label]) => (
              <Link key={href} href={href} className="flex flex-col items-center gap-1.5 rounded-[20px] bg-surface py-3 shadow-[var(--shadow-low)]">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-yellow-soft"><Icon name={icon} size={19} /></span>
                <span className="t-title-xs text-center">{label}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </Page>
  );
}
