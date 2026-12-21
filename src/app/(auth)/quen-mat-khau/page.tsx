import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Submit, TextField } from "@/components/client";
import { Countdown, NewPasswordFields, OtpInput } from "@/components/auth-client";
import { Icon } from "@/components/icons";
import { BrandBand, TopBar } from "@/components/shell";
import { buttonClass, Note } from "@/components/ui";
import { logout, requestOtp, setNewPassword, verifyOtp } from "@/lib/actions/account";
import { maskPhone } from "@/lib/phone";
import { getMe } from "@/lib/server/auth";
import { changeTicket } from "@/lib/server/change-token";

export const metadata: Metadata = { title: "Quên mật khẩu" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const step = q.b ?? "sdt";
  const smsOn = !!process.env.SMS_WEBHOOK_URL || process.env.OTP_DEV_MODE === "1";

  if (step === "da-bao") {
    return (
      <main className="flex min-h-dvh flex-col">
        <BrandBand variant="soft" height={170}><div className="h-[110px]" /></BrandBand>
        <div className="mt-2 flex flex-1 flex-col items-center px-6 text-center">
          <span className="inline-flex size-[84px] items-center justify-center rounded-full bg-yellow-soft">
            <span className="inline-flex size-14 items-center justify-center rounded-full bg-yellow"><Icon name="send" size={26} /></span>
          </span>
          <h1 className="t-heading mt-4">Đã báo quản lý</h1>
          <p className="t-body mt-2 text-ink-2">Quản lý quán sẽ cấp cho bạn một <b>mật khẩu tạm</b> (nhắn Zalo hoặc nói trực tiếp). Đăng nhập bằng mật khẩu tạm, app sẽ yêu cầu bạn đặt mật khẩu mới.</p>
          <Note className="mt-4 text-left">Cần gấp? Gọi trực tiếp quản lý ca hoặc chủ quán.</Note>
        </div>
        <div className="px-4 pb-safe pt-4"><Link href="/dang-nhap" className={buttonClass("primary", "lg", true)}>Về trang đăng nhập</Link></div>
      </main>
    );
  }

  if (step === "xong") {
    return (
      <main className="flex min-h-dvh flex-col">
        <BrandBand variant="soft" height={170}>
          <div className="h-[110px]" />
        </BrandBand>
        <div className="mt-2 flex flex-1 flex-col items-center px-6 text-center">
          <span className="inline-flex size-[84px] items-center justify-center rounded-full bg-green-soft">
            <span className="inline-flex size-14 items-center justify-center rounded-full bg-green text-white"><Icon name="check" size={28} strokeWidth={2.4} /></span>
          </span>
          <h1 className="t-heading mt-4">Đã đổi mật khẩu</h1>
          <p className="t-body mt-2 text-ink-2">Bạn đã được đăng xuất khỏi các thiết bị khác. Dùng mật khẩu mới cho lần đăng nhập sau.</p>
        </div>
        <div className="px-4 pb-safe pt-4">
          <form action={async () => { "use server"; await logout(); const { redirect } = await import("next/navigation"); redirect("/dang-nhap"); }}>
            <button className={buttonClass("primary", "lg", true)}>Đăng nhập</button>
          </form>
        </div>
      </main>
    );
  }

  if (step === "moi") {
    const me = q.r ? null : await getMe();
    return (
      <main className="min-h-dvh pb-10">
        <BrandBand variant="soft" height={170}>
          <TopBar back={q.r || !me || me.mustChangePassword ? (q.r ? "/dang-nhap" : "/dang-xuat") : "/toi"} title="" />
          <h1 className="t-heading">Tạo mật khẩu mới</h1>
          <p className="t-body text-ink-2">Dùng mật khẩu bạn chưa dùng trước đây.</p>
        </BrandBand>
        <ActionForm action={setNewPassword} className="mt-6 flex flex-col gap-4 px-4">
          <input type="hidden" name="r" value={q.r ?? ""} />
          <input type="hidden" name="t" value={q.t ?? ""} />
          {me?.mustChangePassword && <input type="hidden" name="k" value={changeTicket(me.id)} />}
          {me?.mustChangePassword && <Note title="Đổi mật khẩu tạm">Quản lý đã cấp mật khẩu tạm cho bạn. Hãy đặt mật khẩu riêng để tiếp tục.</Note>}
          <NewPasswordFields phone={me?.phone} />
          <Submit>Lưu mật khẩu</Submit>
          {!q.r && me?.mustChangePassword && <a href="/dang-xuat" className="t-title-sm py-2 text-center text-ink-2">Đăng xuất · đăng nhập tài khoản khác</a>}
        </ActionForm>
      </main>
    );
  }

  if (step === "otp" && q.p) {
    return (
      <main className="min-h-dvh pb-10">
        <BrandBand variant="soft" height={170}>
          <TopBar back="/quen-mat-khau" title="" />
          <h1 className="t-heading">Nhập mã xác minh</h1>
          <p className="t-body text-ink-2">Mã đã gửi tới {maskPhone(q.p)}</p>
        </BrandBand>
        <ActionForm action={verifyOtp} className="mt-6 flex flex-col gap-4 px-4">
          <input type="hidden" name="phone" value={q.p} />
          <OtpInput />
          {q.dev && <Note tone="amber" title="Chế độ thử nghiệm">Mã OTP: <b className="tabular">{q.dev}</b> (production sẽ gửi qua SMS)</Note>}
          <div className="text-center">
            <Countdown>
              <Link href={`/quen-mat-khau?p=${q.p}`} className="t-title-sm text-red">Gửi lại mã</Link>
            </Countdown>
          </div>
          <Submit>Xác nhận</Submit>
        </ActionForm>
      </main>
    );
  }

  return (
    <main className="min-h-dvh pb-10">
      <BrandBand variant="soft" height={170}>
        <TopBar back="/dang-nhap" title="" />
        <h1 className="t-heading">Quên mật khẩu?</h1>
        <p className="t-body text-ink-2">{smsOn ? "Nhập số điện thoại đã đăng ký. Mã xác minh 6 số sẽ gửi qua SMS." : "Nhập số điện thoại đã đăng ký. App sẽ báo quản lý quán cấp mật khẩu tạm cho bạn."}</p>
      </BrandBand>
      <ActionForm action={requestOtp} className="mt-6 flex flex-col gap-4 px-4">
        <TextField name="phone" label="Số điện thoại" icon="phone" inputMode="tel" defaultValue={q.p} required />
        {smsOn && <Note>Không nhận được mã? Liên hệ quản lý quán để đặt lại mật khẩu trực tiếp.</Note>}
        <Submit>{smsOn ? "Gửi mã xác minh" : "Báo quản lý"}</Submit>
      </ActionForm>
    </main>
  );
}
