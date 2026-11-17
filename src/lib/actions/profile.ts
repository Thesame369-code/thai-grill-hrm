"use server";

import { admin } from "@/lib/supabase/admin";
import { actor, ActionError, run, type ActionResult } from "@/lib/server/auth";

export async function markRead(id: string): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    await admin().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("employee_id", me.id).is("read_at", null);
  });
}

export async function markAllRead(): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    await admin().from("notifications").update({ read_at: new Date().toISOString() }).eq("employee_id", me.id).is("read_at", null);
  }, "Đã đánh dấu tất cả là đã đọc");
}

const PREFS = ["remind_before_shift", "open_shift_alerts", "promos"] as const;
export async function setPref(key: string, value: boolean): Promise<ActionResult> {
  return run(async () => {
    const me = await actor();
    if (!PREFS.includes(key as any)) throw new ActionError("Cài đặt không hợp lệ");
    await admin().from("employee_prefs").upsert({ employee_id: me.id, [key]: value });
  }, "Đã lưu");
}
