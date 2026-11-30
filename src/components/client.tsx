"use client";

import { useRouter } from "next/navigation";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { Icon } from "./icons";
import { buttonClass, cx, fieldBox, type ButtonSize, type ButtonVariant } from "./ui";
import { toast } from "./toast";

export type Result = { ok: true; data?: any; message?: string } | { ok: false; error: string };
type Action = (prev: Result | null, fd: FormData) => Promise<Result>;

/**
 * Form gọi server action. Thành công: hiện toast (nếu có message) rồi chuyển trang (data.redirect) hoặc làm mới.
 * Lỗi: hiện toast đỏ + giữ nguyên dữ liệu đã nhập.
 */
const PendingCtx = createContext(false);

export function ActionForm({ action, children, className, onDone, redirectTo, id }: { action: Action; children: ReactNode; className?: string; onDone?: (r: Result) => void; redirectTo?: string; id?: string }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(action, null);
  const handled = useRef<Result | null>(null);
  useEffect(() => {
    if (!state || handled.current === state) return;
    handled.current = state;
    if (!state.ok) return void toast(state.error, "err");
    if (state.message) toast(state.message);
    onDone?.(state);
    const to = state.data?.redirect ?? redirectTo;
    if (to) router.push(to);
    else router.refresh();
  }, [state, router, onDone, redirectTo]);
  return (
    // Gọi action qua onSubmit (không dùng prop action) để React không tự xoá dữ liệu đã nhập khi lỗi.
    <form
      id={id}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(fd));
      }}
    >
      <PendingCtx.Provider value={pending}>{children}</PendingCtx.Provider>
    </form>
  );
}

export function Submit({ children, variant = "primary", size = "lg", full = true, disabled, name, value, className, pendingText }: { children: ReactNode; variant?: ButtonVariant; size?: ButtonSize; full?: boolean; disabled?: boolean; name?: string; value?: string; className?: string; pendingText?: string }) {
  const fs = useFormStatus();
  const ctxPending = useContext(PendingCtx);
  const pending = fs.pending || ctxPending;
  return (
    <button type="submit" name={name} value={value} disabled={disabled || pending} aria-busy={pending} className={cx(buttonClass(variant, size, full), className)}>
      {pending ? (
        <>
          <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          {pendingText ?? "Đang xử lý…"}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/** Nút gọi action không cần form (vd. duyệt nhanh). */
export function ActionButton({ action, args, children, variant = "primary", size = "md", full, confirm, className }: { action: (...a: any[]) => Promise<Result>; args?: any[]; children: ReactNode; variant?: ButtonVariant; size?: ButtonSize; full?: boolean; confirm?: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={cx(buttonClass(variant, size, full), className)}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const r = await action(...(args ?? []));
          if (!r.ok) return void toast(r.error, "err");
          if (r.message) toast(r.message);
          if (r.data?.redirect) router.push(r.data.redirect);
          else router.refresh();
        });
      }}
    >
      {pending ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : children}
    </button>
  );
}

// ───────── Bottom sheet & hộp thoại ─────────
/**
 * Đưa lớp phủ (sheet / hộp thoại) ra thẳng <body>: không bị kẹt dưới thanh menu dưới
 * dù nút mở nằm trong vùng có lớp riêng (vd phần đầu trang màu vàng).
 */
function Overlay({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.body), []);
  return el ? createPortal(children, el) : null;
}

