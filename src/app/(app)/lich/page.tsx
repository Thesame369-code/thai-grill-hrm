"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconPlus,
  IconSearch,
} from "@/components/icons";
import { Avatar, Badge, Button, Card, Segmented, Sheet, cx, inputCls, useToast } from "@/components/ui";
import { useHrm } from "@/lib/demo/store";
import {
  addDays,
  dayMonth,
  findConflicts,
  fullDate,
  mondayOf,
  shiftInstants,
  timeVN,
  todayVN,
  weekDays,
  weekdayLong,
  weekdayShort,
} from "@/lib/schedule";
import type { Employee, Schedule, ShiftTemplate } from "@/lib/types";

type View = "ngay" | "tuan" | "cho-duyet";

export default function SchedulePage() {
  return (
    <Suspense>
      <ScheduleInner />
    </Suspense>
  );
}

function ScheduleInner() {
  const hrm = useHrm();
  const { me, canManage, schedules, templates, employees, positions } = hrm;
  const params = useSearchParams();
  const today = todayVN();
  const [monday, setMonday] = useState(mondayOf(today));
  const [day, setDay] = useState(today);
  const [view, setView] = useState<View>(
    params.get("xem") === "cho-duyet" && canManage ? "cho-duyet" : "ngay",
  );
  const { toast, toastNode } = useToast();

  // Bảng trượt
  const [detail, setDetail] = useState<Schedule | null>(null);
  const [pickEmployeeFor, setPickEmployeeFor] = useState<{ tpl: ShiftTemplate; date: string } | null>(null);
  const [pickTemplateFor, setPickTemplateFor] = useState<{ emp: Employee; date: string } | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);

  const days = weekDays(monday);
  const tplById = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const empById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const posById = useMemo(() => new Map(positions.map((p) => [p.id, p.name])), [positions]);
  const live = useMemo(() => schedules.filter((s) => s.status !== "cancelled"), [schedules]);
  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "active" && e.role !== "owner"),
    [employees],
  );
  const activeTemplates = templates.filter((t) => t.active);
  const pending = live
    .filter((s) => s.status === "registered")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  if (!me) return null;

  const goWeek = (delta: number) => {
    const m = addDays(monday, delta * 7);
    setMonday(m);
    setDay(delta === 0 ? today : m);
  };
  const goToday = () => {
    setMonday(mondayOf(today));
    setDay(today);
  };

  const add = (employeeId: string, tpl: ShiftTemplate, date: string, status: Schedule["status"]) => {
    const r = hrm.addSchedule({ employeeId, shiftTemplateId: tpl.id, workDate: date, status });
    if (!r.ok) toast(r.error, "err");
    else
      toast(
        status === "registered"
          ? `Đã đăng ký ${tpl.name} ${dayMonth(date)} — chờ quản lý duyệt`
          : `Đã xếp ${empById.get(employeeId)?.fullName} vào ${tpl.name}`,
      );
    return r.ok;
  };

  const weekLabel = `${dayMonth(days[0])} – ${dayMonth(days[6])}`;
  const isThisWeek = monday === mondayOf(today);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Lịch ca</h1>
          <p className="text-sm text-muted">
            {canManage ? "Xếp ca cho nhân viên, duyệt ca tự đăng ký" : "Xem lịch nhóm và đăng ký ca"}
          </p>
        </div>
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: "ngay", label: "Theo ngày" },
            { value: "tuan", label: "Cả tuần" },
            ...(canManage
              ? [{ value: "cho-duyet" as View, label: `Chờ duyệt${pending.length ? ` (${pending.length})` : ""}` }]
              : []),
          ]}
        />
      </div>

      {view !== "cho-duyet" && (
        <div className="mb-4 flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-line bg-paper">
            <button onClick={() => goWeek(-1)} className="p-2.5 text-muted hover:text-ink" aria-label="Tuần trước">
              <IconChevronLeft size={18} />
            </button>
            <span className="min-w-28 text-center text-sm font-semibold tabular-nums">{weekLabel}</span>
            <button onClick={() => goWeek(1)} className="p-2.5 text-muted hover:text-ink" aria-label="Tuần sau">
              <IconChevronRight size={18} />
            </button>
          </div>
          {!isThisWeek && (
            <Button variant="ghost" size="sm" onClick={goToday}>
              Tuần này
            </Button>
          )}
          {canManage && (
            <Button variant="secondary" size="sm" className="ml-auto" onClick={() => setCopyOpen(true)}>
              <IconCopy size={16} /> Copy tuần trước
            </Button>
          )}
        </div>
      )}

      {view === "ngay" && (
        <>
          {/* Dải chọn ngày */}
          <div className="no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
            {days.map((d) => {
              const count = live.filter((s) => s.workDate === d).length;
              const mineThatDay = live.some((s) => s.workDate === d && s.employeeId === me.id);
              const sel = d === day;
              return (
                <button
                  key={d}
                  onClick={() => setDay(d)}
                  className={cx(
                    "relative flex min-w-[2.75rem] flex-1 flex-col items-center rounded-2xl border py-2 transition",
                    sel ? "border-char-900 bg-char-900 text-white" : "border-line bg-paper",
                  )}
                >
                  <span className={cx("text-xs", sel ? "text-white/60" : "text-muted")}>{weekdayShort(d)}</span>
                  <span className="text-lg font-bold tabular-nums">{d.slice(8)}</span>
                  <span className={cx("text-[11px]", sel ? "text-white/60" : "text-muted")}>{count} ca</span>
                  {d === today && <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-ember-500" />}
                  {!canManage && mineThatDay && (
                    <span className={cx("absolute bottom-1.5 h-1 w-4 rounded-full", sel ? "bg-ember-500" : "bg-ember-500/70")} />
                  )}
                </button>
              );
            })}
          </div>

          <h2 className="mb-2 font-bold">
            {weekdayLong(day)}, {fullDate(day)}
          </h2>

          <div className="grid gap-3 md:grid-cols-2">
            {activeTemplates.map((t) => {
              const rows = live
                .filter((s) => s.workDate === day && s.shiftTemplateId === t.id)
                .sort((a, b) => (empById.get(a.employeeId)?.fullName ?? "").localeCompare(empById.get(b.employeeId)?.fullName ?? "", "vi"));
              const iAmIn = rows.some((s) => s.employeeId === me.id);
              const past = day < today;
              return (
                <Card key={t.id} className="overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-line px-4 py-3" style={{ boxShadow: `inset 4px 0 0 ${t.color}` }}>
                    <div className="flex-1">
                      <div className="font-semibold">{t.name}</div>
                      <div className="text-sm text-muted tabular-nums">
                        {t.startTime} – {t.endTime}
                        {t.unpaidBreakMinutes > 0 && ` · nghỉ ${t.unpaidBreakMinutes}p`}
                      </div>
                    </div>
                    <Badge>{rows.length} người</Badge>
                  </div>
                  <ul className="divide-y divide-line">
                    {rows.map((s) => {
                      const e = empById.get(s.employeeId);
                      if (!e) return null;
                      const clickable = canManage || (e.id === me.id && s.status === "registered");
                      return (
                        <li key={s.id}>
                          <button
                            disabled={!clickable}
                            onClick={() => setDetail(s)}
                            className={cx(
                              "flex w-full items-center gap-3 px-4 py-2.5 text-left",
                              clickable && "hover:bg-cream",
                              e.id === me.id && "bg-ember-50",
                            )}
                          >
                            <Avatar name={e.fullName} size={32} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">
                                {e.fullName}
                                {e.id === me.id && <span className="font-normal text-ember-700"> (bạn)</span>}
                              </span>
                              <span className="block text-xs text-muted">
                                {e.positionId ? posById.get(e.positionId) : "—"}
                              </span>
                            </span>
                            {s.status === "registered" && <Badge tone="amber">Chờ duyệt</Badge>}
                          </button>
                        </li>
                      );
                    })}
                    {rows.length === 0 && <li className="px-4 py-3 text-sm text-muted">Chưa có ai</li>}
                  </ul>
                  {canManage && !past && (
                    <button
                      onClick={() => setPickEmployeeFor({ tpl: t, date: day })}
                      className="flex w-full items-center justify-center gap-1.5 border-t border-line py-2.5 text-sm font-semibold text-ember-600 hover:bg-ember-50"
                    >
                      <IconPlus size={16} /> Thêm người
                    </button>
                  )}
                  {!canManage && !past && !iAmIn && (
                    <button
                      onClick={() => add(me.id, t, day, "registered")}
                      className="flex w-full items-center justify-center gap-1.5 border-t border-line py-2.5 text-sm font-semibold text-ember-600 hover:bg-ember-50"
                    >
                      <IconPlus size={16} /> Đăng ký ca này
                    </button>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}

      {view === "tuan" && (
        <WeekGrid
          days={days}
          today={today}
          employees={
            canManage
              ? activeEmployees
              : [me, ...activeEmployees.filter((e) => e.id !== me.id)]
          }
          meId={me.id}
          live={live}
          tplById={tplById}
          posById={posById}
          canManage={canManage}
          onChip={(s) => (canManage || (s.employeeId === me.id && s.status === "registered")) && setDetail(s)}
          onEmpty={(emp, date) => canManage && setPickTemplateFor({ emp, date })}
        />
      )}

      {view === "cho-duyet" && canManage && (
        <div className="space-y-3">
          {pending.length === 0 && (
            <Card className="p-6 text-center text-sm text-muted">Không có ca nào chờ duyệt.</Card>
          )}
          {pending.map((s) => {
            const e = empById.get(s.employeeId);
            const t = tplById.get(s.shiftTemplateId);
            if (!e || !t) return null;
            return (
              <Card key={s.id} className="flex flex-wrap items-center gap-3 p-4">
                <Avatar name={e.fullName} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{e.fullName}</div>
                  <div className="text-sm text-muted">
                    {weekdayLong(s.workDate)} {dayMonth(s.workDate)} · {t.name} {timeVN(s.startsAt)}–{timeVN(s.endsAt)}
                  </div>
                </div>
                <div className="flex w-full gap-2 sm:w-auto">
                  <Button
                    variant="danger"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      hrm.setScheduleStatus(s.id, "cancelled");
                      toast("Đã từ chối");
                    }}
                  >
                    Từ chối
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      hrm.setScheduleStatus(s.id, "approved");
                      toast(`Đã duyệt ca của ${e.fullName}`);
                    }}
                  >
                    <IconCheck size={16} /> Duyệt
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ── Chi tiết 1 ca ── */}
      <Sheet open={!!detail} onClose={() => setDetail(null)} title="Chi tiết ca">
        {detail && (() => {
          const e = empById.get(detail.employeeId);
          const t = tplById.get(detail.shiftTemplateId);
          const isMine = detail.employeeId === me.id;
          return (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar name={e?.fullName ?? "?"} size={44} />
                <div>
                  <div className="font-semibold">{e?.fullName}</div>
                  <div className="text-sm text-muted">{e?.positionId ? posById.get(e.positionId) : ""}</div>
                </div>
              </div>
              <Card className="space-y-1 bg-cream p-3 text-sm">
                <Row k="Ngày" v={`${weekdayLong(detail.workDate)}, ${fullDate(detail.workDate)}`} />
                <Row k="Ca" v={t?.name ?? "—"} />
                <Row k="Giờ" v={`${timeVN(detail.startsAt)} – ${timeVN(detail.endsAt)}`} />
                <Row
                  k="Trạng thái"
                  v={detail.status === "registered" ? <Badge tone="amber">Chờ duyệt</Badge> : <Badge tone="green">Đã duyệt</Badge>}
                />
              </Card>
              <div className="flex gap-2">
                {canManage ? (
                  <>
                    <Button
                      variant="danger"
                      className="flex-1"
                      onClick={() => {
                        hrm.removeSchedule(detail.id);
                        setDetail(null);
                        toast("Đã xoá ca");
                      }}
                    >
                      Xoá ca
                    </Button>
                    {detail.status === "registered" && (
                      <Button
                        className="flex-1"
                        onClick={() => {
                          hrm.setScheduleStatus(detail.id, "approved");
                          setDetail(null);
                          toast("Đã duyệt");
                        }}
                      >
                        <IconCheck size={16} /> Duyệt
                      </Button>
                    )}
                  </>
                ) : (
                  isMine &&
                  detail.status === "registered" && (
                    <Button
                      variant="danger"
                      className="flex-1"
                      onClick={() => {
                        hrm.removeSchedule(detail.id);
                        setDetail(null);
                        toast("Đã huỷ đăng ký");
                      }}
                    >
                      Huỷ đăng ký
                    </Button>
                  )
                )}
              </div>
            </div>
          );
        })()}
      </Sheet>

      {/* ── Chọn nhân viên cho 1 ca ── */}
      <EmployeePicker
        target={pickEmployeeFor}
        onClose={() => setPickEmployeeFor(null)}
        employees={activeEmployees}
        live={live}
        posById={posById}
        onPick={(emp) => {
          if (pickEmployeeFor && add(emp.id, pickEmployeeFor.tpl, pickEmployeeFor.date, "approved"))
            setPickEmployeeFor(null);
        }}
      />

      {/* ── Chọn ca mẫu cho 1 ô (nhân viên × ngày) ── */}
      <Sheet
        open={!!pickTemplateFor}
        onClose={() => setPickTemplateFor(null)}
        title={pickTemplateFor ? `${pickTemplateFor.emp.fullName} · ${weekdayShort(pickTemplateFor.date)} ${dayMonth(pickTemplateFor.date)}` : ""}
      >
        {pickTemplateFor && (
          <div className="space-y-2">
            {activeTemplates.map((t) => {
              const inst = shiftInstants(pickTemplateFor.date, t);
              const conflict = findConflicts({ employeeId: pickTemplateFor.emp.id, ...inst }, live).length > 0;
              return (
                <button
                  key={t.id}
                  disabled={conflict}
                  onClick={() => {
                    if (add(pickTemplateFor.emp.id, t, pickTemplateFor.date, "approved")) setPickTemplateFor(null);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-line p-3 text-left hover:bg-cream disabled:opacity-50"
                >
                  <span className="h-8 w-1.5 rounded-full" style={{ background: t.color }} />
                  <span className="flex-1">
                    <span className="block font-semibold">{t.name}</span>
                    <span className="block text-sm text-muted tabular-nums">
                      {t.startTime} – {t.endTime}
                    </span>
                  </span>
                  {conflict && <Badge tone="red">Trùng giờ</Badge>}
                </button>
              );
            })}
          </div>
        )}
      </Sheet>

      {/* ── Copy tuần trước ── */}
      <Sheet
        open={copyOpen}
        onClose={() => setCopyOpen(false)}
        title="Copy lịch tuần trước"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setCopyOpen(false)}>
              Thôi
            </Button>
            <Button
              className="flex-1"
              onClick={() => {
                const r = hrm.copyWeek(addDays(monday, -7), monday);
                setCopyOpen(false);
                toast(
                  r.added === 0 && r.skipped === 0
                    ? "Tuần trước không có ca nào để copy"
                    : `Đã thêm ${r.added} ca${r.skipped ? `, bỏ qua ${r.skipped} ca bị trùng` : ""}`,
                );
              }}
            >
              <IconCopy size={16} /> Copy
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          Chép toàn bộ ca của tuần{" "}
          <b className="text-ink">
            {dayMonth(addDays(monday, -7))} – {dayMonth(addDays(monday, -1))}
          </b>{" "}
          sang tuần <b className="text-ink">{weekLabel}</b>, giữ nguyên thứ trong tuần. Ca đã có sẵn
          trong tuần này được giữ nguyên; ca nào bị trùng giờ sẽ bỏ qua.
        </p>
      </Sheet>

      {toastNode}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted">{k}</span>
      <span className="font-medium">{v}</span>
    </div>
  );
}

function WeekGrid({
  days,
  today,
  employees,
  meId,
  live,
  tplById,
  posById,
  canManage,
  onChip,
  onEmpty,
}: {
  days: string[];
  today: string;
  employees: Employee[];
  meId: string;
  live: Schedule[];
  tplById: Map<string, ShiftTemplate>;
  posById: Map<string, string>;
  canManage: boolean;
  onChip: (s: Schedule) => void;
  onEmpty: (e: Employee, date: string) => void;
}) {
  const byCell = useMemo(() => {
    const m = new Map<string, Schedule[]>();
    for (const s of live) {
      const k = `${s.employeeId}|${s.workDate}`;
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return m;
  }, [live]);

  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line">
            <th className="sticky left-0 z-10 w-28 bg-paper px-2 py-2.5 text-left font-semibold sm:w-44 sm:px-3">Nhân viên</th>
            {days.map((d) => (
              <th key={d} className={cx("px-1.5 py-2.5 text-center font-semibold", d === today && "text-ember-600")}>
                <div className="text-xs font-medium text-muted">{weekdayShort(d)}</div>
                <div className="tabular-nums">{dayMonth(d)}</div>
              </th>
            ))}
            <th className="px-2 py-2.5 text-center text-xs font-medium text-muted">Số ca</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((e) => {
            const total = days.reduce((n, d) => n + (byCell.get(`${e.id}|${d}`)?.length ?? 0), 0);
            return (
              <tr key={e.id} className={cx("border-b border-line last:border-0", e.id === meId && "bg-ember-50/60")}>
                <td className={cx("sticky left-0 z-10 max-w-28 px-2 py-2 sm:max-w-none sm:px-3", e.id === meId ? "bg-ember-50" : "bg-paper")}>
                  <div className="flex items-center gap-2">
                    <span className="hidden sm:inline-flex"><Avatar name={e.fullName} size={28} /></span>
                    <div className="min-w-0 leading-tight">
                      <div className="truncate font-semibold">{e.fullName}</div>
                      <div className="truncate text-xs text-muted">{e.positionId ? posById.get(e.positionId) : ""}</div>
                    </div>
                  </div>
                </td>
                {days.map((d) => {
                  const cell = byCell.get(`${e.id}|${d}`) ?? [];
                  const past = d < today;
                  return (
                    <td key={d} className={cx("px-1 py-1.5 align-top", d === today && "bg-ember-50/40")}>
                      <div className="flex min-h-11 flex-col gap-1">
                        {cell.map((s) => {
                          const t = tplById.get(s.shiftTemplateId);
                          return (
                            <button
                              key={s.id}
                              onClick={() => onChip(s)}
                              className={cx(
                                "rounded-lg px-1.5 py-1 text-left text-xs leading-tight text-white",
                                s.status === "registered" && "opacity-70 outline-2 outline-dashed outline-offset-[-2px] outline-white/80",
                              )}
                              style={{ background: t?.color ?? "#999" }}
                              title={s.status === "registered" ? "Chờ duyệt" : undefined}
                            >
                              <div className="font-semibold">{t?.name.replace("Ca ", "")}</div>
                              <div className="tabular-nums opacity-85">{timeVN(s.startsAt)}–{timeVN(s.endsAt)}</div>
                            </button>
                          );
                        })}
                        {canManage && !past && (
                          <button
                            onClick={() => onEmpty(e, d)}
                            className={cx(
                              "flex items-center justify-center rounded-lg border border-dashed border-line text-muted hover:border-ember-500 hover:text-ember-600",
                              cell.length ? "h-6" : "h-11",
                            )}
                            aria-label={`Thêm ca cho ${e.fullName} ngày ${dayMonth(d)}`}
                          >
                            <IconPlus size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  );
                })}
                <td className="px-2 text-center font-semibold tabular-nums text-muted">{total}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function EmployeePicker({
  target,
  onClose,
  employees,
  live,
  posById,
  onPick,
}: {
  target: { tpl: ShiftTemplate; date: string } | null;
  onClose: () => void;
  employees: Employee[];
  live: Schedule[];
  posById: Map<string, string>;
  onPick: (e: Employee) => void;
}) {
  const [q, setQ] = useState("");
  if (!target) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const inst = shiftInstants(target.date, target.tpl);
  const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();
  const list = employees
    .filter((e) => !q || norm(e.fullName).includes(norm(q)) || e.code.toLowerCase().includes(q.toLowerCase()))
    .map((e) => {
      const conflicts = findConflicts({ employeeId: e.id, ...inst }, live);
      return { e, conflicts };
    })
    .sort((a, b) => a.conflicts.length - b.conflicts.length || a.e.fullName.localeCompare(b.e.fullName, "vi"));

  return (
    <Sheet
      open
      onClose={() => {
        setQ("");
        onClose();
      }}
      title={`${target.tpl.name} · ${weekdayShort(target.date)} ${dayMonth(target.date)}`}
    >
      <div className="relative mb-3">
        <IconSearch size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          className={cx(inputCls, "pl-10")}
          placeholder="Tìm tên hoặc mã NV"
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
        />
      </div>
      <ul className="space-y-1.5">
        {list.map(({ e, conflicts }) => {
          const busy = conflicts.length > 0;
          return (
            <li key={e.id}>
              <button
                disabled={busy}
                onClick={() => {
                  setQ("");
                  onPick(e);
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-line p-2.5 text-left hover:bg-cream disabled:opacity-55"
              >
                <Avatar name={e.fullName} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{e.fullName}</span>
                  <span className="block text-xs text-muted">
                    {e.code} · {e.positionId ? posById.get(e.positionId) : "—"}
                  </span>
                </span>
                {busy ? (
                  <Badge tone="red">
                    Trùng {timeVN(conflicts[0].startsAt)}–{timeVN(conflicts[0].endsAt)}
                  </Badge>
                ) : (
                  <IconPlus size={18} className="text-ember-600" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
