"use client";

import Link from "next/link";
import { useMemo } from "react";
import { IconAlert, IconCalendar, IconChevronRight, IconFlame, IconMoon } from "@/components/icons";
import { Avatar, Badge, Card, cx } from "@/components/ui";
import { useHrm } from "@/lib/demo/store";
import {
  addDays,
  dayMonth,
  formatHours,
  fullDate,
  mondayOf,
  timeVN,
  todayVN,
  weekdayLong,
} from "@/lib/schedule";
import type { Schedule } from "@/lib/types";

function paidMinutes(s: Schedule) {
  return Math.round((Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 60000) - s.unpaidBreakMinutes;
}

function greeting() {
  const h = (new Date().getUTCHours() + 7) % 24;
  if (h < 11) return "Chào buổi sáng";
  if (h < 14) return "Chào buổi trưa";
  if (h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export default function TodayPage() {
  const { me, canManage, schedules, templates, employees, positions } = useHrm();
  const today = todayVN();
  const tplById = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const empById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const posById = useMemo(() => new Map(positions.map((p) => [p.id, p.name])), [positions]);
  if (!me) return null;

  const live = schedules.filter((s) => s.status !== "cancelled");
  const todays = live.filter((s) => s.workDate === today).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const mine = live.filter((s) => s.employeeId === me.id);
  const myToday = mine.filter((s) => s.workDate === today);
  const monday = mondayOf(today);
  const myWeek = mine.filter((s) => s.workDate >= monday && s.workDate < addDays(monday, 7) && s.status === "approved");
  const myUpcoming = mine
    .filter((s) => s.workDate > today)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 5);
  const pending = live.filter((s) => s.status === "registered");
  const firstName = me.fullName.trim().split(/\s+/).at(-1);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted">
          {weekdayLong(today)}, {fullDate(today)}
        </p>
        <h1 className="text-2xl font-bold tracking-tight">
          {greeting()}, {firstName}
        </h1>
      </div>

      {/* Ca của tôi hôm nay */}
      {(!canManage || myToday.length > 0) && (
        <section>
          {myToday.length === 0 ? (
            <Card className="flex items-center gap-3 p-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/5 text-muted">
                <IconMoon size={22} />
              </span>
              <div>
                <div className="font-semibold">Hôm nay bạn nghỉ</div>
                <div className="text-sm text-muted">Không có ca nào được xếp.</div>
              </div>
            </Card>
          ) : (
            myToday.map((s) => {
              const t = tplById.get(s.shiftTemplateId);
              const coworkers = todays.filter(
                (o) => o.employeeId !== s.employeeId && o.startsAt < s.endsAt && s.startsAt < o.endsAt,
              ).length;
              return (
                <div key={s.id} className="relative overflow-hidden rounded-3xl bg-char-900 p-5 text-white">
                  <div className="absolute -top-10 -right-8 h-40 w-40 rounded-full bg-ember-500/25 blur-2xl" />
                  <div className="relative">
                    <div className="flex items-center gap-2 text-sm text-white/60">
                      <IconFlame size={16} className="text-ember-500" /> Ca của bạn hôm nay
                      {s.status === "registered" && <Badge tone="amber">Chờ duyệt</Badge>}
                    </div>
                    <div className="mt-2 text-3xl font-bold tabular-nums">
                      {timeVN(s.startsAt)} – {timeVN(s.endsAt)}
                    </div>
                    <div className="mt-1 text-white/70">
                      {t?.name} · {formatHours(paidMinutes(s))} · {coworkers} người làm cùng
                    </div>
                    <button
                      disabled
                      className="mt-5 h-12 w-full rounded-2xl bg-ember-500 font-semibold text-white opacity-60"
                      title="Chấm công GPS + selfie sẽ có ở bước 2"
                    >
                      Chấm công vào ca · sắp có
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* Quản lý: tổng quan */}
      {canManage && (
        <section className="grid grid-cols-3 gap-3">
          <Stat label="Ca hôm nay" value={todays.length} />
          <Stat label="Người đi làm" value={new Set(todays.map((s) => s.employeeId)).size} />
          <Link href="/lich?xem=cho-duyet" className="block">
            <Stat label="Chờ duyệt" value={pending.length} highlight={pending.length > 0} />
          </Link>
        </section>
      )}

      {canManage && pending.length > 0 && (
        <Link
          href="/lich?xem=cho-duyet"
          className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4"
        >
          <IconAlert size={22} className="shrink-0 text-amber-700" />
          <div className="flex-1 text-sm">
            <b>{pending.length} ca</b> nhân viên tự đăng ký đang chờ bạn duyệt
          </div>
          <IconChevronRight size={18} className="text-amber-700" />
        </Link>
      )}

      {/* Đội hình hôm nay */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">Đội hình hôm nay</h2>
          <Link href="/lich" className="text-sm font-semibold text-ember-600">
            Xem lịch tuần
          </Link>
        </div>
        {todays.length === 0 ? (
          <Card className="p-4 text-sm text-muted">Chưa xếp ca nào cho hôm nay.</Card>
        ) : (
          <Card className="divide-y divide-line">
            {templates
              .filter((t) => todays.some((s) => s.shiftTemplateId === t.id))
              .map((t) => {
                const rows = todays.filter((s) => s.shiftTemplateId === t.id);
                return (
                  <div key={t.id} className="p-4">
                    <div className="mb-2.5 flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} />
                      <span className="font-semibold">{t.name}</span>
                      <span className="text-sm text-muted tabular-nums">
                        {t.startTime}–{t.endTime}
                      </span>
                      <span className="ml-auto text-sm text-muted">{rows.length} người</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {rows.map((s) => {
                        const e = empById.get(s.employeeId);
                        if (!e) return null;
                        return (
                          <span
                            key={s.id}
                            className={cx(
                              "inline-flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-sm",
                              e.id === me.id ? "border-ember-500 bg-ember-50" : "border-line",
                            )}
                          >
                            <Avatar name={e.fullName} size={24} />
                            {e.fullName.split(" ").at(-1)}
                            <span className="text-xs text-muted">
                              {e.positionId ? posById.get(e.positionId) : ""}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
          </Card>
        )}
      </section>

      {/* Nhân viên: tuần này + ca sắp tới */}
      {!canManage && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">Ca sắp tới</h2>
            <span className="text-sm text-muted">
              Tuần này: {myWeek.length} ca · {formatHours(myWeek.reduce((t, s) => t + paidMinutes(s), 0))}
            </span>
          </div>
          {myUpcoming.length === 0 ? (
            <Card className="flex items-center justify-between gap-3 p-4">
              <span className="text-sm text-muted">Chưa có ca nào sắp tới.</span>
              <Link href="/lich" className="text-sm font-semibold text-ember-600">
                Đăng ký ca
              </Link>
            </Card>
          ) : (
            <Card className="divide-y divide-line">
              {myUpcoming.map((s) => {
                const t = tplById.get(s.shiftTemplateId);
                return (
                  <div key={s.id} className="flex items-center gap-3 p-3.5">
                    <div className="w-12 text-center leading-tight">
                      <div className="text-xs text-muted">{weekdayLong(s.workDate).replace("Thứ ", "T.")}</div>
                      <div className="font-bold tabular-nums">{dayMonth(s.workDate)}</div>
                    </div>
                    <span className="h-9 w-1 rounded-full" style={{ background: t?.color }} />
                    <div className="flex-1">
                      <div className="font-semibold">{t?.name}</div>
                      <div className="text-sm text-muted tabular-nums">
                        {timeVN(s.startsAt)} – {timeVN(s.endsAt)}
                      </div>
                    </div>
                    {s.status === "registered" && <Badge tone="amber">Chờ duyệt</Badge>}
                  </div>
                );
              })}
            </Card>
          )}
        </section>
      )}

      <p className="flex items-center gap-2 text-xs text-muted">
        <IconCalendar size={14} /> Bản demo · dữ liệu lưu trên trình duyệt này
      </p>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <Card className={cx("p-3.5", highlight && "border-amber-300 bg-amber-50")}>
      <div className={cx("text-2xl font-bold tabular-nums", highlight && "text-amber-800")}>{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </Card>
  );
}
