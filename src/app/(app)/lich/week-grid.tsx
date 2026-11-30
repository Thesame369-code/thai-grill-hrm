import Link from "next/link";
import { cx } from "@/components/ui";
import { hhmm, shortName } from "@/lib/format";
import { weekdayShort } from "@/lib/schedule";
import type { Emp, Leave, Sch, Tpl } from "./schedule-client";
import { EditCell, WeekEditor } from "./week-editor";

/**
 * Màu cố định theo ca (không phụ thuộc thứ hạng): ca ngắn theo giờ bắt đầu → vàng, đỏ, xanh…;
 * ca dài (≥ 10 tiếng, vd "Ca full") → đen. Chữ luôn có nhãn nên không chỉ dựa vào màu.
 */
const SHORT_TONES = [
  "bg-yellow text-ink",
  "bg-red text-white",
  "bg-green text-white",
  "bg-amber-bg text-ink",
  "bg-yellow-soft text-ink ring-1 ring-inset ring-yellow-line",
];
const LONG_TONE = "bg-inverted text-yellow-bright";

const minutes = (t: Tpl) => {
  const [sh, sm] = t.start.split(":").map(Number), [eh, em] = t.end.split(":").map(Number);
  const d = eh * 60 + em - (sh * 60 + sm);
  return d <= 0 ? d + 1440 : d;
};

