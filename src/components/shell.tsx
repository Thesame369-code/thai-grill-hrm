import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { cx } from "./ui";
import { BottomBar } from "./bottom-bar";
import type { Role } from "@/lib/server/auth";

/**
 * Dải thương hiệu phía trên (BrandBand trong Figma).
 *  - strong: nền vàng, dùng cho trang gốc của mỗi tab (Hôm nay, Lịch ca, Đơn từ…)
 *  - soft:   nền kem nhạt, dùng cho trang chi tiết có nút quay lại
 * Nội dung (children) nằm đè lên dải, giống thiết kế.
 */
export function BrandBand({ variant = "strong", height = 240, children, className }: { variant?: "strong" | "soft"; height?: number; children: ReactNode; className?: string }) {
  return (
    <div className={cx("relative pb-10", className)} style={{ minHeight: height }}>
      <div
        aria-hidden
        className={cx("absolute inset-0 overflow-hidden rounded-b-[36px]", variant === "strong" ? "bg-yellow" : "bg-yellow-soft")}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/watermark.svg"
          alt=""
          className={cx("absolute right-[-40px] w-[230px] rotate-[14deg]", variant === "strong" ? "opacity-[0.09]" : "opacity-[0.07]")}
          style={{ top: Math.max(10, height - 250) }}
        />
        <div className="thai-diamonds absolute inset-x-0 h-[14px] opacity-70" style={{ bottom: 20 }} />
        <div className="thai-diamonds absolute inset-x-0 h-[14px] -translate-x-2 opacity-70" style={{ bottom: 6 }} />
      </div>
      <div className="relative z-[1] px-4 pt-[max(env(safe-area-inset-top),16px)]">{children}</div>
    </div>
  );
}

/** Tiêu đề trang gốc: dòng phụ nhỏ + tiêu đề lớn + nút bên phải. */
export function PageTitle({ caption, title, right }: { caption?: ReactNode; title: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-end gap-3 pt-2 pb-4">
      <div className="min-w-0 flex-1">
        {caption && <p className="t-body truncate opacity-70">{caption}</p>}
        <h1 className="t-heading-lg whitespace-nowrap">{title}</h1>
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </div>
  );
}

/** Thanh trên trang chi tiết: nút quay lại, tiêu đề giữa, nút phải. */
export function TopBar({ back, title, sub, right }: { back?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex min-h-[56px] items-center gap-2 py-2">
      {back ? (
        <Link href={back} aria-label="Quay lại" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]">
          <Icon name="chevronLeft" size={20} />
        </Link>
      ) : (
        <span className="size-10 shrink-0" />
      )}
      <div className="min-w-0 flex-1 text-center">
        <p className="t-title truncate">{title}</p>
        {sub && <p className="t-caption truncate text-ink-2">{sub}</p>}
      </div>
      {right ?? <span className="size-10 shrink-0" />}
    </div>
  );
}

export function RoundIconLink({ href, icon, label, dot }: { href: string; icon: IconName; label: string; dot?: boolean }) {
  return (
    <Link href={href} aria-label={label} className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]">
      <Icon name={icon} size={20} />
      {dot && <span className="absolute top-2 right-2.5 size-2 rounded-full bg-red ring-2 ring-white" />}
    </Link>
  );
}

/** Khung trang: chừa chỗ cho bottom bar hoặc footer cố định. */
export function Page({ children, nav, footer, className }: { children: ReactNode; nav?: { role: Role }; footer?: ReactNode; className?: string }) {
  return (
    // Có thanh menu dưới: nút cố định (StickyFooter) nằm NGAY TRÊN thanh menu, không bị che.
    <main
      className={cx("min-h-dvh pb-8", nav && "pb-[120px]", footer && "pb-[200px]", className)}
      style={nav ? ({ "--nav-h": "calc(76px + env(safe-area-inset-bottom))", "--footer-pb": "12px" } as React.CSSProperties) : undefined}
    >
      {children}
      {footer && <StickyFooter>{footer}</StickyFooter>}
      {nav && <BottomBar role={nav.role} />}
    </main>
  );
}

export function StickyFooter({ children }: { children: ReactNode }) {
  return (
    <div
      data-sticky-footer
      className="fixed left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 rounded-t-[28px] bg-surface px-4 pt-4 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
      style={{ bottom: "var(--nav-h, 0px)", paddingBottom: "var(--footer-pb, max(env(safe-area-inset-bottom), 16px))" }}
    >
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

export function Body({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("flex flex-col gap-4 px-4", className)}>{children}</div>;
}
