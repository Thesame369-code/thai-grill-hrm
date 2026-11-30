import type { Metadata } from "next";
import Link from "next/link";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, cx, Pill } from "@/components/ui";
import { Icon } from "@/components/icons";
import { addComponent, removeComponent } from "@/lib/actions/payroll";
import { minutesLabel, PAY_TYPE_LABEL, shortName, vnd } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { periodToClose, previewPayroll } from "@/lib/server/payroll-data";
import { admin } from "@/lib/supabase/admin";
import { ComponentSheet } from "./component-sheet";

export const metadata: Metadata = { title: "Bảng lương" };

export default async function PayrollTable({ searchParams }: { searchParams: Promise<{ ky?: string }> }) {
  const me = await requireMe(["owner"]);
  const p = await periodToClose(me.branchId, (await searchParams).ky);
  const draft = p.status === "draft";
  type Row = { id: string; name: string; pos: string; payType: string; shifts: number; minutes: number; ot: number; extras: number; net: number; slipId?: string; slipStatus?: string; comps: { id?: string; kind: string; label: string; amount: number }[] };
  let rows: Row[];
  if (draft) {
    const { rows: r } = await previewPayroll(me.branchId, p);
    rows = r.map(({ emp, built }) => ({ id: emp.id, name: emp.full_name, pos: emp.positions?.name ?? "", payType: emp.pay_type, shifts: built.payslip.workedShifts, minutes: built.payslip.totalRegularMinutes, ot: built.payslip.overtimePay, extras: built.payslip.allowances + built.payslip.bonuses - built.payslip.penalties - built.payslip.deductions, net: built.payslip.net, comps: built.components as any }));
  } else {
    const { data } = await admin().from("payslips").select("id, status, net, overtime_pay, allowances, bonuses, penalties, deductions, total_regular_minutes, detail, employees(id, full_name, pay_type, positions(name))").eq("period_id", p.id);
    rows = ((data ?? []) as any[]).map((s) => ({ id: s.employees.id, name: s.employees.full_name, pos: s.employees.positions?.name ?? "", payType: s.employees.pay_type, shifts: s.detail?.workedShifts ?? 0, minutes: s.total_regular_minutes, ot: s.overtime_pay, extras: s.allowances + s.bonuses - s.penalties - s.deductions, net: s.net, slipId: s.id, slipStatus: s.status, comps: s.detail?.components ?? [] })).sort((a, b) => a.name.localeCompare(b.name));
  }
  const total = rows.reduce((t, r) => t + r.net, 0);
  const csv = "data:text/csv;charset=utf-8," + encodeURIComponent("﻿Nhân viên,Vị trí,Hình thức,Số ca,Giờ công,Tăng ca,Phụ cấp/thưởng/phạt,Thực nhận\n" + rows.map((r) => [r.name, r.pos, PAY_TYPE_LABEL[r.payType], r.shifts, (r.minutes / 60).toFixed(1), r.ot, r.extras, r.net].join(",")).join("\n"));
  const STATUS: Record<string, { l: string; t: any }> = { sent: { l: "Chưa xác nhận", t: "neutral" }, confirmed: { l: "Đã xác nhận", t: "positive" }, disputed: { l: "Khiếu nại", t: "negative" }, paid: { l: "Đã trả", t: "positive" } };
  return (
    <Page>
      <BrandBand variant="soft" height={170}>
        <TopBar back={`/chu-quan/chot-luong?ky=${p.id}`} title={`Bảng lương T${Number(p.period_start.slice(5, 7))}/${p.period_start.slice(0, 4)}`} sub={draft ? "Tạm tính · chưa chốt" : "Đã chốt"} right={<a href={csv} download={`bang-luong-${p.period_start.slice(0, 7)}.csv`} aria-label="Tải bảng lương" className="inline-flex size-11 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]"><Icon name="download" size={18} /></a>} />
        <div className="mt-3 flex items-center justify-between rounded-[20px] bg-surface px-4 py-3 shadow-[var(--shadow-low)]"><span className="t-caption text-ink-2">{rows.length} người · tổng thực nhận</span><span className="t-title tabular">{vnd(total)}</span></div>
      </BrandBand>
      <div className="flex flex-col gap-2.5 px-4 pb-[120px] pt-4">
        {rows.map((r) => {
          const inner = (
            <>
              <div className="flex items-center gap-3">
                <Avatar name={r.name} size={38} />
                <div className="min-w-0 flex-1"><p className="t-title-sm truncate">{r.name}</p><p className="t-caption text-ink-2">{r.pos} · {r.shifts} ca · {minutesLabel(r.minutes)}</p></div>
                <div className="text-right"><p className="t-title tabular">{vnd(r.net)}</p>{r.slipStatus ? <Pill tone={STATUS[r.slipStatus]?.t}>{STATUS[r.slipStatus]?.l}</Pill> : <p className="t-caption text-ink-2">{PAY_TYPE_LABEL[r.payType]}</p>}</div>
              </div>
              {(r.ot > 0 || r.comps.length > 0 || !r.slipId) && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[50px]">
                  {r.ot > 0 && <span className="t-caption rounded-full bg-yellow-soft px-2 py-0.5">Tăng ca +{vnd(r.ot)}</span>}
                  {r.comps.map((c, i) => <span key={c.id ?? i} className={cx("t-caption rounded-full px-2 py-0.5", c.kind === "penalty" || c.kind === "deduction" ? "bg-red-soft text-red" : "bg-green-soft text-green")}>{c.label} {c.kind === "penalty" || c.kind === "deduction" ? "−" : "+"}{vnd(c.amount)}</span>)}
                  {!r.slipId && <ComponentSheet periodId={p.id} employeeId={r.id} name={shortName(r.name)} comps={r.comps.filter((c) => c.id) as any} add={addComponent} remove={removeComponent} />}
                </div>
              )}
            </>
          );
          return r.slipId ? (
            <Link key={r.id} href={`/phieu-luong/${r.slipId}`} className="rounded-[24px] bg-surface p-3.5 shadow-[var(--shadow-low)]">{inner}</Link>
          ) : (
            <div key={r.id} className="rounded-[24px] bg-surface p-3.5 shadow-[var(--shadow-low)]">
              {inner}
            </div>
          );
        })}
      </div>
    </Page>
  );
}
