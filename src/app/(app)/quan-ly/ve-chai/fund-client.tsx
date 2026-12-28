"use client";

import { useState } from "react";
import { ActionForm, SheetButton, Submit, TextField, type Result } from "@/components/client";
import { Icon } from "@/components/icons";
import { StickyFooter } from "@/components/shell";
import { Avatar, cx, fieldBox } from "@/components/ui";
import { vnd } from "@/lib/format";
import { parseMoney, splitScrap } from "@/lib/scrap";

type FormAction = (prev: Result | null, fd: FormData) => Promise<Result>;

const dots = (raw: string) => raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 12).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Ô nhập tiền: tự chấm phân cách nghìn khi gõ (350000 → 350.000). */
function MoneyInput({ name, label, value, onChange, invalid, hint, placeholder }: { name: string; label: string; value: string; onChange: (v: string) => void; invalid?: boolean; hint?: React.ReactNode; placeholder?: string }) {
  return (
    <label className={cx("block", fieldBox, invalid && "border-red")}>
      <span className="t-caption block text-ink-2">{label} *</span>
      <span className="mt-0.5 flex items-center gap-2">
        <input
          name={name} required inputMode="numeric" autoComplete="off" placeholder={placeholder}
          value={value} onChange={(e) => onChange(dots(e.target.value))}
          className="t-heading-sm h-9 w-full min-w-0 bg-transparent tabular outline-none placeholder:text-ink-3 placeholder:font-normal"
        />
        <span className="t-title-sm shrink-0 text-ink-2">đ</span>
      </span>
      {hint && <span className={cx("t-caption mt-1 block", invalid ? "text-red" : "text-ink-2")}>{hint}</span>}
    </label>
  );
}

