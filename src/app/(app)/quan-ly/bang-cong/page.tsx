import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, Card, EmptyState, Pill } from "@/components/ui";
import { hhmm, minutesLabel, shortName, vnd } from "@/lib/format";
import { byPosition } from "@/lib/positions";
import { addDays, todayVN, weekdayShort } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { previewPayroll } from "@/lib/server/payroll-data";

export const metadata: Metadata = { title: "Bảng công" };
export const dynamic = "force-dynamic";

const shiftMonth = (m: string, d: number) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + d, 1)).toISOString().slice(0, 7); };
const lastDay = (m: string) => { const [y, mo] = m.split("-").map(Number); return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`; };

/**
 * Bảng công: tổng giờ từng nhân viên trong tháng → bấm vào xem từng ngày (giờ vào/ra, trễ, ra ngoài,
 * số giờ được tính và lý do). Chủ quán thấy cả tiền; quản lý chỉ thấy giờ.
 */
export default async function Timesheet({ searchParams }: { searchParams: Promise<{ m?: string; nv?: string }> }) {
  const me = await requireMe(["owner", "manager"]);
  const owner = me.role === "owner";
  const q = await searchParams;
  const today = todayVN(), cur = today.slice(0, 7);
  const m = q.m && /^\d{4}-\d{2}$/.test(q.m) && q.m <= cur ? q.m : cur;
  const { rows } = await previewPayroll(me.branchId, { period_start: `${m}-01`, period_end: lastDay(m) });
  const visible = rows.filter((r) => owner || r.emp.role === "staff").sort(byPosition((r) => r.emp.positions?.name ?? null));
  const sel = q.nv ? visible.find((r) => r.emp.id === q.nv) : undefined;
  const qs = (o: { m?: string; nv?: string }) => `?${new URLSearchParams({ m: o.m ?? m, ...(o.nv ? { nv: o.nv } : {}) })}`;

  const monthNav = (
    <div className="mt-2 flex items-center justify-between rounded-full bg-surface p-1.5 shadow-[var(--shadow-low)]">
      <Link replace href={qs({ m: shiftMonth(m, -1), nv: q.nv })} aria-label="Tháng trước" className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="chevronLeft" size={18} /></Link>
      <span className="t-title">Tháng {Number(m.slice(5))}/{m.slice(0, 4)}</span>
      {m < cur ? <Link replace href={qs({ m: shiftMonth(m, 1), nv: q.nv })} aria-label="Tháng sau" className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="chevronRight" size={18} /></Link> : <span className="size-9" />}
    </div>
  );

  // ───────── Chi tiết 1 nhân viên ─────────
  if (q.nv) {
    if (!sel) {
      return (
        <Page nav={{ role: me.role }}>
          <BrandBand variant="soft" height={170}><TopBar back={`/quan-ly/bang-cong${qs({})}`} title="Bảng công" />{monthNav}</BrandBand>
          <EmptyState icon="calendar" title="Chưa có ca nào trong tháng này">Người này chưa được xếp ca hoặc chưa chấm công tháng {Number(m.slice(5))}.</EmptyState>
        </Page>
      );
    }
    const p = sel.built.payslip;
    const minEdit = addDays(today, -31);
    const days = [...sel.built.shifts].reverse();
    return (
      <Page nav={{ role: me.role }}>
        <BrandBand variant="soft" height={owner ? 300 : 260}>
          <TopBar back={`/quan-ly/bang-cong${qs({})}`} title={shortName(sel.emp.full_name)} sub={sel.emp.positions?.name ?? undefined} />
          {monthNav}
          <div className="mt-3 grid grid-cols-3 gap-2 rounded-[24px] bg-inverted p-4 text-white">
            <div><p className="t-caption text-white/60">{sel.emp.pay_type === "hourly" ? "Tổng giờ làm" : "Giờ làm"}</p><p className="t-title tabular text-yellow-bright">{minutesLabel(p.totalRegularMinutes + (sel.emp.pay_type === "hourly" ? p.totalOvertimeMinutes : 0))}</p></div>
            {sel.emp.pay_type === "hourly" ? <div><p className="t-caption text-white/60">Đi trễ</p><p className="t-title tabular">{p.lateCount} lần</p></div> : <div><p className="t-caption text-white/60">Tăng ca</p><p className="t-title tabular">{minutesLabel(p.totalOvertimeMinutes)}</p></div>}
            <div><p className="t-caption text-white/60">Số ca</p><p className="t-title tabular">{p.workedShifts}</p></div>
            {owner && <Link href={`/phieu-luong/tam-tinh?nv=${sel.emp.id}&m=${m}`} className="col-span-3 flex items-end justify-between border-t border-white/15 pt-2"><span><span className="t-caption block text-white/60">Lương tạm tính</span><span className="t-display-xs tabular text-yellow-bright">{vnd(p.net)}</span></span><span className="t-title-xs mb-1 flex items-center gap-1 rounded-full bg-yellow px-3 py-1.5 text-ink">Chi tiết lương<Icon name="chevronRight" size={14} /></span></Link>}
          </div>
        </BrandBand>
        <div className="flex flex-col gap-2 px-4 pb-[calc(var(--nav-h,0px)+24px)] pt-2">
          {days.length === 0 && <p className="t-body text-center text-ink-2">Chưa có ca nào.</p>}
          {days.map(({ schedule: s, attendance: a, result: r, line }) => {
            const away = (a?.away ?? []).slice(0, a?.check_in && !a.check_out ? -1 : undefined).reduce((t, g) => t + Math.max(0, Math.round((Date.parse(g.to) - Date.parse(g.from)) / 60000)), 0);
            const pending = a?.status === "pending";
            const hourly = sel.emp.pay_type === "hourly";
            const otPending = !hourly && a?.ot_status === "pending";
            const why: string[] = [];
            const reopened = !!a?.check_in && !a.check_out && (a.away ?? []).length > 0;
            if (a?.status === "rejected") why.push(`Công bị từ chối${(a as { reject_reason?: string }).reject_reason ? `: ${(a as { reject_reason?: string }).reject_reason}` : ""} → không tính`);
            else if (r.status === "absent") why.push("Không chấm công → không tính");
            if (reopened) why.push(`Vào làm lại lúc ${hhmm(a!.away!.at(-1)!.to)} nhưng chưa chấm ra → chỉ tính tới ${hhmm(a!.away!.at(-1)!.from)}`);
            if (r.status === "missing_checkout") why.push("Quên chấm ra → chưa tính, cần chấm hộ giờ ra");
            if (r.isLate) why.push(`Vào trễ ${minutesLabel(r.lateMinutes)} → không tính phần trễ`);
            if (r.isEarlyLeave) why.push(`Về sớm ${minutesLabel(r.earlyLeaveMinutes)} → không tính phần về sớm`);
            if (away) why.push(`Ra ngoài ${minutesLabel(away)} → không tính`);
            if (otPending) why.push("Ở lại sau ca: chờ duyệt tăng ca");
            const canEdit = !owner ? sel.emp.role === "staff" : true;
            return (
              <Card key={s.id} className="!px-4 !py-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 shrink-0 text-center">
                    <p className="t-title-xs text-ink-2">{weekdayShort(s.work_date)}</p>
                    <p className="t-title tabular">{s.work_date.slice(8)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="t-title-sm">{s.shift_templates?.name ?? "Ca"} <span className="t-caption tabular text-ink-2">{hhmm(s.starts_at)}–{hhmm(s.ends_at)}</span></p>
                    <p className="t-body tabular text-ink-2">
                      {a?.check_in ? <>Vào <b className={r.isLate ? "text-amber" : "text-ink"}>{hhmm(a.check_in)}</b> · Ra <b className="text-ink">{a.check_out ? hhmm(a.check_out) : "—"}</b></> : "Không có giờ chấm"}
                    </p>
                    <p className="t-caption mt-0.5">
                      Tính <b className="tabular">{minutesLabel(line.regularMinutes)}</b>{line.overtimeMinutes ? <> + {hourly ? "sau ca" : "tăng ca"} <b className="tabular">{minutesLabel(line.overtimeMinutes)}</b></> : null}
                      {owner && line.total ? <> · <b className="tabular">{vnd(line.total)}</b></> : null}
                    </p>
                    {why.map((w) => <p key={w} className="t-caption text-amber">• {w}</p>)}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {r.status === "ok" && !r.isLate && !r.isEarlyLeave && !away && <Pill tone="positive" dot>Đủ giờ</Pill>}
                      {pending && <Pill tone="neutral">Chờ duyệt công</Pill>}
                      {canEdit && s.work_date >= minEdit && (
                        <Link href={`/quan-ly/cham-cong-ho?nv=${sel.emp.id}&d=${s.work_date}`} className="t-title-xs ml-auto rounded-full bg-yellow px-3 py-1.5">Sửa giờ</Link>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
          <p className="t-caption mt-1 text-center text-ink-3">{sel.emp.pay_type === "hourly" ? "Lương giờ = giờ chấm thực tế: từ giờ bắt đầu ca (hoặc lúc vào nếu trễ quá 5 phút) tới lúc chấm ra. Vào sớm không tính." : "Giờ được tính = trong khung ca (vào trễ / về sớm ≤ 5 phút vẫn tính đủ). Ở lại sau ca tính khi đã duyệt tăng ca."}</p>
        </div>
      </Page>
    );
  }

  // ───────── Danh sách nhân viên ─────────
  const total = visible.reduce((t, r) => t + r.built.payslip.net, 0);
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand variant="soft" height={owner ? 250 : 170}>
        <TopBar back="/quan-ly" title="Bảng công" sub="Giờ làm từng nhân viên" />
        {monthNav}
        {owner && (
          <div className="mt-3 rounded-[24px] bg-inverted p-4 text-white">
            <p className="t-caption text-white/60">Tổng lương tạm tính · {visible.length} người</p>
            <p className="t-display-xs tabular text-yellow-bright">{vnd(total)}</p>
          </div>
        )}
      </BrandBand>
      <div className="flex flex-col gap-2 px-4 pb-[calc(var(--nav-h,0px)+24px)] pt-2">
        {visible.length === 0 && <EmptyState icon="calendar" title="Chưa có công tháng này">Khi nhân viên chấm công, giờ làm sẽ hiện ở đây.</EmptyState>}
        {visible.map(({ emp, built }) => {
          const p = built.payslip;
          const noOut = built.shifts.filter((x) => x.result.status === "missing_checkout").length;
          const otWait = emp.pay_type === "hourly" ? 0 : built.shifts.filter((x) => x.attendance?.ot_status === "pending").length;
          return (
            <Link key={emp.id} href={qs({ nv: emp.id })} className="flex items-center gap-3 rounded-[24px] bg-surface px-4 py-3 shadow-[var(--shadow-low)]">
              <Avatar name={emp.full_name} size={40} />
              <div className="min-w-0 flex-1">
                <p className="t-title-sm truncate">{emp.full_name}</p>
                <p className="t-caption tabular text-ink-2">{p.workedShifts} ca · {emp.pay_type === "hourly" ? `${minutesLabel(p.totalRegularMinutes + p.totalOvertimeMinutes)} làm` : `${minutesLabel(p.totalRegularMinutes)}${p.totalOvertimeMinutes ? ` + ${minutesLabel(p.totalOvertimeMinutes)} tăng ca` : ""}`}</p>
                {(p.lateCount > 0 || noOut > 0 || p.absentCount > 0 || otWait > 0) && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {p.lateCount > 0 && <Pill tone="warning">Trễ {p.lateCount}</Pill>}
                    {noOut > 0 && <Pill tone="negative">Thiếu giờ ra {noOut}</Pill>}
                    {p.absentCount > 0 && <Pill tone="neutral">Vắng {p.absentCount}</Pill>}
                    {otWait > 0 && <Pill tone="info">Chờ duyệt TC {otWait}</Pill>}
                  </div>
                )}
              </div>
              {owner && <span className="t-title-sm tabular">{vnd(p.net)}</span>}
              <Icon name="chevronRight" size={18} className="text-ink-3" />
            </Link>
          );
        })}
        <p className="t-caption mt-1 text-center text-ink-3">Bấm vào tên để xem từng ngày: giờ vào/ra, trễ, giờ được tính.</p>
      </div>
    </Page>
  );
}

