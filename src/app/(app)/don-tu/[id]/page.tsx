import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/client";
import { Icon } from "@/components/icons";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, ButtonLink, cx, KV, Note, Pill, Timeline } from "@/components/ui";
import { cancelLeave } from "@/lib/actions/requests";
import { ddmm, LEAVE_TYPE_LABEL, shortName, stamp } from "@/lib/format";
import { weekdayLong } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { LEAVE_STATUS } from "@/lib/server/requests-data";
import { leaveLeft } from "@/lib/server/schedule-data";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Chi tiết đơn" };

export default async function LeaveDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const id = raw.replace(/^nghi-/, "");
  const me = await requireMe();
  const db = admin();
  const { data: r } = await db.from("leave_requests").select("*, decider:employees!leave_requests_decided_by_fkey(full_name)").eq("id", id).maybeSingle();
  if (!r || (r.employee_id !== me.id && me.role === "staff")) notFound();
  const [{ data: shifts }, left] = await Promise.all([
    db.from("schedules").select("id, work_date, shift_templates(name)").eq("employee_id", r.employee_id).gte("work_date", r.from_date).lte("work_date", r.to_date).order("work_date"),
    leaveLeft(r.employee_id, me.annualLeaveDays),
  ]);
  const st = LEAVE_STATUS[r.status];
  const range = `${weekdayLong(r.from_date)} ${ddmm(r.from_date)}${r.to_date !== r.from_date ? ` – ${weekdayLong(r.to_date)} ${ddmm(r.to_date)}` : ""}`;
  const shiftNames = (shifts ?? []).map((s: any) => s.shift_templates?.name?.replace("Ca ", "ca ")).filter(Boolean);
  const decider = (r as any).decider?.full_name as string | undefined;
  const header = r.status === "approved" ? (
    <div className="flex flex-col items-center rounded-[28px] bg-green-soft p-5 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-green text-white"><Icon name="check" size={24} strokeWidth={2.4} /></span>
      <p className="t-heading-sm mt-2 text-green">Đơn nghỉ đã được duyệt</p>
      <p className="t-caption text-ink-2">{decider ? `${shortName(decider)} duyệt lúc ` : ""}{stamp(r.decided_at)}</p>
    </div>
  ) : r.status === "rejected" ? (
    <div className="flex flex-col items-center rounded-[28px] bg-red-subtle p-5 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-red text-white"><Icon name="close" size={24} strokeWidth={2.4} /></span>
      <p className="t-heading-sm mt-2 text-red">Đơn nghỉ bị từ chối</p>
      <p className="t-caption text-ink-2">{decider ? `${shortName(decider)} · ` : ""}{stamp(r.decided_at)}</p>
    </div>
  ) : null;
  return (
    <Page
      footer={
        r.employee_id === me.id && r.status === "pending" ? (
          <ConfirmButton label="Huỷ đơn" title="Huỷ đơn nghỉ này?" body={`Đơn nghỉ ${ddmm(r.from_date)}${r.to_date !== r.from_date ? ` – ${ddmm(r.to_date)}` : ""} sẽ bị huỷ và không thể khôi phục.${r.leave_type === "annual" ? ` Bạn vẫn giữ ${left + Number(r.days)} ngày phép năm.` : ""}`} confirmLabel="Huỷ đơn" action={cancelLeave} args={[r.id]} />
        ) : r.status === "rejected" && r.employee_id === me.id ? (
          <><ButtonLink href="/don-tu/nghi/moi" full>Tạo đơn với ngày khác</ButtonLink><ButtonLink href="/doi-ca" variant="outline" full>Đổi ca với đồng nghiệp</ButtonLink></>
        ) : r.status === "approved" ? <ButtonLink href={`/lich?d=${r.from_date}`} variant="outline" full>Xem lịch ca</ButtonLink> : undefined
      }
    >
      <BrandBand variant="soft" height={150}>
        <TopBar back="/don-tu" title="Chi tiết đơn" />
        {header}
      </BrandBand>
      <div className={cx("flex flex-col gap-4 px-4", header ? "mt-4" : "")}>
        {r.status === "rejected" && r.decision_note && (
          <div className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]"><p className="t-caption text-ink-2">Lý do từ chối</p><p className="t-body mt-1">“{r.decision_note}”</p></div>
        )}
        <div className="rounded-[28px] bg-surface px-4 pt-4 shadow-[var(--shadow-low)]">
          <div className="flex items-center gap-3 pb-2">
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-yellow-soft"><Icon name="leave" size={18} /></span>
            <div className="min-w-0 flex-1"><p className="t-title">{LEAVE_TYPE_LABEL[r.leave_type]}</p><p className="t-caption text-ink-2">{range}</p></div>
            <Pill tone={st.tone} dot>{st.label}</Pill>
          </div>
          <KV label="Số ngày">{Number(r.days)} ngày{shiftNames.length ? ` (${shiftNames.length} ${shiftNames[0]})` : ""}</KV>
          {r.leave_type === "annual" && <KV label={r.status === "approved" ? "Phép năm còn lại" : "Phép năm sau khi duyệt"}>{r.status === "rejected" || r.status === "cancelled" ? left : left}/{me.annualLeaveDays} ngày</KV>}
          <KV label="Lý do" last>{r.reason}</KV>
        </div>
        {r.status === "approved" && r.decision_note && decider && (
          <div className="flex gap-3 rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]"><Avatar name={decider} size={36} /><div><p className="t-title-sm">{shortName(decider)} · Quản lý</p><p className="t-body">“{r.decision_note}”</p></div></div>
        )}
        <div className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
          <p className="t-title mb-3">Tiến trình</p>
          <Timeline items={[
            { title: "Đã gửi đơn", sub: stamp(r.created_at), state: "done" },
            r.status === "pending" ? { title: "Quản lý xem xét", sub: "Thường trong 24 giờ", state: "current" } : r.status === "cancelled" ? { title: "Bạn đã huỷ đơn", state: "failed" } : { title: r.status === "approved" ? "Quản lý đã duyệt" : "Quản lý từ chối", sub: stamp(r.decided_at), state: r.status === "approved" ? "done" : "failed" },
            ...(r.status === "rejected" || r.status === "cancelled" ? [] : [{ title: "Cập nhật lịch ca", sub: r.status === "approved" ? `Đã gỡ ${shiftNames.length} ca khỏi lịch` : `Tự gỡ ${shiftNames.length} ca khỏi lịch khi được duyệt`, state: (r.status === "approved" ? "done" : "todo") as "done" | "todo" }]),
          ]} />
        </div>
        {r.status === "pending" && <Note>Bạn có thể huỷ đơn khi đơn còn ở trạng thái chờ duyệt.</Note>}
        {r.status === "rejected" && <Note title="Gợi ý">Bạn có thể tạo đơn với ngày khác, hoặc đổi ca với đồng nghiệp.</Note>}
      </div>
    </Page>
  );
}
