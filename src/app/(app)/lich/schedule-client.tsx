"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog, Sheet } from "@/components/client";
import { Icon } from "@/components/icons";
import { toast } from "@/components/toast";
import { Avatar, buttonClass, cx, Pill } from "@/components/ui";
import { addToShift, copyWeek, decideRegistered, registerShift, removeFromShift } from "@/lib/actions/schedule";
import { ddmm, hhmm, minutesLabel, shortName } from "@/lib/format";
import { shiftInstants } from "@/lib/schedule";

export type Tpl = { id: string; name: string; start: string; end: string; breakMin: number; icon: "sun" | "flame" | "moon" | "clock"; tone: string };
export type Sch = { id: string; employeeId: string; name: string; position: string | null; templateId: string | null; date: string; startsAt: string; endsAt: string; status: string; breakMin: number };
export type Emp = { id: string; name: string; position: string | null };
export type Leave = { employeeId: string; from: string; to: string };

const ICON_CLS: Record<Tpl["icon"], string> = { sun: "bg-yellow-soft text-yellow-ink", flame: "bg-red-soft text-red", moon: "bg-inverted text-yellow-bright", clock: "bg-yellow-soft text-ink" };
const EDGE: Record<Tpl["icon"], string> = { sun: "bg-yellow", flame: "bg-red", moon: "bg-inverted", clock: "bg-yellow-line" };

