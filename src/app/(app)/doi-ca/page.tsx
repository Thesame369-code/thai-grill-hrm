import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit, TextArea } from "@/components/client";
import { Icon } from "@/components/icons";
import { BrandBand, Page, StickyFooter, TopBar } from "@/components/shell";
import { Avatar, buttonClass, cx, EmptyState, Note, Pill, Steps } from "@/components/ui";
import { createSwap } from "@/lib/actions/requests";
import { ddmm, hhmm, minutesLabel, shortName } from "@/lib/format";
import { addDays, mondayOf, todayVN, weekdayLong } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Đổi ca" };
const STEPS = ["Chọn ca", "Người nhận", "Xác nhận"];
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

function ShiftBox({ label, date, name, start, end, who }: { label: string; date: string; name: string; start: string; end: string; who: string }) {
  return (
    <div className="flex-1 rounded-[20px] bg-surface p-3 shadow-[var(--shadow-low)]">
      <p className="t-caption text-ink-2">{label} · {weekdayLong(date)} {ddmm(date)}</p>
      <p className="t-title">{name}</p>
      <p className="t-caption tabular text-ink-2">{hhmm(start)} – {hhmm(end)}</p>
      <p className="t-title-xs mt-1.5 flex items-center gap-1.5"><Avatar name={who} size={20} />{shortName(who)}</p>
    </div>
  );
}

