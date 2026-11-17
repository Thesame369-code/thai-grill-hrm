"use client";

import { useMemo, useState } from "react";
import { ActionForm, Submit, TextArea, useOnline } from "@/components/client";
import { Icon } from "@/components/icons";
import { cx, Note, Pill } from "@/components/ui";
import { createLeave } from "@/lib/actions/requests";
import { ddmm, hhmm } from "@/lib/format";
import { addDays, weekdayIndex, weekdayLong } from "@/lib/schedule";

type Shift = { id: string; date: string; name: string; startsAt: string; endsAt: string; position: string | null };

export function LeaveForm({ today, shifts, left, quota, busy }: { today: string; shifts: Shift[]; left: number; quota: number; busy: string[] }) {
  const [type, setType] = useState("annual");
  const [month, setMonth] = useState(today.slice(0, 7) + "-01");
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const online = useOnline();
  const days = from ? Math.round((Date.parse(to ?? from) - Date.parse(from)) / 864e5) + 1 : 0;
  const affected = useMemo(() => shifts.filter((s) => from && s.date >= from && s.date <= (to ?? from)), [shifts, from, to]);
  const clash = busy.find((d) => from && d >= from && d <= (to ?? from));
  const minDate = type === "sick" ? addDays(today, -7) : today;
  const pick = (d: string) => {
    if (d < minDate) return;
    if (!from || to || d < from) { setFrom(d); setTo(null); }
    else setTo(d === from ? null : d);
  };
  const grid = useMemo(() => {
    const first = month;
    const lead = weekdayIndex(first);
    const [y, m] = first.split("-").map(Number);
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => addDays(first, i))];
  }, [month]);
  const shiftDays = new Set(shifts.map((s) => s.date));
  const moveMonth = (k: number) => { const [y, m] = month.split("-").map(Number); setMonth(new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 10)); };
  const over = type === "annual" && days > left;
  return (
    <ActionForm action={createLeave} className="flex flex-col gap-4">
      {clash && <Note tone="red" title={`Ngày ${ddmm(clash)} đã có đơn khác`}>Bạn đang có đơn nghỉ hoặc đổi ca chờ duyệt cho ngày này. Huỷ đơn đó hoặc chọn ngày khác.</Note>}
      <div>
        <p className="t-title-sm mb-2">Loại nghỉ</p>
        <input type="hidden" name="leave_type" value={type} />
        <div className="flex flex-wrap gap-2">
          {[["annual", "Phép năm"], ["sick", "Nghỉ ốm"], ["unpaid", "Việc riêng (không lương)"]].map(([v, l]) => (
            <button key={v} type="button" onClick={() => setType(v)} className={cx("t-title-sm inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4", type === v ? "bg-yellow" : "bg-surface shadow-[var(--shadow-low)]")}>
              {type === v && <Icon name="check" size={14} strokeWidth={2.4} />}{l}
            </button>
          ))}
        </div>
      </div>
      <div className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
        <div className="mb-2 flex items-center">
          <p className="t-title flex-1">Tháng {Number(month.slice(5, 7))}/{month.slice(0, 4)}</p>
          <button type="button" aria-label="Tháng trước" onClick={() => moveMonth(-1)} className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="chevronLeft" size={18} /></button>
          <button type="button" aria-label="Tháng sau" onClick={() => moveMonth(1)} className="ml-2 inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name="chevronRight" size={18} /></button>
        </div>
        <div className="t-caption grid grid-cols-7 text-center text-ink-2">{["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => <span key={d}>{d}</span>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-y-1">
          {grid.map((d, i) => {
            if (!d) return <span key={i} />;
            const end = to ?? from;
            const inRange = from && end && d >= from && d <= end;
            const edge = d === from || d === to;
            const disabled = d < minDate;
            return (
              <button key={d} type="button" disabled={disabled} onClick={() => pick(d)} className={cx("relative mx-auto flex size-10 flex-col items-center justify-center rounded-full t-body tabular", disabled && "text-ink-3", inRange && !edge && "bg-yellow-soft", edge && "bg-yellow font-semibold", d === today && !edge && "ring-[1.5px] ring-yellow-line")}>
                {Number(d.slice(8))}
                {shiftDays.has(d) && <span className={cx("absolute bottom-1 size-1 rounded-full", edge ? "bg-ink" : "bg-amber")} />}
              </button>
            );
          })}
        </div>
        <p className="t-caption mt-2 flex items-center gap-1.5 text-ink-2"><span className="size-1.5 rounded-full bg-amber" />Ngày bạn có ca · bấm ngày đầu rồi ngày cuối</p>
      </div>
      <input type="hidden" name="from" value={from ?? ""} />
      <input type="hidden" name="to" value={to ?? from ?? ""} />
      {from && (
        <div className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
          <div className="mb-2 flex items-center"><p className="t-title-sm flex-1">Ca bị ảnh hưởng</p><Pill tone="dark" dot>{affected.length} ca</Pill></div>
          {affected.length === 0 ? <p className="t-body text-ink-2">Không có ca nào trong những ngày này.</p> : affected.map((s) => (
            <div key={s.id} className="flex items-center gap-3 py-2">
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-yellow-soft"><Icon name="moon" size={16} /></span>
              <div><p className="t-title-sm">{weekdayLong(s.date)} {ddmm(s.date)} · {s.name}</p><p className="t-caption text-ink-2">{hhmm(s.startsAt)} – {hhmm(s.endsAt)}{s.position ? ` · ${s.position}` : ""}</p></div>
            </div>
          ))}
        </div>
      )}
      <TextArea name="reason" label="Lý do" required min={10} max={300} placeholder="vd. Về quê dự đám cưới em gái" />
      {type === "annual" ? (
        <Note tone={over ? "red" : "yellow"} title={from ? `Dùng ${days}/${left} ngày phép năm còn lại` : `Còn ${left}/${quota} ngày phép năm`}>Đơn gửi trước 3 ngày sẽ được ưu tiên. Quản lý sẽ phản hồi trong 24 giờ.</Note>
      ) : type === "sick" ? <Note>Nghỉ ốm có thể gửi bù trong 7 ngày. Mang giấy khám cho quản lý nếu có.</Note> : <Note>Việc riêng không tính lương cho những ngày nghỉ.</Note>}
      {!online && <Note tone="red" icon="wifiOff" title="Mất kết nối — đơn chưa được gửi">Kiểm tra Wi‑Fi hoặc 4G rồi bấm gửi lại. Nội dung bạn nhập vẫn được giữ.</Note>}
      <Submit disabled={!from || !!clash || over || !online}>{from ? `Gửi đơn · ${days} ngày` : "Chọn ngày nghỉ"}</Submit>
    </ActionForm>
  );
}
