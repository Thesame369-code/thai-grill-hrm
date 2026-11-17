import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Card, Note, Pill } from "@/components/ui";
import { completeTask, undoTask } from "@/lib/actions/tasks";
import { hhmm, shortName } from "@/lib/format";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { PHASE_LABEL, tasksFor } from "@/lib/server/tasks-data";
import { TaskDone } from "./task-done";

export const metadata: Metadata = { title: "Chi tiết việc" };

export default async function TaskDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ d?: string }> }) {
  const me = await requireMe();
  const { id } = await params;
  const date = (await searchParams).d ?? todayVN();
  const { data: shifts } = await admin().from("schedules").select("id, shift_template_id").eq("employee_id", me.id).eq("work_date", date).eq("status", "approved");
  let t = null;
  for (const s of shifts ?? []) {
    t = (await tasksFor({ branchId: me.branchId, date, templateId: s.shift_template_id, positionId: me.positionId, employeeId: me.id, withPhotos: true })).find((x) => x.id === id) ?? null;
    if (t) break;
  }
  if (!t) notFound();
  const steps = (t.instructions ?? "").split("\n").map((s) => s.replace(/^\d+[.)]\s*/, "").trim()).filter(Boolean);
  const canEdit = date === todayVN();
  return (
    <Page>
      <BrandBand variant="soft" height={140}>
        <TopBar back={`/viec-ca`} title="Chi tiết việc" right={t.done ? <Pill tone="positive" dot>Đã xong</Pill> : t.overdue ? <Pill tone="negative" dot>Quá hạn</Pill> : undefined} />
      </BrandBand>
      <div className={`flex flex-col gap-4 px-4 pt-2 ${canEdit && !t.done ? "pb-4" : "pb-[160px]"}`}>
        <div>
          <p className="t-caption text-ink-2">{PHASE_LABEL[t.phase]}{t.dueTime ? ` · hạn ${t.dueTime}` : ""}{t.requiresPhoto ? " · cần ảnh minh chứng" : ""}</p>
          <h1 className="t-heading mt-0.5">{t.title}</h1>
        </div>
        {steps.length > 0 && (
          <Card>
            <p className="t-title-sm mb-2">Hướng dẫn</p>
            <ol className="flex flex-col gap-2">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-3"><span className="t-title-xs inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-yellow-soft">{i + 1}</span><span className="t-body">{s}</span></li>
              ))}
            </ol>
          </Card>
        )}
        {t.done ? (
          <Card>
            <p className="t-title-sm">Hoàn thành bởi {shortName(t.done.by)} lúc {hhmm(t.done.at)}</p>
            {t.done.note && <p className="t-body mt-1 text-ink-2">“{t.done.note}”</p>}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {t.done.photo && <img src={t.done.photo} alt="Ảnh minh chứng" className="mt-3 aspect-[4/3] w-full rounded-[20px] object-cover" />}
          </Card>
        ) : t.overdue ? (
          <Note tone="red" icon="alert" title={`Đã quá hạn ${t.dueTime}`}>Hoàn thành ngay và ghi chú lý do nếu có.</Note>
        ) : null}
      </div>
      {canEdit && <TaskDone id={t.id} date={date} requiresPhoto={t.requiresPhoto} done={!!t.done} mine={t.done?.byId === me.id} label={`${t.title.slice(0, 40)} · ${shortName(me.fullName)}`} complete={completeTask} undo={undoTask} />}
    </Page>
  );
}
