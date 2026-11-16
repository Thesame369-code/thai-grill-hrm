"use client";

import { useState } from "react";
import { IconMoon, IconPlus } from "@/components/icons";
import { Badge, Button, Card, Field, PageHeader, Sheet, cx, formatVND, inputCls, useToast } from "@/components/ui";
import { useHrm } from "@/lib/demo/store";
import { formatHours, isOvernight, templateMinutes } from "@/lib/schedule";
import type { ShiftTemplate } from "@/lib/types";

type Draft = Omit<ShiftTemplate, "id" | "branchId"> & { id?: string };

const COLORS = ["#f97316", "#0ea5e9", "#7c3aed", "#16a34a", "#db2777", "#ca8a04", "#0d9488", "#64748b"];

export default function TemplatesPage() {
  const hrm = useHrm();
  const { canManage, templates, schedules } = hrm;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const { toast, toastNode } = useToast();

  if (!canManage) {
    return <Card className="p-6 text-sm text-muted">Chỉ chủ quán và quản lý xem được trang này.</Card>;
  }

  const open = (t?: ShiftTemplate) => {
    setError("");
    setDraft(
      t
        ? { ...t }
        : {
            name: "",
            startTime: "17:00",
            endTime: "23:00",
            unpaidBreakMinutes: 0,
            coefficient: 1,
            color: COLORS[templates.length % COLORS.length],
            active: true,
          },
    );
  };

  const save = () => {
    if (!draft) return;
    const r = hrm.upsertTemplate(draft);
    if (!r.ok) return setError(r.error);
    toast(draft.id ? "Đã lưu ca mẫu" : `Đã tạo ${r.value.name}`);
    setDraft(null);
  };

  const sorted = [...templates].sort((a, b) => Number(b.active) - Number(a.active) || a.startTime.localeCompare(b.startTime));

  return (
    <div>
      <PageHeader
        title="Ca mẫu"
        subtitle="Khung giờ dùng để xếp lịch"
        action={
          <Button onClick={() => open()}>
            <IconPlus size={18} /> Thêm ca
          </Button>
        }
      />

      {/* Thước 24h trực quan */}
      <Card className="mb-4 p-4">
        <div className="mb-2 grid grid-cols-8 text-[11px] text-muted tabular-nums">
          {[6, 9, 12, 15, 18, 21, 24, 3].map((h) => (
            <span key={h} className="border-l border-line pl-1">{String(h % 24).padStart(2, "0")}h</span>
          ))}
        </div>
        <div className="space-y-1.5">
          {sorted
            .filter((t) => t.active)
            .map((t) => {
              const [sh, sm] = t.startTime.split(":").map(Number);
              // Thước bắt đầu từ 06:00, dài 24h.
              const startFrom6 = (((sh * 60 + sm) - 360 + 1440) % 1440) / 1440;
              const len = templateMinutes(t) / 1440;
              return (
                <div key={t.id} className="relative h-6 rounded-md bg-black/[0.04]">
                  <div
                    className="absolute inset-y-0 flex items-center overflow-hidden rounded-md px-2 text-[11px] font-semibold whitespace-nowrap text-white"
                    style={{ left: `${startFrom6 * 100}%`, width: `${Math.min(len, 1 - startFrom6) * 100}%`, background: t.color }}
                  >
                    {t.name}
                  </div>
                </div>
              );
            })}
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        {sorted.map((t) => {
          const used = schedules.filter((s) => s.shiftTemplateId === t.id && s.status !== "cancelled").length;
          return (
            <button key={t.id} onClick={() => open(t)} className={cx("text-left", !t.active && "opacity-55")}>
              <Card className="flex h-full items-start gap-3 p-4 hover:border-ember-500/40">
                <span className="mt-1 h-10 w-1.5 shrink-0 rounded-full" style={{ background: t.color }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{t.name}</span>
                    {!t.active && <Badge>Đã tắt</Badge>}
                    {isOvernight(t) && (
                      <Badge tone="neutral">
                        <IconMoon size={12} /> Qua đêm
                      </Badge>
                    )}
                  </div>
                  <div className="mt-0.5 text-xl font-bold tabular-nums">
                    {t.startTime} – {t.endTime}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
                    <span>{formatHours(templateMinutes(t) - t.unpaidBreakMinutes)} tính công</span>
                    {t.unpaidBreakMinutes > 0 && <span>nghỉ {t.unpaidBreakMinutes}p</span>}
                    {t.coefficient !== 1 && <span>hệ số ×{t.coefficient}</span>}
                    {t.shiftRate != null && <span>{formatVND(t.shiftRate)}/ca</span>}
                    <span>{used} lượt xếp</span>
                  </div>
                </div>
              </Card>
            </button>
          );
        })}
      </div>

      <Sheet
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? "Sửa ca mẫu" : "Thêm ca mẫu"}
        footer={
          <div className="space-y-2">
            {error && <p className="text-sm font-medium text-chili">{error}</p>}
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setDraft(null)}>
                Huỷ
              </Button>
              <Button className="flex-1" onClick={save}>
                Lưu
              </Button>
            </div>
          </div>
        }
      >
        {draft && (
          <div className="space-y-4">
            <Field label="Tên ca">
              <input
                className={inputCls}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Ca tối"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bắt đầu">
                <input type="time" className={inputCls} value={draft.startTime} onChange={(e) => setDraft({ ...draft, startTime: e.target.value })} />
              </Field>
              <Field label="Kết thúc">
                <input type="time" className={inputCls} value={draft.endTime} onChange={(e) => setDraft({ ...draft, endTime: e.target.value })} />
              </Field>
            </div>
            {draft.startTime !== draft.endTime && (
              <p className="-mt-2 text-sm text-muted">
                Dài {formatHours(templateMinutes(draft))}
                {isOvernight(draft) && " · kết thúc ngày hôm sau"}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nghỉ giữa ca (không lương)">
                <div className="relative">
                  <input
                    className={cx(inputCls, "pr-12")}
                    inputMode="numeric"
                    value={draft.unpaidBreakMinutes || ""}
                    onChange={(e) => setDraft({ ...draft, unpaidBreakMinutes: Number(e.target.value.replace(/\D/g, "")) || 0 })}
                    placeholder="0"
                  />
                  <span className="absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">phút</span>
                </div>
              </Field>
              <Field label="Hệ số lương" hint="1 = bình thường">
                <select
                  className={inputCls}
                  value={draft.coefficient}
                  onChange={(e) => setDraft({ ...draft, coefficient: Number(e.target.value) })}
                >
                  {[...new Set([1, 1.1, 1.2, 1.3, 1.5, 2, draft.coefficient])].sort((a, b) => a - b).map((c) => (
                    <option key={c} value={c}>
                      ×{c}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Giá riêng cho ca này (lương theo ca)" hint="Bỏ trống thì dùng lương ca của từng nhân viên">
              <input
                className={cx(inputCls, "tabular-nums")}
                inputMode="numeric"
                value={draft.shiftRate == null ? "" : draft.shiftRate.toLocaleString("vi-VN")}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, "");
                  setDraft({ ...draft, shiftRate: d ? Number(d) : undefined });
                }}
                placeholder="—"
              />
            </Field>
            <Field label="Màu">
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDraft({ ...draft, color: c })}
                    className={cx("h-9 w-9 rounded-full ring-offset-2", draft.color === c && "ring-2 ring-ink")}
                    style={{ background: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </Field>
            {draft.id && (
              <label className="flex items-center justify-between rounded-xl border border-line p-3">
                <span>
                  <span className="block font-medium">Đang dùng</span>
                  <span className="block text-xs text-muted">Tắt thì không xếp mới được, lịch cũ vẫn giữ</span>
                </span>
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-ember-500"
                  checked={draft.active}
                  onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                />
              </label>
            )}
          </div>
        )}
      </Sheet>
      {toastNode}
    </div>
  );
}
