import type { Metadata } from "next";
import { ConfirmButton } from "@/components/client";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Card, Note } from "@/components/ui";
import { giveConsent, withdrawConsent } from "@/lib/actions/attendance";
import { setPref } from "@/lib/actions/profile";
import { ddmmyyyy } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { PrefToggle } from "./pref-toggle";

export const metadata: Metadata = { title: "Quyền riêng tư" };

export default async function Privacy() {
  const me = await requireMe();
  const { data: p } = await admin().from("employee_prefs").select("*").eq("employee_id", me.id).maybeSingle();
  const prefs = { remind_before_shift: p?.remind_before_shift ?? true, open_shift_alerts: p?.open_shift_alerts ?? true, promos: p?.promos ?? false };
  return (
    <Page>
      <BrandBand variant="soft" height={120}><TopBar back="/toi" title="Thông báo & quyền riêng tư" /></BrandBand>
      <div className="flex flex-col gap-4 px-4 pb-[120px] pt-2">
        <Card>
          <p className="t-title-sm mb-1">Nhận thông báo</p>
          <PrefToggle k="remind_before_shift" value={prefs.remind_before_shift} label="Nhắc trước ca 1 giờ" sub="Để không quên chấm công" action={setPref} />
          <PrefToggle k="open_shift_alerts" value={prefs.open_shift_alerts} label="Ca trống phù hợp với tôi" sub="Khi có người nghỉ hoặc nhường ca" action={setPref} />
          <PrefToggle k="promos" value={prefs.promos} label="Tin tức của quán" sub="Sự kiện, thưởng tháng" action={setPref} />
          <p className="t-caption mt-1 text-ink-2">Thông báo về lương, đơn từ và thay đổi lịch luôn được gửi.</p>
        </Card>
        <Card>
          <p className="t-title-sm">Ảnh selfie & vị trí khi chấm công</p>
          <p className="t-body mt-1 text-ink-2">Ảnh chỉ dùng để xác nhận đúng người chấm công, chỉ quản lý ca và chủ quán xem được, tự xoá sau 90 ngày. Vị trí chỉ được lấy đúng lúc bấm chấm công.</p>
          <p className="t-title-sm mt-3">{me.photoConsentAt ? `Bạn đã đồng ý ngày ${ddmmyyyy(me.photoConsentAt)}` : "Bạn chưa đồng ý"}</p>
          <div className="mt-3">
            {me.photoConsentAt ? (
              <ConfirmButton label="Rút lại đồng ý" title="Rút lại đồng ý chụp ảnh?" body="Bạn sẽ không chấm công được bằng app cho tới khi đồng ý lại. Quản lý sẽ phải chấm công thủ công cho bạn." confirmLabel="Rút lại" cancelLabel="Giữ đồng ý" icon="shield" action={withdrawConsent} />
            ) : (
              <ConfirmButton label="Đồng ý chụp ảnh khi chấm công" title="Đồng ý chụp ảnh?" body="Ảnh selfie và vị trí chỉ được lấy lúc chấm công, tự xoá sau 90 ngày." confirmLabel="Tôi đồng ý" cancelLabel="Để sau" icon="shield" tone="yellow" variant="primary" action={giveConsent} />
            )}
          </div>
        </Card>
        <Note icon="info">Theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân, bạn có quyền yêu cầu xem hoặc xoá dữ liệu của mình — liên hệ chủ quán.</Note>
      </div>
    </Page>
  );
}
