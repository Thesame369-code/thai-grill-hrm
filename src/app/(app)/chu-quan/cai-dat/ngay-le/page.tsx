import type { Metadata } from "next";
import { ActionButton, ActionForm } from "@/components/client";
import { AddHoliday } from "./add-holiday";
import { BrandBand, Page, StickyFooter, TopBar } from "@/components/shell";
import { Card, cx, Note, Toggle } from "@/components/ui";
import { addHoliday, removeHoliday, saveRules } from "@/lib/actions/settings";
import { ddmm } from "@/lib/format";
import { todayVN, weekdayShort } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { getBranch } from "@/lib/server/domain";
import { admin } from "@/lib/supabase/admin";
import { SettingsTabs } from "../tabs";

export const metadata: Metadata = { title: "Lương & ngày lễ" };

function Num({ name, label, value, suffix, hint }: { name: string; label: string; value: number; suffix: string; hint?: string }) {
  return (
    <label className="flex items-center gap-3 border-b border-line-soft py-3 last:border-0">
      <span className="min-w-0 flex-1"><span className="t-body block">{label}</span>{hint && <span className="t-caption block text-ink-2">{hint}</span>}</span>
      <span className="flex items-center gap-1 rounded-[14px] bg-subtle px-3 py-1.5"><input name={name} defaultValue={value} inputMode="decimal" className="t-title w-12 bg-transparent text-right tabular outline-none" /><span className="t-caption text-ink-2">{suffix}</span></span>
    </label>
  );
}

export default async function RuleSettings() {
  const me = await requireMe(["owner"]);
  const year = todayVN().slice(0, 4);
  const [b, { data: hol }] = await Promise.all([getBranch(me.branchId), admin().from("holidays").select("date, name").gte("date", `${year}-01-01`).lte("date", `${Number(year) + 1}-12-31`).order("date")]);
  const pct = (v: number) => Math.round(v * 100);
  const today = todayVN();
  return (
    <Page>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/quan-ly" title="Cài đặt" sub={(b as any).name} />
        <div className="mt-3"><SettingsTabs active="ngay-le" /></div>
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[140px] pt-4">
        <ActionForm action={saveRules} className="flex flex-col gap-4" id="rules">
          <Card>
            <p className="t-title-sm">Hệ số tăng ca</p>
            <Toggle name="flat_ot" defaultChecked={(b.ot_multiplier_weekday === 1 && b.ot_multiplier_weekend === 1)} label="Tăng ca tính bằng lương giờ thường" sub="Bật: mọi giờ tăng ca (ngày thường & cuối tuần) = lương giờ của từng người, vd 25k/giờ. Hai ô Ngày thường / Cuối tuần bên dưới sẽ không dùng." />
            <p className="t-caption mt-1 rounded-[14px] bg-yellow-soft px-3 py-2">Khi <b>tắt</b>: ở lại sau ca mà tổng giờ trong ngày chưa quá 8 tiếng vẫn tính lương thường; phần vượt 8 tiếng nhân hệ số bên dưới (mức tối thiểu theo BLLĐ 2019: 150% / 200% / 300%).</p>
            <Num name="ot_weekday" label="Ngày thường" value={pct(b.ot_multiplier_weekday)} suffix="%" hint="Luật: tối thiểu 150%" />
            <Num name="ot_weekend" label="Cuối tuần" value={pct(b.ot_multiplier_weekend)} suffix="%" hint="Tối thiểu 200%" />
            <Num name="ot_holiday" label="Ngày lễ, Tết" value={pct(b.ot_multiplier_holiday)} suffix="%" hint="Tối thiểu 300%" />
            <Num name="holiday_regular" label="Làm giờ thường ngày lễ" value={pct(b.holiday_regular_multiplier)} suffix="%" />
            <Num name="night_premium" label="Phụ cấp làm đêm (22h–6h)" value={pct(b.night_premium)} suffix="%" hint="Tối thiểu +30%" />
          </Card>
          <Card>
            <p className="t-title-sm">Chấm công & trả lương</p>
            <Num name="late_grace" label="Cho phép đi muộn" value={b.late_grace_minutes} suffix="phút" />
            <Num name="ot_min" label="Tăng ca tối thiểu" value={b.ot_min_minutes} suffix="phút" />
            <Num name="ot_rounding" label="Làm tròn tăng ca xuống" value={b.ot_rounding_minutes} suffix="phút" hint="5, 10, 15 hoặc 30" />
            <Num name="payday" label="Ngày trả lương hằng tháng" value={b.payday_of_month} suffix="ngày" />
          </Card>
        </ActionForm>
        <Card>
          <div className="flex items-center justify-between">
            <p className="t-title-sm">Ngày lễ {year}–{Number(year) + 1}</p>
            <AddHoliday action={addHoliday} />
          </div>
          <div className="mt-2">
            {(hol ?? []).map((h, i, a) => (
              <div key={h.date} className={cx("flex items-center gap-3 py-2.5", i < a.length - 1 && "border-b border-line-soft", h.date < today && "opacity-50")}>
                <span className="t-title-sm w-14 tabular">{ddmm(h.date)}</span>
                <span className="t-body min-w-0 flex-1 truncate">{h.name}</span>
                <span className="t-caption text-ink-3">{weekdayShort(h.date)}</span>
                <ActionButton action={removeHoliday} args={[h.date]} variant="ghost" size="sm" confirm={`Xoá ngày lễ ${h.name}?`}>Xoá</ActionButton>
              </div>
            ))}
          </div>
        </Card>
        <Note icon="info">Đổi hệ số chỉ áp dụng cho kỳ lương chưa chốt. Kỳ đã chốt giữ nguyên số liệu.</Note>
      </div>
      <StickyFooter><button form="rules" type="submit" className="t-title h-14 w-full rounded-full bg-yellow">Lưu quy tắc tính lương</button></StickyFooter>
    </Page>
  );
}
