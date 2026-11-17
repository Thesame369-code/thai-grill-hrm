"use client";

import { ActionForm, SheetButton, Submit, TextArea } from "@/components/client";
import { ChoiceChips } from "@/components/ui";
import { disputePayslip } from "@/lib/actions/payslip";

const CATS = ["Số ca / giờ công", "Tăng ca chưa được tính", "Phụ cấp / thưởng", "Khấu trừ", "Khác"].map((x) => ({ value: x, label: x }));

export function DisputeSheet({ id }: { id: string }) {
  return (
    <SheetButton label="Báo sai sót" title="Báo sai sót phiếu lương" sub="Chủ quán sẽ kiểm tra và gửi lại phiếu đã sửa.">
      {(close) => (
        <ActionForm action={disputePayslip} onDone={close} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={id} />
          <p className="t-title-sm">Sai ở mục nào?</p>
          <ChoiceChips name="category" options={CATS} required />
          <TextArea name="description" label="Mô tả" required min={10} max={300} placeholder="vd. Ngày 20/11 em ở lại dọn bếp đến 00:05 nhưng chưa thấy tăng ca" />
          <Submit>Gửi báo sai sót</Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}
