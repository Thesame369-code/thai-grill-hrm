import type { Metadata } from "next";
import { ActionForm, SelectField, Submit, TextArea, TextField } from "@/components/client";
import { BrandBand, Page, StickyFooter, TopBar } from "@/components/shell";
import { Card, ChoiceChips, FieldLabel, Toggle } from "@/components/ui";
import { createTask } from "@/lib/actions/tasks";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { byPosition } from "@/lib/positions";

export const metadata: Metadata = { title: "Giao việc" };

export default async function NewTask() {
  const me = await requireMe(["owner", "manager"]);
  const db = admin();
  const [{ data: tpl }, { data: pos }, { data: emps }] = await Promise.all([
    db.from("shift_templates").select("id, name, start_time, end_time").eq("branch_id", me.branchId).eq("active", true).order("start_time"),
    db.from("positions").select("id, name").order("name"),
    db.from("employees").select("id, full_name, employee_branches!inner(branch_id)").eq("status", "active").eq("role", "staff").eq("employee_branches.branch_id", me.branchId).order("full_name"),
  ]);
  return (
    <Page>
      <BrandBand variant="soft" height={120}><TopBar back="/quan-ly/viec-ca" title="Giao việc mới" /></BrandBand>
      <ActionForm action={createTask} className="flex flex-col gap-4 px-4 pb-[140px] pt-2">
        <TextField name="title" label="Tên việc" required placeholder="vd. Vệ sinh bếp nướng & khay than" />
        <TextArea name="instructions" label="Hướng dẫn (mỗi bước 1 dòng)" max={500} rows={4} placeholder={"1. Đổ than nguội vào thùng kim loại\n2. Cạo sạch vỉ nướng"} />
        <Card className="flex flex-col gap-3">
          <div><FieldLabel required>Áp dụng cho ca</FieldLabel>
            <div className="mt-2 flex flex-wrap gap-2">
              {(tpl ?? []).map((t) => (
                <label key={t.id} className="t-title-sm cursor-pointer rounded-full border-[1.5px] border-line-soft bg-surface px-3.5 py-2 has-[:checked]:border-yellow has-[:checked]:bg-yellow">
                  <input type="checkbox" name="templates" value={t.id} className="sr-only" />{t.name} <span className="font-normal tabular text-ink-2">{t.start_time.slice(0, 5)}</span>
                </label>
              ))}
            </div>
          </div>
          <div><FieldLabel>Thời điểm</FieldLabel><div className="mt-2"><ChoiceChips name="phase" defaultValue="during" options={[{ value: "open", label: "Đầu ca" }, { value: "during", label: "Trong ca" }, { value: "close", label: "Cuối ca" }]} /></div></div>
          <TextField name="due_time" label="Hạn (tuỳ chọn)" type="time" />
        </Card>
        <Card className="flex flex-col gap-3">
          <SelectField name="assign" label="Giao cho" defaultValue={`pos:${[...(pos ?? [])].sort(byPosition((p) => p.name))[0]?.id ?? ""}`} options={[
            ...[...(pos ?? [])].sort(byPosition((p) => p.name)).map((p) => ({ value: `pos:${p.id}`, label: `Vị trí: ${p.name}` })),
            { value: "all:", label: "Mọi người trong ca" },
            ...(emps ?? []).map((e) => ({ value: `emp:${e.id}`, label: `Riêng: ${e.full_name}` })),
          ]} />
          <div><FieldLabel>Lặp lại</FieldLabel><div className="mt-2"><ChoiceChips name="repeat" defaultValue="daily" options={[{ value: "daily", label: "Mỗi ngày" }, { value: "once", label: "Chỉ 1 ngày" }]} /></div></div>
          <TextField name="work_date" label="Ngày (nếu chỉ 1 ngày)" type="date" defaultValue={todayVN()} />
        </Card>
        <Card><Toggle name="requires_photo" label="Bắt buộc chụp ảnh minh chứng" sub="Ảnh có đóng dấu giờ và tên người làm" /></Card>
        <StickyFooter><Submit>Giao việc</Submit></StickyFooter>
      </ActionForm>
    </Page>
  );
}
