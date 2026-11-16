"use client";

import { useState } from "react";
import { IconPlus, IconSearch } from "@/components/icons";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Field,
  PageHeader,
  Segmented,
  Sheet,
  cx,
  formatVND,
  inputCls,
  useToast,
} from "@/components/ui";
import { useHrm } from "@/lib/demo/store";
import { PAY_TYPE_LABEL, ROLE_LABEL, type Employee, type PayType, type Role } from "@/lib/types";

type Draft = Omit<Employee, "id" | "code"> & { id?: string; code?: string };

const EMPTY: Draft = {
  fullName: "",
  phone: "",
  positionId: undefined,
  role: "staff",
  payType: "hourly",
  hourlyRate: undefined,
  shiftRate: undefined,
  status: "active",
};

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

export default function EmployeesPage() {
  const hrm = useHrm();
  const { me, canManage, employees, positions } = hrm;
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"active" | "inactive">("active");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const { toast, toastNode } = useToast();

  if (!me || !canManage) {
    return <Card className="p-6 text-sm text-muted">Chỉ chủ quán và quản lý xem được trang này.</Card>;
  }
  const isOwner = me.role === "owner";

  const list = employees
    .filter((e) => e.status === status)
    .filter((e) => !q || norm(e.fullName).includes(norm(q)) || e.code.toLowerCase().includes(q.toLowerCase()) || e.phone?.includes(q))
    .sort((a, b) => a.code.localeCompare(b.code));

  const grouped = positions
    .map((p) => ({ name: p.name, rows: list.filter((e) => e.positionId === p.id) }))
    .concat([{ name: "Chưa có vị trí", rows: list.filter((e) => !e.positionId) }])
    .filter((g) => g.rows.length);

  const open = (e?: Employee) => {
    setError("");
    setDraft(e ? { ...e } : { ...EMPTY, positionId: positions[0]?.id });
  };

  const save = () => {
    if (!draft) return;
    const r = hrm.upsertEmployee(draft);
    if (!r.ok) return setError(r.error);
    toast(draft.id ? "Đã lưu thay đổi" : `Đã thêm ${r.value.fullName} (${r.value.code})`);
    setDraft(null);
  };

  // Quản lý không được sửa chủ quán / quản lý khác, không được phong quyền.
  const canEdit = (e: Employee) => isOwner || e.role === "staff";
  const activeCount = employees.filter((e) => e.status === "active").length;

  return (
    <div>
      <PageHeader
        title="Nhân viên"
        subtitle={`${activeCount} người đang làm`}
        action={
          <Button onClick={() => open()}>
            <IconPlus size={18} /> Thêm
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <IconSearch size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input
            className={cx(inputCls, "pl-10")}
            placeholder="Tìm tên, mã, số điện thoại"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { value: "active", label: "Đang làm" },
            { value: "inactive", label: "Đã nghỉ" },
          ]}
        />
      </div>

      {grouped.length === 0 && <Card className="p-6 text-center text-sm text-muted">Không có ai.</Card>}

      <div className="space-y-5">
        {grouped.map((g) => (
          <section key={g.name}>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
              {g.name} · {g.rows.length}
            </h2>
            <Card className="divide-y divide-line">
              {g.rows.map((e) => (
                <button
                  key={e.id}
                  disabled={!canEdit(e)}
                  onClick={() => open(e)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left enabled:hover:bg-cream"
                >
                  <Avatar name={e.fullName} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold">{e.fullName}</span>
                      {e.role !== "staff" && <Badge tone="ember">{ROLE_LABEL[e.role]}</Badge>}
                    </span>
                    <span className="block text-sm text-muted">
                      {e.code}
                      {e.phone && ` · ${e.phone}`}
                    </span>
                  </span>
                  <span className="text-right text-sm leading-tight">
                    <span className="block font-semibold tabular-nums">
                      {e.payType === "hourly" ? formatVND(e.hourlyRate) : formatVND(e.shiftRate)}
                    </span>
                    <span className="block text-xs text-muted">
                      {e.payType === "hourly" ? "/ giờ" : "/ ca"}
                    </span>
                  </span>
                </button>
              ))}
            </Card>
          </section>
        ))}
      </div>

      <Sheet
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? `Sửa · ${draft.code}` : "Thêm nhân viên"}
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
            <Field label="Họ và tên">
              <input
                className={inputCls}
                value={draft.fullName}
                autoFocus={!draft.id}
                onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                placeholder="Nguyễn Văn A"
              />
            </Field>
            <Field label="Số điện thoại" hint="Dùng để đăng nhập khi có tài khoản thật">
              <input
                className={inputCls}
                inputMode="tel"
                value={draft.phone ?? ""}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value.replace(/[^\d+]/g, "") })}
                placeholder="09xxxxxxxx"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Vị trí">
                <select
                  className={inputCls}
                  value={draft.positionId ?? ""}
                  onChange={(e) => setDraft({ ...draft, positionId: e.target.value || undefined })}
                >
                  <option value="">—</option>
                  {positions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Vai trò">
                <select
                  className={inputCls}
                  value={draft.role}
                  disabled={!isOwner}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}
                >
                  {(["staff", "manager", "owner"] as Role[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field label="Cách trả lương">
              <div className="grid grid-cols-2 gap-2">
                {(["hourly", "per_shift"] as PayType[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setDraft({ ...draft, payType: p })}
                    className={cx(
                      "h-11 rounded-xl border text-sm font-semibold",
                      draft.payType === p ? "border-ember-500 bg-ember-50 text-ember-700" : "border-line",
                    )}
                  >
                    {PAY_TYPE_LABEL[p]}
                  </button>
                ))}
              </div>
            </Field>

            {draft.payType === "hourly" ? (
              <MoneyField
                label="Lương mỗi giờ"
                value={draft.hourlyRate}
                onChange={(v) => setDraft({ ...draft, hourlyRate: v })}
                suffix="đ / giờ"
              />
            ) : (
              <MoneyField
                label="Lương mỗi ca"
                hint="Ca dài/ngắn khác nhau có thể đặt giá riêng ở Ca mẫu"
                value={draft.shiftRate}
                onChange={(v) => setDraft({ ...draft, shiftRate: v })}
                suffix="đ / ca"
              />
            )}

            {draft.id && draft.id !== me.id && (
              <Field label="Trạng thái">
                <div className="grid grid-cols-2 gap-2">
                  {(["active", "inactive"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setDraft({ ...draft, status: s })}
                      className={cx(
                        "h-11 rounded-xl border text-sm font-semibold",
                        draft.status === s
                          ? s === "active"
                            ? "border-basil bg-basil/10 text-basil"
                            : "border-chili bg-chili/5 text-chili"
                          : "border-line",
                      )}
                    >
                      {s === "active" ? "Đang làm" : "Đã nghỉ việc"}
                    </button>
                  ))}
                </div>
              </Field>
            )}
          </div>
        )}
      </Sheet>
      {toastNode}
    </div>
  );
}

function MoneyField({
  label,
  hint,
  value,
  onChange,
  suffix,
}: {
  label: string;
  hint?: string;
  value?: number;
  onChange: (v: number | undefined) => void;
  suffix: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <div className="relative">
        <input
          className={cx(inputCls, "pr-20 tabular-nums")}
          inputMode="numeric"
          value={value == null ? "" : value.toLocaleString("vi-VN")}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            onChange(digits ? Number(digits) : undefined);
          }}
          placeholder="0"
        />
        <span className="absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">{suffix}</span>
      </div>
    </Field>
  );
}
