import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton, ConfirmButton } from "@/components/client";
import { Icon } from "@/components/icons";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { ButtonLink, Card, cx, EmptyState, FilterChips, LinkTabs, Pill } from "@/components/ui";
import { setReservationStatus } from "@/lib/actions/bookings";
import { addDays, todayVN, weekdayLong } from "@/lib/schedule";
import { isManager, requireMe } from "@/lib/server/auth";
import { reservationsFrom, reservationsOn, STATUS_LABEL, upcomingCount, type Reservation } from "@/lib/server/booking-data";
import { DateNav } from "./date-nav";

export const metadata: Metadata = { title: "Sổ đặt bàn" };

const isDate = (d?: string): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d + "T00:00:00Z"));
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function BookingCard({ r, manage }: { r: Reservation; manage: boolean }) {
  const off = r.status === "cancelled";
  return (
    <Card className={cx("flex flex-col gap-3", off && "opacity-70")}>
      <div className="flex items-start gap-3">
        <span className={cx("t-heading-sm inline-flex min-w-[68px] shrink-0 justify-center rounded-[18px] px-2 py-2 tabular", off ? "bg-subtle text-ink-2 line-through" : "bg-yellow-soft")}>{r.time}</span>
        <div className="min-w-0 flex-1">
          <p className={cx("t-title truncate", off && "line-through")}>{r.name}</p>
          <p className="t-caption text-ink-2">{r.guests} khách{r.table ? ` · ${r.table}` : ""}</p>
        </div>
        <Pill tone={off ? "negative" : "positive"} dot>{STATUS_LABEL[r.status]}</Pill>
      </div>
      {r.note && <p className="t-body rounded-[16px] bg-subtle px-3 py-2 text-ink">{r.note}</p>}
      {manage && (
        <div className="flex items-center gap-2 border-t border-line-soft pt-3">
          <span className="min-w-0 flex-1">
            {r.phone ? (
              <a href={`tel:${r.phone}`} className="t-title-sm inline-flex items-center gap-1.5 tabular text-red"><Icon name="phone" size={15} />{r.phone}</a>
            ) : (
              <span className="t-caption text-ink-2">Không có SĐT</span>
            )}
          </span>
          <ButtonLink href={`/dat-ban/${r.id}`} variant="outline" size="sm"><Icon name="pencil" size={14} />Sửa</ButtonLink>
          {off ? (
            <ActionButton action={setReservationStatus} args={[r.id, "confirmed"]} variant="primary" size="sm">Xác nhận lại</ActionButton>
          ) : (
            <ConfirmButton
              label="Hủy bàn" variant="outline" size="sm" full={false} icon="xCircle"
              title={`Hủy bàn của ${r.name}?`} body={`${r.time} ngày ${dm(r.date)} · ${r.guests} khách. Lượt đặt vẫn nằm trong sổ với trạng thái “Đã hủy”.`}
              confirmLabel="Hủy bàn" cancelLabel="Giữ lại" action={setReservationStatus} args={[r.id, "cancelled"]}
            />
          )}
        </div>
      )}
    </Card>
  );
}

