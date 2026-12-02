"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { BackButton, CheckRow } from "@/components/client";
import { Icon } from "@/components/icons";
import { toast } from "@/components/toast";
import { buttonClass, cx, KV, LogoTile, Note, Pill, Ring, Steps } from "@/components/ui";
import { checkGeofence, formatDistance } from "@/lib/geo";
import { hhmm, minutesLong } from "@/lib/format";
import { checkIn, checkOut, giveConsent } from "@/lib/actions/attendance";

export interface FlowProps {
  mode: "in" | "out";
  shift: { id: string; name: string; startsAt: string; endsAt: string; workDate: string; position: string | null; breakMin: number };
  checkInAt: string | null;
  /** Vào làm lại sau khi đã chấm ra (không tính trễ, khoảng ra ngoài không tính công). */
  reentry?: boolean;
  /** Các lần ra ngoài rồi vào lại trong ca này (không tính công). */
  away?: { from: string; to: string }[];
  /** Giờ vào đầu ca đang chờ quản lý duyệt (quên chấm vào). */
  pendingIn?: string | null;
  /** Lương giờ: ở lại sau ca tự được tính, không cần xin duyệt tăng ca. */
  autoOt?: boolean;
  branch: { name: string; lat: number | null; lng: number | null; radius: number; maxAccuracy: number; requireSelfie: boolean; lateGrace: number; earlyGrace: number; otMin: number; otRounding: number };
  consented: boolean;
}

type Step = "consent" | "summary" | "locate" | "selfie" | "confirm" | "success";
type Loc =
  | { kind: "pending" }
  | { kind: "ok"; lat: number; lng: number; accuracy: number; distance: number }
  | { kind: "outside"; lat: number; lng: number; accuracy: number; distance: number }
  | { kind: "inaccurate"; accuracy: number; distance: number }
  | { kind: "denied" }
  | { kind: "error"; message: string };

const LATE_REASONS = ["Kẹt xe", "Việc gia đình", "Ốm", "Khác"];
const STEPS = ["Vị trí", "Selfie", "Xác nhận"];

