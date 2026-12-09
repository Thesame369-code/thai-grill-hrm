// Thành phần giao diện dùng chung (server-safe, không hook). Khớp design system Figma.
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { initials } from "@/lib/format";

export function cx(...xs: unknown[]) {
  return xs.filter(Boolean).join(" ");
}

// ───────── Nút ─────────
export type ButtonVariant = "primary" | "dark" | "outline" | "ghost" | "danger" | "soft";
export type ButtonSize = "lg" | "md" | "sm";
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "lg", full = false) {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-[32px] font-semibold transition select-none active:scale-[0.98]",
    "disabled:bg-disabled disabled:text-disabled-ink disabled:border-transparent disabled:pointer-events-none aria-disabled:bg-disabled aria-disabled:text-disabled-ink aria-disabled:pointer-events-none",
    size === "lg" && "min-h-[52px] px-5 t-label",
    size === "md" && "min-h-[44px] px-4 t-label text-[15px]",
    size === "sm" && "min-h-[36px] px-3.5 t-title-sm",
    variant === "primary" && "bg-yellow text-ink hover:brightness-[0.97]",
    variant === "dark" && "bg-inverted text-white hover:bg-inverted-2",
    variant === "outline" && "border-[1.5px] border-line bg-surface text-ink hover:bg-subtle",
    variant === "ghost" && "text-ink hover:bg-black/5",
    variant === "danger" && "bg-red text-white",
    variant === "soft" && "bg-surface text-ink shadow-[var(--shadow-low)]",
    full && "w-full",
  );
}
export function ButtonLink({ href, variant, size, full, children, className, prefetch }: { href: string; variant?: ButtonVariant; size?: ButtonSize; full?: boolean; children: ReactNode; className?: string; prefetch?: boolean }) {
  return (
    <Link href={href} prefetch={prefetch} className={cx(buttonClass(variant, size, full), className)}>
      {children}
    </Link>
  );
}

// ───────── Thẻ & bố cục ─────────
export function Card({ children, className, padded = true, as: As = "div" }: { children: ReactNode; className?: string; padded?: boolean; as?: any }) {
  return <As className={cx("rounded-[var(--radius-card)] bg-surface shadow-[var(--shadow-low)]", padded && "p-4", className)}>{children}</As>;
}

export function DarkCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-[28px] bg-inverted p-5 text-white shadow-[var(--shadow-mid)]", className)}>{children}</div>;
}

export function SectionTitle({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-center gap-2 pt-1", className)}>
      <span className="h-4 w-1 shrink-0 rounded-sm bg-red" />
      <h2 className="t-title flex-1">{children}</h2>
      {right}
    </div>
  );
}

export function SeeAll({ href, children = "Xem tất cả" }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="t-title-sm flex items-center gap-1 text-red">
      {children} <Icon name="arrowRight" size={14} />
    </Link>
  );
}

export function Stack({ children, className, gap = 16 }: { children: ReactNode; className?: string; gap?: number }) {
  return <div className={cx("flex flex-col", className)} style={{ gap }}>{children}</div>;
}

export function Divider({ className }: { className?: string }) {
  return <div className={cx("h-px w-full bg-line-soft", className)} />;
}

// ───────── Chip trạng thái ─────────
export type Tone = "neutral" | "positive" | "warning" | "negative" | "yellow" | "dark" | "accent" | "info";
const toneCls: Record<Tone, string> = {
  neutral: "bg-subtle text-ink",
  positive: "bg-green-soft text-green",
  warning: "bg-amber-soft text-amber",
  negative: "bg-red-subtle text-red",
  yellow: "bg-yellow text-ink",
  dark: "bg-inverted text-white",
  accent: "bg-red text-white",
  info: "bg-yellow-soft text-yellow-ink",
};
const dotCls: Record<Tone, string> = {
  neutral: "bg-ink-2", positive: "bg-green", warning: "bg-amber", negative: "bg-red", yellow: "bg-ink", dark: "bg-yellow", accent: "bg-white", info: "bg-yellow-line",
};
export function Pill({ tone = "neutral", children, icon, dot, className }: { tone?: Tone; children: ReactNode; icon?: IconName; dot?: boolean; className?: string }) {
  return (
    <span className={cx("t-title-xs inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1", toneCls[tone], className)}>
      {dot && <span className={cx("size-1.5 rounded-full", dotCls[tone])} />}
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

// ───────── Avatar & icon tròn ─────────
export function Avatar({ name, size = 40, tone = "red", className }: { name: string; size?: number; tone?: "red" | "dark" | "yellow" | "soft"; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        tone === "red" && "bg-red text-white",
        tone === "dark" && "bg-inverted text-white",
        tone === "yellow" && "bg-yellow text-ink",
        tone === "soft" && "bg-red-soft text-red",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.32) }}
    >
      {initials(name)}
    </span>
  );
}

