"use client";

import { useMemo, useState } from "react";
import { ActionForm, Submit, type Result } from "@/components/client";
import { Icon } from "@/components/icons";
import { Card, cx, fieldBox } from "@/components/ui";

type Person = { id: string; name: string; position: string | null };
type Tpl = { id: string; name: string; start: string; end: string };
const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

export function ManualForm({ action, people, templates, scheduled, today, minDate, initial, graceMinutes }: {
  action: (s: unknown, fd: FormData) => Promise<Result>; people: Person[]; templates: Tpl[]; scheduled: { employeeId: string; date: string; templateId: string }[];
  today: string; minDate: string; initial: { employeeId: string; date: string; tin?: string; tout?: string }; graceMinutes: number;
}) {
  const [emp, setEmp] = useState(initial.employeeId);
  const [date, setDate] = useState(initial.date);
  const suggest = (e: string, d: string) => scheduled.find((s) => s.employeeId === e && s.date === d)?.templateId ?? templates[0]?.id ?? "";
  const [tplId, setTplId] = useState(suggest(initial.employeeId, initial.date));
  const tpl = templates.find((t) => t.id === tplId);
  const [tin, setTin] = useState(initial.tin ?? tpl?.start ?? "");
  const [tout, setTout] = useState(initial.tout ?? tpl?.end ?? "");
  const pick = (id: string) => { const t = templates.find((x) => x.id === id); setTplId(id); if (t) { setTin(t.start); setTout(t.end); } };
  const choose = (e: string, d: string) => { setEmp(e); setDate(d); pick(suggest(e, d)); };
  const late = useMemo(() => (tpl && tin ? mins(tin) - mins(tpl.start) : 0), [tpl, tin]);
  const isLate = late > graceMinutes;
  // Giờ ra sau giờ hết ca (tính cả ca qua đêm) → được ghi là tăng ca đã duyệt
  const rel = (hm: string) => (tpl ? (mins(hm) - mins(tpl.start) + 1440) % 1440 : 0);
  const stay = tpl && tout ? rel(tout) - (rel(tpl.end) || 1440) : 0;
  const scheduledHere = scheduled.some((s) => s.employeeId === emp && s.date === date && s.templateId === tplId);
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <input type="hidden" name="template_id" value={tplId} />
      <Card className="flex flex-col gap-3">
        <label className={fieldBox}>
          <span className="t-caption block text-ink-2">Nhân viên *</span>
          <select name="employee_id" value={emp} onChange={(e) => choose(e.target.value, date)} required className="t-body h-9 w-full bg-transparent outline-none">
            <option value="" disabled>Chọn người cần chấm hộ…</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.position ? ` · ${p.position}` : ""}</option>)}
          </select>
        </label>
        <label className={fieldBox}>
          <span className="t-caption block text-ink-2">Ngày làm *</span>
          <input type="date" name="date" value={date} min={minDate} max={today} onChange={(e) => choose(emp, e.target.value)} required className="t-body h-9 w-full bg-transparent outline-none" />
        </label>
      </Card>
      <Card className="flex flex-col gap-3">
        <p className="t-title-sm">Ca</p>
        <div className="flex flex-wrap gap-2">
          {templates.map((t) => (
            <button key={t.id} type="button" onClick={() => pick(t.id)} className={cx("t-title-sm min-h-11 rounded-full border-[1.5px] px-4", tplId === t.id ? "border-yellow bg-yellow" : "border-line-soft bg-surface")}>
              {t.name} <span className="font-normal tabular text-ink-2">{t.start}–{t.end}</span>
            </button>
          ))}
        </div>
        {emp && <p className="t-caption text-ink-2">{scheduledHere ? "Người này đã có ca này trong lịch ngày đó." : "Chưa có ca này trong lịch — app sẽ tự xếp ca khi lưu."}</p>}
        <div className="grid grid-cols-2 gap-3">
          <label className={fieldBox}>
            <span className="t-caption block text-ink-2">Giờ vào *</span>
            <input type="time" name="time_in" value={tin} onChange={(e) => setTin(e.target.value)} required className="t-title h-9 w-full bg-transparent tabular outline-none" />
          </label>
          <label className={fieldBox}>
            <span className="t-caption block text-ink-2">Giờ ra</span>
            <input type="time" name="time_out" value={tout} onChange={(e) => setTout(e.target.value)} className="t-title h-9 w-full bg-transparent tabular outline-none" />
          </label>
        </div>
        {tpl && tin && (isLate ? (
          <p className="t-caption flex items-center gap-1.5 rounded-[14px] bg-amber-soft px-3 py-2 text-amber"><Icon name="alert" size={14} />Ghi nhận <b>đi trễ {late} phút</b> so với giờ bắt đầu ca {tpl.start}.</p>
        ) : (
          <p className="t-caption flex items-center gap-1.5 rounded-[14px] bg-green-soft px-3 py-2 text-green"><Icon name="checkCircle" size={14} />Đúng giờ{late > 0 ? ` (trễ ${late} phút, trong ${graceMinutes} phút cho phép)` : ""}.</p>
        ))}
        {stay > 0 && <p className="t-caption flex items-center gap-1.5 rounded-[14px] bg-yellow-soft px-3 py-2 text-yellow-ink"><Icon name="clock" size={14} />Ở lại sau ca {stay} phút → ghi tăng ca (đã duyệt, làm tròn theo cài đặt quán).</p>}
        <p className="t-caption text-ink-3">Để trống giờ ra nếu nhân viên còn đang làm — họ tự chấm ra cuối ca (nếu đã có giờ ra thì giữ nguyên).</p>
      </Card>
      <label className={fieldBox}>
        <span className="t-caption block text-ink-2">Ghi chú</span>
        <input name="note" maxLength={200} placeholder="vd. Quên chấm, điện thoại hết pin" className="t-body h-9 w-full bg-transparent outline-none" />
      </label>
      <Submit disabled={!emp || !tplId || !tin}>Lưu chấm công</Submit>
    </ActionForm>
  );
}
