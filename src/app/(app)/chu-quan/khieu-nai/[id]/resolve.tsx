"use client";
import { useState } from "react";
import { ActionForm, Submit, TextArea, TextField, type Result } from "@/components/client";
import { Card, ChoiceChips, cx } from "@/components/ui";

export function ResolveForm({ id, action }: { id: string; action: (s: unknown, fd: FormData) => Promise<Result> }) {
  const [accept, setAccept] = useState(true);
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={accept ? "accept" : "reject"} />
      <div className="flex rounded-full bg-subtle p-1">
        {[[true, "Chấp nhận & điều chỉnh"], [false, "Giữ nguyên"]].map(([v, l]) => (
          <button key={String(v)} type="button" onClick={() => setAccept(v as boolean)} className={cx("t-title-sm flex-1 rounded-full py-2.5", accept === v ? "bg-surface shadow-[var(--shadow-low)]" : "text-ink-2")}>{l as string}</button>
        ))}
      </div>
      {accept && (
        <Card className="flex flex-col gap-3">
          <ChoiceChips name="sign" defaultValue="+" options={[{ value: "+", label: "Cộng thêm" }, { value: "-", label: "Trừ bớt" }]} />
          <TextField name="adjustment" label="Số tiền điều chỉnh (đ) — để trống nếu chỉ sửa giải thích" inputMode="numeric" placeholder="46667" />
        </Card>
      )}
      <TextArea name="response" label="Phản hồi cho nhân viên" required min={5} max={300} placeholder={accept ? "vd. Đúng là thiếu 1 giờ tăng ca ngày 13/10, đã cộng thêm." : "vd. Ngày 13/10 em ra ca 23:02 theo chấm công, không có tăng ca."} />
      <Submit>{accept ? "Gửi & cập nhật phiếu" : "Gửi phản hồi"}</Submit>
      <p className="t-caption text-center text-ink-2">Phiếu sẽ được gửi lại để nhân viên xác nhận</p>
    </ActionForm>
  );
}
