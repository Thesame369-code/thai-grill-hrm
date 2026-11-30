import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit, TextArea } from "@/components/client";
import { Icon } from "@/components/icons";
import { BrandBand, Page, StickyFooter, TopBar } from "@/components/shell";
import { ChoiceChips, EmptyState, Note, Pill } from "@/components/ui";
import { requestMissedPunch } from "@/lib/actions/attendance";
import { ddmm, hhmm } from "@/lib/format";
import { addDays, todayVN, weekdayLong } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { attendanceHistory } from "@/lib/server/history-data";
import { TimeBoxes } from "./time-boxes";

export const metadata: Metadata = { title: "Chấm công bù" };

export default async function MissedPunch({ searchParams }: { searchParams: Promise<{ ca?: string; loai?: string }> }) {
  const me = await requireMe();
  const q = await searchParams;
  const today = todayVN();
  const rows = await attendanceHistory(me.id, addDays(today, -7), today);
  const fixable = rows.filter((r) => ["missing_out", "absent", "missing_in"].includes(r.state) || (r.state === "in_progress" && q.ca === r.shift.id));
  const pick = q.ca ? rows.find((r) => r.shift.id === q.ca) : fixable.length === 1 ? fixable[0] : null;

  if (!pick) {
    return (
      <Page>
        <BrandBand variant="soft" height={120}><TopBar back="/cham-cong/lich-su" title="Chấm công bù" /></BrandBand>
        <div className="flex flex-col gap-2.5 px-4 pb-[120px] pt-2">
          {fixable.length === 0 ? (
            <EmptyState icon="checkCircle" title="Không có ca nào thiếu giờ">Các ca 7 ngày qua đã chấm công đầy đủ.</EmptyState>
          ) : (
            <>
              <p className="t-title-sm text-ink-2">Chọn ca cần chấm bù (7 ngày gần nhất)</p>
              {fixable.map((r) => (
                <Link key={r.shift.id} href={`/cham-cong/bu?ca=${r.shift.id}`} className="flex items-center gap-3 rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
                  <div className="min-w-0 flex-1"><p className="t-title-sm">{weekdayLong(r.shift.work_date)} {ddmm(r.shift.work_date)} · {r.shift.shift_templates?.name}</p><p className="t-caption text-ink-2 tabular">{hhmm(r.shift.starts_at)}–{hhmm(r.shift.ends_at)} · Vào {r.att?.check_in ? hhmm(r.att.check_in) : "--:--"} · Ra --:--</p></div>
                  <Pill tone="negative" dot>{r.att?.check_in ? "Thiếu giờ ra" : "Thiếu giờ vào"}</Pill>
                </Link>
              ))}
            </>
          )}
          <Note icon="info">Chỉ gửi bù được cho ca trong 7 ngày gần nhất. Ca cũ hơn, hãy báo trực tiếp quản lý.</Note>
        </div>
      </Page>
    );
  }

  const { shift, att, fix } = pick;
  const kind = att?.check_in ? "check_out" : "check_in";
  const def = kind === "check_out" ? hhmm(shift.ends_at) : hhmm(shift.starts_at);
  const name = shift.shift_templates?.name ?? "Ca";
  return (
    <Page>
      <BrandBand variant="soft" height={120}><TopBar back="/cham-cong/lich-su" title="Chấm công bù" sub={`${name} · ${weekdayLong(shift.work_date)} ${ddmm(shift.work_date)}`} /></BrandBand>
      {fix?.status === "pending" ? (
        <div className="px-4 pt-2"><Note tone="amber" icon="clock" title="Ca này đã có yêu cầu bù đang chờ duyệt">Gửi lúc {hhmm(fix.created_at)} {ddmm(fix.created_at)} · {fix.kind === "check_out" ? "giờ ra" : "giờ vào"} {hhmm(fix.requested_at)}</Note></div>
      ) : (
        <ActionForm action={requestMissedPunch} className="flex flex-col gap-4 px-4 pb-[140px] pt-2">
          <input type="hidden" name="scheduleId" value={shift.id} />
          <input type="hidden" name="kind" value={kind} />
          <div className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className={`rounded-[20px] p-3 ${kind === "check_in" ? "bg-red-soft ring-[1.5px] ring-red/30" : "bg-subtle"}`}><p className="t-caption text-ink-2">Giờ vào</p><p className={`t-heading tabular ${kind === "check_in" ? "text-red" : ""}`}>{att?.check_in ? hhmm(att.check_in) : "--:--"}</p><p className="t-caption text-ink-2">{att?.check_in ? "Đã chấm" : "Cần bù"}</p></div>
              <div className={`rounded-[20px] p-3 ${kind === "check_out" ? "bg-red-soft ring-[1.5px] ring-red/30" : "bg-subtle"}`}><p className="t-caption text-ink-2">Giờ ra</p><p className={`t-heading tabular ${kind === "check_out" ? "text-red" : "text-ink-3"}`}>--:--</p><p className="t-caption text-ink-2">{kind === "check_out" ? "Cần bù" : "Sau khi bù giờ vào"}</p></div>
            </div>
            <p className="t-caption mt-3 text-center text-ink-2">Lịch ca: <span className="tabular">{hhmm(shift.starts_at)} – {hhmm(shift.ends_at)}</span></p>
          </div>
          <div>
            <p className="t-title-sm mb-2 flex items-center gap-1.5"><Icon name="clock" size={16} />{kind === "check_out" ? "Giờ bạn thực sự ra ca" : "Giờ bạn thực sự vào ca"}</p>
            <TimeBoxes def={def} />
          </div>
          <div>
            <p className="t-title-sm mb-2">Lý do</p>
            <ChoiceChips name="preset" options={["Quên bấm ra ca", "Điện thoại hết pin", "App lỗi / mất mạng", "Khác"].map((v) => ({ value: v, label: v }))} />
          </div>
          <TextArea name="reason" label="Mô tả" required min={10} max={200} placeholder="vd. Đông khách tới 23:15, dọn xong quên bấm ra ca" />
          <Note>Quản lý ca sẽ đối chiếu với camera / nhân viên cùng ca. Giờ được duyệt mới được tính lương.</Note>
          <StickyFooter><Submit>Gửi yêu cầu bù</Submit></StickyFooter>
        </ActionForm>
      )}
    </Page>
  );
}
