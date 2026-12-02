import Link from "next/link";
import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { Avatar, ButtonLink, Card, cx, EmptyState, LinkTabs } from "@/components/ui";
import { Icon } from "@/components/icons";
import { approveOT, decideMissedPunch, rejectOT, reviewSelfie } from "@/lib/actions/review";
import { ddmm, hhmm, minutesLabel, stamp } from "@/lib/format";
import { addDays, todayVN, weekdayLong } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { getBranch } from "@/lib/server/domain";
import { pendingCounts, SELFIE_WINDOW_DAYS } from "@/lib/server/manager-data";
import { admin } from "@/lib/supabase/admin";
import { BulkValid, MissedActions, OtActions, SelfieActions } from "./actions-ui";

export const metadata: Metadata = { title: "Duyệt công" };

const ATT = "id, employee_id, check_in, check_out, late_minutes, late_reason, ot_requested_minutes, ot_reason, check_in_photo, check_in_distance_m, check_in_accuracy_m, device, employees!attendance_employee_id_fkey(full_name, positions(name)), schedules(work_date, starts_at, ends_at, shift_templates(name)), away";

function Head({ a }: { a: any }) {
  const s = a.schedules;
  return (
    <div className="flex items-center gap-3">
      <Avatar name={a.employees.full_name} size={40} />
      <div className="min-w-0 flex-1">
        <p className="t-title-sm">{a.employees.full_name}</p>
        <p className="t-caption text-ink-2">{a.employees.positions?.name} · {s?.shift_templates?.name} {weekdayLong(s.work_date)} {ddmm(s.work_date)}</p>
      </div>
    </div>
  );
}