export default async function BookingBook({ searchParams }: { searchParams: Promise<{ v?: string; d?: string; tt?: string }> }) {
  const me = await requireMe();
  const q = await searchParams;
  const today = todayVN();
  const manage = isManager(me);
  const view = q.v === "toi" ? "toi" : "ngay";
  const date = isDate(q.d) ? q.d : today;
  const filter = q.tt === "confirmed" || q.tt === "cancelled" ? q.tt : "all";

  const [rows, upcoming] = await Promise.all([
    view === "ngay" ? reservationsOn(me.branchId, date) : reservationsFrom(me.branchId, today),
    upcomingCount(me.branchId, today),
  ]);
  const live = rows.filter((r) => r.status === "confirmed");
  const guests = live.reduce((t, r) => t + r.guests, 0);
  const shown = filter === "all" ? rows : rows.filter((r) => r.status === filter);
  const days = [...new Set(shown.map((r) => r.date))];

  const url = (p: { v?: string; d?: string; tt?: string }) => {
    const sp = new URLSearchParams();
    if (p.v === "toi") sp.set("v", "toi");
    else if (p.d && p.d !== today) sp.set("d", p.d);
    if (p.tt && p.tt !== "all") sp.set("tt", p.tt);
    const s = sp.toString();
    return s ? `/dat-ban?${s}` : "/dat-ban";
  };
  const dayLabel = (d: string) => (d === today ? "Hôm nay" : d === addDays(today, 1) ? "Ngày mai" : weekdayLong(d));
  const addHref = `/dat-ban/moi?d=${view === "ngay" && date >= today ? date : today}`;

  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={210}>
        <TopBar
          back={manage ? "/quan-ly" : "/hom-nay"}
          title="Sổ đặt bàn"
          sub={view === "ngay" ? `${dayLabel(date)} · ${dm(date)}` : "Từ hôm nay trở đi"}
          right={manage ? <ButtonLink href={addHref} variant="dark" size="sm"><Icon name="plus" size={16} />Thêm</ButtonLink> : undefined}
        />
        <div className="mt-2">
          <LinkTabs active={view} tabs={[{ key: "ngay", label: "Theo ngày", href: url({ d: date, tt: filter }) }, { key: "toi", label: `Sắp tới (${upcoming})`, href: url({ v: "toi", tt: filter }) }]} />
        </div>
      </BrandBand>

      <div className="flex flex-col gap-4 px-4 pb-[120px] pt-4">
        {view === "ngay" && <DateNav date={date} today={today} prev={addDays(date, -1)} next={addDays(date, 1)} filter={filter} />}
        <p className="t-body -mb-1 text-ink-2"><b className="tabular text-ink">{live.length}</b> lượt đặt · <b className="tabular text-ink">{guests}</b> khách dự kiến</p>
        <FilterChips
          active={filter}
          items={[
            { key: "all", label: `Tất cả (${rows.length})`, href: url({ v: view, d: date }) },
            { key: "confirmed", label: `Đã xác nhận (${live.length})`, href: url({ v: view, d: date, tt: "confirmed" }) },
            { key: "cancelled", label: `Đã hủy (${rows.length - live.length})`, href: url({ v: view, d: date, tt: "cancelled" }) },
          ]}
        />

        {!manage && <p className="t-caption -mt-1 text-ink-2">Quản lý nhập đặt bàn tại đây để cả ca cùng nắm. Cần sửa, báo quản lý nhé.</p>}

        {shown.length === 0 && (
          <EmptyState
            icon="utensils"
            title={view === "ngay" ? `Chưa có bàn đặt ngày ${dm(date)}` : "Chưa có bàn đặt nào sắp tới"}
            action={manage ? <ButtonLink href={addHref}><Icon name="plus" size={18} />Thêm đặt bàn</ButtonLink> : undefined}
          >
            {filter !== "all" ? <>Không có lượt nào ở trạng thái này. <Link href={url({ v: view, d: date })} className="text-red underline">Xem tất cả</Link></> : manage ? "Khách gọi đặt bàn thì nhập vào đây, nhân viên trong ca sẽ thấy ngay." : "Khi quản lý nhập đặt bàn, bạn sẽ thấy ở đây."}
          </EmptyState>
        )}

        {view === "ngay"
          ? shown.map((r) => <BookingCard key={r.id} r={r} manage={manage} />)
          : days.map((d) => (
              <section key={d} className="flex flex-col gap-3">
                <p className="t-title-sm text-ink-2">{dayLabel(d)} · {dm(d)}</p>
                {shown.filter((r) => r.date === d).map((r) => <BookingCard key={r.id} r={r} manage={manage} />)}
              </section>
            ))}
      </div>
    </Page>
  );
}
