import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { RetryButton } from "./retry";

export const metadata: Metadata = { title: "Mất kết nối" };

export default function Offline() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="inline-flex size-20 items-center justify-center rounded-full bg-yellow-soft"><Icon name="wifiOff" size={34} /></span>
      <h1 className="t-heading mt-5">Mất kết nối mạng</h1>
      <p className="t-body mt-2 max-w-[300px] text-ink-2">Kiểm tra Wi-Fi hoặc 4G rồi thử lại. Chấm công cần có mạng để xác nhận vị trí và giờ.</p>
      <div className="mt-6 w-full max-w-[320px]"><RetryButton /></div>
      <div className="mt-6 w-full max-w-[320px] rounded-[24px] bg-surface p-4 text-left shadow-[var(--shadow-low)]">
        <p className="t-title-sm">Đang tới giờ vào ca?</p>
        <p className="t-caption mt-1 text-ink-2">Nhớ giờ bạn tới quán. Khi có mạng, vào Lịch sử chấm công → Gửi chấm công bù để quản lý duyệt.</p>
      </div>
    </main>
  );
}
