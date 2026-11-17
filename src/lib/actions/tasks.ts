"use server";

import { randomUUID } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";
import { audit, notify, uploadDataUrl } from "@/lib/server/domain";
import { tasksFor } from "@/lib/server/tasks-data";
import { addDays, todayVN } from "@/lib/schedule";
import { shortName } from "@/lib/format";

const MANAGE = ["owner", "manager"] as const;

/** Ca của tôi trong ngày có việc này không. */
async function myShiftFor(me: { id: string; branchId: string; positionId: string | null }, taskId: string, date: string) {
  const { data: shifts } = await admin().from("schedules").select("id, shift_template_id").eq("employee_id", me.id).eq("work_date", date).eq("status", "approved");
  for (const s of shifts ?? []) {
    const items = await tasksFor({ branchId: me.branchId, date, templateId: s.shift_template_id, positionId: me.positionId, employeeId: me.id });
    const t = items.find((x) => x.id === taskId);
    if (t) return t;
  }
  return null;
}

export async function completeTask(taskId: string, date: string, photo?: string | null, note?: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    const today = todayVN();
    if (date !== today && date !== addDays(today, -1)) throw new ActionError("Chỉ đánh dấu được việc của ca hôm nay");
    const t = await myShiftFor(me, taskId, date);
    if (!t) throw new ActionError("Việc này không thuộc ca của bạn");
    if (t.done) throw new ActionError(`${shortName(t.done.by)} đã làm việc này rồi`);
    if (t.requiresPhoto && !photo) throw new ActionError("Việc này cần ảnh minh chứng");
    let path: string | null = null;
    if (photo) {
      try { path = await uploadDataUrl("task-photos", `${date}/${taskId}/${randomUUID()}.jpg`, photo); }
      catch { throw new ActionError("UPLOAD:Không tải được ảnh lên"); }
    }
    const { error } = await admin().from("task_logs").insert({ task_id: taskId, employee_id: me.id, work_date: date, photo: path, photo_taken_at: path ? new Date().toISOString() : null, note: note?.slice(0, 200) || null });
    if (error) throw new ActionError(error.code === "23505" ? "Bạn đã đánh dấu việc này" : "Không lưu được");
  }, "Đã xong việc");
}

export async function undoTask(taskId: string, date: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    const db = admin();
    const { data: l } = await db.from("task_logs").select("id, photo, done_at").eq("task_id", taskId).eq("work_date", date).eq("employee_id", me.id).maybeSingle();
    if (!l) throw new ActionError("Không tìm thấy");
    if (Date.now() - Date.parse(l.done_at) > 2 * 3600e3) throw new ActionError("Chỉ bỏ đánh dấu được trong 2 giờ");
    await db.from("task_logs").delete().eq("id", l.id);
    if (l.photo) await db.storage.from("task-photos").remove([l.photo]);
  }, "Đã bỏ đánh dấu");
}

export async function createTask(_: unknown, fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    const title = String(fd.get("title") ?? "").trim();
    if (title.length < 3) throw new ActionError("Nhập tên việc");
    const templates = fd.getAll("templates").map(String).filter(Boolean);
    if (!templates.length) throw new ActionError("Chọn ít nhất 1 ca");
    const repeat = String(fd.get("repeat") ?? "daily");
    const workDate = String(fd.get("work_date") || "") || todayVN();
    const assign = String(fd.get("assign") ?? "");
    const [kind, ref] = assign.split(":");
    const due = String(fd.get("due_time") || "");
    const row = {
      branch_id: me.branchId, title, instructions: String(fd.get("instructions") ?? "").trim() || null,
      phase: String(fd.get("phase") ?? "during"), due_time: /^\d{2}:\d{2}$/.test(due) ? due : null,
      requires_photo: fd.get("requires_photo") !== null, recurring_daily: repeat === "daily", work_date: repeat === "daily" ? null : workDate,
      shift_template_ids: templates, position_id: kind === "pos" ? ref : null, employee_id: kind === "emp" ? ref : null, created_by: me.id,
    };
    const { error } = await admin().from("tasks").insert(row);
    if (error) throw new ActionError("Không lưu được việc");
    await audit(me.id, "schedule", `Giao việc: ${title}`);
    return { redirect: `/quan-ly/viec-ca?toast=${encodeURIComponent("Đã giao việc")}` };
  });
}

export async function setTaskActive(id: string, active: boolean): Promise<ActionResult> {
  return run(async () => {
    const me = await actor([...MANAGE]);
    await admin().from("tasks").update({ active }).eq("id", id).eq("branch_id", me.branchId);
  }, active ? "Đã bật lại việc" : "Đã tắt việc");
}

export async function remindTask(taskId: string, employeeIds: string[]): Promise<ActionResult> {
  return run(async () => {
    await actor([...MANAGE]);
    const { data: t } = await admin().from("tasks").select("title").eq("id", taskId).single();
    if (!t || !employeeIds.length) throw new ActionError("Không có ai để nhắc");
    await notify(employeeIds, { kind: "task", title: `Nhắc việc: ${t.title}`, body: "Quản lý nhắc bạn hoàn thành việc này", link: `/viec-ca/${taskId}` });
  }, "Đã gửi nhắc");
}
