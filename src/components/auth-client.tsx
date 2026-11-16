"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { cx } from "./ui";
import { TextField } from "./client";

/** 6 ô nhập OTP, tự nhảy ô, dán được cả mã. */
export function OtpInput({ error }: { error?: boolean }) {
  const [v, setV] = useState<string[]>(Array(6).fill(""));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (i: number, d: string) => {
    const digits = d.replace(/\D/g, "");
    if (digits.length > 1) {
      const next = [...v];
      digits.slice(0, 6 - i).split("").forEach((c, k) => (next[i + k] = c));
      setV(next);
      refs.current[Math.min(5, i + digits.length)]?.focus();
      return;
    }
    const next = [...v];
    next[i] = digits;
    setV(next);
    if (digits && i < 5) refs.current[i + 1]?.focus();
  };
  return (
    <div className="flex justify-between gap-2">
      <input type="hidden" name="code" value={v.join("")} />
      {v.map((c, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          value={c}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Số thứ ${i + 1}`}
          onChange={(e) => set(i, e.target.value)}
          onKeyDown={(e) => e.key === "Backspace" && !c && i > 0 && refs.current[i - 1]?.focus()}
          className={cx("t-heading h-14 w-full min-w-0 rounded-[16px] border-[1.5px] bg-surface text-center outline-none focus:border-yellow-line", error ? "border-red" : "border-line-soft")}
        />
      ))}
    </div>
  );
}

export function Countdown({ seconds = 60, children }: { seconds?: number; children: React.ReactNode }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((x) => x - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  if (left > 0) return <span className="t-body text-ink-2">Gửi lại mã sau <b className="text-ink tabular">00:{String(left).padStart(2, "0")}</b></span>;
  return <>{children}</>;
}

/** Mật khẩu mới + thanh độ mạnh + điều kiện. */
export function NewPasswordFields({ phone }: { phone?: string | null }) {
  const [pw, setPw] = useState("");
  const rules = [
    { ok: pw.length >= 8, label: "Ít nhất 8 ký tự" },
    { ok: /[a-zA-Z]/.test(pw) && /\d/.test(pw), label: "Có chữ và số" },
    { ok: !phone || (pw.length > 0 && !pw.includes(phone.slice(-6))), label: "Khác 6 số cuối của số điện thoại" },
  ];
  const score = rules.filter((r) => r.ok).length + (pw.length >= 12 ? 1 : 0);
  const label = ["Yếu", "Yếu", "Trung bình", "Khá", "Mạnh"][score];
  return (
    <div className="flex flex-col gap-3">
      <label className="block rounded-[20px] border-[1.5px] border-yellow-line bg-surface px-4 py-2.5">
        <span className="t-caption block text-ink-2">Mật khẩu mới</span>
        <span className="mt-0.5 flex items-center gap-2">
          <Icon name="lock" size={18} className="text-ink-2" />
          <input name="password" type="password" required minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="t-body h-8 w-full bg-transparent text-[15px] outline-none" />
        </span>
      </label>
      <div className="flex gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cx("h-1 flex-1 rounded-full", i < score ? (score >= 3 ? "bg-green" : "bg-amber") : "bg-line-soft")} />
        ))}
      </div>
      {pw && <p className={cx("t-caption", score >= 3 ? "text-green" : "text-amber")}>Độ mạnh: {label}</p>}
      <ul className="flex flex-col gap-1">
        {rules.map((r) => (
          <li key={r.label} className={cx("t-caption flex items-center gap-2", r.ok ? "text-green" : "text-ink-2")}>
            <Icon name={r.ok ? "check" : "close"} size={14} /> {r.label}
          </li>
        ))}
      </ul>
      <TextField name="confirm" type="password" label="Nhập lại mật khẩu" icon="lock" autoComplete="new-password" required />
    </div>
  );
}
