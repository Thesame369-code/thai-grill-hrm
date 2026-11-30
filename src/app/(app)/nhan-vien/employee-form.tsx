"use client";

import { useState } from "react";
import { ActionForm, Dialog, SelectField, Submit, TextField } from "@/components/client";
import { byPosition } from "@/lib/positions";
import { Icon } from "@/components/icons";
import { buttonClass, cx } from "@/components/ui";
import { createEmployee, updateEmployee } from "@/lib/actions/staff";
import { vnd } from "@/lib/format";

export type EmpInit = { id?: string; full_name?: string; phone?: string; position_id?: string | null; role?: string; pay_type?: string; shift_rate?: number | null; standard_shift_hours?: number; hourly_rate?: number | null; monthly_salary?: number | null; hired_on?: string | null; bank_name?: string | null; bank_account?: string | null };

export function EmployeeForm({ init = {}, positions, isOwner, today }: { init?: EmpInit; positions: { id: string; name: string }[]; isOwner: boolean; today: string }) {
  const sortedPos = [...positions].sort(byPosition((p) => p.name));
  const [payType, setPayType] = useState(init.pay_type ?? "hourly"); // quán chủ yếu trả theo giờ
  const [rate, setRate] = useState(String(init.shift_rate ?? ""));
  const [hours, setHours] = useState(String(init.standard_shift_hours ?? 6));
  const [created, setCreated] = useState<{ id: string; password: string; name: string; phone: string } | null>(null);
  const editing = !!init.id;
  const perHour = Number(rate.replace(/\D/g, "")) / (Number(hours.replace(",", ".")) || 6);
  const types = [["hourly", "Theo giờ"], ["per_shift", "Theo ca"], ...(isOwner ? [["monthly", "Theo tháng"]] : [])];
  return (
    <>
      <ActionForm action={editing ? updateEmployee : createEmployee} onDone={(r) => { if (!editing && r.ok) setCreated(r.data); }} className="flex flex-col gap-3">
        {editing && <input type="hidden" name="id" value={init.id} />}
        <TextField name="full_name" label="Họ và tên" required defaultValue={init.full_name} placeholder="vd. Đặng Minh Khoa" />
        <TextField name="phone" label="Số điện thoại (đăng nhập)" icon="phone" inputMode="tel" required defaultValue={init.phone} hint={editing ? undefined : "Mật khẩu tạm sẽ hiện sau khi tạo, nhân viên đổi ở lần đăng nhập đầu."} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField name="position_id" label="Vị trí" defaultValue={init.position_id ?? sortedPos[0]?.id} options={sortedPos.map((p) => ({ value: p.id, label: p.name }))} />
          <SelectField name="role" label="Vai trò" defaultValue={init.role ?? "staff"} options={[{ value: "staff", label: "Nhân viên" }, ...(isOwner ? [{ value: "manager", label: "Quản lý" }, { value: "owner", label: "Chủ quán" }] : [])]} />
        </div>
        <p className="t-title-sm mt-1">Kiểu trả lương</p>
        <input type="hidden" name="pay_type" value={payType} />
        <div className="flex rounded-full bg-subtle p-1">
          {types.map(([v, l]) => (
            <button key={v} type="button" onClick={() => setPayType(v)} className={cx("t-title-sm flex-1 rounded-full py-2.5", payType === v ? "bg-surface shadow-[var(--shadow-low)]" : "text-ink-2")}>{l}</button>
          ))}
        </div>
        {payType === "per_shift" && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="block rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-2.5 focus-within:border-yellow-line"><span className="t-caption block text-ink-2">Giá mỗi ca *</span><input name="shift_rate" inputMode="numeric" value={rate ? Number(rate.replace(/\D/g, "")).toLocaleString("vi-VN") : ""} onChange={(e) => setRate(e.target.value)} className="t-body h-8 w-full bg-transparent text-[15px] outline-none" placeholder="280.000" /></label>
              <label className="block rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-2.5 focus-within:border-yellow-line"><span className="t-caption block text-ink-2">Giờ mỗi ca</span><input name="standard_shift_hours" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} className="t-body h-8 w-full bg-transparent text-[15px] outline-none" /></label>
            </div>
            {perHour > 0 && <p className="t-caption text-ink-2">= {vnd(Math.round(perHour))}/giờ · dùng để tính tăng ca & trừ đi trễ</p>}
          </>
        )}
        {payType === "hourly" && <TextField name="hourly_rate" label="Lương mỗi giờ" inputMode="numeric" required defaultValue={init.hourly_rate ?? ""} placeholder="25000" />}
        {payType === "monthly" && <TextField name="monthly_salary" label="Lương tháng" inputMode="numeric" required defaultValue={init.monthly_salary ?? ""} placeholder="12000000" hint="Tăng ca tính theo 26 ngày × 8 giờ" />}
        {editing && <TextField name="pay_effective_from" label="Mức lương trên áp dụng từ ngày" type="date" defaultValue={today} hint="Chỉ có tác dụng khi đổi lương. Ca trước ngày này vẫn tính mức cũ — vd thử việc 22k, từ 01/12 lên 25k." />}
        <TextField name="hired_on" label="Ngày vào làm" type="date" defaultValue={init.hired_on ?? today} />
        {editing && (
          <div className="grid grid-cols-2 gap-3">
            <TextField name="bank_name" label="Ngân hàng" defaultValue={init.bank_name ?? ""} />
            <TextField name="bank_account" label="Số tài khoản" inputMode="numeric" defaultValue={init.bank_account ?? ""} />
          </div>
        )}
        <Submit className="mt-2">{editing ? "Lưu thay đổi" : "Thêm & tạo tài khoản"}</Submit>
      </ActionForm>
      <Dialog open={!!created} onClose={() => (window.location.href = `/nhan-vien/${created?.id}`)}>
        {created && (
          <>
            <span className="mx-auto mb-3 inline-flex size-12 items-center justify-center rounded-full bg-green-soft text-green"><Icon name="check" size={24} strokeWidth={2.4} /></span>
            <h3 className="t-heading-sm">Đã thêm {created.name}</h3>
            <p className="t-body mt-2 text-ink-2">Gửi cho nhân viên thông tin đăng nhập dưới đây. Mật khẩu chỉ hiện một lần.</p>
            <div className="mt-3 rounded-[20px] bg-subtle p-4 text-left">
              <p className="t-caption text-ink-2">Số điện thoại</p><p className="t-title tabular">{created.phone}</p>
              <p className="t-caption mt-2 text-ink-2">Mật khẩu tạm</p><p className="t-heading tabular tracking-wider">{created.password}</p>
            </div>
            <button className={cx(buttonClass("primary", "lg", true), "mt-4")} onClick={() => { navigator.clipboard?.writeText(`Ghiền Thái — đăng nhập app nhân sự\nSĐT: ${created.phone}\nMật khẩu tạm: ${created.password}\n${window.location.origin}`); window.location.href = `/nhan-vien/${created.id}`; }}>Sao chép & xong</button>
          </>
        )}
      </Dialog>
    </>
  );
}
