// Dữ liệu mẫu cho chế độ demo (chưa nối Supabase). Tên nhân viên là giả.
import { addDays, mondayOf, shiftInstants, todayVN } from "../schedule";
import type { Branch, Employee, Position, Schedule, ShiftTemplate } from "../types";

export interface DemoData {
  branches: Branch[];
  positions: Position[];
  employees: Employee[];
  templates: ShiftTemplate[];
  schedules: Schedule[];
}

const BRANCH_ID = "branch-1";

export function buildSeed(today: string = todayVN()): DemoData {
  const branches: Branch[] = [{ id: BRANCH_ID, name: "Quán nướng Thái", radiusM: 100 }];

  const positions: Position[] = [
    { id: "pos-bep", name: "Bếp nướng" },
    { id: "pos-phubep", name: "Phụ bếp" },
    { id: "pos-phucvu", name: "Phục vụ" },
    { id: "pos-thungan", name: "Thu ngân" },
    { id: "pos-phache", name: "Pha chế" },
  ];

  const e = (
    n: number,
    fullName: string,
    positionId: string,
    role: Employee["role"],
    pay: Partial<Employee>,
  ): Employee => ({
    id: `emp-${n}`,
    code: `NV${String(n).padStart(3, "0")}`,
    fullName,
    phone: `09${String(10000000 + n * 1234567).slice(0, 8)}`,
    positionId,
    role,
    payType: "hourly",
    status: "active",
    ...pay,
  });

  const employees: Employee[] = [
    e(1, "Trần Minh Chủ", "pos-thungan", "owner", { payType: "per_shift", shiftRate: 0 }),
    e(2, "Lê Thu Quản", "pos-thungan", "manager", { payType: "per_shift", shiftRate: 320_000 }),
    e(3, "Nguyễn Văn An", "pos-bep", "staff", { payType: "per_shift", shiftRate: 280_000 }),
    e(4, "Phạm Quốc Bảo", "pos-bep", "staff", { payType: "per_shift", shiftRate: 260_000 }),
    e(5, "Võ Thị Cúc", "pos-phubep", "staff", { hourlyRate: 28_000 }),
    e(6, "Đỗ Hoàng Dũng", "pos-phubep", "staff", { hourlyRate: 27_000 }),
    e(7, "Hồ Ngọc Hà", "pos-phucvu", "staff", { hourlyRate: 25_000 }),
    e(8, "Bùi Gia Huy", "pos-phucvu", "staff", { hourlyRate: 25_000 }),
    e(9, "Đặng Mai Khanh", "pos-phucvu", "staff", { hourlyRate: 25_000 }),
    e(10, "Ngô Thành Long", "pos-phucvu", "staff", { hourlyRate: 24_000 }),
    e(11, "Lý Bảo Ngọc", "pos-phucvu", "staff", { hourlyRate: 24_000 }),
    e(12, "Châu Minh Phát", "pos-phache", "staff", { hourlyRate: 26_000 }),
    e(13, "Tạ Thanh Tâm", "pos-phucvu", "staff", { hourlyRate: 24_000, status: "inactive" }),
  ];

  const templates: ShiftTemplate[] = [
    {
      id: "tpl-trua",
      branchId: BRANCH_ID,
      name: "Ca trưa",
      startTime: "10:00",
      endTime: "14:00",
      unpaidBreakMinutes: 0,
      coefficient: 1,
      color: "#0ea5e9",
      active: true,
      shiftRate: 140_000,
    },
    {
      id: "tpl-toi",
      branchId: BRANCH_ID,
      name: "Ca tối",
      startTime: "17:00",
      endTime: "23:00",
      unpaidBreakMinutes: 0,
      coefficient: 1,
      color: "#f97316",
      active: true,
    },
    {
      id: "tpl-khuya",
      branchId: BRANCH_ID,
      name: "Ca khuya",
      startTime: "19:00",
      endTime: "00:30",
      unpaidBreakMinutes: 0,
      coefficient: 1,
      color: "#7c3aed",
      active: true,
    },
    {
      id: "tpl-full",
      branchId: BRANCH_ID,
      name: "Ca full",
      startTime: "10:00",
      endTime: "22:00",
      unpaidBreakMinutes: 60,
      coefficient: 1,
      color: "#16a34a",
      active: true,
    },
  ];

  // Lịch mẫu cho tuần hiện tại.
  const plan: Record<string, string[]> = {
    "emp-2": ["tpl-full", "tpl-full", "", "tpl-full", "tpl-full", "tpl-full", ""],
    "emp-3": ["tpl-toi", "tpl-toi", "tpl-toi", "", "tpl-toi", "tpl-toi", "tpl-toi"],
    "emp-4": ["tpl-trua", "", "tpl-trua", "tpl-toi", "tpl-toi", "tpl-full", "tpl-full"],
    "emp-5": ["tpl-toi", "tpl-toi", "", "tpl-toi", "tpl-toi", "tpl-toi", "tpl-toi"],
    "emp-6": ["", "tpl-trua", "tpl-toi", "tpl-toi", "", "tpl-khuya", "tpl-khuya"],
    "emp-7": ["tpl-trua", "tpl-trua", "tpl-trua", "", "tpl-trua", "tpl-trua", ""],
    "emp-8": ["tpl-toi", "", "tpl-toi", "tpl-toi", "tpl-toi", "tpl-khuya", "tpl-khuya"],
    "emp-9": ["", "tpl-toi", "tpl-toi", "tpl-toi", "tpl-khuya", "tpl-toi", "tpl-toi"],
    "emp-10": ["tpl-khuya", "tpl-khuya", "", "tpl-khuya", "tpl-khuya", "", "tpl-trua"],
    "emp-11": ["tpl-trua", "tpl-toi", "tpl-trua", "tpl-trua", "", "tpl-toi", "tpl-toi"],
    "emp-12": ["tpl-toi", "tpl-toi", "tpl-toi", "tpl-toi", "tpl-toi", "", "tpl-toi"],
  };

  const monday = mondayOf(today);
  const tplById = new Map(templates.map((t) => [t.id, t]));
  const schedules: Schedule[] = [];
  for (const [employeeId, days] of Object.entries(plan)) {
    days.forEach((tplId, i) => {
      if (!tplId) return;
      const t = tplById.get(tplId)!;
      const workDate = addDays(monday, i);
      schedules.push({
        id: `sch-${employeeId}-${workDate}`,
        employeeId,
        branchId: BRANCH_ID,
        shiftTemplateId: tplId,
        workDate,
        ...shiftInstants(workDate, t),
        unpaidBreakMinutes: t.unpaidBreakMinutes,
        status: "approved",
      });
    });
  }
  // Một vài ca nhân viên tự đăng ký đang chờ duyệt (tuần sau).
  const nextMon = addDays(monday, 7);
  for (const [employeeId, offset, tplId] of [
    ["emp-7", 0, "tpl-trua"],
    ["emp-9", 2, "tpl-toi"],
    ["emp-11", 4, "tpl-khuya"],
  ] as const) {
    const workDate = addDays(nextMon, offset);
    const t = tplById.get(tplId)!;
    schedules.push({
      id: `sch-${employeeId}-${workDate}`,
      employeeId,
      branchId: BRANCH_ID,
      shiftTemplateId: tplId,
      workDate,
      ...shiftInstants(workDate, t),
      unpaidBreakMinutes: t.unpaidBreakMinutes,
      status: "registered",
    });
  }

  return { branches, positions, employees, templates, schedules };
}
