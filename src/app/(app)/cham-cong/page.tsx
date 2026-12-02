import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { ButtonLink, EmptyState } from "@/components/ui";
import { requireMe } from "@/lib/server/auth";
import { getBranch } from "@/lib/server/domain";
import { currentShift, reentryShift, shiftName } from "@/lib/server/queries";
import { admin } from "@/lib/supabase/admin";
import { CheckinFlow } from "./flow";

export const metadata: Metadata = { title: "Chấm công" };
export const dynamic = "force-dynamic";

export default async function CheckinPage({ searchParams }: { searchParams: Promise<{ lai?: string }> }) {
  const me = await requireMe();
  const [cur0, back, branch, sp] = await Promise.all([currentShift(me), reentryShift(me), getBranch(me.branchId), searchParams]);
  // Đã chấm ra nhưng còn trong 6 giờ sau ca → được vào làm lại (kể cả khi còn ca sau trong ngày)
  const canReenter = !!back && cur0?.state !== "in";
  const reentry = canReenter && sp.lai === "1";
  const cur = reentry ? { ...back!, state: "before" as const } : cur0;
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
          action={<>{canReenter && <ButtonLink href="/cham-cong?lai=1" variant="primary" size="md">Vào làm lại</ButtonLink>}<ButtonLink href="/lich" variant={canReenter ? "outline" : "primary"} size="md">Xem lịch ca</ButtonLink><ButtonLink href="/cham-cong/lich-su" variant="outline" size="md">Lịch sử</ButtonLink></>}
        >
          {cur?.state === "done" ? (canReenter ? "Quay lại làm tiếp? Bấm Vào làm lại — thời gian ra ngoài không tính công." : "Công của bạn đang chờ quản lý duyệt.") : "Bạn chỉ chấm công được trong ca đã được xếp (vào sớm tối đa 60 phút)."}
        </EmptyState>
      </Page>
    );
  }
  const { shift, att, state } = cur;
  // Giờ vào đang chờ duyệt (quên chấm vào đầu ca) — để màn chấm ra giải thích số giờ
  const { data: fix } = att?.id && state === "in"
    ? await admin().from("missed_punches").select("requested_at").eq("attendance_id", att.id).eq("kind", "check_in").eq("status", "pending").maybeSingle()
    : { data: null };
  const early = !reentry && state === "before" && Date.parse(shift.starts_at) - Date.now() > 60 * 60000;
  if (early) {
    return (
      <Page nav={{ role: me.role }}>
        <BrandBand variant="soft" height={210}>
          <TopBar back="/hom-nay" title="Chấm công" />
          <div className="h-[110px]" />
        </BrandBand>
        <EmptyState icon="clock" title={`Ca tới: ${shiftName(shift)} ${shift.work_date.slice(8, 10)}/${shift.work_date.slice(5, 7)}`} action={<>{canReenter && <ButtonLink href="/cham-cong?lai=1" variant="primary" size="md">Vào làm lại {shiftName(back!.shift)}</ButtonLink>}<ButtonLink href="/hom-nay" variant={canReenter ? "outline" : "primary"} size="md">Về trang chủ</ButtonLink></>}>
          Bạn có thể chấm vào từ 60 phút trước giờ bắt đầu ca.{canReenter ? ` Muốn quay lại làm tiếp ${shiftName(back!.shift)}? Bấm Vào làm lại — thời gian ra ngoài không tính công.` : ""}
        </EmptyState>
      </Page>
    );
  }
  return (
    <CheckinFlow
      mode={state === "in" ? "out" : "in"}
      reentry={reentry}
      autoOt={me.payType === "hourly"}
      pendingIn={fix?.requested_at ?? null}
      away={(att as { away?: { from: string; to: string }[] | null } | null)?.away ?? []}
      shift={{ id: shift.id, name: shiftName(shift), startsAt: shift.starts_at, endsAt: shift.ends_at, workDate: shift.work_date, position: me.positionName, breakMin: shift.unpaid_break_minutes }}
      checkInAt={att?.check_in ?? null}
      key={reentry ? "lai" : state}
      consented={!!me.photoConsentAt}
      branch={{
        name: branch.name, lat: branch.lat, lng: branch.lng, radius: branch.radius_m, maxAccuracy: branch.max_gps_accuracy_m,
        requireSelfie: branch.require_selfie, lateGrace: branch.late_grace_minutes, earlyGrace: branch.early_leave_grace_minutes, otMin: branch.ot_min_minutes, otRounding: branch.ot_rounding_minutes,
      }}
    />
  );
}
