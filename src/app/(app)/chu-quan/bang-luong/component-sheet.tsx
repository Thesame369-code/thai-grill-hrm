"use client";
import { ActionForm, ActionButton, SheetButton, Submit, TextField, type Result } from "@/components/client";
import { ChoiceChips } from "@/components/ui";

export function ComponentSheet({ periodId, employeeId, name, comps, add, remove }: { periodId: string; employeeId: string; name: string; comps: { id: string; kind: string; label: string; amount: number }[]; add: (s: unknown, fd: FormData) => Promise<Result>; remove: (id: string) => Promise<Result> }) {
  return (
    <SheetButton label="+ Khoản" variant="ghost" size="sm" full={false} className="!h-auto !min-h-0 rounded-full border-[1.5px] border-dashed border-line !px-2.5 !py-0.5 text-[12px] text-ink-2" title={`Khoản thêm cho ${name}`} sub="Áp dụng cho kỳ lương này">
      {(close) => (
        <div className="flex flex-col gap-4">
          {comps.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {comps.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-[16px] bg-subtle px-3 py-2">
                  <span className="t-body">{c.label} · {c.kind === "penalty" || c.kind === "deduction" ? "−" : "+"}{c.amount.toLocaleString("vi-VN")}đ</span>
                  <ActionButton action={remove} args={[c.id]} variant="ghost" size="sm">Xoá</ActionButton>
                </div>
              ))}
            </div>
          )}
          <ActionForm action={add} onDone={(r) => r.ok && close()} className="flex flex-col gap-3">
            <input type="hidden" name="period_id" value={periodId} /><input type="hidden" name="employee_id" value={employeeId} />
            <ChoiceChips name="kind" defaultValue="allowance" options={[{ value: "allowance", label: "Phụ cấp" }, { value: "bonus", label: "Thưởng" }, { value: "penalty", label: "Phạt" }, { value: "deduction", label: "Khấu trừ" }]} />
            <TextField name="label" label="Tên khoản" required placeholder="vd. Gửi xe, Thưởng doanh số" />
            <TextField name="amount" label="Số tiền (đ)" required inputMode="numeric" placeholder="150000" />
            <Submit>Thêm khoản</Submit>
          </ActionForm>
        </div>
      )}
    </SheetButton>
  );
}
