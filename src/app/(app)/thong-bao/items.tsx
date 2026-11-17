"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { Result } from "@/components/client";
import { IconCircle, cx } from "@/components/ui";
import { toast } from "@/components/toast";

function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "Vừa xong";
  if (m < 60) return `${m} phút trước`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} giờ trước`;
  const d = new Date(iso);
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
}

export function NotiItem({ n, icon, last, markRead }: { n: any; icon: { icon: any; tone: any }; last: boolean; markRead: (id: string) => Promise<Result> }) {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <button
      type="button"
      onClick={() => start(async () => { if (!n.read_at) await markRead(n.id); if (n.link) router.push(n.link); else router.refresh(); })}
      className={cx("flex w-full items-start gap-3 p-4 text-left", !last && "border-b border-line-soft", !n.read_at && "bg-yellow-soft/60")}
    >
      <IconCircle icon={icon.icon} tone={icon.tone} size={40} iconSize={18} />
      <span className="min-w-0 flex-1">
        <span className={cx("block", n.read_at ? "t-body" : "t-title-sm text-[15px]")}>{n.title}</span>
        {n.body && <span className="t-caption block text-ink-2">{n.body}</span>}
        <span className="t-caption mt-0.5 block text-ink-3">{ago(n.created_at)}</span>
      </span>
      {!n.read_at && <span className="mt-2 size-2 shrink-0 rounded-full bg-red" />}
    </button>
  );
}

export function ReadAll({ action }: { action: () => Promise<Result> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => { const r = await action(); if (r.ok) toast(r.message ?? "Đã đọc"); router.refresh(); })} className="t-title-sm rounded-full bg-surface px-3 py-2 shadow-[var(--shadow-low)]">
      Đọc hết
    </button>
  );
}