/** Nút “Ghi thu” mở sheet nhập 1 phiếu thu ve chai. */
export function IncomeSheet({ action, today }: { action: FormAction; today: string }) {
  const [amount, setAmount] = useState("");
  return (
    <SheetButton label={<><Icon name="plus" size={18} />Ghi thu</>} title="Ghi thu ve chai" sub="Tiền bán ve chai nhập vào quỹ" variant="primary" size="md">
      {(close) => (
        <ActionForm action={action} onDone={() => { setAmount(""); close(); }} className="flex flex-col gap-3">
          <MoneyInput name="amount" label="Số tiền thu" value={amount} onChange={setAmount} placeholder="vd 350.000" />
          <TextField name="income_date" label="Ngày thu" type="date" required defaultValue={today} max={today} />
          <TextField name="note" label="Ghi chú" placeholder="vd Bán lon bia, thùng giấy" autoComplete="off" />
          <Submit disabled={!(parseMoney(amount) > 0)}>Ghi vào quỹ</Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}

export interface Person { id: string; name: string; position: string | null }

/**
 * Chia quỹ: chọn những ai được nhận (số người tuỳ lần chia) → chia đều, làm tròn xuống nghìn đồng.
 * Con số ở đây chỉ để xem trước; server tính lại khi lưu.
 */
export function SplitForm({ action, balance, people, today }: { action: FormAction; balance: number; people: Person[]; today: string }) {
  const [amount, setAmount] = useState(dots(String(balance)));
  const [sel, setSel] = useState<Set<string>>(new Set());
  const want = parseMoney(amount);
  const valid = Number.isFinite(want) && want > 0;
  const over = valid && want > balance;
  const s = splitScrap(valid ? want : 0, sel.size);
  const tooSmall = valid && sel.size > 0 && s.perPerson <= 0;
  const ready = valid && !over && sel.size > 0 && s.perPerson > 0;
  const toggle = (id: string) => setSel((old) => { const n = new Set(old); if (!n.delete(id)) n.add(id); return n; });
  const quick = "t-title-sm inline-flex min-h-[36px] items-center rounded-full bg-surface px-3.5 shadow-[var(--shadow-low)]";

  return (
    <ActionForm action={action} className="flex flex-col gap-4 px-4 pb-[260px] pt-2">
      <div className="rounded-[28px] bg-inverted p-5 text-white shadow-[var(--shadow-mid)]">
        <p className="t-caption text-white/60">Quỹ ve chai hiện còn</p>
        <p className="t-display-xs tabular text-yellow-bright">{vnd(balance)}</p>
      </div>

      <MoneyInput
        name="amount" label="Số tiền muốn chia" value={amount} onChange={setAmount} invalid={over}
        hint={over ? `Quỹ chỉ còn ${vnd(balance)}` : "Chia đều cho những người được chọn bên dưới"}
      />
      <div className="-mt-1 flex flex-wrap gap-2">
        <button type="button" className={quick} onClick={() => setAmount(dots(String(balance)))}>Chia hết quỹ</button>
        <button type="button" className={quick} onClick={() => setAmount(dots(String(Math.floor(balance / 2 / 1000) * 1000)))}>Một nửa</button>
      </div>

      <section className="rounded-[var(--radius-card)] bg-surface p-4 shadow-[var(--shadow-low)]">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="t-title-sm">Người nhận</p>
            <p className="t-caption text-ink-2">Đã chọn <b className="tabular text-ink">{sel.size}</b>/{people.length} người</p>
          </div>
          <button type="button" className="t-title-sm text-red" onClick={() => setSel(sel.size === people.length ? new Set() : new Set(people.map((p) => p.id)))}>
            {sel.size === people.length && people.length > 0 ? "Bỏ chọn hết" : "Chọn tất cả"}
          </button>
        </div>
        <div className="mt-2 flex flex-col">
          {people.length === 0 && <p className="t-body py-3 text-ink-2">Chưa có nhân viên nào đang làm việc.</p>}
          {people.map((p, i) => {
            const on = sel.has(p.id);
            return (
              <label key={p.id} className={cx("flex cursor-pointer items-center gap-3 py-2.5", i < people.length - 1 && "border-b border-line-soft")}>
                <input type="checkbox" name="recipients" value={p.id} checked={on} onChange={() => toggle(p.id)} className="peer sr-only" />
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border-[1.5px] border-line bg-surface text-transparent peer-checked:border-yellow peer-checked:bg-yellow peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-yellow-line">
                  <Icon name="check" size={15} strokeWidth={2.6} />
                </span>
                <Avatar name={p.name} size={36} tone={on ? "yellow" : "soft"} />
                <span className="min-w-0 flex-1">
                  <span className="t-title-sm block truncate">{p.name}</span>
                  <span className="t-caption block truncate text-ink-2">{p.position ?? "—"}</span>
                </span>
                {on && s.perPerson > 0 && <span className="t-title-sm shrink-0 tabular text-green">+{vnd(s.perPerson)}</span>}
              </label>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <TextField name="payout_date" label="Ngày chia" type="date" required defaultValue={today} max={today} />
        <TextField name="note" label="Ghi chú" placeholder="Tuỳ chọn" autoComplete="off" />
      </div>

      <StickyFooter>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="t-caption text-ink-2">{sel.size ? `${sel.size} người · mỗi người` : "Chưa chọn người nhận"}</p>
            <p className="t-heading-sm tabular">{sel.size ? vnd(s.perPerson) : "—"}</p>
          </div>
          <div className="text-right">
            <p className="t-caption text-ink-2">Tổng chia</p>
            <p className="t-title tabular">{vnd(s.total)}</p>
          </div>
        </div>
        {tooSmall ? (
          <p className="t-caption text-red">Số tiền quá ít để chia cho {sel.size} người (mỗi người chưa tới 1.000đ).</p>
        ) : ready ? (
          <p className="t-caption text-ink-2">Làm tròn xuống nghìn đồng. Sau khi chia, quỹ còn <b className="tabular text-ink">{vnd(balance - s.total)}</b>{s.rest > 0 ? ` (gồm ${vnd(s.rest)} lẻ không chia hết)` : ""}.</p>
        ) : null}
        <Submit disabled={!ready} pendingText="Đang chia…">Chia cho {sel.size || "…"} người</Submit>
      </StickyFooter>
    </ActionForm>
  );
}
