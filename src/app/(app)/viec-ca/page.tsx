import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { BrandBand, Page, PageTitle } from "@/components/shell";
import { ButtonLink, cx, EmptyState, Note, Pill, ProgressBar } from "@/components/ui";
import { hhmm, shortName } from "@/lib/format";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { currentShift } from "@/lib/server/queries";
import { PHASE_LABEL, tasksFor, type TaskItem } from "@/lib/server/tasks-data";
import { completeTask } from "@/lib/actions/tasks";
import { QuickCheck } from "./quick-check";

export const metadata: Metadata = { title: "Việc ca" };

function Row({ t, date, mine }: { t: TaskItem; date: string; mine: boolean }) {
  const href = `/viec-ca/${t.id}?d=${date}`;
  return (
    <div className={cx("flex items-center gap-3 rounded-[24px] bg-surface p-3.5 shadow-[var(--shadow-low)]", t.overdue && "ring-[1.5px] ring-red/40")}>
      {t.done ? (
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-green text-white"><Icon name="check" size={16} /></span>
      ) : t.requiresPhoto ? (
        <Link href={href} aria-label="Chụp ảnh & hoàn thành" className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line bg-surface"><Icon name="camera" size={15} className="text-ink-2" /></Link>
      ) : (
        <QuickCheck id={t.id} date={date} action={completeTask} />
      )}
      <Link href={href} className="min-w-0 flex-1">
        <span className={cx("t-title-sm block", t.done && "text-ink-2 line-through decoration-ink-3")}>{t.title}</span>
        <span className="t-caption flex flex-wrap items-center gap-x-1.5 text-ink-2">
          {t.done ? <>{shortName(t.done.by)} · {hhmm(t.done.at)}{t.requiresPhoto ? " · có ảnh" : ""}</> : <>
            {t.dueTime && <span className={cx("tabular", t.overdue && "font-semibold text-red")}>Hạn {t.dueTime}</span>}
            {t.requiresPhoto && <span>· Cần ảnh</span>}
            {!t.dueTime && !t.requiresPhoto && <span>Không giới hạn giờ</span>}
          </>}
        </span>
      </Link>
      {t.overdue ? <Pill tone="negative" dot>Quá hạn</Pill> : <Icon name="chevronRight" size={18} className="shrink-0 text-ink-3" />}
    </div>
  );
}

export default async function TaskList({ searchParams }: { searchParams: Promise<{ ca?: string }> }) {
  const me = await requireMe();
  const { ca } = await searchParams;
  let shift: any = null;
  if (ca) {
    const { admin } = await import("@/lib/supabase/admin");
    const { data } = await admin().from("schedules").select("id, work_date, starts_at, ends_at, shift_template_id, shift_templates(name)").eq("id", ca).eq("employee_id", me.id).maybeSingle();
    shift = data;
  } else {
    const cur = await currentShift(me);
    if (cur && cur.shift.work_date <= todayVN()) shift = cur.shift;
  }
  if (!shift) {
    return (
      <Page nav={{ role: me.role }}>
        <BrandBand height={150}><PageTitle caption="Hôm nay" title="Việc ca" /></BrandBand>
        <EmptyState icon="task" title="Hôm nay bạn không có ca" action={<ButtonLink href="/lich" variant="outline">Xem lịch ca</ButtonLink>}>Danh sách việc sẽ hiện khi bạn có ca trong ngày.</EmptyState>
      </Page>
    );
  }
  const items = await tasksFor({ branchId: me.branchId, date: shift.work_date, templateId: shift.shift_template_id, positionId: me.positionId, employeeId: me.id });
  const done = items.filter((t) => t.done).length;
  const overdue = items.filter((t) => t.overdue);
  const phases = (["open", "during", "close"] as const).filter((p) => items.some((t) => t.phase === p));
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={250}>
        <PageTitle caption={`${shift.shift_templates?.name ?? "Ca"} · ${hhmm(shift.starts_at)}–${hhmm(shift.ends_at)} · ${me.positionName ?? ""}`} title="Việc ca" />
        {items.length > 0 && (
          <div className="mt-4 rounded-[28px] bg-inverted p-4 text-white">
            <div className="flex items-end justify-between">
              <p><span className="t-display-xs tabular">{done}</span><span className="t-title text-white/60">/{items.length} việc</span></p>
              <p className="t-caption text-white/70">{done === items.length ? "Đã xong tất cả" : overdue.length ? `${overdue.length} việc quá hạn` : `Còn ${items.length - done} việc`}</p>
            </div>
            <ProgressBar value={items.length ? (done / items.length) * 100 : 0} track="dark" className="mt-3" />
          </div>
        )}
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[120px] pt-4">
        {items.length === 0 ? (
          <EmptyState icon="task" title="Ca này chưa có việc được giao">Quản lý chưa giao việc cho {shift.shift_templates?.name?.toLowerCase()} · {me.positionName}. Bạn cứ làm theo hướng dẫn thường ngày nhé.</EmptyState>
        ) : done === items.length ? (
          <Note tone="green" icon="checkCircle" title="Tuyệt vời! Ca hôm nay xong hết việc">Nhớ chấm công ra ca trước khi về.</Note>
        ) : overdue.length ? (
          <Note tone="red" icon="alert" title={`${overdue.length} việc đã quá hạn`}>Hoàn thành sớm nhất có thể — quản lý đang theo dõi.</Note>
        ) : null}
        {phases.map((p) => (
          <section key={p} className="flex flex-col gap-2.5">
            <p className="t-title-sm flex items-center justify-between text-ink-2"><span>{PHASE_LABEL[p]}</span><span className="tabular">{items.filter((t) => t.phase === p && t.done).length}/{items.filter((t) => t.phase === p).length}</span></p>
            {items.filter((t) => t.phase === p).map((t) => <Row key={t.id} t={t} date={shift.work_date} mine={t.done?.byId === me.id} />)}
          </section>
        ))}
        {done === items.length && items.length > 0 && <ButtonLink href="/cham-cong" full>Chấm công ra ca</ButtonLink>}
      </div>
    </Page>
  );
}
