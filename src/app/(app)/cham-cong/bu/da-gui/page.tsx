import type { Metadata } from "next";
import { BrandBand, Page, StickyFooter } from "@/components/shell";
import { ButtonLink, Card, Timeline } from "@/components/ui";
import { Icon } from "@/components/icons";
import { ddmm, hhmm, stamp } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Đã gửi chấm công bù" };

export default async function Sent({ searchParams }: { searchParams: Promise<{ ca?: string }> }) {
  const me = await requireMe();
  const { ca } = await searchParams;
  const { data: s } = await admin().from("schedules").select("id, work_date, shift_templates(name), attendance(id, missed_punches(kind, requested_at, created_at, status))").eq("id", ca ?? "").eq("employee_id", me.id).maybeSingle();
  const mp = ((s as any)?.attendance?.[0]?.missed_punches ?? []).sort((a: any, b: any) => b.created_at.localeCompare(a.created_at))[0];
  return (
    <Page>
      <BrandBand height={300}>
        <div className="flex flex-col items-center pt-10 text-center">
          <span className="inline-flex size-20 items-center justify-center rounded-full bg-inverted text-yellow"><Icon name="send" size={34} /></span>
          <h1 className="t-heading mt-4">Đã gửi yêu cầu</h1>
          <p className="t-body mt-1 max-w-[280px] text-ink/70">{s ? `${(s as any).shift_templates?.name} ${ddmm(s.work_date)}` : "Ca của bạn"}{mp ? ` · ${mp.kind === "check_out" ? "giờ ra" : "giờ vào"} ${hhmm(mp.requested_at)}` : ""}</p>
        </div>
      </BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[160px] pt-4">
        <Card>
          <Timeline items={[
            { title: "Đã gửi yêu cầu", sub: mp ? stamp(mp.created_at) : undefined, state: "done" },
            { title: "Quản lý ca xem xét", sub: "Thường trong ngày", state: "current" },
            { title: "Cập nhật vào bảng công", sub: "Tính vào lương tháng này", state: "todo" },
          ]} />
        </Card>
      </div>
      <StickyFooter>
        <div className="flex flex-col gap-2">
          <ButtonLink href="/cham-cong/lich-su" full>Xem lịch sử chấm công</ButtonLink>
          <ButtonLink href="/hom-nay" variant="ghost" full>Về trang chủ</ButtonLink>
        </div>
      </StickyFooter>
    </Page>
  );
}
