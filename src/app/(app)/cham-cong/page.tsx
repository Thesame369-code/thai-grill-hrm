import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { ButtonLink, EmptyState } from "@/components/ui";
import { requireMe } from "@/lib/server/auth";
import { getBranch } from "@/lib/server/domain";
import { currentShift, shiftName } from "@/lib/server/queries";
import { CheckinFlow } from "./flow";

export const metadata: Metadata = { title: "Chấm công" };
export const dynamic = "force-dynamic";

export default async function CheckinPage() {
  const me = await requireMe();
  const [cur, branch] = await Promise.all([currentShift(me), getBranch(me.branchId)]);
  if (!cur || cur.state === "done") {
    return (
      <Page nav={{ role: me.role }}>
        <BrandBand variant="soft" height={210}>
          <TopBar back="/hom-nay" title="Chấm công" />
          <div className="h-[110px]" />
        </BrandBand>
        <EmptyState
          icon="calendar"
          title={cur?.state === "done" ? "Bạn đã xong ca hôm nay" : "Không có ca để chấm công"}
          action={<><ButtonLink href="/lich" variant="primary" size="md">Xem lịch ca</ButtonLink><ButtonLink href="/cham-cong/lich-su" variant="outline" size="md">Lịch sử</ButtonLink></>}
        >
          {cur?.state === "done" ? "Công của bạn đang chờ quản lý duyệt." : "Bạn chỉ chấm công được trong ca đã được xếp (vào sớm tối đa 60 phút)."}
        </EmptyState>
      </Page>
    );
  }
  const { shift, att, state } = cur;
  const early = state === "before" && Date.parse(shift.starts_at) - Date.now() > 60 * 60000;
  if (early) {
    return (
      <Page nav={{ role: me.role }}>
        <BrandBand variant="soft" height={210}>
          <TopBar back="/hom-nay" title="Chấm công" />
          <div className="h-[110px]" />
        </BrandBand>
        <EmptyState icon="clock" title={`Ca tới: ${shiftName(shift)} ${shift.work_date.slice(8, 10)}/${shift.work_date.slice(5, 7)}`} action={<ButtonLink href="/hom-nay" variant="primary" size="md">Về trang chủ</ButtonLink>}>
          Bạn có thể chấm vào từ 60 phút trước giờ bắt đầu ca.
        </EmptyState>
      </Page>
    );
  }
  return (
    <CheckinFlow
      mode={state === "in" ? "out" : "in"}
      shift={{ id: shift.id, name: shiftName(shift), startsAt: shift.starts_at, endsAt: shift.ends_at, workDate: shift.work_date, position: me.positionName, breakMin: shift.unpaid_break_minutes }}
      checkInAt={att?.check_in ?? null}
      consented={!!me.photoConsentAt}
      branch={{
        name: branch.name, lat: branch.lat, lng: branch.lng, radius: branch.radius_m, maxAccuracy: branch.max_gps_accuracy_m,
        requireSelfie: branch.require_selfie, lateGrace: branch.late_grace_minutes, otMin: branch.ot_min_minutes, otRounding: branch.ot_rounding_minutes,
      }}
    />
  );
}
