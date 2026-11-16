// Kiểu dữ liệu phía app — khớp với supabase/migrations/0001_init.sql.

export type Role = "owner" | "manager" | "staff";
export type PayType = "hourly" | "per_shift";
export type EmployeeStatus = "active" | "inactive";
export type ScheduleStatus = "registered" | "approved" | "cancelled";

export interface Branch {
  id: string;
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
  radiusM: number;
}

export interface Position {
  id: string;
  name: string;
}

export interface Employee {
  id: string;
  code: string;
  fullName: string;
  phone?: string;
  positionId?: string;
  role: Role;
  payType: PayType;
  hourlyRate?: number;
  shiftRate?: number;
  status: EmployeeStatus;
}

export interface ShiftTemplate {
  id: string;
  branchId: string;
  name: string;
  /** "HH:MM" giờ VN. end <= start nghĩa là ca qua nửa đêm. */
  startTime: string;
  endTime: string;
  unpaidBreakMinutes: number;
  coefficient: number;
  shiftRate?: number;
  color: string;
  active: boolean;
}

export interface Schedule {
  id: string;
  employeeId: string;
  branchId: string;
  shiftTemplateId: string;
  /** YYYY-MM-DD — ngày bắt đầu ca. */
  workDate: string;
  startsAt: string; // ISO
  endsAt: string; // ISO
  unpaidBreakMinutes: number;
  status: ScheduleStatus;
  note?: string;
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Chủ quán",
  manager: "Quản lý",
  staff: "Nhân viên",
};

export const PAY_TYPE_LABEL: Record<PayType, string> = {
  hourly: "Theo giờ",
  per_shift: "Theo ca",
};
