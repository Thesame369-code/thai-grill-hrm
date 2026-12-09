import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { ButtonLink, Card, cx, EmptyState, Pill, ProgressBar } from "@/components/ui";
import { Icon } from "@/components/icons";
import { remindTask, setTaskActive } from "@/lib/actions/tasks";
import { ActionButton } from "@/components/client";
import { hhmm, shortName } from "@/lib/format";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { tasksFor } from "@/lib/server/tasks-data";
import { admin } from "@/lib/supabase/admin";
import { RemindButton } from "./remind";

export const metadata: Metadata = { title: "Theo dõi việc ca" };

export default async function TaskTracking() {
  const me = await requireMe(["owner", "manager"]);
  const date = todayVN();
  const { data } = await admin()
    .from("schedules")
    .select("id, employee_id, shift_template_id, starts_at, ends_at, shift_templates(name), employees!schedules_employee_id_fkey!inner(full_name, position_id, positions(name))")
    .eq("branch_id", me.branchId).eq("work_date", date).eq("status", "approved").order("starts_at");
  // Nhóm theo (ca mẫu, vị trí)
  const groups = new Map<string, { template: string; templateId: string; position: string; positionId: string | null; start: string; end: string; people: { id: string; name: string }[] }>();
  for (const s of (data ?? []) as any[]) {
    const k = `${s.shift_template_id}:${s.employees.position_id}`;
    if (!groups.has(k)) groups.set(k, { template: s.shift_templates?.name ?? "Ca", templateId: s.shift_template_id, position: s.employees.positions?.name ?? "—", positionId: s.employees.position_id, start: s.starts_at, end: s.ends_at, people: [] });
    groups.get(k)!.people.push({ id: s.employee_id, name: s.employees.full_name });
  }
  // Mỗi nhóm: việc chung theo ca/vị trí + việc giao riêng cho từng người trong nhóm
  const rows = (await Promise.all([...groups.values()].map(async (g) => {
    const lists = await Promise.all(g.people.map((pp) => tasksFor({ branchId: me.branchId, date, templateId: g.templateId, positionId: g.positionId, employeeId: pp.id })));
    const seen = new Set<string>();
    const items = lists.flat().filter((t) => !seen.has(t.id) && !!seen.add(t.id));
    return { g, items };
  }))).filter((r) => r.items.length);
  // Toàn bộ việc đang giao (kể cả ca không có người làm hôm nay) — để thấy ngay việc vừa giao
  const db = admin();
  const [{ data: allTasks }, { data: tpls }, { data: poss }] = await Promise.all([
    db.from("tasks").select("id, title, phase, due_time, requires_photo, recurring_daily, work_date, shift_template_ids, position_id, employee_id, employees:employee_id(full_name)").eq("branch_id", me.branchId).eq("active", true).or(`recurring_daily.eq.true,work_date.gte.${date}`).order("created_at", { ascending: false }),
    db.from("shift_templates").select("id, name").eq("branch_id", me.branchId),
    db.from("positions").select("id, name"),
  ]);
  const tplName = new Map((tpls ?? []).map((t) => [t.id, t.name]));
  const posName = new Map((poss ?? []).map((x) => [x.id, x.name]));
  const shownToday = new Set(rows.flatMap((r) => r.items.map((i) => i.id)));
  const total = rows.reduce((t, r) => t + r.items.length, 0), done = rows.reduce((t, r) => t + r.items.filter((i) => i.done).length, 0);
  const overdue = rows.reduce((t, r) => t + r.items.filter((i) => i.overdue).length, 0);
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/quan-ly" title="Việc ca hôm nay" sub={`${done}/${total} việc xong${overdue ? ` · ${overdue} quá hạn` : ""}`} right={<ButtonLink href="/quan-ly/viec-ca/moi" size="sm"><Icon name="plus" size={16} />Giao việc</ButtonLink>} />
        {total > 0 && <ProgressBar value={(done / total) * 100} className="mt-3" />}
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[120px] pt-4">
        {rows.length === 0 && <EmptyState icon="task" title="Chưa có việc cho các ca hôm nay" action={<ButtonLink href="/quan-ly/viec-ca/moi">Giao việc đầu tiên</ButtonLink>}>Giao việc lặp lại theo ca (nhóm than, vệ sinh bếp…) để nhân viên có checklist.</EmptyState>}
        {rows.map(({ g, items }) => {
          const d = items.filter((i) => i.done).length;
          return (
            <Card key={g.templateId + g.positionId} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0"><p className="t-title-sm">{g.template} · {g.position}</p><p className="t-caption truncate text-ink-2"><span className="tabular">{hhmm(g.start)}–{hhmm(g.end)}</span> · {g.people.map((p) => shortName(p.name)).join(", ")}</p></div>
                <Pill tone={d === items.length ? "positive" : "neutral"}>{d}/{items.length}</Pill>
              </div>
              <div className="flex flex-col">
                {items.map((t, i) => (
                  <div key={t.id} className={cx("flex items-center gap-3 py-2.5", i < items.length - 1 && "border-b border-line-soft")}>
                    <span className={cx("inline-flex size-6 shrink-0 items-center justify-center rounded-full", t.done ? "bg-green text-white" : t.overdue ? "bg-red-soft text-red" : "border-[1.5px] border-line")}>{t.done ? <Icon name="check" size={13} /> : t.overdue ? <Icon name="alert" size={12} /> : null}</span>
                    <div className="min-w-0 flex-1">
                      <p className={cx("t-body truncate", t.done && "text-ink-2")}>{t.title}</p>
                      <p className="t-caption text-ink-2">{t.done ? `${shortName(t.done.by)} · ${hhmm(t.done.at)}` : t.dueTime ? <span className={cx(t.overdue && "text-red")}>Hạn {t.dueTime}</span> : "Trong ca"}</p>
                    </div>
                    {!t.done && (t.overdue || Date.parse(g.start) < Date.now()) && <RemindButton taskId={t.id} ids={g.people.map((p) => p.id)} action={remindTask} />}
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
        {(allTasks ?? []).length > 0 && (
          <section className="mt-2 flex flex-col gap-2">
            <p className="t-title-sm text-ink-2">Tất cả việc đã giao · {(allTasks ?? []).length}</p>
            {((allTasks ?? []) as any[]).map((t) => {
              const who = t.employee_id ? `Riêng: ${t.employees?.full_name ?? "—"}` : t.position_id ? `Vị trí: ${posName.get(t.position_id) ?? "—"}` : "Mọi người trong ca";
              const cas = (t.shift_template_ids ?? []).map((id: string) => tplName.get(id) ?? "Ca đã xoá").join(", ") || "Mọi ca";
              return (
                <Card key={t.id} className="!px-4 !py-3">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="t-title-sm">{t.title}</p>
                      <p className="t-caption text-ink-2">{cas} · {who}</p>
                      <p className="t-caption text-ink-2">{t.recurring_daily ? "Mỗi ngày" : `Ngày ${t.work_date.slice(8, 10)}/${t.work_date.slice(5, 7)}`}{t.due_time ? ` · hạn ${t.due_time.slice(0, 5)}` : ""}{t.requires_photo ? " · cần ảnh" : ""}</p>
                      {!shownToday.has(t.id) && <p className="t-caption text-amber">Hôm nay không có ai làm ca/vị trí này nên chưa hiện ở trên</p>}
                    </div>
                    <ActionButton action={setTaskActive} args={[t.id, false]} variant="ghost" size="sm" confirm={`Tắt việc “${t.title}”? Nhân viên sẽ không thấy việc này nữa.`}>Tắt</ActionButton>
                  </div>
                </Card>
              );
            })}
          </section>
        )}
      </div>
    </Page>
  );
}