export default async function ReviewAttendance({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMe(["owner", "manager"]);
  const [p, branch, sp] = await Promise.all([pendingCounts(me.branchId), getBranch(me.branchId), searchParams]);
  const q = sp.tab;
  const tab = q === "bu" || q === "selfie" || q === "tang-ca" ? q : p.ot ? "tang-ca" : p.missed ? "bu" : p.selfie ? "selfie" : "tang-ca";
  const db = admin();
  const tabs = [
    { key: "tang-ca", label: `Tăng ca${p.ot ? ` · ${p.ot}` : ""}`, href: "/quan-ly/duyet-cong?tab=tang-ca" },
    { key: "bu", label: `Chấm bù${p.missed ? ` · ${p.missed}` : ""}`, href: "/quan-ly/duyet-cong?tab=bu" },
    { key: "selfie", label: `Selfie${p.selfie ? ` · ${p.selfie}` : ""}`, href: "/quan-ly/duyet-cong?tab=selfie" },
  ];

  let body: React.ReactNode;
  if (tab === "tang-ca") {
    const { data } = await db.from("attendance").select(ATT).eq("branch_id", me.branchId).eq("ot_status", "pending").order("check_out");
    const list = (data ?? []) as any[];
    body = list.length === 0 ? null : list.map((a) => (
      <Card key={a.id} className="flex flex-col gap-3">
        <Head a={a} />
        <div className="grid grid-cols-3 gap-2 rounded-[20px] bg-subtle p-3 text-center">
          <div><p className="t-caption text-ink-2">Hết ca</p><p className="t-title tabular">{hhmm(a.schedules.ends_at)}</p></div>
          <div><p className="t-caption text-ink-2">Chấm ra</p><p className="t-title tabular">{hhmm(a.check_out)}</p></div>
          <div><p className="t-caption text-ink-2">Đề nghị</p><p className="t-title tabular text-yellow-ink">+{minutesLabel(a.ot_requested_minutes)}</p></div>
        </div>
        {a.ot_reason && <p className="t-body rounded-[16px] bg-yellow-soft px-3 py-2">“{a.ot_reason}”</p>}
        <OtActions id={a.id} requested={a.ot_requested_minutes} step={branch.ot_rounding_minutes} min={branch.ot_min_minutes} approve={approveOT} reject={rejectOT} />
      </Card>
    ));
  } else if (tab === "bu") {
    const { data } = await db.from("missed_punches").select(`id, kind, requested_at, reason, created_at, attendance!inner(branch_id, ${ATT})`).eq("status", "pending").eq("attendance.branch_id", me.branchId).order("created_at");
    const list = (data ?? []) as any[];
    body = list.length === 0 ? null : list.map((m) => (
      <Card key={m.id} className="flex flex-col gap-3">
        <Head a={m.attendance} />
        <div className="grid grid-cols-2 gap-2 rounded-[20px] bg-subtle p-3 text-center">
          <div><p className="t-caption text-ink-2">Lịch ca</p><p className="t-title tabular">{hhmm(m.attendance.schedules.starts_at)}–{hhmm(m.attendance.schedules.ends_at)}</p></div>
          <div><p className="t-caption text-ink-2">Xin {m.kind === "check_out" ? "giờ ra" : "giờ vào"}</p><p className="t-title tabular text-yellow-ink">{hhmm(m.requested_at)}</p></div>
        </div>
        <p className="t-caption text-ink-2">{m.kind === "check_out" ? `Đã chấm vào ${hhmm(m.attendance.check_in)}` : "Chưa có giờ vào"} · gửi {stamp(m.created_at)}</p>
        <p className="t-body rounded-[16px] bg-yellow-soft px-3 py-2">“{m.reason}”</p>
        <MissedActions id={m.id} decide={decideMissedPunch} />
      </Card>
    ));
  } else {
    const since = addDays(todayVN(), -SELFIE_WINDOW_DAYS);
    const { data } = await db.from("attendance").select(ATT).eq("branch_id", me.branchId).eq("selfie_review", "unreviewed").not("check_in_photo", "is", null).gte("check_in", `${since}T00:00:00+07:00`).order("check_in", { ascending: false }).limit(30);
    const rows = (data ?? []) as any[];
    const signed = rows.length ? (await db.storage.from("selfies").createSignedUrls(rows.map((a) => a.check_in_photo), 900)).data ?? [] : [];
    const list = rows.map((a, i) => ({ ...a, url: signed[i]?.signedUrl ?? null }));
    const clean = list.filter((a) => (a.check_in_distance_m ?? 0) <= branch.radius_m && (a.check_in_accuracy_m ?? 0) <= branch.max_gps_accuracy_m);
    body = list.length === 0 ? null : (
      <>
        {clean.length > 1 && <BulkValid ids={clean.map((a) => a.id)} review={reviewSelfie}>Xác nhận {clean.length} ảnh trong khu vực là hợp lệ</BulkValid>}
        {list.map((a) => {
          const far = (a.check_in_distance_m ?? 0) > branch.radius_m * 0.8;
          return (
            <Card key={a.id} className="flex flex-col gap-3">
              <Head a={a} />
              <div className="flex gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {a.url ? <img src={a.url} alt={`Selfie ${a.employees.full_name}`} className="aspect-[3/4] w-[44%] shrink-0 rounded-[18px] bg-subtle object-cover" loading="lazy" /> : <div className="flex aspect-[3/4] w-[44%] items-center justify-center rounded-[18px] bg-subtle"><Icon name="image" size={24} className="text-ink-3" /></div>}
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div><p className="t-caption text-ink-2">Giờ vào</p><p className="t-title tabular">{hhmm(a.check_in)}{a.late_minutes ? <span className="t-caption ml-1 text-amber">muộn {minutesLabel(a.late_minutes)}</span> : null}</p></div>
                  <div><p className="t-caption text-ink-2">Khoảng cách</p><p className={cx("t-title tabular", far && "text-amber")}>{a.check_in_distance_m ?? "?"} m</p></div>
                  <div><p className="t-caption text-ink-2">Độ chính xác GPS</p><p className="t-title tabular">±{a.check_in_accuracy_m ?? "?"} m</p></div>
                  {a.device && <p className="t-caption truncate text-ink-3">{a.device}</p>}
                </div>
              </div>
              {a.late_reason && <p className="t-caption rounded-[14px] bg-subtle px-3 py-2">Lý do muộn: {a.late_reason}</p>}
              {(a.away ?? []).length > 0 && <p className="t-caption rounded-[14px] bg-amber-bg px-3 py-2">Đã ra ngoài rồi vào lại: {(a.away as { from: string; to: string }[]).map((g) => `${hhmm(g.from)}–${hhmm(g.to)}`).join(", ")} (không tính công)</p>}
              <SelfieActions id={a.id} review={reviewSelfie} />
            </Card>
          );
        })}
      </>
    );
  }

  const allDone = p.attendance === 0;
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/quan-ly" title="Duyệt công" sub={allDone ? "Đã xử lý hết" : `${p.attendance} mục chờ duyệt`} right={<Link href="/quan-ly/cham-cong-ho" className="t-title-xs inline-flex h-10 items-center rounded-full bg-surface px-3 shadow-[var(--shadow-low)]">Chấm hộ</Link>} />
        <div className="mt-3"><LinkTabs tabs={tabs} active={tab} /></div>
      </BrandBand>
      <div className="flex flex-col gap-3 px-4 pb-[120px] pt-4">
        {body ?? (allDone ? (
          <EmptyState icon="checkCircle" title="Xong hết rồi!" action={<ButtonLink href="/quan-ly" variant="outline">Về trang quản lý</ButtonLink>}>Không còn tăng ca, chấm bù hay selfie nào chờ duyệt.</EmptyState>
        ) : (
          <EmptyState icon="checkCircle" title="Tab này đã xử lý xong">Chuyển sang tab khác để duyệt tiếp.</EmptyState>
        ))}
        {tab === "selfie" && body && <p className="t-caption text-center text-ink-3">Ảnh selfie tự xoá sau 90 ngày · chỉ quản lý và chủ quán xem được</p>}
      </div>
    </Page>
  );
}
