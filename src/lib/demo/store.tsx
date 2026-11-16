"use client";

/**
 * Kho dữ liệu chế độ demo: giữ trong localStorage của trình duyệt.
 * Giao diện chỉ dùng `useHrm()` — khi nối Supabase, thay phần triển khai ở đây,
 * các trang không phải sửa.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { copyWeek as planCopyWeek, findConflicts, shiftInstants } from "../schedule";
import type { Employee, Schedule, ShiftTemplate } from "../types";
import { buildSeed, type DemoData } from "./seed";

const STORAGE_KEY = "tg-hrm-demo-v1";
const SESSION_KEY = "tg-hrm-demo-user";

type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

export interface HrmApi extends DemoData {
  ready: boolean;
  me: Employee | null;
  canManage: boolean;
  login(employeeId: string): void;
  logout(): void;
  resetDemo(): void;
  upsertEmployee(e: Omit<Employee, "id" | "code"> & { id?: string }): Result<Employee>;
  upsertTemplate(t: Omit<ShiftTemplate, "id" | "branchId"> & { id?: string }): Result<ShiftTemplate>;
  addSchedule(input: {
    employeeId: string;
    shiftTemplateId: string;
    workDate: string;
    status?: Schedule["status"];
  }): Result<Schedule>;
  setScheduleStatus(id: string, status: Schedule["status"]): void;
  removeSchedule(id: string): void;
  copyWeek(fromMonday: string, toMonday: string): { added: number; skipped: number };
}

const Ctx = createContext<HrmApi | null>(null);

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function load(): DemoData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DemoData;
  } catch {
    /* bỏ qua: localStorage bị chặn hoặc dữ liệu hỏng */
  }
  return buildSeed();
}

export function HrmProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<DemoData>({
    branches: [],
    positions: [],
    employees: [],
    templates: [],
    schedules: [],
  });
  const [meId, setMeId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setData(load());
    try {
      setMeId(localStorage.getItem(SESSION_KEY));
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* ignore */
    }
  }, [data, ready]);

  const me = useMemo(
    () => data.employees.find((e) => e.id === meId && e.status === "active") ?? null,
    [data.employees, meId],
  );
  const canManage = me?.role === "owner" || me?.role === "manager";

  const login = useCallback((id: string) => {
    setMeId(id);
    try {
      localStorage.setItem(SESSION_KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const logout = useCallback(() => {
    setMeId(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const resetDemo = useCallback(() => {
    setData(buildSeed());
  }, []);

  const api: HrmApi = {
    ...data,
    ready,
    me,
    canManage,
    login,
    logout,
    resetDemo,

    upsertEmployee(input) {
      const name = input.fullName.trim();
      if (!name) return { ok: false, error: "Chưa nhập họ tên" };
      if (input.payType === "hourly" && !input.hourlyRate)
        return { ok: false, error: "Chưa nhập lương giờ" };
      if (input.payType === "per_shift" && input.shiftRate == null)
        return { ok: false, error: "Chưa nhập lương ca" };
      const phone = input.phone?.trim() || undefined;
      if (phone && data.employees.some((e) => e.phone === phone && e.id !== input.id))
        return { ok: false, error: "Số điện thoại đã có người dùng" };
      let saved: Employee;
      if (input.id) {
        const prev = data.employees.find((e) => e.id === input.id);
        if (!prev) return { ok: false, error: "Không tìm thấy nhân viên" };
        if (prev.role === "owner" && input.role !== "owner" &&
            data.employees.filter((e) => e.role === "owner" && e.status === "active").length <= 1)
          return { ok: false, error: "Phải còn ít nhất một chủ quán" };
        saved = { ...prev, ...input, fullName: name, phone, id: prev.id, code: prev.code };
        setData((d) => ({ ...d, employees: d.employees.map((e) => (e.id === saved.id ? saved : e)) }));
      } else {
        const maxCode = data.employees.reduce(
          (m, e) => Math.max(m, Number(e.code.replace(/\D/g, "")) || 0),
          0,
        );
        saved = {
          ...input,
          fullName: name,
          phone,
          id: uid("emp"),
          code: `NV${String(maxCode + 1).padStart(3, "0")}`,
        };
        setData((d) => ({ ...d, employees: [...d.employees, saved] }));
      }
      return { ok: true, value: saved };
    },

    upsertTemplate(input) {
      if (!input.name.trim()) return { ok: false, error: "Chưa nhập tên ca" };
      if (!/^\d{2}:\d{2}$/.test(input.startTime) || !/^\d{2}:\d{2}$/.test(input.endTime))
        return { ok: false, error: "Giờ không hợp lệ" };
      if (input.startTime === input.endTime)
        return { ok: false, error: "Giờ bắt đầu và kết thúc trùng nhau" };
      const branchId = data.branches[0]?.id ?? "branch-1";
      const saved: ShiftTemplate = { ...input, name: input.name.trim(), branchId, id: input.id ?? uid("tpl") };
      setData((d) => ({
        ...d,
        templates: input.id
          ? d.templates.map((t) => (t.id === saved.id ? saved : t))
          : [...d.templates, saved],
      }));
      return { ok: true, value: saved };
    },

    addSchedule({ employeeId, shiftTemplateId, workDate, status = "approved" }) {
      const tpl = data.templates.find((t) => t.id === shiftTemplateId);
      if (!tpl) return { ok: false, error: "Không tìm thấy ca mẫu" };
      const draft: Schedule = {
        id: uid("sch"),
        employeeId,
        branchId: tpl.branchId,
        shiftTemplateId,
        workDate,
        ...shiftInstants(workDate, tpl),
        unpaidBreakMinutes: tpl.unpaidBreakMinutes,
        status,
      };
      const conflicts = findConflicts(draft, data.schedules);
      if (conflicts.length) {
        const c = conflicts[0];
        const ct = data.templates.find((t) => t.id === c.shiftTemplateId);
        return {
          ok: false,
          error: `Trùng giờ với ${ct?.name ?? "ca khác"} (${ct?.startTime}–${ct?.endTime}) ngày ${c.workDate.slice(8)}/${c.workDate.slice(5, 7)}`,
        };
      }
      setData((d) => ({ ...d, schedules: [...d.schedules, draft] }));
      return { ok: true, value: draft };
    },

    setScheduleStatus(id, status) {
      setData((d) => ({
        ...d,
        schedules: d.schedules.map((s) => (s.id === id ? { ...s, status } : s)),
      }));
    },

    removeSchedule(id) {
      setData((d) => ({ ...d, schedules: d.schedules.filter((s) => s.id !== id) }));
    },

    copyWeek(fromMonday, toMonday) {
      const { toAdd, skipped } = planCopyWeek(fromMonday, toMonday, data.schedules, data.templates);
      const added = toAdd.map((s) => ({ ...s, id: uid("sch") }));
      setData((d) => ({ ...d, schedules: [...d.schedules, ...added] }));
      return { added: added.length, skipped: skipped.length };
    },
  };

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useHrm(): HrmApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useHrm phải nằm trong HrmProvider");
  return v;
}
