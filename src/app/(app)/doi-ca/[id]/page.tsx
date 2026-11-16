import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/client";
import { Icon } from "@/components/icons";
import { BrandBand, Page, StickyFooter, TopBar } from "@/components/shell";
import { Avatar, ButtonLink, Card, Note, Pill, Timeline } from "@/components/ui";
import { cancelSwap, respondSwap } from "@/lib/actions/requests";
import { ddmm, hhmm, shortName, stamp } from "@/lib/format";
import { weekdayLong } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { SWAP_STATUS } from "@/lib/server/requests-data";
import { admin } from "@/lib/supabase/admin";
import { RespondButtons } from "./respond";

export const metadata: Metadata = { title: "Yêu cầu đổi ca" };

function Box({ s, who, label }: { s: any; who: string; label: string }) {
  return (
    <div className="min-w-0 flex-1 rounded-[20px] bg-surface p-3 shadow-[var(--shadow-low)]">
      <p className="t-caption text-ink-2">{label}</p>
      <p className="t-title-sm">{weekdayLong(s.work_date)} {ddmm(s.work_date)}</p>
      <p className="t-caption text-ink-2">{s.shift_templates?.name} · <span className="tabular">{hhmm(s.starts_at)}–{hhmm(s.ends_at)}</span></p>
      <p className="t-title-xs mt-1.5 flex items-center gap-1.5"><Avatar name={who} size={20} /><span className="truncate">{shortName(who)}</span></p>
    </div>
  );
}