export function CheckinFlow(props: FlowProps) {
  // Giữ nguyên chế độ vào/ra trong suốt luồng (server có thể đổi sau khi chấm xong)
  const [p] = useState(props);
  const [step, setStep] = useState<Step>(p.branch.requireSelfie && !p.consented ? "consent" : p.mode === "out" ? "summary" : "locate");
  const [loc, setLoc] = useState<Loc>({ kind: "pending" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [lateReason, setLateReason] = useState<string>("");
  const [lateNote, setLateNote] = useState("");
  const [requestOt, setRequestOt] = useState(true);
  const [otReason, setOtReason] = useState("");
  const [result, setResult] = useState<{ at: string; late?: number; otMinutes?: number; forgotFrom?: string } | null>(null);
  // Trễ nhiều (> 30 phút): hỏi rõ "mới tới" hay "đã làm từ đầu ca nhưng quên chấm vào"
  const [forgot, setForgot] = useState<boolean | null>(null);
  const [forgotFrom, setForgotFrom] = useState(hhmm(p.shift.startsAt));
  const [forgotReason, setForgotReason] = useState("");
  const [pending, startT] = useTransition();
  const [consented, setConsented] = useState(p.consented);
  const needSelfie = p.branch.requireSelfie && consented;

  const locate = useCallback(() => {
    setLoc({ kind: "pending" });
    if (!("geolocation" in navigator)) return setLoc({ kind: "error", message: "Trình duyệt không hỗ trợ định vị" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const v = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        const g = checkGeofence({ lat: p.branch.lat, lng: p.branch.lng, radiusM: p.branch.radius, maxAccuracyM: p.branch.maxAccuracy }, v);
        if (g.ok) setLoc({ kind: "ok", ...v, distance: g.distance });
        else if (g.reason === "outside") setLoc({ kind: "outside", ...v, distance: g.distance });
        else if (g.reason === "inaccurate") setLoc({ kind: "inaccurate", accuracy: g.accuracy, distance: g.distance });
        else setLoc({ kind: "error", message: "Quán chưa cài đặt vị trí chấm công. Báo chủ quán." });
      },
      (err) => setLoc(err.code === err.PERMISSION_DENIED ? { kind: "denied" } : { kind: "error", message: err.code === err.TIMEOUT ? "Lấy vị trí quá lâu. Ra chỗ thoáng hoặc bật Wi‑Fi rồi thử lại." : "Không lấy được vị trí" }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }, [p.branch]);

  useEffect(() => {
    if (step === "locate" && loc.kind === "pending") locate();
  }, [step, loc.kind, locate]);

  const now = Date.now();
  const start = Date.parse(p.shift.startsAt), end = Date.parse(p.shift.endsAt);
  const lateMin = Math.max(0, Math.floor((now - start) / 60000));
  const isLate = p.mode === "in" && !p.reentry && lateMin > p.branch.lateGrace;
  const bigLate = isLate && lateMin > 30;
  // Phút ra ngoài (vào làm lại) trong đoạn [a, b) — không tính công, không tính tăng ca
  const awayIn = (a: number, b: number) => (p.away ?? []).reduce((t, g) => t + Math.max(0, Math.min(b, Date.parse(g.to)) - Math.max(a, Date.parse(g.from))), 0) / 60000;
  const stay = Math.max(0, Math.floor((now - end) / 60000 - awayIn(end, now)));
  const otCounted = !p.autoOt && stay >= p.branch.otMin ? Math.floor(stay / p.branch.otRounding) * p.branch.otRounding : 0;
  const earlyLeave = p.mode === "out" && now < end ? Math.round((end - now) / 60000) : 0;

  const submit = () =>
    startT(async () => {
      if (loc.kind !== "ok") return;
      const pos = { lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy };
      const device = navigator.userAgent.includes("iPhone") ? "iPhone · Safari" : navigator.userAgent.includes("Android") ? "Android" : "Trình duyệt";
      const r =
        p.mode === "in"
          ? await checkIn(bigLate && forgot
              ? { scheduleId: p.shift.id, pos, photo: photo ?? undefined, forgotFrom, forgotReason, device }
              : { scheduleId: p.shift.id, pos, photo: photo ?? undefined, lateReason: isLate ? [lateReason, lateNote].filter(Boolean).join(" · ") : undefined, device })
          : await checkOut({ scheduleId: p.shift.id, pos, photo: photo ?? undefined, requestOt: requestOt && otCounted > 0, otReason, device });
      if (!r.ok) return void toast(r.error, "err");
      setResult(r.data as any);
      setStep("success");
    });

  // ─────────── 05.0 Đồng ý dữ liệu ───────────
  if (step === "consent") {
    return (
      <Shell title="Chấm công" back>
        <div className="flex justify-center pt-2">
          <span className="relative inline-flex size-[112px] items-center justify-center rounded-full bg-yellow ring-[10px] ring-yellow-soft">
            <Icon name="shield" size={40} />
            <span className="absolute -top-1 -left-2 inline-flex size-9 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]"><Icon name="camera" size={16} /></span>
            <span className="absolute -right-1 -bottom-1 inline-flex size-10 items-center justify-center rounded-full bg-red text-white ring-4 ring-white"><Icon name="pin" size={18} /></span>
          </span>
        </div>
        <h1 className="t-heading-sm mt-6 text-center">Cho phép chụp ảnh & lấy vị trí khi chấm công</h1>
        <p className="t-body mt-2 text-center text-ink-2">Mỗi lần chấm công, app chụp 1 ảnh khuôn mặt và lấy vị trí GPS để quản lý đối chiếu. Bạn chỉ cần đồng ý một lần.</p>
        <div className="mt-4 rounded-[24px] bg-surface px-4 shadow-[var(--shadow-low)]">
          {[["eye", "Chỉ chủ quán và quản lý xem được ảnh"], ["trash", "Ảnh tự động xoá sau 90 ngày"], ["shield", "Không dùng nhận diện khuôn mặt tự động"]].map(([ic, t], i) => (
            <div key={t} className={cx("flex items-center gap-3 py-3", i < 2 && "border-b border-line-soft")}>
              <span className="inline-flex size-8 items-center justify-center rounded-full bg-green-soft text-green"><Icon name={ic as any} size={16} /></span>
              <span className="t-title-sm">{t}</span>
            </div>
          ))}
        </div>
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            startT(async () => {
              const r = await giveConsent();
              if (!r.ok) return void toast(r.error, "err");
              setConsented(true);
              setStep(p.mode === "out" ? "summary" : "locate");
            });
          }}
        >
          <CheckRow name="agree" required>Tôi đã đọc và đồng ý với chính sách dữ liệu cá nhân của Ghiền Thái (theo Luật 91/2025/QH15).</CheckRow>
          <Footer>
            <button className={buttonClass("primary", "lg", true)} disabled={pending}>{pending ? "Đang lưu…" : "Đồng ý và tiếp tục"}</button>
            <Link href="/hom-nay" className={buttonClass("ghost", "lg", true)}>Để sau</Link>
          </Footer>
        </form>
      </Shell>
    );
  }

  // ─────────── 05.8 Tóm tắt trước khi ra ca ───────────
  if (step === "summary") {
    const worked = p.checkInAt ? Math.max(0, Math.round((now - Date.parse(p.checkInAt)) / 60000 - awayIn(Date.parse(p.checkInAt), now))) : 0;
    const shiftMin = Math.round((end - start) / 60000) - p.shift.breakMin;
    return (
      <Shell title="Chấm công ra ca" back>
        <div className="rounded-[28px] bg-inverted p-4 text-white">
          <div className="flex items-center gap-4">
            <Ring value={worked / Math.max(1, shiftMin)} size={84} stroke={7} track="#404040" color="#facc15">
              <span className="text-center leading-tight"><b className="t-title block">{Math.floor(worked / 60)}h{String(worked % 60).padStart(2, "0")}</b><span className="t-caption opacity-60">/ {Math.round(shiftMin / 60)}h ca</span></span>
            </Ring>
            <div className="min-w-0 flex-1">
              <p className="t-caption opacity-60">{p.shift.name} · {hhmm(p.shift.startsAt)} – {hhmm(p.shift.endsAt)}</p>
              <p className="t-heading-sm text-yellow-bright">{minutesLong(worked)}</p>
              <Pill tone="yellow" dot>Đang trong ca</Pill>
            </div>
          </div>
          <div className="t-caption mt-3 flex justify-between">
            <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-yellow" />Vào {hhmm(p.checkInAt)}</span>
            <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-red" />Hết ca {hhmm(p.shift.endsAt)}{stay > 0 ? ` · +${stay} phút` : ""}</span>
          </div>
        </div>
        <div className="mt-4 rounded-[24px] bg-surface px-4 shadow-[var(--shadow-low)]">
          <KV label="Giờ trong ca">{minutesLong(Math.min(worked, shiftMin))}</KV>
          {earlyLeave > 0 ? <KV label="Về sớm" tone="red" last>{minutesLong(earlyLeave)}</KV> : <KV label="Ở lại thêm" tone={stay > 0 && !p.autoOt ? "red" : undefined} last={otCounted === 0}>{minutesLong(stay)}</KV>}
          {otCounted > 0 && <KV label="Tăng ca được tính" last><span className="inline-flex items-center gap-2">{minutesLong(otCounted)} <Pill tone="info" dot>Chờ duyệt</Pill></span></KV>}
        </div>
        <div className="mt-4 flex flex-col gap-3">
          {p.pendingIn && <Note tone="amber" title={`Giờ vào ${hhmm(p.pendingIn)} đang chờ quản lý duyệt`}>Bạn chấm GPS lúc {hhmm(p.checkInAt)} nên màn này tính từ lúc đó. Khi quản lý duyệt, lương sẽ tính từ {hhmm(p.pendingIn)}.</Note>}
          {earlyLeave > p.branch.earlyGrace && <Note tone="amber" title={`Bạn đang về sớm ${minutesLong(earlyLeave)}`}>Vẫn chấm ra được. Lương tính theo giờ làm thực tế (về sớm ≤ {p.branch.earlyGrace} phút vẫn tính đủ ca).</Note>}
          {stay > 0 && p.autoOt && <Note tone="green">Lương tính theo giờ chấm thực tế: {minutesLong(stay)} ở lại sau ca được tính luôn, không cần duyệt.</Note>}
          {stay > 0 && !p.autoOt && <Note>Tăng ca chỉ được tính lương khi quản lý duyệt. Tối thiểu {p.branch.otMin} phút, làm tròn xuống theo mỗi {p.branch.otRounding} phút.</Note>}
          {otCounted > 0 && (
            <>
              <label className="flex items-center gap-3 rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
                <span className="inline-flex size-9 items-center justify-center rounded-full bg-red-soft text-red"><Icon name="send" size={16} /></span>
                <span className="flex-1"><span className="t-title-sm block">Gửi yêu cầu duyệt tăng ca</span><span className="t-caption text-ink-2">Quản lý nhận thông báo ngay</span></span>
                <input type="checkbox" className="peer sr-only" checked={requestOt} onChange={(e) => setRequestOt(e.target.checked)} />
                <span className="relative h-7 w-12 rounded-full bg-emphasized transition peer-checked:bg-yellow after:absolute after:top-[3px] after:left-[3px] after:size-[22px] after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
              </label>
              {requestOt && (
                <label className="block rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-2.5 focus-within:border-yellow-line">
                  <span className="t-caption block text-ink-2">Lý do tăng ca *</span>
                  <input value={otReason} onChange={(e) => setOtReason(e.target.value)} maxLength={200} placeholder="vd. Khách đông, ở lại dọn bếp" className="t-body h-8 w-full bg-transparent outline-none placeholder:text-ink-3" />
                </label>
              )}
            </>
          )}
        </div>
        <Footer>
          <button className={buttonClass("primary", "lg", true)} disabled={otCounted > 0 && requestOt && otReason.trim().length < 3} onClick={() => setStep("locate")}>Tiếp tục · Kiểm tra vị trí & selfie</button>
          <Link href="/hom-nay" className={buttonClass("ghost", "lg", true)}>Chưa về</Link>
        </Footer>
      </Shell>
    );
  }

  // ─────────── 05.7 Thành công ───────────
  if (step === "success" && result) {
    const late = result.late ?? 0;
    return (
      <main className="min-h-dvh pb-[200px]">
        <div className="relative overflow-hidden rounded-b-[36px] bg-yellow px-6 pt-[max(env(safe-area-inset-top),16px)] pb-12 text-center">
          <div className="flex justify-end"><Link href="/hom-nay" aria-label="Đóng" className="inline-flex size-10 items-center justify-center rounded-full bg-surface"><Icon name="close" size={18} /></Link></div>
          <span className="mx-auto mt-2 inline-flex size-[120px] items-center justify-center rounded-full bg-surface ring-[12px] ring-yellow-bright">
            <Icon name="check" size={44} className="text-green" strokeWidth={2.4} />
          </span>
          <h1 className="t-display-xs mt-6">{p.mode === "in" ? (p.reentry ? "Đã vào làm lại" : "Đã vào ca") : "Đã ra ca"} lúc {hhmm(result.at)}</h1>
          <div className="mt-2 flex justify-center">
            {p.mode === "in" ? (p.reentry ? <Pill tone="positive" icon="check">Làm tiếp</Pill> : result.forgotFrom ? <Pill tone="info" dot>Chờ duyệt giờ vào {result.forgotFrom}</Pill> : late > p.branch.lateGrace ? <Pill tone="warning" dot>Trễ {minutesLong(late)}</Pill> : <Pill tone="positive" icon="check">Đúng giờ</Pill>) : result.otMinutes ? <Pill tone="info" dot>Tăng ca {minutesLong(result.otMinutes)} · chờ duyệt</Pill> : <Pill tone="positive" icon="check">Hoàn thành ca</Pill>}
          </div>
          <p className="t-body mt-3">{p.mode === "in" ? "Chúc bạn một ca làm vui vẻ! Nhớ chấm công ra khi hết ca." : "Cảm ơn bạn vì ca làm hôm nay. Nghỉ ngơi nhé!"}</p>
          <div className="thai-diamonds absolute inset-x-0 bottom-3 h-[14px] opacity-60" />
        </div>
        <div className="mt-4 px-4">
          <div className="rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
            <div className="flex items-center gap-3 border-b border-line-soft pb-3">
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-green-soft text-green"><Icon name="scan" size={18} /></span>
              <div className="flex-1"><p className="t-title-sm">Vào ca · {hhmm(p.mode === "in" ? result.at : p.checkInAt)}</p><p className="t-caption text-ink-2">GPS{needSelfie ? " + selfie" : ""} · chờ quản lý duyệt</p></div>
              <Pill tone="positive" dot>Xong</Pill>
            </div>
            <div className="flex items-center gap-3 pt-3">
              <span className={cx("inline-flex size-9 items-center justify-center rounded-full", p.mode === "out" ? "bg-green-soft text-green" : "bg-subtle")}><Icon name="logout" size={18} /></span>
              <div className="flex-1">
                <p className="t-title-sm">{p.mode === "out" ? `Ra ca · ${hhmm(result.at)}` : `Ra ca · dự kiến ${hhmm(p.shift.endsAt)}`}</p>
                <p className="t-caption text-ink-2">{p.mode === "out" ? "Đã ghi nhận" : "Bấm “Chấm công” ở trang chủ khi về"}</p>
              </div>
              {p.mode === "out" && <Pill tone="positive" dot>Xong</Pill>}
            </div>
          </div>
        </div>
        <Footer>
          <Link href="/hom-nay" className={buttonClass("primary", "lg", true)}>Về trang chủ</Link>
          <Link href="/cham-cong/lich-su" className={buttonClass("ghost", "lg", true)}>Xem lịch sử chấm công</Link>
        </Footer>
      </main>
    );
  }

  // ─────────── 05.4 Chụp selfie ───────────
  if (step === "selfie") {
    return (
      <SelfieCamera
        stamp={`${hhmm(new Date())} · ${p.branch.name}${loc.kind === "ok" ? ` · cách ${formatDistance(loc.distance)}` : ""}`}
        onBack={() => setStep("locate")}
        onShot={(d) => {
          setPhoto(d);
          setStep("confirm");
        }}
      />
    );
  }

  // ─────────── 05.5 / 05.6 Xác nhận ───────────
  if (step === "confirm") {
    const lateOk = !isLate || (lateReason && (lateReason !== "Khác" || lateNote.trim().length >= 3));
    const reasonOk = bigLate ? (forgot === null ? false : forgot ? forgotReason.trim().length >= 5 && !!forgotFrom : lateOk) : lateOk;
    const canSubmit = loc.kind === "ok" && (!needSelfie || !!photo) && reasonOk;
    return (
      <Shell title={p.mode === "in" ? "Xác nhận chấm công" : "Xác nhận ra ca"} back onBack={() => setStep(needSelfie ? "selfie" : "locate")}>
        <Steps steps={STEPS} active={3} />
        {needSelfie && (
          <div className="mt-4 flex items-center gap-4 rounded-[24px] bg-surface p-3 shadow-[var(--shadow-low)]">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="Ảnh selfie vừa chụp" className="h-[88px] w-[72px] rounded-[18px] object-cover" />
            ) : (
              <span className="inline-flex h-[88px] w-[72px] items-center justify-center rounded-[18px] bg-inverted text-yellow"><Icon name="user" size={28} /></span>
            )}
            <div>
              <p className="t-title">Ảnh selfie</p>
              <p className="t-caption text-ink-2">{hhmm(new Date())} · {p.shift.workDate.split("-").reverse().join("/")}</p>
              <Pill tone="positive" icon="check" className="mt-1">Đã chụp trực tiếp</Pill>
            </div>
          </div>
        )}
        <div className="mt-4 rounded-[24px] bg-surface px-4 shadow-[var(--shadow-low)]">
          <KV label="Ca">{p.shift.name} · {hhmm(p.shift.startsAt)}–{hhmm(p.shift.endsAt)}</KV>
          <KV label={p.mode === "in" ? (p.reentry ? "Giờ vào lại" : "Giờ vào") : "Giờ ra"}>
            <span className="inline-flex items-center gap-2">
              {hhmm(new Date())}
              {p.mode === "in" && !p.reentry && (isLate ? <Pill tone="warning" dot>Trễ {minutesLong(lateMin)}</Pill> : <Pill tone="positive" dot>Đúng giờ</Pill>)}
            </span>
          </KV>
          <KV label="Vị trí"><span className="inline-flex items-center gap-2">Trong quán · {loc.kind === "ok" ? formatDistance(loc.distance) : "—"} <Pill tone="positive" dot>Hợp lệ</Pill></span></KV>
          <KV label="Phương thức" last>GPS{needSelfie ? " + selfie" : ""}</KV>
        </div>
        {bigLate && (
          <div className="mt-4 flex flex-col gap-3">
            <Note tone="amber" title={`Bạn CHƯA chấm vào ca này — đây là CHẤM VÀO`}>Ca bắt đầu lúc {hhmm(p.shift.startsAt)}, giờ đã {hhmm(new Date())}. Bạn đã làm từ đầu ca hay mới tới?</Note>
            <div className="grid grid-cols-1 gap-2">
              <button type="button" onClick={() => setForgot(true)} className={cx("t-title-sm min-h-14 rounded-[20px] border-[1.5px] px-4 text-left", forgot === true ? "border-yellow-line bg-yellow-soft" : "border-line-soft bg-surface")}>Mình đã làm từ đầu ca, quên chấm vào</button>
              <button type="button" onClick={() => setForgot(false)} className={cx("t-title-sm min-h-14 rounded-[20px] border-[1.5px] px-4 text-left", forgot === false ? "border-yellow-line bg-yellow-soft" : "border-line-soft bg-surface")}>Mình mới tới quán (đi trễ)</button>
            </div>
            {forgot && (
              <>
                <label className="block rounded-[20px] border-[1.5px] border-yellow-line bg-surface px-4 py-2.5">
                  <span className="t-caption block text-ink-2">Giờ bạn thật sự vào làm *</span>
                  <input type="time" value={forgotFrom} onChange={(e) => setForgotFrom(e.target.value)} className="t-title h-9 w-full bg-transparent tabular outline-none" />
                </label>
                <label className="block rounded-[20px] border-[1.5px] border-yellow-line bg-surface px-4 py-2.5">
                  <span className="t-caption block text-ink-2">Lý do quên chấm *</span>
                  <textarea value={forgotReason} onChange={(e) => setForgotReason(e.target.value)} maxLength={200} rows={2} className="t-body w-full resize-none bg-transparent outline-none" placeholder="vd. Quán đông, vào làm luôn quên chấm" />
                </label>
                <Note>App chấm vào bây giờ để xác nhận bạn đang ở quán, rồi gửi quản lý duyệt giờ vào {forgotFrom}. Được duyệt sẽ tính lương từ {forgotFrom}.</Note>
              </>
            )}
          </div>
        )}
        {isLate && (!bigLate || forgot === false) && (
          <div className="mt-4 flex flex-col gap-3">
            <p className="t-title flex items-center gap-2"><span className="h-4 w-1 rounded-sm bg-red" />Lý do đi trễ *</p>
            <div className="flex flex-wrap gap-2">
              {LATE_REASONS.map((r) => (
                <button key={r} type="button" onClick={() => setLateReason(r)} className={cx("t-title-sm inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4", lateReason === r ? "bg-yellow" : "bg-surface shadow-[var(--shadow-low)]")}>
                  {lateReason === r && <Icon name="check" size={14} strokeWidth={2.4} />}{r}
                </button>
              ))}
            </div>
            <label className="block rounded-[20px] border-[1.5px] border-yellow-line bg-surface px-4 py-2.5">
              <span className="t-caption block text-ink-2">Ghi chú{lateReason === "Khác" ? " *" : ""}</span>
              <textarea value={lateNote} onChange={(e) => setLateNote(e.target.value)} maxLength={200} rows={2} className="t-body w-full resize-none bg-transparent outline-none" placeholder="vd. Kẹt xe đoạn Nguyễn Trãi, đã báo quản lý" />
              <span className="t-caption text-ink-2">{lateNote.length}/200</span>
            </label>
            <Note tone="amber">Đi trễ quá {p.branch.lateGrace} phút sẽ bị tính trễ và trừ công theo số phút trễ. Quản lý sẽ xem lý do khi duyệt công.</Note>
          </div>
        )}
        {p.reentry && <Note className="mt-4">Bạn đang vào làm lại. Khoảng thời gian ra ngoài không tính công; nhớ chấm ra khi về.</Note>}
        {!isLate && !p.reentry && p.mode === "in" && <Note className="mt-4">Quản lý sẽ duyệt công cuối ngày. Nếu có sai sót, bạn có thể gửi yêu cầu chấm công bù.</Note>}
        <Footer>
          <button className={buttonClass("primary", "lg", true)} disabled={!canSubmit || pending} onClick={submit}>
            {pending ? "Đang gửi…" : p.mode === "out" ? "Xác nhận ra ca" : p.reentry ? "Xác nhận vào làm lại" : bigLate && forgot ? `Chấm vào & xin tính từ ${forgotFrom}` : isLate ? "Gửi lý do & vào ca" : "Xác nhận vào ca"}
          </button>
          {needSelfie && <button className={buttonClass("outline", "lg", true)} onClick={() => setStep("selfie")}>Chụp lại</button>}
        </Footer>
      </Shell>
    );
  }

  // ─────────── 05.1 / 05.2 / 05.3 Vị trí ───────────
  return (
    <Shell title={p.mode === "in" ? (p.reentry ? "Vào làm lại" : "Chấm công vào ca") : "Chấm công ra ca"} back onBack={p.mode === "out" ? () => setStep("summary") : undefined}>
      <Steps steps={STEPS} active={1} />
      {loc.kind === "denied" ? (
        <div className="mt-4 flex flex-col gap-4">
          <div className="flex justify-center pt-2">
            <span className="relative inline-flex size-[104px] items-center justify-center rounded-full bg-red-soft text-red ring-[10px] ring-red-soft/60">
              <Icon name="gps" size={40} />
              <span className="absolute -right-1 -bottom-1 inline-flex size-9 items-center justify-center rounded-full bg-red text-white ring-4 ring-white"><Icon name="lock" size={16} /></span>
            </span>
          </div>
          <div className="text-center">
            <h1 className="t-heading-sm">Chưa bật quyền vị trí</h1>
            <p className="t-body mt-1 text-ink-2">Ghiền Thái cần vị trí để xác nhận bạn đang ở quán. Bật theo 3 bước dưới đây rồi bấm “Thử lại”.</p>
          </div>
          <div className="rounded-[24px] bg-surface px-4 shadow-[var(--shadow-low)]">
            {["Mở Cài đặt của điện thoại", "Chọn Quyền riêng tư → Dịch vụ định vị", "Cho phép Safari/Chrome dùng vị trí “Khi dùng app”"].map((t, i) => (
              <div key={t} className={cx("flex items-center gap-3 py-3", i < 2 && "border-b border-line-soft")}>
                <span className="t-title-xs inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-inverted text-white">{i + 1}</span>
                <span className="t-body">{t}</span>
              </div>
            ))}
          </div>
          <Footer>
            <button className={buttonClass("primary", "lg", true)} onClick={locate}>Thử lại</button>
            <Link href="/hom-nay" className={buttonClass("ghost", "lg", true)}>Để sau</Link>
          </Footer>
        </div>
      ) : (
        <>
          <div className="mt-4 rounded-[28px] bg-inverted p-4 text-white">
            <div className="flex items-start justify-between">
              <p className="t-caption opacity-60">{p.shift.name} · {p.shift.workDate.split("-").reverse().slice(0, 2).join("/")}</p>
              <Pill tone="yellow" icon="clock">{p.mode === "in" ? (p.reentry ? `Vào lúc ${hhmm(p.checkInAt)}` : now < start ? `Còn ${minutesLong(Math.round((start - now) / 60000))}` : `Trễ ${minutesLong(lateMin)}`) : `Vào ${hhmm(p.checkInAt)}`}</Pill>
            </div>
            <p className="t-display-xs tabular text-yellow-bright">{hhmm(p.shift.startsAt)} – {hhmm(p.shift.endsAt)}</p>
            <p className="t-caption opacity-70">{p.shift.position ?? "—"} · {p.branch.name}</p>
          </div>
          {bigLate && <Note tone="amber" title="Đây là CHẤM VÀO ca">Bạn chưa chấm vào {p.shift.name} (bắt đầu {hhmm(p.shift.startsAt)}). Nếu đã làm từ đầu ca mà quên chấm, ở bước cuối chọn “Mình đã làm từ đầu ca”.</Note>}
          <MapCard branch={p.branch} loc={loc} onRecenter={locate} />
          {loc.kind === "pending" && <Note icon="gps" title="Đang lấy vị trí…">Giữ máy yên vài giây. Nên bật Wi‑Fi để định vị chính xác hơn.</Note>}
          {loc.kind === "ok" && (
            <div className="flex items-center gap-3 rounded-[24px] bg-surface p-4 shadow-[var(--shadow-low)]">
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-green text-white"><Icon name="check" size={20} strokeWidth={2.4} /></span>
              <div><p className="t-title-sm text-green">Bạn đang ở quán</p><p className="t-caption text-ink-2">Cách {p.branch.name} {formatDistance(loc.distance)} · GPS chính xác ±{Math.round(loc.accuracy)} m</p></div>
            </div>
          )}
          {loc.kind === "outside" && (
            <Note tone="red" title="Bạn đang ở ngoài khu vực quán">Bạn cách quán {formatDistance(loc.distance)}. Hãy đến quán rồi thử lại. Nếu GPS báo sai, bật Wi‑Fi và chế độ vị trí chính xác.</Note>
          )}
          {loc.kind === "inaccurate" && <Note tone="amber" title={`GPS chưa chính xác (±${loc.accuracy} m)`}>Bật Wi‑Fi, ra gần cửa hoặc bật “Vị trí chính xác” rồi thử lại.</Note>}
          {loc.kind === "error" && <Note tone="red" title="Không lấy được vị trí">{loc.message}</Note>}
          <Footer>
            {loc.kind === "ok" ? (
              <button className={buttonClass("primary", "lg", true)} onClick={() => setStep(needSelfie ? "selfie" : "confirm")}>{needSelfie ? "Tiếp tục · Chụp selfie" : "Tiếp tục"}</button>
            ) : (
              <>
                <button className={buttonClass("primary", "lg", true)} disabled={loc.kind === "pending"} onClick={locate}>{loc.kind === "pending" ? "Đang định vị…" : "Thử lại"}</button>
                {(loc.kind === "outside" || loc.kind === "error" || loc.kind === "inaccurate") && (
                  <Link href={`/cham-cong/bu?ca=${p.shift.id}&loai=${p.mode === "in" ? "check_in" : "check_out"}`} className={buttonClass("outline", "lg", true)}>Gửi yêu cầu chấm công bù</Link>
                )}
              </>
            )}
          </Footer>
        </>
      )}
    </Shell>
  );
}