export function Sheet({ open, onClose, children, title, sub }: { open: boolean; onClose: () => void; children: ReactNode; title?: ReactNode; sub?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <Overlay>
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal>
      <button aria-label="Đóng" className="animate-fade absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="animate-sheet relative max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[28px] bg-surface px-4 pt-2 pb-safe">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
        {title && (
          <div className="mb-3 flex items-start gap-3">
            <div className="flex-1">
              <h2 className="t-heading-sm">{title}</h2>
              {sub && <p className="t-body text-ink-2">{sub}</p>}
            </div>
            <button onClick={onClose} aria-label="Đóng" className="inline-flex size-10 items-center justify-center rounded-full bg-subtle">
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
        <div className="pb-4">{children}</div>
      </div>
    </div>
    </Overlay>
  );
}

export function Dialog({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return (
    <Overlay>
      <div className="fixed inset-0 z-50 flex items-center justify-center px-6" role="dialog" aria-modal>
        <button aria-label="Đóng" className="animate-fade absolute inset-0 bg-black/45" onClick={onClose} />
        <div className="animate-pop relative w-full max-w-[360px] rounded-[28px] bg-surface p-5 text-center">{children}</div>
      </div>
    </Overlay>
  );
}

/** Nút mở sheet chứa nội dung (thường là ActionForm). */
export function SheetButton({ label, children, title, sub, variant = "outline", size = "lg", full = true, className }: { label: ReactNode; children: ReactNode | ((close: () => void) => ReactNode); title?: ReactNode; sub?: ReactNode; variant?: ButtonVariant; size?: ButtonSize; full?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className={cx(buttonClass(variant, size, full), className)} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Sheet open={open} onClose={close} title={title} sub={sub}>
        {typeof children === "function" ? children(close) : children}
      </Sheet>
    </>
  );
}

/** Hộp thoại xác nhận rồi gọi action (Huỷ đơn, Đăng xuất, Chốt kỳ…). */
export function ConfirmButton({
  label, title, body, confirmLabel, cancelLabel = "Giữ lại", action, args, icon = "trash", variant = "outline", tone = "red", full = true, size = "lg",
}: { label: ReactNode; title: ReactNode; body?: ReactNode; confirmLabel: string; cancelLabel?: string; action: (...a: any[]) => Promise<Result>; args?: any[]; icon?: any; variant?: ButtonVariant; tone?: "red" | "yellow"; full?: boolean; size?: ButtonSize }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" className={buttonClass(variant, size, full)} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <span className={cx("mx-auto mb-3 inline-flex size-12 items-center justify-center rounded-full", tone === "red" ? "bg-red-subtle text-red" : "bg-yellow-soft text-ink")}>
          <Icon name={icon} size={22} />
        </span>
        <h3 className="t-heading-sm">{title}</h3>
        {body && <p className="t-body mt-2 text-ink-2">{body}</p>}
        <div className="mt-5 flex flex-col gap-2">
          <button
            className={buttonClass("primary", "lg", true)}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await action(...(args ?? []));
                if (!r.ok) return void toast(r.error, "err");
                setOpen(false);
                if (r.message) toast(r.message);
                if (r.data?.redirect) router.push(r.data.redirect);
                else router.refresh();
              })
            }
          >
            {pending ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : confirmLabel}
          </button>
          <button className={buttonClass("ghost", "lg", true)} onClick={() => setOpen(false)}>
            {cancelLabel}
          </button>
        </div>
      </Dialog>
    </>
  );
}

// ───────── Ô nhập ─────────
export function TextArea({ name, label, required, max = 200, min, defaultValue, placeholder, rows = 3 }: { name: string; label: string; required?: boolean; max?: number; min?: number; defaultValue?: string; placeholder?: string; rows?: number }) {
  const [v, setV] = useState(defaultValue ?? "");
  const short = min != null && v.length > 0 && v.trim().length < min;
  return (
    <label className={cx("block", fieldBox, short && "border-red")}>
      <span className="t-caption block text-ink-2">
        {label}
        {required && " *"}
      </span>
      <textarea
        name={name}
        required={required}
        minLength={min}
        maxLength={max}
        rows={rows}
        value={v}
        placeholder={placeholder}
        onChange={(e) => setV(e.target.value)}
        className="t-body mt-1 w-full resize-none bg-transparent outline-none placeholder:text-ink-3"
      />
      <span className={cx("t-caption block", short ? "text-red" : "text-ink-2")}>
        {short ? `Vui lòng nhập lý do (tối thiểu ${min} ký tự)` : `${v.length}/${max}`}
      </span>
    </label>
  );
}

