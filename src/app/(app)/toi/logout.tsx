"use client";
import { useState, useTransition } from "react";
import { Sheet } from "@/components/client";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/components/ui";
import { logout } from "@/lib/actions/account";

export function LogoutButton() {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="t-title flex items-center justify-center gap-2 rounded-[24px] bg-surface py-4 text-red shadow-[var(--shadow-low)]"><Icon name="logout" size={18} />Đăng xuất</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Đăng xuất?" sub="Lần sau bạn cần nhập số điện thoại và mật khẩu để vào lại.">
        <div className="flex flex-col gap-2">
          <button className={buttonClass("danger", "lg", true)} disabled={pending} onClick={() => start(async () => { await logout(); window.location.href = "/dang-nhap"; })}>{pending ? "Đang đăng xuất…" : "Đăng xuất"}</button>
          <button className={buttonClass("ghost", "lg", true)} onClick={() => setOpen(false)}>Ở lại</button>
        </div>
      </Sheet>
    </>
  );
}
