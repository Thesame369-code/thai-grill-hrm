import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { BrandBand, Page, RoundIconLink } from "@/components/shell";
import { Avatar, ButtonLink, cx, LogoBadge, Pill, Ring, SectionTitle, SeeAll } from "@/components/ui";
import { greeting, hhmm, minutesLong, shortName, vnd } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { reservationsOn } from "@/lib/server/booking-data";
import { currentShift, pickTeam, shiftName, teamDays, unreadCount } from "@/lib/server/queries";
import { admin } from "@/lib/supabase/admin";
import { addDays, todayVN } from "@/lib/schedule";

export const metadata: Metadata = { title: "Hôm nay" };

const TILES: { href: string; label: string; icon: IconName }[] = [
  { href: "/lich", label: "Lịch ca", icon: "calendar" },
  { href: "/cham-cong", label: "Chấm công", icon: "scan" },
  { href: "/don-tu/nghi/moi", label: "Xin nghỉ", icon: "leave" },
  { href: "/phieu-luong", label: "Phiếu lương", icon: "wallet" },
  { href: "/viec-ca", label: "Việc ca", icon: "task" },
];

export default async function TodayPage() {
  const me = await requireMe();
  const today = todayVN();
  const [cur, unread, branch, payslip, days, bookings] = await Promise.all([
    currentShift(me),
    unreadCount(me.id),
    admin().from("branches").select("name, address").eq("id", me.branchId).single().then((r) => r.data),
    admin()
      .from("payslips")
      .select("id, net, status, payout_expected, payroll_periods!inner(period_start)")
      .eq("employee_id", me.id)
      .in("status", ["sent", "disputed"])
      .order("sent_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then((r) => r.data as any),
    teamDays(me.branchId, addDays(today, -1), addDays(today, 2)),
    reservationsOn(me.branchId, today),
  ]);
  const tables = bookings.filter((b) => b.status === "confirmed");
  const team = pickTeam(days, cur?.shift.work_date ?? today, cur?.shift, me.id);

  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={300}>
        <div className="flex items-center gap-3 pt-2 pb-4">
          <div className="min-w-0 flex-1">
            <p className="t-body opacity-70">{greeting()}</p>
            <h1 className="t-heading-lg truncate">{me.fullName}</h1>
          </div>
          <RoundIconLink href="/thong-bao" icon="bell" label="Thông báo" dot={unread > 0} />
          <Link href="/toi" aria-label="Tôi"><Avatar name={me.fullName} size={44} /></Link>
        </div>

        <div className="flex items-center gap-3 rounded-full bg-surface p-2 shadow-[var(--shadow-low)]">
          <span className="inline-flex size-9 items-center justify-center rounded-full bg-red-soft text-red"><Icon name="pin" size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="t-caption text-ink-2">Chi nhánh</p>
            <p className="t-title-sm truncate">{branch?.name} · {branch?.address?.split(",")[0]}</p>
          </div>
        </div>

        <ShiftHero cur={cur} />
      </BrandBand>

      <div className="mt-4 flex flex-col gap-4 px-4">
        <div className="flex gap-2">
          {TILES.map((t) => (
            <Link key={t.href} href={t.href} className="flex min-w-0 flex-1 flex-col items-center gap-2">
              <span className={cx("inline-flex size-[58px] items-center justify-center rounded-[20px]", t.icon === "scan" ? "bg-yellow" : "bg-surface shadow-[var(--shadow-low)]")}>
                <Icon name={t.icon} size={24} />
              </span>
              <span className="t-title-xs w-full truncate text-center">{t.label}</span>
            </Link>
          ))}
        </div>

        <SectionTitle right={<SeeAll href="/dat-ban">Sổ đặt bàn</SeeAll>}>Đặt bàn hôm nay{tables.length ? ` · ${tables.length}` : ""}</SectionTitle>
        {tables.length === 0 ? (
          <Link href="/dat-ban" className="t-body block rounded-[24px] bg-surface p-4 text-ink-2 shadow-[var(--shadow-low)]">Hôm nay chưa có bàn đặt trước. Bấm để xem các ngày tới.</Link>
        ) : (
          <Link href="/dat-ban" className="block overflow-hidden rounded-[24px] bg-surface shadow-[var(--shadow-low)]">
            {tables.slice(0, 5).map((b, i) => (
              <div key={b.id} className={cx("flex items-center gap-3 px-4 py-3", i < Math.min(tables.length, 5) - 1 && "border-b border-line-soft")}>
                <span className="t-title inline-flex min-w-[58px] shrink-0 justify-center rounded-[14px] bg-yellow-soft px-2 py-1.5 tabular">{b.time}</span>
                <div className="min-w-0 flex-1">
                  <p className="t-title-sm truncate">{b.name}</p>
                  <p className="t-caption truncate text-ink-2">{b.guests} khách{b.table ? ` · ${b.table}` : ""}{b.note ? ` · ${b.note}` : ""}</p>
                </div>
                <Icon name="chevronRight" size={18} className="shrink-0 text-ink-2" />
              </div>
            ))}
            {tables.length > 5 && <p className="t-caption border-t border-line-soft px-4 py-2 text-center text-ink-2">và {tables.length - 5} bàn nữa</p>}
          </Link>
        )}

        <SectionTitle right={<SeeAll href="/lich" />}>{cur ? `Đội hình ${cur.shift.work_date === today ? "hôm nay" : "ca tới"}` : "Đội hình hôm nay"}</SectionTitle>
        {team.length === 0 ? (
          <p className="t-body rounded-[24px] bg-surface p-4 text-ink-2 shadow-[var(--shadow-low)]">Chưa có ai khác trong ca này.</p>
        ) : (
          <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1">
            {team.slice(0, 8).map((t) => (
              <div key={t.id + t.starts_at} className="flex w-[112px] shrink-0 flex-col items-center gap-2 rounded-[28px] bg-surface px-2 py-4 shadow-[var(--shadow-low)]">
                <Avatar name={t.name} size={44} />
                <div className="w-full text-center">
                  <p className="t-title-sm truncate">{shortName(t.name)}</p>
                  <p className="t-caption truncate text-ink-2">{t.position ?? "—"}</p>
                </div>
                <span className="t-title-xs inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-subtle px-2 py-1 tabular"><Icon name="clock" size={11} className="shrink-0" />{hhmm(t.starts_at)}–{hhmm(t.ends_at)}</span>
              </div>
            ))}
          </div>
        )}

        {payslip && (
          <div className="flex items-center gap-3 rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
            <Ring value={0.75} size={48}><Icon name="wallet" size={14} /></Ring>
            <div className="min-w-0 flex-1">
              <p className="t-title-sm">Phiếu lương tháng {Number(payslip.payroll_periods.period_start.slice(5, 7))}</p>
              <p className="t-caption text-ink-2">
                {vnd(payslip.net)} · {payslip.status === "disputed" ? "đang xem xét sai sót" : "chờ bạn xác nhận"}
              </p>
            </div>
            <ButtonLink href={`/phieu-luong/${payslip.id}`} variant="dark" size="md">Xem</ButtonLink>
          </div>
        )}
      </div>
    </Page>
  );
}

