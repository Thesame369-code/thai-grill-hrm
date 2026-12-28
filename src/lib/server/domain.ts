import "server-only";
import { admin } from "@/lib/supabase/admin";
import * as core from "@/lib/payroll/build";
export * from "@/lib/payroll/build";

export const getBranch = (id: string) => core.getBranch(admin(), id);
export const holidaySet = (from: string, to: string) => core.holidaySet(admin(), from, to);
export const buildPayslip = (emp: core.EmployeePayRow, start: string, end: string, branch: core.Branch | Promise<core.Branch>, holidays?: Promise<Map<string, string>> | Map<string, string>) => core.buildPayslip(admin(), emp, start, end, branch, holidays);

// ───────────────────────── Thông báo & nhật ký ─────────────────────────
export async function notify(
  employeeIds: string | string[],
  n: { kind: string; title: string; body?: string; link?: string },
): Promise<void> {
  const ids = (Array.isArray(employeeIds) ? employeeIds : [employeeIds]).filter(Boolean);
  if (!ids.length) return;
  await admin().from("notifications").insert(ids.map((id) => ({ employee_id: id, ...n })));
}

export async function managersOf(branchId: string, opts: { ownersOnly?: boolean } = {}): Promise<string[]> {
  const roles = opts.ownersOnly ? ["owner"] : ["owner", "manager"];
  const { data } = await admin()
    .from("employees")
    .select("id, employee_branches!inner(branch_id)")
    .in("role", roles)
    .eq("status", "active")
    .eq("employee_branches.branch_id", branchId);
  return (data ?? []).map((r: any) => r.id);
}

export async function audit(
  actorId: string,
  category: "payroll" | "attendance" | "staff" | "schedule" | "settings" | "request" | "booking" | "fund",
  summary: string,
  detail?: string,
): Promise<void> {
  await admin().from("audit_logs").insert({ table_name: "app", action: "APP", category, summary, detail, actor_employee_id: actorId });
}

// ───────────────────────── Ảnh (Storage) ─────────────────────────
export async function signedUrl(bucket: "selfies" | "task-photos", path: string | null | undefined, seconds = 600): Promise<string | null> {
  if (!path) return null;
  const { data } = await admin().storage.from(bucket).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

export async function uploadDataUrl(bucket: "selfies" | "task-photos", path: string, dataUrl: string): Promise<string> {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("Ảnh không hợp lệ");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 4 * 1024 * 1024) throw new Error("Ảnh quá lớn");
  const { error } = await admin().storage.from(bucket).upload(path, buf, { contentType: m[1], upsert: false });
  if (error) throw error;
  return path;
}
