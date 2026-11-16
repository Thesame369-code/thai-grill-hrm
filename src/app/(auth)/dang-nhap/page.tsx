import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Submit, TextField } from "@/components/client";
import { Icon } from "@/components/icons";
import { BrandBand } from "@/components/shell";
import { LogoBadge } from "@/components/ui";
import { login } from "@/lib/actions/account";
import { getMe } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Đăng nhập" };

export default async function LoginPage() {
  const me = await getMe();
  if (me) redirect(me.role === "staff" ? "/hom-nay" : "/quan-ly");
  return (
    <main className="min-h-dvh pb-10">
      <BrandBand height={470}>
        <div className="flex flex-col items-center pt-10 text-center">
          <LogoBadge size={164} />
          <h1 className="t-heading-lg mt-6">Chào mừng trở lại</h1>
          <p className="t-body mt-1 opacity-75">Đăng nhập để xem ca làm, chấm công và phiếu lương</p>
        </div>
        <div className="mt-8 rounded-[28px] bg-surface p-5 shadow-[var(--shadow-mid)]">
          <ActionForm action={login} className="flex flex-col gap-3">
            <TextField name="phone" label="Số điện thoại" icon="phone" inputMode="tel" autoComplete="tel" placeholder="0901 234 567" required />
            <TextField name="password" label="Mật khẩu" type="password" icon="lock" autoComplete="current-password" required />
            <Submit pendingText="Đang đăng nhập…">Đăng nhập</Submit>
          </ActionForm>
          <Link href="/quen-mat-khau" className="t-title-sm mt-4 block text-center text-ink-2">
            Quên mật khẩu? <span className="text-ink">Lấy lại bằng SĐT</span>
          </Link>
          <p className="t-caption mx-auto mt-3 flex w-fit items-center gap-1.5 rounded-full bg-yellow-soft px-3 py-1 text-yellow-ink">
            <Icon name="lock" size={12} /> Chỉ dành cho nhân viên Ghiền Thái
          </p>
        </div>
      </BrandBand>
    </main>
  );
}