function ShiftHero({ cur }: { cur: Awaited<ReturnType<typeof currentShift>> }) {
  if (!cur) {
    return (
      <div className="mt-4 rounded-[28px] bg-inverted p-5 text-white shadow-[var(--shadow-mid)]">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <Pill tone="dark" icon="moon">HÔM NAY BẠN NGHỈ</Pill>
            <p className="t-heading mt-2 text-yellow-bright">Không có ca</p>
            <p className="t-body opacity-80">Xem lịch hoặc nhận thêm ca trống</p>
          </div>
          <LogoBadge size={92} />
        </div>
        <div className="mt-4 flex gap-2">
          <ButtonLink href="/lich" variant="primary" size="md" full>Xem lịch</ButtonLink>
          <ButtonLink href="/ca-trong" variant="outline" size="md" full className="border-line-dark bg-transparent text-white">Ca trống</ButtonLink>
        </div>
      </div>
    );
  }
  const { shift, att, state } = cur;
  const start = Date.parse(shift.starts_at), end = Date.parse(shift.ends_at), now = Date.now();
  const total = Math.round((end - start) / 60000) - shift.unpaid_break_minutes;
  const progress = state === "before" ? 0 : Math.min(100, ((now - start) / (end - start)) * 100);
  let middle: string;
  if (state === "in") middle = now > end ? `Hết ca · +${minutesLong(Math.round((now - end) / 60000))}` : `Đang trong ca · còn ${minutesLong(Math.round((end - now) / 60000))}`;
  else if (state === "done") middle = `Đã xong ca · ra ${hhmm(att!.check_out)}`;
  else if (now < start) middle = `Còn ${minutesLong(Math.round((start - now) / 60000))} · ${Math.round(total / 60)}h ca`;
  else middle = `Bạn đang trễ ${minutesLong(Math.round((now - start) / 60000))}`;
  const isToday = shift.work_date === todayVN();
  return (
    <div className="mt-4 rounded-[28px] bg-inverted p-5 text-white shadow-[var(--shadow-mid)]">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Pill tone="accent" icon="flame">{isToday ? "CA CỦA BẠN HÔM NAY" : "CA TỚI CỦA BẠN"}</Pill>
          <p className="t-display tabular mt-2 whitespace-nowrap text-[clamp(24px,8vw,33px)] text-yellow-bright">{hhmm(shift.starts_at)} – {hhmm(shift.ends_at)}</p>
          <p className="t-body opacity-80">{shiftName(shift)}{isToday ? "" : ` · ${shift.work_date.slice(8, 10)}/${shift.work_date.slice(5, 7)}`}{att?.check_in ? ` · vào ${hhmm(att.check_in)}` : ""}</p>
        </div>
        <LogoBadge size={92} />
      </div>
      <div className="mt-3">
        <div className="h-1.5 overflow-hidden rounded-full bg-line-dark"><div className="h-full rounded-full bg-yellow" style={{ width: `${Math.max(2, progress)}%` }} /></div>
        <div className="t-caption mt-1.5 flex">
          <span className="opacity-60">{hhmm(shift.starts_at)}</span>
          <span className={cx("flex-1 text-center", state === "before" && now > start ? "text-red-subtle" : "text-yellow-bright")}>{middle}</span>
          <span className="opacity-60">{hhmm(shift.ends_at)}</span>
        </div>
      </div>
      {state === "done" ? (
        <span className="t-label mt-4 flex min-h-[48px] items-center justify-center gap-2 rounded-[32px] bg-line-dark text-white/70"><Icon name="check" size={18} /> Đã chấm công ra</span>
      ) : (
        <ButtonLink href="/cham-cong" variant="primary" size="md" full className="mt-4">
          {state === "in" ? "Chấm công ra ca" : "Chấm công vào ca"}
        </ButtonLink>
      )}
    </div>
  );
}