/** Thẻ ca trong ngày + thêm/bớt người (quản lý) hoặc đăng ký (nhân viên). */
export function ShiftCard({ tpl, date, people, canManage, meId, emps, week, leaves, past }: { tpl: Tpl; date: string; people: Sch[]; canManage: boolean; meId: string; emps: Emp[]; week: Sch[]; leaves: Leave[]; past: boolean }) {
  const [add, setAdd] = useState(false);
  const [sel, setSel] = useState<Sch | null>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  const mine = people.find((p) => p.employeeId === meId);
  const act = (fn: () => Promise<any>) => start(async () => { const r = await fn(); if (!r.ok) return void toast(r.error, "err"); if (r.message) toast(r.message); setSel(null); setAdd(false); router.refresh(); });
  return (
    <div className="relative overflow-hidden rounded-[28px] bg-surface shadow-[var(--shadow-low)]">
      <span className={cx("absolute inset-y-0 left-0 w-1.5", EDGE[tpl.icon])} />
      <div className="flex items-center gap-3 p-4 pl-5">
        <span className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-full", ICON_CLS[tpl.icon])}><Icon name={tpl.icon} size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="t-title">{tpl.name}</p>
          <p className="t-body tabular text-ink-2">{tpl.start} – {tpl.end}{tpl.breakMin ? ` · nghỉ ${tpl.breakMin}p` : ""}</p>
        </div>
        <div className="flex -space-x-2">
          {people.slice(0, 5).map((p) => (
            <button key={p.id} disabled={!canManage && p.employeeId !== meId} onClick={() => setSel(p)} className={cx("rounded-full ring-2 ring-white", p.status === "registered" && "opacity-60 outline-2 outline-dashed outline-yellow-line")} aria-label={p.name}>
              <Avatar name={p.name} size={30} tone={p.employeeId === meId ? "dark" : "red"} />
            </button>
          ))}
          {people.length > 5 && <span className="t-title-xs inline-flex size-[30px] items-center justify-center rounded-full bg-subtle ring-2 ring-white">+{people.length - 5}</span>}
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-line-soft px-5 py-3">
        <span className="t-title-sm flex flex-1 items-center gap-1.5"><Icon name="users" size={16} className="text-ink-2" />{people.length} người{people.some((p) => p.status === "registered") && <Pill tone="warning" dot className="ml-1">có đăng ký chờ duyệt</Pill>}</span>
        {canManage && !past && <button onClick={() => setAdd(true)} className={buttonClass("outline", "sm")}>Thêm người</button>}
        {!canManage && !past && !mine && <button disabled={pending} onClick={() => act(() => registerShift(tpl.id, date))} className={buttonClass("primary", "sm")}>Đăng ký ca này</button>}
        {!canManage && mine && <Pill tone={mine.status === "registered" ? "warning" : "positive"} dot>{mine.status === "registered" ? "Chờ duyệt" : "Ca của bạn"}</Pill>}
      </div>
      {people.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-5 pb-4">
          {people.map((p) => <span key={p.id} className="t-caption rounded-full bg-subtle px-2.5 py-0.5">{shortName(p.name)}{p.position ? ` · ${p.position}` : ""}</span>)}
        </div>
      )}
      {canManage && <AddSheet open={add} onClose={() => setAdd(false)} tpl={tpl} date={date} emps={emps} week={week} leaves={leaves} onPick={(id) => act(() => addToShift(id, tpl.id, date))} pending={pending} />}
      <Dialog open={!!sel} onClose={() => setSel(null)}>
        {sel && (
          <>
            <Avatar name={sel.name} size={52} className="mx-auto" />
            <h3 className="t-heading-sm mt-2">{sel.name}</h3>
            <p className="t-body text-ink-2">{tpl.name} · {ddmm(date)} · {hhmm(sel.startsAt)}–{hhmm(sel.endsAt)}</p>
            <div className="mt-4 flex flex-col gap-2">
              {canManage && sel.status === "registered" && <button disabled={pending} className={buttonClass("primary", "lg", true)} onClick={() => act(() => decideRegistered(sel.id, true))}>Duyệt đăng ký</button>}
              {canManage && <button disabled={pending} className={buttonClass("outline", "lg", true)} onClick={() => act(() => (sel.status === "registered" ? decideRegistered(sel.id, false) : removeFromShift(sel.id)))}>{sel.status === "registered" ? "Từ chối" : "Bỏ khỏi ca"}</button>}
              {!canManage && <a href={`/doi-ca?ca=${sel.id}`} className={buttonClass("primary", "lg", true)}>Đổi / nhường ca này</a>}
              <button className={buttonClass("ghost", "lg", true)} onClick={() => setSel(null)}>Đóng</button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}

function AddSheet({ open, onClose, tpl, date, emps, week, leaves, onPick, pending }: { open: boolean; onClose: () => void; tpl: Tpl; date: string; emps: Emp[]; week: Sch[]; leaves: Leave[]; onPick: (id: string) => void; pending: boolean }) {
  const [q, setQ] = useState("");
  const inst = useMemo(() => shiftInstants(date, { startTime: tpl.start, endTime: tpl.end }), [date, tpl]);
  const rows = useMemo(() => {
    const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();
    return emps
      .filter((e) => !q || norm(e.name).includes(norm(q)) || norm(e.position ?? "").includes(norm(q)))
      .map((e) => {
        const mine = week.filter((s) => s.employeeId === e.id && s.status !== "cancelled");
        const clash = mine.find((s) => s.startsAt < inst.endsAt && inst.startsAt < s.endsAt);
        const onLeave = leaves.some((l) => l.employeeId === e.id && l.from <= date && l.to >= date);
        const minutes = mine.reduce((t, s) => t + (Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 60000 - s.breakMin, 0);
        const reason = clash ? `Trùng ca ${hhmm(clash.startsAt)}–${hhmm(clash.endsAt)}` : onLeave ? "Nghỉ phép" : null;
        return { e, reason, minutes };
      })
      .sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || a.minutes - b.minutes);
  }, [emps, week, leaves, q, inst, date]);
  return (
    <Sheet open={open} onClose={onClose} title={`Thêm người · ${tpl.name}`} sub={`${ddmm(date)} · ${tpl.start}–${tpl.end}`}>
      <label className="mb-3 flex items-center gap-2 rounded-full bg-subtle px-4 py-2.5">
        <Icon name="search" size={18} className="text-ink-2" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, vị trí…" className="t-body w-full bg-transparent outline-none" />
      </label>
      <div className="flex flex-col gap-2">
        {rows.map(({ e, reason, minutes }) => (
          <button key={e.id} disabled={!!reason || pending} onClick={() => onPick(e.id)} className={cx("flex items-center gap-3 rounded-[20px] border-[1.5px] p-3 text-left", reason ? "border-red-subtle bg-red-soft/60" : "border-line-soft bg-surface hover:border-yellow-line")}>
            <Avatar name={e.name} size={38} tone={reason ? "soft" : "red"} />
            <span className="min-w-0 flex-1">
              <span className="t-title-sm block">{e.name}</span>
              <span className="t-caption text-ink-2">{e.position ?? "—"} · tuần này {minutesLabel(Math.round(minutes))}</span>
            </span>
            {reason ? <Pill tone="negative" dot>{reason}</Pill> : minutes >= 48 * 60 ? <Pill tone="warning" dot>Gần quá giờ</Pill> : <Pill tone="positive" dot>Phù hợp</Pill>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function CopyWeekButton({ from, to, preview }: { from: string; to: string; preview: { total: number; create: number; skipLeave: number; skipExisting: number; existing: number } }) {
  const [open, setOpen] = useState(false);
  const [notifyStaff, setNotify] = useState(true);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <button onClick={() => setOpen(true)} className="t-title-sm inline-flex h-11 items-center gap-1.5 rounded-full bg-surface px-4 shadow-[var(--shadow-low)]"><Icon name="copy" size={17} />Copy sang tuần sau</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Copy lịch sang tuần sau">
        <div className="flex items-center gap-2">
          <div className="flex-1 rounded-[20px] bg-subtle p-3"><p className="t-caption text-ink-2">Từ</p><p className="t-title-sm">{ddmm(from)} – {ddmm(new Date(Date.parse(from) + 6 * 864e5).toISOString().slice(0, 10))}</p></div>
          <Icon name="arrowRight" size={18} />
          <div className="flex-1 rounded-[20px] bg-yellow-soft p-3"><p className="t-caption text-ink-2">Đến</p><p className="t-title-sm">{ddmm(to)} – {ddmm(new Date(Date.parse(to) + 6 * 864e5).toISOString().slice(0, 10))}</p></div>
        </div>
        <div className="mt-3 rounded-[24px] bg-surface px-4 shadow-[var(--shadow-low)]">
          <div className="flex justify-between border-b border-line-soft py-3"><span className="t-body text-ink-2">Ca sẽ tạo</span><b className="t-title-sm">{preview.create} ca</b></div>
          <div className="flex justify-between border-b border-line-soft py-3"><span className="t-body text-ink-2">Bỏ qua do nghỉ phép đã duyệt</span><b className="t-title-sm text-amber">{preview.skipLeave} ca</b></div>
          <div className="flex justify-between py-3"><span className="t-body text-ink-2">Bỏ qua vì người đó đã có ca ngày đó</span><b className={cx("t-title-sm", preview.skipExisting && "text-ink-2")}>{preview.skipExisting} ca</b></div>
        </div>
        {preview.create === 0 ? <p className="t-caption mt-2 text-ink-2">Tuần sau đã xếp đủ — không có ca mới để copy. Sửa từng ô ở chế độ Cả tuần nếu cần.</p> : preview.existing > 0 && <p className="t-caption mt-2 text-amber">Tuần sau đã có {preview.existing} ca; lịch đã có được giữ nguyên, không ghi đè.</p>}
        <label className="mt-3 flex items-center gap-3 py-2">
          <span className="t-body flex-1">Gửi thông báo lịch mới cho nhân viên</span>
          <input type="checkbox" className="peer sr-only" checked={notifyStaff} onChange={(e) => setNotify(e.target.checked)} />
          <span className="relative h-7 w-12 rounded-full bg-emphasized transition peer-checked:bg-yellow after:absolute after:top-[3px] after:left-[3px] after:size-[22px] after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
        </label>
        <button
          disabled={pending || preview.create === 0}
          className={cx(buttonClass("primary", "lg", true), "mt-3")}
          onClick={() => start(async () => {
            const r = await copyWeek(from, to, notifyStaff);
            if (!r.ok) return void toast(r.error, "err");
            toast(`Đã copy ${r.data.added} ca sang tuần ${ddmm(to)}${notifyStaff ? ` · đã báo ${r.data.people} nhân viên` : ""}`);
            setOpen(false);
            router.push(`/lich?w=${to}`);
          })}
        >
          {pending ? "Đang copy…" : preview.create ? `Copy ${preview.create} ca` : "Không có ca mới để copy"}
        </button>
      </Sheet>
    </>
  );
}
