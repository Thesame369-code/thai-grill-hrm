import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { BrandBand, Page } from "@/components/shell";
import { Avatar, cx, Pill } from "@/components/ui";
import { ddmmyyyy, PAY_TYPE_LABEL, ROLE_LABEL, vnd } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { requireMe } from "@/lib/server/auth";
import { unreadCount } from "@/lib/server/queries";
import { leaveLeft } from "@/lib/server/schedule-data";
import { LogoutButton } from "./logout";

export const metadata: Metadata = { title: "Tôi" };

function Item({ href, icon, label, right, last }: { href: string; icon: IconName; label: string; right?: React.ReactNode; last?: boolean }) {
  return (
    <Link href={href} className={cx("flex items-center gap-3 px-4 py-3.5", !last && "border-b border-line-soft")}>
      <span className="inline-flex size-9 items-center justify-center rounded-full bg-subtle"><Icon name={icon} size={18} /></span>
      <span className="t-body flex-1">{label}</span>
      {right}
      <Icon name="chevronRight" size={18} className="text-ink-3" />
    </Link>
  );
}

export default async function Profile() {
  const me = await requireMe();
  const [unread, left] = await Promise.all([unreadCount(me.id), me.role === "owner" ? Promise.resolve(null) : leaveLeft(me.id, me.annualLeaveDays)]);
  const pay = me.payType === "per_shift" ? `${vnd(me.shiftRate)}/ca` : me.payType === "hourly" ? `${vnd(me.hourlyRate)}/giờ` : `${vnd(me.monthlySalary)}/tháng`;
  const staff = me.role === "staff";
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={250}>
        <div className="flex flex-col items-center pt-6 text-center">
          <Avatar name={me.fullName} size={76} tone="dark" />
          <h1 className="t-heading mt-3">{me.fullName}</h1>
          <p className="t-body text-ink/70">{me.positionName ?? ROLE_LABEL[me.role]} · {me.code}</p>
        </div>
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[120px] pt-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]"><p className="t-caption text-ink-2">{PAY_TYPE_LABEL[me.payType]}</p><p className="t-title tabular">{pay}</p></div>
          <div className="rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]"><p className="t-caption text-ink-2">Phép năm còn</p><p className="t-title tabular">{left == null ? "—" : `${left}/${me.annualLeaveDays} ngày`}</p></div>
        </div>
        <div className="overflow-hidden rounded-[24px] bg-surface shadow-[var(--shadow-low)]">
          <div className="flex items-center justify-between border-b border-line-soft px-4 py-3"><span className="t-caption text-ink-2">Số điện thoại</span><span className="t-title-sm tabular">{formatPhone(me.phone)}</span></div>
          <div className="flex items-center justify-between border-b border-line-soft px-4 py-3"><span className="t-caption text-ink-2">Ngày vào làm</span><span className="t-title-sm tabular">{me.hiredOn ? ddmmyyyy(me.hiredOn) : "—"}</span></div>
          <div className="flex items-center justify-between px-4 py-3"><span className="t-caption text-ink-2">Tài khoản nhận lương</span><span className="t-title-sm truncate pl-3 text-right">{me.bankAccount ? `${me.bankName ?? ""} ···${me.bankAccount.slice(-4)}` : "Chưa có — báo quản lý"}</span></div>
        </div>
        <div className="overflow-hidden rounded-[24px] bg-surface shadow-[var(--shadow-low)]">
          <Item href="/thong-bao" icon="bell" label="Thông báo" right={unread ? <Pill tone="accent">{unread} mới</Pill> : undefined} />
          {staff && <Item href="/cham-cong/lich-su" icon="history" label="Lịch sử chấm công" />}
          {staff && <Item href="/phieu-luong" icon="wallet" label="Phiếu lương" />}
          {staff && <Item href="/don-tu" icon="leave" label="Đơn từ của tôi" />}
          {staff && <Item href="/viec-ca" icon="task" label="Việc ca" />}
          <Item href="/toi/quyen-rieng-tu" icon="shield" label="Thông báo & quyền riêng tư" />
          <Item href="/quen-mat-khau?b=moi" icon="key" label="Đổi mật khẩu" last />
        </div>
        <LogoutButton />
        <p className="t-caption text-center text-ink-3">Ghiền Thái HRM · phiên bản 1.0</p>
      </div>
    </Page>
  );
}