export function TextField({ name, label, required, type = "text", defaultValue, placeholder, icon, inputMode, autoComplete, hint, pattern, min, max, step }: { name: string; label: string; required?: boolean; type?: string; defaultValue?: string | number; placeholder?: string; icon?: any; inputMode?: any; autoComplete?: string; hint?: ReactNode; pattern?: string; min?: string | number; max?: string | number; step?: string | number }) {
  const [show, setShow] = useState(false);
  const isPw = type === "password";
  return (
    <label className={cx("block", fieldBox)}>
      <span className="t-caption block text-ink-2">
        {label}
        {required && " *"}
      </span>
      <span className="mt-0.5 flex items-center gap-2">
        {icon && <Icon name={icon} size={18} className="shrink-0 text-ink-2" />}
        <input
          name={name}
          type={isPw && show ? "text" : type}
          required={required}
          defaultValue={defaultValue}
          placeholder={placeholder}
          inputMode={inputMode}
          autoComplete={autoComplete}
          pattern={pattern}
          min={min}
          max={max}
          step={step}
          className="t-body h-8 w-full min-w-0 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
        />
        {isPw && (
          <button type="button" onClick={() => setShow((s) => !s)} className="t-title-sm shrink-0 text-red" aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
            {show ? "Ẩn" : "Hiện"}
          </button>
        )}
      </span>
      {hint && <span className="t-caption mt-1 block text-ink-2">{hint}</span>}
    </label>
  );
}

export function SelectField({ name, label, options, defaultValue, required }: { name: string; label: string; options: { value: string; label: string }[]; defaultValue?: string; required?: boolean }) {
  return (
    <label className={cx("block", fieldBox)}>
      <span className="t-caption block text-ink-2">
        {label}
        {required && " *"}
      </span>
      <span className="relative mt-0.5 flex items-center">
        <select name={name} defaultValue={defaultValue} required={required} className="t-body h-8 w-full appearance-none bg-transparent pr-6 text-[15px] outline-none">
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" size={16} className="pointer-events-none absolute right-0 text-ink-2" />
      </span>
    </label>
  );
}

/** Ô check lớn (đồng ý điều khoản). */
export function CheckRow({ name, children, defaultChecked, required }: { name: string; children: ReactNode; defaultChecked?: boolean; required?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-[20px] border-[1.5px] border-yellow-line bg-yellow-soft p-4 has-[:checked]:border-yellow">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} required={required} className="peer sr-only" />
      <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md border-[1.5px] border-line bg-surface text-transparent peer-checked:border-yellow peer-checked:bg-yellow peer-checked:text-ink">
        <Icon name="check" size={14} strokeWidth={2.6} />
      </span>
      <span className="t-body text-ink">{children}</span>
    </label>
  );
}

export function BackButton({ fallback = "/" }: { fallback?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Quay lại"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]"
    >
      <Icon name="chevronLeft" size={20} />
    </button>
  );
}

/** Theo dõi trạng thái mạng (hàng 8 — mất mạng). */
export function useOnline() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(navigator.onLine);
    const a = () => setOn(true), b = () => setOn(false);
    window.addEventListener("online", a);
    window.addEventListener("offline", b);
    return () => {
      window.removeEventListener("online", a);
      window.removeEventListener("offline", b);
    };
  }, []);
  return on;
}

export function OfflineBanner() {
  const on = useOnline();
  const router = useRouter();
  if (on) return null;
  return (
    <div className="sticky top-2 z-40 mx-3 flex items-center gap-2 rounded-full bg-inverted px-4 py-2 text-white">
      <Icon name="wifiOff" size={16} />
      <span className="t-caption flex-1">Mất kết nối · dữ liệu có thể chưa cập nhật</span>
      <button className="t-title-xs text-yellow-bright" onClick={() => router.refresh()}>
        Thử lại
      </button>
    </div>
  );
}