export default async function SwapWizard({ searchParams }: { searchParams: Promise<{ ca?: string; kieu?: string; nv?: string; ca2?: string; q?: string }> }) {
  const me = await requireMe();
  const q = await searchParams;
  const db = admin();
  const today = todayVN();
  const kieu = q.kieu === "nhuong" ? "nhuong" : "doi";

  // ─── Bước 1: chọn ca muốn đổi (08.0) ───
  if (!q.ca) {
    const [{ data: mine }, { data: pend }, { data: leaves }] = await Promise.all([
      db.from("schedules").select("id, work_date, starts_at, ends_at, shift_templates(name)").eq("employee_id", me.id).eq("status", "approved").gte("work_date", today).lte("work_date", addDays(today, 21)).order("starts_at"),
      db.from("swap_requests").select("requester_schedule_id").eq("requester_id", me.id).in("status", ["pending_target", "pending_manager"]),
      db.from("leave_requests").select("from_date, to_date").eq("employee_id", me.id).in("status", ["pending", "approved"]).gte("to_date", today),
    ]);
    const pendingIds = new Set((pend ?? []).map((p) => p.requester_schedule_id));
    const rows = ((mine ?? []) as any[]).map((s) => {
      const soon = Date.parse(s.starts_at) - Date.now() < 12 * 3600e3;
      const leave = (leaves ?? []).some((l) => l.from_date <= s.work_date && l.to_date >= s.work_date);
      const reason = soon ? "Còn dưới 12 giờ" : pendingIds.has(s.id) ? "Đang chờ đổi" : leave ? "Đã xin nghỉ" : null;
      return { s, reason };
    });
    const first = rows.find((r) => !r.reason);
    return (
      <Page>
        <BrandBand variant="soft" height={160}>
          <TopBar back="/lich" title="Đổi ca" />
          <Steps steps={STEPS} active={1} />
          <div className="mt-3 flex rounded-full bg-subtle p-1">
            <span className="t-title-sm flex-1 rounded-full bg-surface py-2.5 text-center shadow-[var(--shadow-low)]">Đổi / nhường ca</span>
            <Link href="/ca-trong" className="t-title-sm flex-1 py-2.5 text-center text-ink-2">Nhận ca trống</Link>
          </div>
        </BrandBand>
        <form action="/doi-ca" className="mt-4 flex flex-col gap-2.5 px-4 pb-[140px]">
          <p className="t-title-sm text-ink-2">Ca sắp tới của bạn</p>
          {rows.length === 0 && <EmptyState icon="calendar" title="Bạn chưa có ca sắp tới">Khi có ca trong lịch, bạn có thể đổi hoặc nhường ca tại đây.</EmptyState>}
          {rows.map(({ s, reason }) => (
            <label key={s.id} className={cx("flex items-center gap-3 rounded-[24px] border-[1.5px] bg-surface p-3.5 has-[:checked]:border-yellow", reason ? "border-transparent opacity-50" : "border-transparent shadow-[var(--shadow-low)]")}>
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-yellow-soft"><Icon name={Number(s.starts_at.slice(11, 13)) + 7 >= 17 ? "moon" : "sun"} size={18} /></span>
              <span className="flex-1"><span className="t-title-sm block">{weekdayLong(s.work_date)} {ddmm(s.work_date)} · {s.shift_templates?.name}</span><span className="t-caption text-ink-2">{reason ? reason : `${hhmm(s.starts_at)} – ${hhmm(s.ends_at)} · ${me.positionName ?? ""}`}</span></span>
              <input type="radio" name="ca" value={s.id} disabled={!!reason} defaultChecked={s.id === first?.s.id} className="size-5 accent-[#facc15]" />
            </label>
          ))}
          <Note>Chỉ đổi được ca còn hơn 12 giờ nữa mới bắt đầu. Ca trong vòng 12 giờ, hãy gọi trực tiếp quản lý.</Note>
          <StickyFooter><button disabled={!first} className={buttonClass("primary", "lg", true)}>Tiếp tục</button></StickyFooter>
        </form>
      </Page>
    );
  }

  const { data: a } = await db.from("schedules").select("id, employee_id, work_date, starts_at, ends_at, shift_templates(name)").eq("id", q.ca).single();
  if (!a || a.employee_id !== me.id) return <Page><BrandBand variant="soft" height={120}><TopBar back="/doi-ca" title="Đổi ca" /></BrandBand><EmptyState icon="alert" title="Không tìm thấy ca">Quay lại và chọn ca khác.</EmptyState></Page>;
  const aName = (a as any).shift_templates?.name ?? "Ca";

  // ─── Bước 3: xác nhận (08.2) ───
  if (q.nv) {
    const [{ data: other }, { data: b }] = await Promise.all([
      db.from("employees").select("id, full_name").eq("id", q.nv).single(),
      q.ca2 ? db.from("schedules").select("id, work_date, starts_at, ends_at, shift_templates(name)").eq("id", q.ca2).single() : Promise.resolve({ data: null }),
    ]);
    return (
      <Page>
        <BrandBand variant="soft" height={160}>
          <TopBar back={`/doi-ca?ca=${a.id}&kieu=${kieu}`} title="Xác nhận đổi ca" />
          <Steps steps={STEPS} active={3} />
        </BrandBand>
        <ActionForm action={createSwap} className="mt-4 flex flex-col gap-4 px-4 pb-[140px]">
          <input type="hidden" name="mine" value={a.id} /><input type="hidden" name="target" value={q.nv} /><input type="hidden" name="theirs" value={q.ca2 ?? ""} />
          <div className="rounded-[28px] bg-yellow-soft p-3">
            <p className="t-title-sm mb-2 px-1">{b ? "Bạn sẽ đổi" : "Bạn sẽ nhường"}</p>
            <div className="flex items-center gap-2">
              <ShiftBox label="Ca của bạn" date={a.work_date} name={aName} start={a.starts_at} end={a.ends_at} who={me.fullName} />
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-yellow"><Icon name={b ? "swap" : "arrowRight"} size={18} /></span>
              {b ? <ShiftBox label="Ca của họ" date={b.work_date} name={(b as any).shift_templates?.name} start={b.starts_at} end={b.ends_at} who={other?.full_name ?? ""} /> : <div className="flex flex-1 flex-col items-center rounded-[20px] bg-surface p-3 shadow-[var(--shadow-low)]"><Avatar name={other?.full_name ?? ""} size={40} /><p className="t-title-sm mt-1">{shortName(other?.full_name ?? "")}</p><p className="t-caption text-ink-2">nhận ca</p></div>}
            </div>
          </div>
          <TextArea name="message" label={`Lời nhắn cho ${shortName(other?.full_name ?? "").split(" ").at(-1)}`} max={200} placeholder="vd. Tối 18 em có lịch học, nhờ đổi giúp em nhé 🙏" />
          <div className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
            <p className="t-title-sm mb-2">Quy trình</p>
            <div className="flex items-center gap-3 py-1.5"><span className="inline-flex size-9 items-center justify-center rounded-full bg-yellow-soft"><Icon name="user" size={16} /></span><span><span className="t-title-sm block">1. {shortName(other?.full_name ?? "")} đồng ý</span><span className="t-caption text-ink-2">Nhận thông báo ngay</span></span></div>
            <div className="flex items-center gap-3 py-1.5"><span className="inline-flex size-9 items-center justify-center rounded-full bg-yellow-soft"><Icon name="shield" size={16} /></span><span><span className="t-title-sm block">2. Quản lý ca duyệt</span><span className="t-caption text-ink-2">Lịch chỉ thay đổi sau khi được duyệt</span></span></div>
          </div>
          <Note tone="amber">Trong lúc chờ duyệt, bạn vẫn phải đi ca {aName.toLowerCase()} {ddmm(a.work_date)} theo lịch hiện tại.</Note>
          <StickyFooter><Submit>Gửi yêu cầu {b ? "đổi ca" : "nhường ca"}</Submit></StickyFooter>
        </ActionForm>
      </Page>
    );
  }

  // ─── Bước 2: chọn người nhận (08.1) ───
  const weekStart = mondayOf(a.work_date);
  const [{ data: emps }, { data: sch }] = await Promise.all([
    db.from("employees").select("id, full_name, position_id, positions(name), employee_branches!inner(branch_id)").eq("status", "active").eq("role", "staff").neq("id", me.id).eq("employee_branches.branch_id", me.branchId),
    db.from("schedules").select("id, employee_id, work_date, starts_at, ends_at, unpaid_break_minutes, shift_templates(name)").neq("status", "cancelled").gte("work_date", addDays(a.work_date, -7)).lte("work_date", addDays(a.work_date, 7)),
  ]);
  const all = (sch ?? []) as any[];
  const myShifts = all.filter((s) => s.employee_id === me.id);
  const overlaps = (x: any, y: { starts_at: string; ends_at: string }) => x.starts_at < y.ends_at && y.starts_at < x.ends_at;
  const rows = ((emps ?? []) as any[])
    .filter((e) => !q.q || norm(e.full_name).includes(norm(q.q)))
    .map((e) => {
      const theirs = all.filter((s) => s.employee_id === e.id);
      const weekMin = theirs.filter((s) => s.work_date >= weekStart && s.work_date <= addDays(weekStart, 6)).reduce((t: number, s: any) => t + (Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 6e4 - s.unpaid_break_minutes, 0);
      const clash = theirs.find((s) => overlaps(s, a));
      // Đổi: ca của họ mà mình nhận được (không trùng lịch của mình, còn > 12h)
      const option = kieu === "doi" ? theirs.find((s) => s.work_date >= today && Date.parse(s.starts_at) - Date.now() > 12 * 3600e3 && !myShifts.some((m) => m.id !== a.id && overlaps(m, s)) && !overlaps(s, a)) : null;
      const add = (Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 6e4;
      const reason = clash ? "Trùng ca" : kieu === "doi" && !option ? "Không có ca để đổi" : null;
      return { e, weekMin, option, clash, reason, same: e.position_id === me.positionId, heavy: weekMin + add > 48 * 60 };
    })
    .sort((x, y) => Number(!!x.reason) - Number(!!y.reason) || Number(y.same) - Number(x.same) || x.weekMin - y.weekMin);
  return (
    <Page>
      <BrandBand variant="soft" height={160}>
        <TopBar back="/doi-ca" title={kieu === "doi" ? "Đổi ca" : "Nhường ca"} sub={`${aName} ${ddmm(a.work_date)} · ${hhmm(a.starts_at)}–${hhmm(a.ends_at)}`} />
        <Steps steps={STEPS} active={2} />
        <div className="mt-3 flex rounded-full bg-subtle p-1">
          {[["doi", "Đổi lấy ca của họ"], ["nhuong", "Nhường ca"]].map(([k, l]) => <Link key={k} replace href={`/doi-ca?ca=${a.id}&kieu=${k}`} className={cx("t-title-sm flex-1 rounded-full py-2.5 text-center", kieu === k ? "bg-surface shadow-[var(--shadow-low)]" : "text-ink-2")}>{l}</Link>)}
        </div>
      </BrandBand>
      <form action="/doi-ca" className="mt-4 flex flex-col gap-2.5 px-4 pb-[140px]">
        <input type="hidden" name="ca" value={a.id} /><input type="hidden" name="kieu" value={kieu} />
        <label className="flex items-center gap-2 rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-1"><Icon name="search" size={18} className="text-ink-2" /><input name="q" defaultValue={q.q} placeholder="Tìm đồng nghiệp theo tên…" className="t-body h-11 w-full bg-transparent outline-none" /></label>
        <p className="t-caption text-ink-2">Cùng vị trí {me.positionName} · gợi ý</p>
        {rows.map(({ e, option, clash, reason, same, heavy, weekMin }) => (
          <label key={e.id} className={cx("flex items-center gap-3 rounded-[24px] border-[1.5px] border-transparent bg-surface p-3.5 has-[:checked]:border-yellow", reason ? "opacity-50" : "shadow-[var(--shadow-low)]")}>
            <Avatar name={e.full_name} size={40} tone={reason ? "soft" : "red"} />
            <span className="min-w-0 flex-1">
              <span className="t-title-sm block">{e.full_name}</span>
              <span className="t-caption block truncate text-ink-2">{clash ? `Đã có ${clash.shift_templates?.name?.toLowerCase()} ${ddmm(clash.work_date)}` : option ? `${option.shift_templates?.name} ${ddmm(option.work_date)} · ${hhmm(option.starts_at)}–${hhmm(option.ends_at)}` : `${e.positions?.name ?? ""} · tuần này ${minutesLabel(Math.round(weekMin))}`}</span>
            </span>
            <span className="shrink-0">{reason ? <Pill tone="negative" dot>{reason}</Pill> : heavy ? <Pill tone="warning" dot>Gần quá giờ</Pill> : <Pill tone={same ? "positive" : "neutral"} dot>{same ? "Phù hợp" : "Khác vị trí"}</Pill>}</span>
            <input type="radio" name="pick" value={`${e.id}:${option?.id ?? ""}`} disabled={!!reason} className="size-5 accent-[#facc15]" required />
          </label>
        ))}
        <StickyFooter><button formAction="/doi-ca/chon" className={buttonClass("primary", "lg", true)}>Tiếp tục</button></StickyFooter>
      </form>
    </Page>
  );
}
