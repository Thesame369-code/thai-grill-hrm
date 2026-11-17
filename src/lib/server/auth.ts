import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { authClient } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";

export type Role = "owner" | "manager" | "staff";

export interface Me {
  userId: string;
  id: string;
  code: string;
  fullName: string;
  phone: string | null;
  role: Role;
  positionId: string | null;
  positionName: string | null;
  payType: "hourly" | "per_shift" | "monthly";
  hourlyRate: number | null;
  shiftRate: number | null;
  standardShiftHours: number;
  monthlySalary: number | null;
  annualLeaveDays: number;
  photoConsentAt: string | null;
  hiredOn: string | null;
  bankName: string | null;
  bankAccount: string | null;
  mustChangePassword: boolean;
  branchId: string;
}

export const EMPLOYEE_COLUMNS =
  "id, user_id, code, full_name, phone, role, position_id, pay_type, hourly_rate, shift_rate, standard_shift_hours, monthly_salary, annual_leave_days, photo_consent_at, hired_on, bank_name, bank_account, must_change_password, status, positions(name), employee_branches(branch_id)";

export function toMe(r: any): Me {
  return {
    userId: r.user_id,
    id: r.id,
    code: r.code,
    fullName: r.full_name,
    phone: r.phone,
    role: r.role,
    positionId: r.position_id,
    positionName: r.positions?.name ?? null,
    payType: r.pay_type,
    hourlyRate: r.hourly_rate,
    shiftRate: r.shift_rate,
    standardShiftHours: Number(r.standard_shift_hours ?? 6),
    monthlySalary: r.monthly_salary,
    annualLeaveDays: Number(r.annual_leave_days ?? 12),
    photoConsentAt: r.photo_consent_at,
    hiredOn: r.hired_on,
    bankName: r.bank_name,
    bankAccount: r.bank_account,
    mustChangePassword: r.must_change_password,
    branchId: r.employee_branches?.[0]?.branch_id,
  };
}

/** Nhân viên đang đăng nhập (null nếu chưa đăng nhập / đã nghỉ việc). */
export const getMe = cache(async (): Promise<Me | null> => {
  const sb = await authClient();
  const { data } = await sb.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const { data: row } = await admin().from("employees").select(EMPLOYEE_COLUMNS).eq("user_id", uid).maybeSingle();
  if (!row || row.status !== "active") return null;
  return toMe(row);
});

export async function requireMe(roles?: Role[]): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/dang-nhap");
  if (roles && !roles.includes(me.role)) redirect("/khong-co-quyen");
  return me;
}

export const isManager = (me: Pick<Me, "role">) => me.role === "owner" || me.role === "manager";

/** Dùng trong server action: ném lỗi thay vì redirect. */
export async function actor(roles?: Role[]): Promise<Me> {
  const me = await getMe();
  if (!me) throw new ActionError("Phiên đăng nhập đã hết, vui lòng đăng nhập lại");
  if (roles && !roles.includes(me.role)) throw new ActionError("Bạn không có quyền thực hiện thao tác này");
  return me;
}

export class ActionError extends Error {}

export type ActionResult<T = any> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

/** Bọc server action: lỗi nghiệp vụ → {ok:false}, lỗi khác → log và báo chung. */
export async function run<T>(fn: () => Promise<T | void>, message?: string): Promise<ActionResult<T>> {
  try {
    const data = (await fn()) as T | undefined;
    return { ok: true, data, message };
  } catch (e: any) {
    if (e?.digest?.startsWith?.("NEXT_REDIRECT")) throw e;
    if (e instanceof ActionError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Có lỗi xảy ra, vui lòng thử lại" };
  }
}
