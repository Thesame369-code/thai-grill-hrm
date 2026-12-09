import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton, ConfirmButton } from "@/components/client";
import { Icon } from "@/components/icons";
import { PayBreakdown, PayHero, ShiftsLink, monthLabel } from "@/components/payslip";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, buttonClass, ButtonLink, Note, Pill, ProgressBar, SectionTitle, Timeline } from "@/components/ui";
import { cancelDispute, confirmPayslip } from "@/lib/actions/payslip";
import { ddmm, ddmmyyyy, stamp, vnd } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { estimateView, payslipById } from "@/lib/server/payslip-data";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Phiếu lương" };

export default async function PayslipDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nv?: string; m?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const me = await requireMe();
  const v = id === "tam-tinh" ? await estimateView(me, sp.nv, sp.m) : await payslipById(id, me);
  if (!v) notFound();
  const mine = v.employeeId === me.id;
  const back = mine ? "/phieu-luong" : "/chu-quan/bang-luong";
  const q = id === "tam-tinh" && !mine ? `?nv=${v.employeeId}&m=${v.periodStart.slice(0, 7)}` : "";
  const title = `Phiếu lương T${monthLabel(v.periodStart)}`;

  // ─── Đã xác nhận / đã trả (06.4) ───
  if ((v.status === "confirmed" || v.status === "paid") && mine) {
    const { data: emp } = await admin().from("employees").select("bank_name, bank_account").eq("id", me.id).single();
    return (
      <Page footer={<><Link href={`/phieu-luong/${v.id}/in`} className={buttonClass("primary", "lg", true)}>Tải phiếu lương (PDF)</Link><Link href="/phieu-luong" className={buttonClass("ghost", "lg", true)}>Về danh sách</Link></>}>
        <BrandBand variant="soft" height={150}>
          <TopBar back={back} title={title} />
          <div className="flex flex-col items-center rounded-[28px] bg-surface p-6 text-center shadow-[var(--shadow-low)]">
            <span className="inline-flex size-16 items-center justify-center rounded-full border-[5px] border-yellow text-green"><Icon name="check" size={26} strokeWidth={2.4} /></span>
            <h1 className="t-heading-sm mt-3">{v.status === "paid" ? "Bạn đã nhận lương" : "Bạn đã xác nhận phiếu lương"}</h1>
            <p className="t-caption text-ink-2">Lúc {stamp(v.paidAt ?? v.confirmedAt)}</p>
            <p className="t-display-xs tabular mt-2">{vnd(v.net)}</p>
            <Pill tone={v.status === "paid" ? "positive" : "info"} icon="check" className="mt-1">{v.status === "paid" ? "Đã nhận tiền" : "Đã xác nhận"}</Pill>
          </div>
        </BrandBand>
        <div className="mt-4 flex flex-col gap-4 px-4">
          <SectionTitle>Tiến trình</SectionTitle>
          <div className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
            <Timeline items={[
              { title: "Chốt công", sub: v.lockedAt ? stamp(v.lockedAt) : ddmm(v.periodEnd), state: "done" },
              { title: "Gửi phiếu lương", sub: stamp(v.sentAt), state: "done" },
              { title: "Bạn xác nhận", sub: stamp(v.confirmedAt), state: "done" },
              { title: "Chi trả", sub: v.paidAt ? stamp(v.paidAt) : v.payoutExpected ? `Dự kiến ${ddmmyyyy(v.payoutExpected)}` : "Chủ quán sẽ báo ngày trả", state: v.status === "paid" ? "done" : "current" },
            ]} />
          </div>
          <div className="flex items-center gap-3 rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-green-soft text-green"><Icon name="money" size={20} /></span>
            <span className="flex-1"><span className="t-title-sm block">Chuyển khoản · {emp?.bank_name ?? "Chưa có tài khoản"}</span><span className="t-caption text-ink-2">{me.fullName}{emp?.bank_account ? ` · •••• ${emp.bank_account.slice(-4)}` : ""}</span></span>
            <Link href="/toi" className="t-title-sm text-red">Đổi</Link>
          </div>
          <ShiftsLink href={`/phieu-luong/${v.id}/cong`} count={v.workedShifts} />
          <PayBreakdown v={v} />
        </div>
      </Page>
    );
  }

  // ─── Đang xem xét sai sót (06.5) ───
  if (v.status === "disputed") {
    const { data: d } = await admin().from("payslip_disputes").select("*, resolver:resolved_by(full_name)").eq("payslip_id", v.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    return (
      <Page footer={mine ? <><button disabled className={buttonClass("primary", "lg", true)}>Chờ chủ quán cập nhật phiếu</button><ConfirmButton label="Huỷ báo sai sót" variant="ghost" title="Huỷ báo sai sót?" body="Phiếu lương sẽ trở về trạng thái chờ bạn xác nhận." confirmLabel="Huỷ báo sai sót" cancelLabel="Giữ lại" action={cancelDispute} args={[v.id]} /></> : undefined}>
        <BrandBand variant="soft" height={150}>
          <TopBar back={back} title={title} />
          <Note tone="amber" title={`Bạn đã báo sai sót · ${stamp(d?.created_at)}`}>Chủ quán đang xem xét. Phiếu sẽ được cập nhật và gửi lại để bạn xác nhận.</Note>
        </BrandBand>
        <div className="mt-4 flex flex-col gap-4 px-4">
          <div className="rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
            <div className="flex items-center"><p className="t-title-sm flex-1 text-ink-2">Thực lĩnh (tạm tính)</p><Pill tone="warning" icon="alert">Đang xem xét</Pill></div>
            <p className="t-display-xs tabular mt-1">{vnd(v.net)}</p>
            <div className="mt-2 flex items-center gap-2"><ProgressBar value={d?.response ? 100 : 66} /><span className="t-caption shrink-0 text-ink-2">Bước {d?.response ? 3 : 2}/3</span></div>
          </div>
          <SectionTitle>Trao đổi</SectionTitle>
          {d && (
            <div className="flex flex-col gap-3">
              <div className="ml-10 rounded-[20px] rounded-tr-[4px] border-[1.5px] border-yellow-line bg-yellow-soft p-3">
                <div className="mb-1 flex items-center gap-2"><Avatar name={v.employeeName} size={22} /><span className="t-title-xs">Bạn</span><span className="t-caption text-ink-2">{stamp(d.created_at)}</span></div>
                <Pill tone="negative" icon="clock">{d.category}</Pill>
                <p className="t-body mt-1">{d.description}</p>
              </div>
              {d.response ? (
                <div className="mr-10 rounded-[20px] rounded-tl-[4px] bg-surface p-3 shadow-[var(--shadow-low)]">
                  <div className="mb-1 flex items-center gap-2"><Avatar name={(d as any).resolver?.full_name ?? "Chủ quán"} size={22} /><span className="t-title-xs">{(d as any).resolver?.full_name ?? "Chủ quán"}</span><span className="t-caption text-ink-2">{stamp(d.resolved_at)}</span></div>
                  <p className="t-body">{d.response}</p>
                </div>
              ) : (
                <p className="t-caption text-center text-ink-2">Chưa có phản hồi · thường trong 24 giờ</p>
              )}
            </div>
          )}
          <PayBreakdown v={v} />
        </div>
      </Page>
    );
  }

  // ─── Chờ xác nhận (06.1) / tạm tính / xem bởi chủ quán ───
  const canAct = mine && v.status === "sent";
  return (
    <Page footer={canAct ? <><ActionButton action={confirmPayslip} args={[v.id]} variant="primary" size="lg" full>Xác nhận phiếu lương</ActionButton><DisputeSheetWrap id={v.id!} /></> : undefined}>
      <BrandBand variant="soft" height={150}>
        <TopBar back={back} title={v.status === "estimate" ? `Tạm tính T${monthLabel(v.periodStart)}` : title} />
        <PayHero v={v} />
      </BrandBand>
      <div className="mt-4 flex flex-col gap-4 px-4">
        {v.status === "estimate" && <Note>Số liệu tạm tính từ chấm công đến hôm nay. {v.payType === "hourly" ? "Lương giờ tính theo giờ chấm thực tế, kể cả ở lại sau ca." : "Tăng ca chỉ được cộng khi đã duyệt."} Phiếu chính thức sẽ gửi sau khi chủ quán chốt kỳ.</Note>}
        <ShiftsLink href={`/phieu-luong/${id}/cong${q}`} count={v.workedShifts} />
        <PayBreakdown v={v} />
        {!mine && id === "tam-tinh" && <ButtonLink href={`/quan-ly/bang-cong?m=${v.periodStart.slice(0, 7)}&nv=${v.employeeId}`} variant="outline" full>Xem / sửa giờ từng ngày</ButtonLink>}
        {!mine && <ButtonLink href={back} variant="outline" full>Quay lại bảng lương</ButtonLink>}
      </div>
    </Page>
  );
}

import { DisputeSheet as DisputeSheetWrap } from "./dispute-sheet";