export function shiftStyles(templates: Tpl[]) {
  const short = templates.filter((t) => minutes(t) < 600).sort((a, b) => a.start.localeCompare(b.start));
  const map = new Map<string, { tone: string; label: string }>();
  const label = (n: string) => {
    const s = n.replace(/^ca\s+/i, "").trim() || n;
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  short.forEach((t, i) => map.set(t.id, { tone: SHORT_TONES[i % SHORT_TONES.length], label: label(t.name) }));
  templates.filter((t) => minutes(t) >= 600).forEach((t) => map.set(t.id, { tone: LONG_TONE, label: label(t.name) }));
  return map;
}

export function WeekGrid({ days, today, templates, rows, week, leaves, meId, dayHref, editable }: {
  days: string[]; today: string; templates: Tpl[]; rows: Emp[]; week: Sch[]; leaves: Leave[]; meId: string; dayHref: (d: string) => string; editable?: boolean;
}) {
  const st = shiftStyles(templates);
  const legend = [...templates].sort((a, b) => Number(minutes(a) >= 600) - Number(minutes(b) >= 600) || a.start.localeCompare(b.start));
  const onLeave = (id: string, d: string) => leaves.some((l) => l.employeeId === id && l.from <= d && l.to >= d);
  const cols = "grid grid-cols-[64px_repeat(7,minmax(0,1fr))]";
  return (
    <div className="flex flex-col gap-3">
      {/* Chú thích màu */}
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {legend.map((t) => (
          <span key={t.id} className="t-caption inline-flex items-center gap-1.5">
            <span className={cx("t-title-xs rounded-md px-1.5 py-0.5", st.get(t.id)?.tone)}>{st.get(t.id)?.label}</span>
            <span className="tabular text-ink-2">{t.start}–{t.end}</span>
          </span>
        ))}
        <span className="t-caption inline-flex items-center gap-1.5"><span className="t-title-xs rounded-md bg-subtle px-1.5 py-0.5 text-ink-3">Nghỉ</span><span className="text-ink-2">nghỉ phép</span></span>
      </div>

      {(() => { const grid = (
      <div className="overflow-clip rounded-[24px] bg-surface shadow-[var(--shadow-low)]" role="table" aria-label="Lịch làm cả tuần">
        {/* Hàng ngày */}
        <div className={cx(cols, "sticky top-0 z-10 border-b border-line-soft bg-surface/95 backdrop-blur")} role="row">
          <span className="t-caption px-2 py-2.5 text-ink-2" role="columnheader">Tên</span>
          {days.map((d) => (
            <Link key={d} href={dayHref(d)} role="columnheader" className={cx("flex flex-col items-center py-2", d === today && "bg-yellow-soft")}>
              <span className={cx("t-title-xs", d === today ? "text-red" : "text-ink-2")}>{weekdayShort(d)}</span>
              <span className={cx("t-title-sm tabular", d === today && "text-red")}>{d.slice(8)}</span>
            </Link>
          ))}
        </div>

        {rows.map((e) => {
          const mine = e.id === meId;
          return (
            <div key={e.id} className={cx(cols, "border-b border-line-soft last:border-0", mine && "bg-yellow-soft/60")} role="row">
              <div className="min-w-0 px-2 py-2" role="rowheader">
                <p className="t-title-xs line-clamp-2 break-words leading-[14px]">{shortName(e.name)}</p>
                <p className={cx("truncate text-[10px] leading-4", mine ? "font-semibold text-yellow-ink" : "text-ink-2")}>{mine ? `Bạn${e.position ? ` · ${e.position}` : ""}` : e.position}</p>
              </div>
              {days.map((d) => {
                const cell = week.filter((s) => s.employeeId === e.id && s.date === d);
                const aria = `${e.name}, ${weekdayShort(d)} ${d.slice(8)}: ${cell.length ? cell.map((s) => `${st.get(s.templateId ?? "")?.label ?? "Ca"} ${hhmm(s.startsAt)}–${hhmm(s.endsAt)}`).join(", ") : onLeave(e.id, d) ? "nghỉ phép" : "không có ca"}`;
                const content = (<>
                    {cell.map((s) => {
                      const sty = st.get(s.templateId ?? "");
                      return (
                        <span key={s.id} title={`${hhmm(s.startsAt)}–${hhmm(s.endsAt)}${s.status === "registered" ? " · chờ duyệt" : ""}`}
                          className={cx("block truncate rounded-md py-1 text-center text-[10.5px] font-semibold leading-3", sty?.tone ?? "bg-subtle text-ink", s.status === "registered" && "opacity-60 outline-1 outline-dashed outline-ink")}>
                          {sty?.label ?? hhmm(s.startsAt)}
                        </span>
                      );
                    })}
                    {!cell.length && (onLeave(e.id, d)
                      ? <span className="block rounded-md bg-subtle py-1 text-center text-[10.5px] font-semibold leading-3 text-ink-3">Nghỉ</span>
                      : <span className="block text-center text-[11px] leading-3 text-line">·</span>)}
                  </>);
                const cls = cx("flex min-w-0 flex-col justify-center gap-0.5 px-0.5 py-1.5", d === today && "bg-yellow-soft/50");
                return editable ? (
                  <EditCell key={d} employeeId={e.id} name={e.name} date={d} dayText={`${weekdayShort(d)} ${d.slice(8)}/${d.slice(5, 7)}`} current={cell.map((s) => s.templateId)} className={cls}>{content}</EditCell>
                ) : (
                  <Link key={d} href={dayHref(d)} role="cell" aria-label={aria} className={cls}>{content}</Link>
                );
              })}
            </div>
          );
        })}

        {/* Tổng số người mỗi ngày */}
        <div className={cx(cols, "border-t border-line-soft bg-muted")} role="row">
          <span className="t-caption px-2 py-2 text-ink-2">Số người</span>
          {days.map((d) => (
            <span key={d} className="t-title-xs flex items-center justify-center tabular">{new Set(week.filter((s) => s.date === d && s.status === "approved").map((s) => s.employeeId)).size}</span>
          ))}
        </div>
      </div>
      ); return editable ? <WeekEditor options={legend.map((t) => ({ id: t.id, label: st.get(t.id)?.label ?? t.name, tone: st.get(t.id)?.tone ?? "", time: `${t.start}–${t.end}` }))}>{grid}</WeekEditor> : grid; })()}
      <p className="t-caption text-center text-ink-3">{editable ? `Bấm vào ô để chọn ca (${legend.map((t) => st.get(t.id)?.label ?? t.name).join(" / ")} / Nghỉ) · ô viền nét đứt là ca chờ duyệt` : "Bấm vào một ô để xem ca ngày đó"}</p>
    </div>
  );
}
