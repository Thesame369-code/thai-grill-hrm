"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/client";
import { Icon } from "@/components/icons";
import { toast } from "@/components/toast";
import { buttonClass, cx } from "@/components/ui";
import { deleteEmployee, setEmployeeActive } from "@/lib/actions/staff";

/** Công tắc Hoạt động (active/passive) + xoá nhanh — hiện khi bấm "Loại bỏ" ở danh sách nhân viên. */
export function RowControls({ id, name, active }: { id: string; name: string; active: boolean }) {
  const [on, setOn] = useState(active);
  const [ask, setAsk] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toggle = () => {
    const next = !on;
    setOn(next);
    start(async () => {
      const r = await setEmployeeActive(id, next);
      if (!r.ok) { setOn(!next); return void toast(r.error, "err"); }
      toast(next ? `${name}: đang hoạt động` : `${name}: đã tạm ngưng`);
      router.refresh();
    });
  };
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <button type="button" role="switch" aria-checked={on} aria-label={`${name} — ${on ? "đang hoạt động, bấm để tạm ngưng" : "đang tạm ngưng, bấm để hoạt động"}`} disabled={pending} onClick={toggle}
        className={cx("relative h-7 w-12 rounded-full transition", on ? "bg-green-bright" : "bg-emphasized", pending && "opacity-60")}>
        <span className={cx("absolute left-[3px] top-[3px] size-[22px] rounded-full bg-white shadow transition", on && "translate-x-5")} />
      </button>
      <button type="button" aria-label={`Xoá ${name}`} onClick={() => setAsk(true)} className="inline-flex size-9 items-center justify-center rounded-full text-red active:bg-red-soft"><Icon name="trash" size={17} /></button>
      <Dialog open={ask} onClose={() => setAsk(false)}>
        <span className="mx-auto mb-3 inline-flex size-12 items-center justify-center rounded-full bg-red-subtle text-red"><Icon name="trash" size={22} /></span>
        <h3 className="t-heading-sm">Xoá hẳn {name}?</h3>
        <p className="t-body mt-2 text-ink-2">Chỉ dùng cho tài khoản <b>tạo nhầm</b>. Người đã đi làm thì tắt <b>Hoạt động</b> (tạm ngưng) hoặc <b>Cho nghỉ việc</b> trong hồ sơ để giữ lịch sử lương.</p>
        <div className="mt-5 flex flex-col gap-2">
          <button className={buttonClass("danger", "lg", true)} disabled={pending} onClick={() => start(async () => { const r = await deleteEmployee(id); setAsk(false); if (!r.ok) return void toast(r.error, "err"); toast(`Đã xoá ${name}`); router.refresh(); })}>{pending ? "Đang xoá…" : "Xoá vĩnh viễn"}</button>
          <button className={buttonClass("ghost", "lg", true)} onClick={() => setAsk(false)}>Giữ lại</button>
        </div>
      </Dialog>
    </span>
  );
}