export default async function SwapDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMe();
  const { id } = await params;
  const { data: r } = await admin()
    .from("swap_requests")
    .select("*, requester:employees!swap_requests_requester_id_fkey(full_name), target:employees!swap_requests_target_employee_id_fkey(full_name), a:schedules!swap_requests_requester_schedule_id_fkey(work_date, starts_at, ends_at, shift_templates(name)), b:schedules!swap_requests_target_schedule_id_fkey(work_date, starts_at, ends_at, shift_templates(name))")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();
  const x = r as any;
  const isReq = x.requester_id === me.id, isTarget = x.target_employee_id === me.id;
  if (!isReq && !isTarget && me.role === "staff") notFound();
  const swap = !!x.b;
  const st = SWAP_STATUS[x.status];
  const reqName = x.requester.full_name as string, tgtName = x.target.full_name as string;
  const other = isReq ? tgtName : reqName;

  const steps = [
    { title: "Gửi yêu cầu", sub: stamp(x.created_at), state: "done" as const },
    { title: `${shortName(tgtName)} ${x.status === "declined" ? "từ chối" : "đồng ý"}`, sub: x.target_responded_at ? stamp(x.target_responded_at) : "Đang chờ trả lời", state: x.status === "declined" ? ("failed" as const) : x.target_responded_at ? ("done" as const) : x.status === "pending_target" ? ("current" as const) : ("todo" as const) },
    { title: x.status === "rejected" ? "Quản lý không duyệt" : "Quản lý duyệt", sub: x.decided_at ? stamp(x.decided_at) : x.status === "pending_manager" ? "Đang chờ" : "—", state: x.status === "approved" ? ("done" as const) : x.status === "rejected" ? ("failed" as const) : x.status === "pending_manager" ? ("current" as const) : ("todo" as const) },
  ];

  const header = x.status === "approved" ? { tone: "green", icon: "check", title: "Đổi ca thành công", sub: "Lịch của hai bạn đã được cập nhật" }
    : x.status === "declined" ? { tone: "red", icon: "close", title: `${shortName(tgtName)} từ chối`, sub: x.target_note ? `“${x.target_note}”` : "Bạn có thể mời người khác" }
    : x.status === "rejected" ? { tone: "red", icon: "close", title: "Quản lý không duyệt", sub: x.decision_note ?? "Ca giữ nguyên như lịch cũ" }
    : x.status === "cancelled" ? { tone: "neutral", icon: "close", title: "Yêu cầu đã huỷ", sub: "Lịch giữ nguyên" }
    : null;

  return (
    <Page>
      <BrandBand variant="soft" height={140}>
        <TopBar back="/don-tu" title={swap ? "Đổi ca" : "Nhường ca"} right={<Pill tone={isTarget && x.status === "pending_target" ? "accent" : st.tone} dot>{isTarget && x.status === "pending_target" ? "Chờ bạn" : st.label}</Pill>} />
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[140px] pt-2">
        {isTarget && x.status === "pending_target" ? (
          <div className="flex flex-col items-center text-center">
            <Avatar name={reqName} size={64} />
            <p className="t-heading-sm mt-2">{shortName(reqName)} muốn {swap ? "đổi ca" : "nhường ca"} với bạn</p>
            {x.message && <p className="t-body mt-1 text-ink-2">“{x.message}”</p>}
          </div>
        ) : header ? (
          <div className={`flex items-center gap-3 rounded-[28px] p-4 ${header.tone === "green" ? "bg-green-soft" : header.tone === "red" ? "bg-red-soft" : "bg-subtle"}`}>
            <span className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-white ${header.tone === "green" ? "bg-green" : header.tone === "red" ? "bg-red" : "bg-ink-2"}`}><Icon name={header.icon as any} size={20} /></span>
            <div className="min-w-0"><p className="t-title">{header.title}</p><p className="t-caption text-ink-2">{header.sub}</p></div>
          </div>
        ) : null}

        <div className="rounded-[28px] bg-yellow-soft p-3">
          <div className="flex items-center gap-2">
            <Box s={x.a} who={reqName} label={isTarget ? "Bạn nhận ca" : "Ca của bạn"} />
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-yellow"><Icon name={swap ? "swap" : "arrowRight"} size={18} /></span>
            {swap ? <Box s={x.b} who={tgtName} label={isTarget ? "Bạn đưa ca" : "Ca bạn nhận"} /> : (
              <div className="flex min-w-0 flex-1 flex-col items-center rounded-[20px] bg-surface p-3 shadow-[var(--shadow-low)]"><Avatar name={tgtName} size={40} /><p className="t-title-sm mt-1 truncate">{shortName(tgtName)}</p><p className="t-caption text-ink-2">nhận ca</p></div>
            )}
          </div>
        </div>

        {isReq && x.message && <Card><p className="t-caption text-ink-2">Lời nhắn của bạn</p><p className="t-body">“{x.message}”</p></Card>}
        <Card><p className="t-title-sm mb-2">Tiến trình</p><Timeline items={steps} /></Card>

        {x.status === "pending_target" && isTarget && <Note>Sau khi bạn đồng ý, quản lý ca sẽ duyệt. Lịch chỉ thay đổi khi được duyệt.</Note>}
        {x.status === "pending_target" && isReq && <Note tone="amber">Đang chờ {shortName(other)} trả lời. Trong lúc chờ, bạn vẫn đi ca theo lịch hiện tại.</Note>}
        {x.status === "pending_manager" && <Note tone="amber">{shortName(tgtName)} đã đồng ý. Đang chờ quản lý ca duyệt — thường trong vài giờ.</Note>}
        {x.decision_note && x.status === "approved" && <Card><p className="t-caption text-ink-2">Quản lý nhắn</p><p className="t-body">“{x.decision_note}”</p></Card>}
      </div>
      <StickyFooter>
        {isTarget && x.status === "pending_target" ? <RespondButtons id={x.id} respond={respondSwap} />
          : isReq && x.status.startsWith("pending") ? <ConfirmButton label="Huỷ yêu cầu" title="Huỷ yêu cầu đổi ca?" body={`${shortName(other)} sẽ không thấy lời mời này nữa.`} confirmLabel="Huỷ yêu cầu" action={cancelSwap} args={[x.id]} />
          : x.status === "declined" && isReq ? <div className="flex gap-2"><ButtonLink href="/ca-trong" variant="outline" full>Đăng ca trống</ButtonLink><ButtonLink href="/doi-ca" full>Mời người khác</ButtonLink></div>
          : <ButtonLink href={`/lich?d=${x.a.work_date}`} full>Xem lịch ca</ButtonLink>}
      </StickyFooter>
    </Page>
  );
}
