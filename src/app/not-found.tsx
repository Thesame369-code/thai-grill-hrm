import Link from "next/link";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="inline-flex size-20 items-center justify-center rounded-full bg-yellow-soft"><Icon name="search" size={32} /></span>
      <h1 className="t-heading mt-5">Không tìm thấy trang</h1>
      <p className="t-body mt-2 max-w-[300px] text-ink-2">Mục này có thể đã bị huỷ, đã xử lý hoặc bạn không có quyền xem.</p>
      <Link href="/" className={`${buttonClass("primary", "lg")} mt-6 w-full max-w-[320px]`}>Về trang chủ</Link>
    </main>
  );
}
