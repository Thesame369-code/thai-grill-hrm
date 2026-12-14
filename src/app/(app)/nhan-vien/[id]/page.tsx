import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/client";
import { Icon } from "@/components/icons";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, ButtonLink, KV, Pill, SectionTitle } from "@/components/ui";
import { reactivateEmployee, unlockEmployee } from "@/lib/actions/staff";
import { ddmmyyyy, minutesLabel, PAY_TYPE_LABEL, ROLE_LABEL, vnd } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { estimateFor } from "@/lib/server/payslip-data";
import { admin } from "@/lib/supabase/admin";
import { DeleteButton, LockSheet, ResetPasswordButton, TerminateSheet } from "./staff-actions";

export const metadata: Metadata = { title: "Hồ sơ nhân viên" };

export default async function EmployeeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMe(["owner", "manager"]);
  const db = admin();
  const today = todayVN();
  const { data: e } = await db.from("employees").select("*, positions(name)").eq("id", id).single();
  if (!e) notFound();
  const canEdit = me.role === "owner" || e.role === "staff";
  const locked = !!e.locked_at;
  const manageAccount = canEdit && e.id !== me.id;
  const { data: locker } = locked && e.locked_by ? await db.from("employees").select("full_name").eq("id", e.locked_by).maybeSingle() : { data: null };
  const [{ count: future }, est, { data: rateRows }] = await Promise.all([
    db.from("schedules").select("id", { count: "exact", head: true }).eq("employee_id", id).eq("status", "approved").gt("work_date", today),
    e.role !== "owner" && e.status === "active" ? estimateFor(id, me.branchId) : Promise.resolve(null),
    db.from("pay_rates").select("id, effective_from, pay_type, hourly_rate, shift_rate, monthly_salary").eq("employee_id", id).order("effective_from", { ascending: false }).limit(12),
  ]);
  const pay = e.pay_type === "per_shift" ? `${vnd(e.shift_rate)} / ca (${Number(e.standard_shift_hours)} giờ) = ${vnd(Math.round(e.shift_rate / Number(e.standard_shift_hours)))}/giờ` : e.pay_type === "hourly" ? `${vnd(e.hourly_rate)} / giờ` : `${vnd(e.monthly_salary)} / tháng`;
  return (
    <Page footer={canEdit && e.id !== me.id ? (e.status !== "active" ? <ActionButton action={reactivateEmployee} args={[id]} variant="primary" size="lg" full>Cho đi làm lại</ActionButton> : locked ? <ActionButton action={unlockEmployee} args={[id]} variant="primary" size="lg" full>Mở khoá tài khoản</ActionButton> : <><ButtonLink href={`/nhan-vien/${id}/sua`} variant="primary" full>Sửa hồ sơ</ButtonLink><TerminateSheet id={id} name={e.full_name} futureShifts={future ?? 0} today={today} /></>) : undefined}>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/nhan-vien" title="Hồ sơ nhân viên" right={canEdit ? <Link href={`/nhan-vien/${id}/sua`} aria-label="Sửa" className="inline-flex size-10 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]"><Icon name="pencil" size={18} /></Link> : undefined} />
        <div className="flex items-center gap-3 rounded-[28px] bg-surface p-4 shadow-[var(--shadow-low)]">
          <Avatar name={e.full_name} size={56} tone={e.status === "active" ? "red" : "soft"} />
          <div className="min-w-0 flex-1">
            <p className="t-heading-sm truncate">{e.full_name}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Pill tone="yellow" dot>{e.positions?.name ?? ROLE_LABEL[e.role]}</Pill>
              {e.status !== "active" ? <Pill tone="negative" dot>Đã nghỉ{e.last_working_day ? ` từ ${ddmmyyyy(e.last_working_day)}` : ""}</Pill> : locked ? <Pill tone="negative" icon="lock">Tạm ngưng</Pill> : <Pill tone="positive" dot>Đang làm</Pill>}
            </div>
          </div>
        </div>
      </BrandBand>
      <div className="mt-4 flex flex-col gap-4 px-4">
        {locked && (
          <div className="flex items-start gap-3 rounded-[24px] bg-red-soft p-4">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-red text-white"><Icon name="lock" size={18} /></span>
            <div className="min-w-0"><p className="t-title-sm">Tài khoản đang bị khoá</p><p className="t-caption text-ink-2">{e.locked_reason ? `${e.locked_reason} · ` : ""}{locker?.full_name ? `${locker.full_name} khoá ` : "Khoá "}ngày {ddmmyyyy(e.locked_at)}. Không đăng nhập được; lịch ca và lương vẫn giữ.</p></div>
          </div>
        )}
        {est && (
          <div className="grid grid-cols-3 gap-2">
            {[[String(est.workedShifts), "ca tháng này"], [minutesLabel(est.totalRegularMinutes), "giờ làm"], [String(est.lateCount), "lần trễ"]].map(([a, b]) => (
              <div key={b} className="rounded-[20px] bg-surface p-3 shadow-[var(--shadow-low)]"><p className="t-heading-sm tabular">{a}</p><p className="t-caption text-ink-2">{b}</p></div>
            ))}
          </div>
        )}
        <div className="rounded-[28px] bg-surface px-4 shadow-[var(--shadow-low)]">
          <KV label="Mã nhân viên">{e.code}</KV>
          <KV label="Số điện thoại">{formatPhone(e.phone)}</KV>
          <KV label="Vai trò">{ROLE_LABEL[e.role]}</KV>
          <KV label="Lương">{PAY_TYPE_LABEL[e.pay_type]}</KV>
          <KV label="Mức lương">{pay}</KV>
          <KV label="Ngày vào làm">{e.hired_on ? ddmmyyyy(e.hired_on) : "—"}</KV>
          <KV label="Tài khoản nhận lương">{e.bank_account ? `${e.bank_name} · •••• ${e.bank_account.slice(-4)}` : "Chưa có"}</KV>
          <KV label="Đồng ý ảnh selfie" last>{e.photo_consent_at ? `Từ ${ddmmyyyy(e.photo_consent_at)}` : "Chưa đồng ý"}</KV>
        </div>
        {(rateRows ?? []).length > 1 && (
          <div className="flex flex-col gap-2">
            <SectionTitle>Lịch sử lương</SectionTitle>
            <div className="rounded-[24px] bg-surface px-4 shadow-[var(--shadow-low)]">
              {(rateRows ?? []).map((r: any, i: number, all: any[]) => {
                const amount = r.pay_type === "hourly" ? `${vnd(r.hourly_rate)}/giờ` : r.pay_type === "per_shift" ? `${vnd(r.shift_rate)}/ca` : `${vnd(r.monthly_salary)}/tháng`;
                const current = r.effective_from <= today && !all.some((x) => x.effective_from <= today && x.effective_from > r.effective_from);
                return (
                  <div key={r.id} className={`flex items-center justify-between py-3 ${i < all.length - 1 ? "border-b border-line-soft" : ""}`}>
                    <span className="t-caption text-ink-2">{r.effective_from === "2000-01-01" ? "Mức ban đầu" : `Từ ${ddmmyyyy(r.effective_from)}`}</span>
                    <span className="flex items-center gap-2">
                      <span className={`t-title-sm tabular ${current ? "" : "text-ink-2"}`}>{amount}</span>
                      {current ? <Pill tone="positive">Đang áp dụng</Pill> : r.effective_from > today ? <Pill tone="warning">Sắp áp dụng</Pill> : null}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {est && (
          <>
            <SectionTitle right={<Link href={`/chu-quan/bang-luong?nv=${id}`} className="t-title-sm text-red">Bảng lương</Link>}>Tạm tính tháng này</SectionTitle>
            <div className="flex items-center justify-between rounded-[24px] bg-yellow p-4"><span className="t-title-sm">Thực lĩnh tạm tính</span><span className="t-heading tabular">{vnd(est.net)}</span></div>
          </>
        )}
        {manageAccount && (
          <div className="flex flex-col gap-2">
            <SectionTitle>Tài khoản</SectionTitle>
            {e.status === "active" && !locked && <ResetPasswordButton id={id} />}
            {e.role !== "owner" && e.status === "active" && !locked && <LockSheet id={id} name={e.full_name} />}
            {e.role !== "owner" && <DeleteButton id={id} name={e.full_name} />}
          </div>
        )}
        {future ? <p className="t-caption text-center text-ink-2">{future} ca đã xếp sắp tới</p> : null}
      </div>
    </Page>
  );
}
