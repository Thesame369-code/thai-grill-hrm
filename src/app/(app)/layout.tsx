"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { IconCalendar, IconClock, IconHome, IconLogout, IconUsers } from "@/components/icons";
import { Avatar, cx } from "@/components/ui";
import { useHrm } from "@/lib/demo/store";
import { ROLE_LABEL } from "@/lib/types";

const NAV = [
  { href: "/hom-nay", label: "Hôm nay", icon: IconHome, manageOnly: false },
  { href: "/lich", label: "Lịch ca", icon: IconCalendar, manageOnly: false },
  { href: "/nhan-vien", label: "Nhân viên", icon: IconUsers, manageOnly: true },
  { href: "/ca-mau", label: "Ca mẫu", icon: IconClock, manageOnly: true },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { ready, me, canManage, branches, logout } = useHrm();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !me) router.replace("/dang-nhap");
  }, [ready, me, router]);

  if (!ready || !me) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-ember-500 border-t-transparent" />
      </div>
    );
  }

  const items = NAV.filter((n) => canManage || !n.manageOnly);
  const doLogout = () => {
    logout();
    router.replace("/dang-nhap");
  };

  return (
    <div className="min-h-dvh md:flex">
      {/* Thanh bên — máy tính */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-char-900 px-3 py-5 text-white md:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <img src="/icon.svg" alt="" width={34} height={34} className="rounded-lg" />
          <div className="leading-tight">
            <div className="text-sm font-bold">{branches[0]?.name ?? "Quán"}</div>
            <div className="text-xs text-white/50">Nhân sự</div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cx(
                  "flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition",
                  active ? "bg-ember-500 text-white" : "text-white/65 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon size={20} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2.5 rounded-xl bg-white/5 p-2.5">
          <Avatar name={me.fullName} size={34} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-semibold">{me.fullName}</div>
            <div className="text-xs text-white/50">{ROLE_LABEL[me.role]}</div>
          </div>
          <button onClick={doLogout} className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Đăng xuất" title="Đăng xuất">
            <IconLogout size={18} />
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Đầu trang — điện thoại */}
        <header className="sticky top-0 z-30 flex items-center gap-3 bg-char-900 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3 text-white md:hidden">
          <img src="/icon.svg" alt="" width={30} height={30} className="rounded-lg" />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-bold">{branches[0]?.name ?? "Quán"}</div>
            <div className="truncate text-xs text-white/55">
              {me.fullName} · {ROLE_LABEL[me.role]}
            </div>
          </div>
          <button onClick={doLogout} className="rounded-lg p-2 text-white/70 active:bg-white/10" aria-label="Đăng xuất">
            <IconLogout size={20} />
          </button>
        </header>

        <main className="mx-auto w-full max-w-5xl px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-10">{children}</main>

        {/* Thanh dưới — điện thoại */}
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur pb-safe md:hidden">
          <div className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
            {items.map(({ href, label, icon: Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={cx(
                    "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold",
                    active ? "text-ember-600" : "text-muted",
                  )}
                >
                  <Icon size={22} />
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
