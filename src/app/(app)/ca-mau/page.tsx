import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { BrandBand, Page, PageTitle } from "@/components/shell";
import { cx, Pill, SectionTitle } from "@/components/ui";
import { minutesLabel, vnd } from "@/lib/format";
import { templateMinutes } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { TemplateSheet } from "./template-sheet";

export const metadata: Metadata = { title: "Ca mẫu" };
const TONES = [["bg-yellow", "bg-yellow-soft text-yellow-ink", "sun"], ["bg-yellow-line", "bg-yellow-soft text-ink", "clock"], ["bg-red", "bg-red-soft text-red", "flame"], ["bg-inverted", "bg-inverted text-yellow-bright", "moon"]] as const;

export default async function TemplatesPage() {
  const me = await requireMe(["owner", "manager"]);
  const { data } = await admin().from("shift_templates").select("*").eq("branch_id", me.branchId).order("active", { ascending: false }).order("start_time");
  const list = (data ?? []).map((t, i) => ({ ...t, start: t.start_time.slice(0, 5), end: t.end_time.slice(0, 5), tone: TONES[Math.min(3, Number(t.start_time.slice(0, 2)) >= 19 ? 3 : Number(t.start_time.slice(0, 2)) >= 15 ? 2 : templateMinutes({ startTime: t.start_time.slice(0, 5), endTime: t.end_time.slice(0, 5) }) > 540 ? 1 : 0)] }));
  const hours = ["06h", "09h", "12h", "15h", "18h", "21h", "00h", "03h"];
  const pos = (hm: string) => ((((Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))) - 360 + 1440) % 1440) / 1440) * 100;
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={250}>
        <PageTitle caption="Khung giờ dùng để xếp lịch" title="Ca mẫu" right={<TemplateSheet trigger={<>Thêm ca</>} />} />
        <div className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
          <div className="flex items-center"><p className="t-title-sm flex-1">Khung giờ trong ngày</p><Pill dot>{list.filter((t) => t.active).length} ca mẫu</Pill></div>
          <div className="mt-3 grid grid-cols-[64px_1fr] items-center gap-y-2.5">
            <span />
            <div className="t-caption flex justify-between text-ink-2">{hours.map((h) => <span key={h}>{h}</span>)}</div>
            {list.filter((t) => t.active).map((t) => {
              const s = pos(t.start), len = (templateMinutes({ startTime: t.start, endTime: t.end }) / 1440) * 100;
              return [
                <span key={t.id + "n"} className="t-title-xs truncate">{t.name}</span>,
                <div key={t.id + "b"} className="relative h-5 rounded-full bg-subtle"><span className={cx("absolute inset-y-0 rounded-full", t.tone[0])} style={{ left: `${s}%`, width: `${Math.min(len, 100 - s)}%` }} /></div>,
              ];
            })}
          </div>
        </div>
      </BrandBand>
      <div className="mt-4 flex flex-col gap-3 px-4">
        <SectionTitle>Danh sách ca mẫu</SectionTitle>
        {list.map((t) => {
          const mins = templateMinutes({ startTime: t.start, endTime: t.end }) - t.unpaid_break_minutes;
          return (
            <TemplateSheet
              key={t.id}
              variant="ghost"
              t={{ id: t.id, name: t.name, start: t.start, end: t.end, breakMin: t.unpaid_break_minutes, price: t.shift_rate, active: t.active }}
              trigger={
                <span className={cx("relative flex w-full items-center gap-3 overflow-hidden rounded-[28px] bg-surface p-4 pl-5 text-left shadow-[var(--shadow-low)]", !t.active && "opacity-50")}>
                  <span className={cx("absolute inset-y-0 left-0 w-1.5", t.tone[0])} />
                  <span className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-full", t.tone[1])}><Icon name={t.tone[2]} size={20} /></span>
                  <span className="min-w-0 flex-1"><span className="t-title block">{t.name}{!t.active && " · đã tắt"}</span><span className="t-body tabular text-ink-2">{t.start} – {t.end}</span></span>
                  <span className="flex flex-col items-end gap-1">
                    <Pill tone="info" icon="clock">{minutesLabel(mins)} tính công</Pill>
                    <span className="t-caption text-ink-2">{t.shift_rate ? `${vnd(t.shift_rate)}/ca` : t.unpaid_break_minutes ? `nghỉ ${t.unpaid_break_minutes}p` : t.end < t.start ? "Qua đêm" : ""}</span>
                  </span>
                  <Icon name="chevronRight" size={18} className="text-ink-2" />
                </span>
              }
            />
          );
        })}
      </div>
    </Page>
  );
}