export type CircleTone = "yellow" | "yellowSoft" | "red" | "redSoft" | "green" | "greenSoft" | "dark" | "subtle" | "white" | "amberSoft";
const circleCls: Record<CircleTone, string> = {
  yellow: "bg-yellow text-ink",
  yellowSoft: "bg-yellow-soft text-yellow-ink",
  red: "bg-red text-white",
  redSoft: "bg-red-soft text-red",
  green: "bg-green text-white",
  greenSoft: "bg-green-soft text-green",
  dark: "bg-inverted text-yellow-bright",
  subtle: "bg-subtle text-ink",
  white: "bg-surface text-ink shadow-[var(--shadow-low)]",
  amberSoft: "bg-amber-soft text-amber",
};
export function IconCircle({ icon, size = 40, tone = "yellowSoft", iconSize, className }: { icon: IconName; size?: number; tone?: CircleTone; iconSize?: number; className?: string }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center justify-center rounded-full", circleCls[tone], className)} style={{ width: size, height: size }}>
      <Icon name={icon} size={iconSize ?? Math.round(size * 0.48)} />
    </span>
  );
}

// ───────── Hàng thông tin ─────────
export function KV({ label, children, last, tone }: { label: ReactNode; children: ReactNode; last?: boolean; tone?: "red" | "green" }) {
  return (
    <div className={cx("flex items-center justify-between gap-3 py-3", !last && "border-b border-line-soft")}>
      <span className="t-body text-ink-2">{label}</span>
      <span className={cx("t-title-sm text-right", tone === "red" && "text-red", tone === "green" && "text-green")}>{children}</span>
    </div>
  );
}

export function ListRow({
  href, leading, title, subtitle, trailing, last, chevron = true, className,
}: { href?: string; leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; trailing?: ReactNode; last?: boolean; chevron?: boolean; className?: string }) {
  const inner = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="t-title-sm block">{title}</span>
        {subtitle && <span className="t-caption block text-ink-2">{subtitle}</span>}
      </span>
      {trailing}
      {href && chevron && <Icon name="chevronRight" size={18} className="shrink-0 text-ink-2" />}
    </>
  );
  const cls = cx("flex items-center gap-3 py-3", !last && "border-b border-line-soft", className);
  return href ? <Link href={href} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

