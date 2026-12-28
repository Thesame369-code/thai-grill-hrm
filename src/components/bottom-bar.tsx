"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";
import { cx } from "./ui";

// Trang cá nhân ("Tôi") mở bằng avatar ở góc trên trang chủ; chỗ của nó trên thanh menu dành cho Sổ đặt bàn.
type Role = "owner" | "manager" | "staff";
const ITEMS: Record<Role, { href: string; label: string; icon: IconName; match: string[] }[]> = {
  staff: [
    { href: "/hom-nay", label: "Trang chủ", icon: "home", match: ["/hom-nay", "/viec-ca", "/thong-bao", "/toi", "/phieu-luong", "/cham-cong/lich-su"] },
    { href: "/lich", label: "Lịch ca", icon: "calendar", match: ["/lich", "/ca-trong", "/doi-ca"] },
    { href: "/don-tu", label: "Đơn từ", icon: "leave", match: ["/don-tu"] },
    { href: "/dat-ban", label: "Đặt bàn", icon: "utensils", match: ["/dat-ban"] },
  ],
  manager: [
    { href: "/quan-ly", label: "Trang chủ", icon: "home", match: ["/quan-ly", "/hom-nay", "/toi", "/phieu-luong"] },
    { href: "/lich", label: "Lịch ca", icon: "calendar", match: ["/lich", "/ca-mau"] },
    { href: "/nhan-vien", label: "Nhân viên", icon: "users", match: ["/nhan-vien"] },
    { href: "/dat-ban", label: "Đặt bàn", icon: "utensils", match: ["/dat-ban"] },
  ],
  owner: [
    { href: "/quan-ly", label: "Trang chủ", icon: "home", match: ["/quan-ly", "/chu-quan/bao-cao", "/chu-quan/cai-dat", "/chu-quan/nhat-ky", "/chu-quan/khieu-nai", "/toi"] },
    { href: "/lich", label: "Lịch ca", icon: "calendar", match: ["/lich", "/ca-mau"] },
    { href: "/nhan-vien", label: "Nhân viên", icon: "users", match: ["/nhan-vien"] },
    { href: "/dat-ban", label: "Đặt bàn", icon: "utensils", match: ["/dat-ban"] },
  ],
};

export function BottomBar({ role }: { role: Role }) {
  const path = usePathname();
  const items = ITEMS[role];
  const active = items.find((i) => i.match.some((m) => path === m || path.startsWith(m + "/")))?.href;
  return (
    <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 px-3 pb-safe" aria-label="Điều hướng chính">
      <div className="flex items-center gap-2 drop-shadow-[0_8px_12px_rgba(0,0,0,0.1)]">
        <div className="flex flex-1 items-center gap-1 rounded-full bg-surface p-1">
          {items.map((it) => {
            const on = it.href === active;
            return (
              <Link
                key={it.href}
                href={it.href}
                className={cx("flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full px-1 py-1.5", on ? "bg-yellow-soft text-yellow-ink" : "text-ink-2")}
              >
                <Icon name={it.icon} size={24} className={on ? "text-ink" : ""} />
                <span className="t-title-xs truncate">{it.label}</span>
              </Link>
            );
          })}
        </div>
        <Link href={role === "owner" ? "/chu-quan/chot-luong" : "/cham-cong"} className="flex h-16 min-w-[84px] flex-col items-center justify-center gap-1 rounded-full bg-yellow px-4 text-ink">
          <Icon name={role === "owner" ? "wallet" : "scan"} size={24} />
          <span className="t-title-xs whitespace-nowrap">{role === "owner" ? "Chốt lương" : "Chấm công"}</span>
        </Link>
      </div>
    </nav>
  );
}
