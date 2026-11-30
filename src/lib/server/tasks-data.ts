import "server-only";
import { admin } from "@/lib/supabase/admin";
import { signedUrl } from "./domain";

export type TaskItem = {
  id: string; title: string; instructions: string | null; phase: "open" | "during" | "close"; dueTime: string | null; requiresPhoto: boolean;
  done: null | { by: string; byId: string; at: string; photo: string | null; note: string | null; logId: string };
  overdue: boolean;
};

export const PHASE_LABEL = { open: "Đầu ca", during: "Trong ca", close: "Cuối ca" } as const;

/** Việc áp dụng cho 1 ca (theo ca mẫu + vị trí/người), kèm trạng thái hoàn thành chung cả ca. */
export async function tasksFor(opts: { branchId: string; date: string; templateId: string | null; positionId: string | null; employeeId?: string; withPhotos?: boolean; nowIso?: string }) {
  const db = admin();
  const [{ data }, { data: logs }] = await Promise.all([
    db
      .from("tasks")
      .select("id, title, instructions, phase, due_time, requires_photo, recurring_daily, work_date, shift_template_ids, position_id, employee_id")
      .eq("branch_id", opts.branchId)
      .eq("active", true)
      .or(`recurring_daily.eq.true,work_date.eq.${opts.date}`),
    // Tải log của cả quán trong ngày song song (không chờ danh sách việc)
    db.from("task_logs").select("id, task_id, employee_id, done_at, photo, note, employees(full_name), tasks!inner(branch_id)").eq("work_date", opts.date).eq("tasks.branch_id", opts.branchId).order("done_at"),
  ]);
  const list = ((data ?? []) as any[]).filter(
    (t) =>
      (!t.shift_template_ids?.length || (opts.templateId && t.shift_template_ids.includes(opts.templateId))) &&
      (t.employee_id ? t.employee_id === opts.employeeId : !t.position_id || t.position_id === opts.positionId),
  );
  const by = new Map<string, any>();
  for (const l of (logs ?? []) as any[]) if (!by.has(l.task_id)) by.set(l.task_id, l);
  const nowVN = new Date(Date.parse(opts.nowIso ?? new Date().toISOString()) + 7 * 3600e3).toISOString();
  const today = nowVN.slice(0, 10), nowHm = nowVN.slice(11, 16);
  const order = { open: 0, during: 1, close: 2 } as const;
  const items: TaskItem[] = await Promise.all(
    list.map(async (t) => {
      const l = by.get(t.id);
      const due = t.due_time?.slice(0, 5) ?? null;
      return {
        id: t.id, title: t.title, instructions: t.instructions, phase: t.phase, dueTime: due, requiresPhoto: t.requires_photo,
        done: l ? { by: l.employees?.full_name ?? "", byId: l.employee_id, at: l.done_at, photo: opts.withPhotos && l.photo ? await signedUrl("task-photos", l.photo) : null, note: l.note, logId: l.id } : null,
        overdue: !l && !!due && (opts.date < today || (opts.date === today && due < nowHm)),
      };
    }),
  );
  return items.sort((a, b) => order[a.phase] - order[b.phase] || (a.dueTime ?? "99").localeCompare(b.dueTime ?? "99"));
}

/** Tóm tắt việc ca hôm nay của cả quán (theo các nhóm ca mẫu × vị trí đang có người làm). */
export async function todayTaskSummary(branchId: string, date: string) {
  const { data } = await admin()
    .from("schedules")
    .select("shift_template_id, employees!schedules_employee_id_fkey!inner(position_id)")
    .eq("branch_id", branchId).eq("work_date", date).eq("status", "approved");
  const groups = new Map<string, { templateId: string; positionId: string | null }>();
  for (const s of (data ?? []) as any[]) groups.set(`${s.shift_template_id}:${s.employees.position_id}`, { templateId: s.shift_template_id, positionId: s.employees.position_id });
  const lists = await Promise.all([...groups.values()].map((g) => tasksFor({ branchId, date, templateId: g.templateId, positionId: g.positionId })));
  const all = lists.flat();
  return { total: all.length, done: all.filter((t) => t.done).length, overdue: all.filter((t) => t.overdue).length };
}