// ───────── Ghi chú / cảnh báo ─────────
export function Note({ tone = "yellow", icon, title, children, action, className }: { tone?: "yellow" | "red" | "green" | "amber"; icon?: IconName; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  const map = {
    yellow: ["bg-yellow-soft", "text-ink", icon ?? "info", "text-ink"],
    red: ["bg-red-subtle", "text-red", icon ?? "alert", "text-red"],
    green: ["bg-green-soft", "text-green", icon ?? "checkCircle", "text-green"],
    amber: ["bg-amber-soft", "text-amber", icon ?? "alert", "text-amber"],
  } as const;
  const [bg, titleCls, ic, iconCls] = map[tone];
  return (
    <div className={cx("flex gap-3 rounded-[20px] px-4 py-3", bg, className)}>
      <Icon name={ic as IconName} size={18} className={cx("mt-0.5 shrink-0", iconCls)} />
      <div className="min-w-0 flex-1">
        {title && <p className={cx("t-title-sm", titleCls)}>{title}</p>}
        {children && <div className="t-caption text-ink">{children}</div>}
        {action && <div className="mt-1">{action}</div>}
      </div>
    </div>
  );
}

// ───────── Trạng thái rỗng / skeleton ─────────
export function EmptyState({ icon, title, children, action }: { icon: IconName; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 pt-2 text-center">
      <span className="mt-6 mb-4 inline-flex size-[76px] items-center justify-center rounded-full bg-yellow-soft ring-8 ring-yellow-soft/60">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]">
          <Icon name={icon} size={24} />
        </span>
      </span>
      <h3 className="t-title text-[17px]">{title}</h3>
      {children && <p className="t-body mt-2 max-w-[300px] text-ink-2">{children}</p>}
      {action && <div className="mt-4 flex gap-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton rounded-xl", className)} />;
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ───────── Tiến độ ─────────
export function ProgressBar({ value, tone = "yellow", className, track = "light" }: { value: number; tone?: "yellow" | "red" | "green"; className?: string; track?: "light" | "dark" }) {
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full", track === "dark" ? "bg-line-dark" : "bg-emphasized", className)}>
      <div className={cx("h-full rounded-full", tone === "yellow" && "bg-yellow", tone === "red" && "bg-red", tone === "green" && "bg-green")} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Ring({ value, size = 48, stroke = 5, children, track = "#fef9c3", color = "#facc15", className }: { value: number; size?: number; stroke?: number; children?: ReactNode; track?: string; color?: string; className?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className={cx("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">{children}</span>
    </span>
  );
}

/** Thanh 3 bước (Vị trí · Selfie · Xác nhận). */
export function Steps({ steps, active, dark }: { steps: string[]; active: number; dark?: boolean }) {
  return (
    <div className="flex gap-2">
      {steps.map((s, i) => (
        <div key={s} className="flex-1">
          <div className={cx("h-1 rounded-full", i < active ? "bg-yellow" : dark ? "bg-line-dark" : "bg-line-soft")} />
          <p className={cx("mt-1.5", i === active - 1 ? "t-title-xs" : "t-caption", i < active ? (dark ? "text-white" : "text-ink") : "text-ink-2")}>
            {i + 1}. {s}
          </p>
        </div>
      ))}
    </div>
  );
}

/** Tiến trình dọc (Đã gửi → Quản lý xem xét → ...). */
export function Timeline({ items }: { items: { title: ReactNode; sub?: ReactNode; state: "done" | "current" | "todo" | "failed" }[] }) {
  return (
    <ol className="flex flex-col">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span
              className={cx(
                "inline-flex size-6 shrink-0 items-center justify-center rounded-full",
                it.state === "done" && "bg-green text-white",
                it.state === "current" && "bg-yellow text-ink",
                it.state === "todo" && "border border-line bg-surface text-ink-2",
                it.state === "failed" && "bg-red text-white",
              )}
            >
              {it.state === "done" && <Icon name="check" size={14} strokeWidth={2.4} />}
              {it.state === "current" && <Icon name="clock" size={14} />}
              {it.state === "failed" && <Icon name="close" size={14} />}
            </span>
            {i < items.length - 1 && <span className={cx("my-1 w-0.5 flex-1", it.state === "done" ? "bg-green" : "bg-line-soft")} style={{ minHeight: 18 }} />}
          </div>
          <div className="pb-3">
            <p className={cx("t-title-sm", it.state === "todo" && "text-ink-2")}>{it.title}</p>
            {it.sub && <p className="t-caption text-ink-2">{it.sub}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

// ───────── Logo ─────────
export function LogoBadge({ size = 92, className }: { size?: number; className?: string }) {
  const k = size / 92;
  return (
    <span
      className={cx("relative inline-flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-full border-solid bg-brand-red", className)}
      style={{ width: size, height: size, borderWidth: Math.max(1, 0.9 * k), borderColor: "#f2c230", paddingTop: 6 * k, gap: 1 * k }}
      aria-label="Ghiền Thái"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-mark.svg" alt="" width={size * 0.47} height={size * 0.47} />
      <span className="font-logo font-extrabold leading-none whitespace-nowrap text-brand-gold" style={{ fontSize: size * 0.106, letterSpacing: "0.04em" }}>GHIỀN THÁI</span>
      {size >= 120 && <span className="font-tag font-semibold leading-none whitespace-nowrap text-brand-cream" style={{ fontSize: 3.2 * k, letterSpacing: 0.85 * k, marginTop: 2 * k }}>MÓN THÁI · CHỈ TỪ 39K</span>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/inner-ring.png" alt="" className="pointer-events-none absolute opacity-60" style={{ inset: 2.6 * k, width: size - 5.2 * k, height: size - 5.2 * k }} />
    </span>
  );
}

export function LogoTile({ size = 40 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/app-icon.svg" alt="Ghiền Thái" width={size} height={size} className="rounded-[22%]" />
  );
}

// ───────── Form ─────────
export const fieldBox = "rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-2.5 focus-within:border-yellow-line transition";
export function FieldLabel({ children, required }: { children: ReactNode; required?: boolean }) {
  return (
    <span className="t-caption block text-ink-2">
      {children}
      {required && " *"}
    </span>
  );
}

export function Toggle({ name, defaultChecked, label, sub }: { name: string; defaultChecked?: boolean; label: ReactNode; sub?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="t-body block text-ink">{label}</span>
        {sub && <span className="t-caption block text-ink-2">{sub}</span>}
      </span>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-emphasized transition peer-checked:bg-yellow peer-focus-visible:ring-2 peer-focus-visible:ring-yellow-line after:absolute after:top-[3px] after:left-[3px] after:size-[22px] after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

/** Nhóm chip chọn 1 (radio) — chọn = vàng có dấu ✓. */
export function ChoiceChips({ name, options, defaultValue, required }: { name: string; options: { value: string; label: string }[]; defaultValue?: string; required?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.value} className="cursor-pointer">
          <input type="radio" name={name} value={o.value} defaultChecked={defaultValue === o.value} required={required} className="peer sr-only" />
          <span className="t-title-sm inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-[1.5px] border-line-soft bg-surface px-4 transition peer-checked:border-yellow peer-checked:bg-yellow peer-focus-visible:ring-2 peer-focus-visible:ring-yellow-line [&>svg]:hidden peer-checked:[&>svg]:block">
            <Icon name="check" size={14} strokeWidth={2.4} />
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}

/** Tab dạng link (giữ trên server) — thanh trắng mờ trên dải vàng. */
export function LinkTabs({ tabs, active }: { tabs: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="flex rounded-full bg-white/55 p-1 backdrop-blur-sm">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} replace scroll={false} className={cx("t-title-sm flex-1 rounded-full py-2.5 text-center transition", t.key === active ? "bg-surface text-ink shadow-[var(--shadow-low)]" : "text-ink-2")}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}

/** Chip lọc dạng link. */
export function FilterChips({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      {items.map((t) => (
        <Link key={t.key} href={t.href} replace scroll={false} className={cx("t-title-sm inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 transition", t.key === active ? "bg-yellow" : "bg-surface shadow-[var(--shadow-low)]")}>
          {t.key === active && <Icon name="check" size={14} strokeWidth={2.4} />}
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function StatTile({ value, label, tone, icon, href }: { value: ReactNode; label: ReactNode; tone?: "red" | "amber" | "green"; icon?: IconName; href?: string }) {
  const body = (
    <>
      {icon && <IconCircle icon={icon} size={28} iconSize={14} tone={tone === "red" ? "redSoft" : tone === "amber" ? "yellowSoft" : tone === "green" ? "greenSoft" : "subtle"} className="mb-1.5" />}
      <p className={cx("t-heading-sm tabular", tone === "red" && "text-red", tone === "amber" && "text-amber")}>{value}</p>
      <p className="t-caption text-ink-2">{label}</p>
    </>
  );
  const cls = "flex-1 rounded-[20px] bg-surface p-3 shadow-[var(--shadow-low)]";
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}