function Shell({ title, back, onBack, children }: { title: string; back?: boolean; onBack?: () => void; children: React.ReactNode }) {
  return (
    <main className="min-h-dvh pb-[200px]">
      <div className="relative">
        <div aria-hidden className="absolute inset-x-0 top-0 h-[150px] overflow-hidden rounded-b-[36px] bg-yellow-soft">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/watermark.svg" alt="" className="absolute -top-6 right-[-30px] w-[200px] rotate-[14deg] opacity-[0.07]" />
          <div className="thai-diamonds absolute inset-x-0 top-[124px] h-[14px] opacity-60" />
        </div>
        <div className="relative px-4 pt-[max(env(safe-area-inset-top),16px)]">
          <div className="flex min-h-[56px] items-center gap-2">
            {back ? (onBack ? <button onClick={onBack} aria-label="Quay lại" className="inline-flex size-10 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]"><Icon name="chevronLeft" size={20} /></button> : <BackButton fallback="/hom-nay" />) : <span className="size-10" />}
            <p className="t-title flex-1 text-center">{title}</p>
            <span className="size-10" />
          </div>
          <div className="mt-2">{children}</div>
        </div>
      </div>
    </main>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 rounded-t-[28px] bg-surface px-4 pt-4 pb-safe shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

/** Bản đồ vẽ bằng CSS (không tải tile → nhanh, không cần mạng ngoài). */
function MapCard({ branch, loc, onRecenter }: { branch: FlowProps["branch"]; loc: Loc; onRecenter: () => void }) {
  const R = 58; // bán kính vòng tròn trên hình (px) tương ứng branch.radius
  let dot: { x: number; y: number; outside: boolean } | null = null;
  if ((loc.kind === "ok" || loc.kind === "outside") && branch.lat != null && branch.lng != null) {
    const dx = (loc.lng - branch.lng) * 111320 * Math.cos((branch.lat * Math.PI) / 180);
    const dy = (loc.lat - branch.lat) * 110540;
    let x = (dx / branch.radius) * R, y = (-dy / branch.radius) * R;
    const maxX = 150, maxY = 90;
    const k = Math.max(1, Math.abs(x) / maxX, Math.abs(y) / maxY);
    x /= k; y /= k;
    dot = { x, y, outside: loc.kind === "outside" };
  }
  return (
    <div className="relative mt-4 h-[210px] overflow-hidden rounded-[28px] bg-[#eceae6]">
      <div className="absolute inset-x-0 top-[44%] h-3 bg-white/90" />
      <div className="absolute inset-x-0 top-[80%] h-2 bg-white/90" />
      <div className="absolute inset-y-0 left-[30%] w-3 bg-white/90" />
      <div className="absolute inset-y-0 left-[72%] w-2 bg-white/90" />
      <div className="absolute top-[12%] left-[5%] h-12 w-20 rounded-xl bg-black/[0.06]" />
      <div className="absolute top-[58%] left-[6%] h-10 w-24 rounded-xl bg-black/[0.06]" />
      <div className="absolute top-[56%] left-[78%] h-14 w-16 rounded-xl bg-black/[0.06]" />
      <div className="absolute top-1/2 left-1/2 rounded-full border-2 border-dashed border-green bg-green/10" style={{ width: R * 2, height: R * 2, transform: "translate(-50%,-50%)" }} />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"><LogoTile size={34} /></div>
      {dot && (
        <div className="absolute top-1/2 left-1/2" style={{ transform: `translate(${dot.x}px, ${dot.y}px)` }}>
          <span className={cx("absolute -translate-x-1/2 -translate-y-1/2 rounded-full", dot.outside ? "bg-red/20" : "bg-green/20")} style={{ width: 34, height: 34 }} />
          <span className={cx("absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-[3px] ring-white", dot.outside ? "bg-red" : "bg-green")} />
          {dot.outside && loc.kind === "outside" && <span className="t-title-xs absolute -top-9 -translate-x-1/2 whitespace-nowrap rounded-full bg-red px-2 py-1 text-white">Bạn · {formatDistance(loc.distance)}</span>}
        </div>
      )}
      <span className="t-title-xs absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 shadow-[var(--shadow-low)]"><Icon name="pin" size={12} className="text-red" />Bán kính {branch.radius} m</span>
      <button onClick={onRecenter} aria-label="Định vị lại" className="absolute top-3 right-3 inline-flex size-10 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-low)]"><Icon name="gps" size={18} /></button>
    </div>
  );
}

/** Camera trước. Ảnh nén ≤ 720px JPEG 70% và in dấu giờ/địa điểm lên ảnh. */
function SelfieCamera({ stamp, onShot, onBack }: { stamp: string; onShot: (dataUrl: string) => void; onBack: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [err, setErr] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | null = null;
    setReady(false);
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: facing, width: { ideal: 960 }, height: { ideal: 1280 } }, audio: false })
      .then((s) => {
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          video.current.play().then(() => setReady(true)).catch(() => {});
        }
      })
      .catch(() => setErr("Không mở được camera. Cho phép trình duyệt dùng camera rồi thử lại, hoặc chụp bằng nút bên dưới."));
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [facing]);

  const finish = (src: CanvasImageSource, w: number, h: number, mirror: boolean) => {
    const max = 720;
    const k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    const g = c.getContext("2d")!;
    if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(src, 0, 0, c.width, c.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "rgba(0,0,0,0.55)";
    g.fillRect(0, c.height - 34, c.width, 34);
    g.fillStyle = "#fff";
    g.font = "600 16px system-ui, sans-serif";
    g.fillText(stamp + " · " + new Date().toLocaleDateString("vi-VN"), 12, c.height - 11);
    onShot(c.toDataURL("image/jpeg", 0.7));
  };

  const shoot = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    finish(v, v.videoWidth, v.videoHeight, facing === "user");
  };

  return (
    <main className="min-h-dvh bg-inverted px-4 pt-[max(env(safe-area-inset-top),16px)] pb-8 text-white">
      <div className="flex min-h-[56px] items-center gap-2">
        <button onClick={onBack} aria-label="Quay lại" className="inline-flex size-10 items-center justify-center rounded-full bg-line-dark"><Icon name="chevronLeft" size={20} /></button>
        <p className="t-title flex-1 text-center">Chụp selfie</p>
        <span className="size-10" />
      </div>
      <Steps steps={STEPS} active={2} dark />
      <div className="relative mt-4 aspect-[3/4] w-full overflow-hidden rounded-[28px] bg-inverted-2">
        <video ref={video} playsInline muted className={cx("absolute inset-0 size-full object-cover", facing === "user" && "-scale-x-100")} />
        {!ready && !err && <div className="absolute inset-0 flex items-center justify-center"><span className="size-8 animate-spin rounded-full border-2 border-yellow border-t-transparent" /></div>}
        <div className="pointer-events-none absolute top-[12%] left-1/2 h-[62%] w-[60%] -translate-x-1/2 rounded-[50%] border-[3px] border-dashed border-yellow-bright" />
        <span className="t-title-xs absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1.5 whitespace-nowrap"><Icon name="user" size={12} className="mr-1 inline" />Đưa khuôn mặt vào khung</span>
        <span className="t-title-xs absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1.5 whitespace-nowrap"><span className="mr-1.5 inline-block size-1.5 rounded-full bg-green-bright" />{stamp}</span>
        {err && <p className="t-body absolute inset-x-6 top-1/2 -translate-y-1/2 text-center">{err}</p>}
      </div>
      <div className="mt-6 flex items-center justify-between px-6">
        <label className="inline-flex size-12 cursor-pointer items-center justify-center rounded-full bg-line-dark" aria-label="Chụp bằng camera hệ thống">
          <Icon name="camera" size={20} />
          <input
            type="file"
            accept="image/*"
            capture="user"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              // Chỉ nhận ảnh vừa chụp (trong 2 phút) để tránh dùng ảnh cũ
              if (Date.now() - f.lastModified > 2 * 60_000) return void toast("Hãy chụp ảnh mới, không chọn ảnh có sẵn", "err");
              const img = new Image();
              img.onload = () => finish(img, img.naturalWidth, img.naturalHeight, false);
              img.src = URL.createObjectURL(f);
            }}
          />
        </label>
        <button onClick={shoot} disabled={!ready} aria-label="Chụp" className="inline-flex size-[78px] items-center justify-center rounded-full border-4 border-white disabled:opacity-40">
          <span className="size-[60px] rounded-full bg-yellow" />
        </button>
        <button onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))} aria-label="Đổi camera" className="inline-flex size-12 items-center justify-center rounded-full bg-line-dark">
          <Icon name="flip" size={20} />
        </button>
      </div>
      <p className="t-caption mt-5 text-center opacity-60">Không chọn ảnh có sẵn — ảnh được chụp trực tiếp và đóng dấu giờ, vị trí.</p>
    </main>
  );
}
