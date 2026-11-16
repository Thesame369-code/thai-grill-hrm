"use client";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/components/ui";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="inline-flex size-20 items-center justify-center rounded-full bg-red-soft text-red"><Icon name="alert" size={32} /></span>
      <h1 className="t-heading mt-5">Có lỗi xảy ra</h1>
      <p className="t-body mt-2 max-w-[300px] text-ink-2">Vui lòng thử lại. Nếu vẫn lỗi, kiểm tra kết nối mạng hoặc báo quản lý.</p>
      <button onClick={reset} className={`${buttonClass("primary", "lg")} mt-6 w-full max-w-[320px]`}>Thử lại</button>
    </main>
  );
}
