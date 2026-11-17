"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icons";

type T = { id: number; text: string; tone: "ok" | "err" };
let n = 0;

/** Hiện thông báo ngắn (đen = thành công, đỏ = lỗi) — giống toast trong Figma. */
export function toast(text: string, tone: "ok" | "err" = "ok") {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("gt-toast", { detail: { text, tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail;
      const id = ++n;
      setItems((xs) => [...xs, { id, ...d }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3200);
    };
    window.addEventListener("gt-toast", on);
    // Toast truyền qua URL sau khi chuyển trang (?toast=...)
    const u = new URL(window.location.href);
    const t = u.searchParams.get("toast");
    if (t) {
      on(new CustomEvent("x", { detail: { text: t, tone: "ok" } }));
      u.searchParams.delete("toast");
      window.history.replaceState(null, "", u.toString());
    }
    return () => window.removeEventListener("gt-toast", on);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[70] flex flex-col items-center gap-2 px-4" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`animate-pop flex max-w-[440px] items-center gap-3 rounded-[20px] px-4 py-3 text-white shadow-lg ${t.tone === "ok" ? "bg-inverted" : "bg-red"}`}>
          <Icon name={t.tone === "ok" ? "check" : "alert"} size={18} className="shrink-0" />
          <span className="t-title-sm">{t.text}</span>
        </div>
      ))}
    </div>
  );
}
