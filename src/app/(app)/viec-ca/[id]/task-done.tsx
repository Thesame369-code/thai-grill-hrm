"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Result } from "@/components/client";
import { Icon } from "@/components/icons";
import { StickyFooter } from "@/components/shell";
import { buttonClass, Note } from "@/components/ui";
import { toast } from "@/components/toast";
import { compressImage } from "@/lib/client/image";

type Props = { id: string; date: string; requiresPhoto: boolean; done: boolean; mine: boolean; label: string; complete: (id: string, date: string, photo?: string | null, note?: string) => Promise<Result>; undo: (id: string, date: string) => Promise<Result> };
const qKey = (id: string, date: string) => `task-queue:${id}:${date}`;

export function TaskDone({ id, date, requiresPhoto, done, mine, label, complete, undo }: Props) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  // Ảnh chưa gửi được lần trước (mất mạng) → khôi phục để gửi lại (09.6)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(qKey(id, date));
      if (saved && !done) { const v = JSON.parse(saved); setPhoto(v.photo); setNote(v.note ?? ""); setFailed(true); }
      if (done) localStorage.removeItem(qKey(id, date));
    } catch {}
  }, [id, date, done]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (Date.now() - f.lastModified > 15 * 60e3) toast("Ảnh cũ hơn 15 phút — hãy chụp ảnh mới", "err");
    const t = new Date();
    setPhoto(await compressImage(f, { maxSide: 1080, label: `${label} · ${t.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}` }));
    setFailed(false);
  };
  const submit = () =>
    start(async () => {
      let r: Result;
      try { r = await complete(id, date, photo, note); } catch { r = { ok: false, error: "UPLOAD:Mất kết nối" }; }
      if (!r.ok) {
        if (r.error.startsWith("UPLOAD:") || !navigator.onLine) {
          setFailed(true);
          try { localStorage.setItem(qKey(id, date), JSON.stringify({ photo, note })); } catch {}
          return;
        }
        return void toast(r.error, "err");
      }
      try { localStorage.removeItem(qKey(id, date)); } catch {}
      toast("Đã xong việc");
      router.push("/viec-ca");
      router.refresh();
    });

  if (done) {
    return mine ? (
      <StickyFooter>
        <button className={buttonClass("outline", "lg", true)} disabled={pending} onClick={() => start(async () => { const r = await undo(id, date); if (!r.ok) toast(r.error, "err"); router.refresh(); })}>Bỏ đánh dấu hoàn thành</button>
      </StickyFooter>
    ) : null;
  }

  return (
    <>
      <div className="flex flex-col gap-3 px-4 pb-[140px]">
        <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
        {requiresPhoto && (photo ? (
          <div className="relative overflow-hidden rounded-[24px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="Ảnh minh chứng" className="aspect-[4/3] w-full object-cover" />
            <button type="button" onClick={() => input.current?.click()} className="t-title-sm absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-2"><Icon name="refresh" size={14} />Chụp lại</button>
          </div>
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-[24px] border-2 border-dashed border-line bg-surface">
            <span className="inline-flex size-14 items-center justify-center rounded-full bg-yellow"><Icon name="camera" size={24} /></span>
            <span className="t-title">Chụp ảnh minh chứng</span>
            <span className="t-caption text-ink-2">Ảnh được đóng dấu giờ và tên bạn</span>
          </button>
        ))}
        <label className="rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-2.5">
          <span className="t-caption text-ink-2">Ghi chú (không bắt buộc)</span>
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="vd. Hết nước rửa, đã báo quản lý" className="t-body h-8 w-full bg-transparent outline-none" />
        </label>
        {failed && <Note tone="amber" icon="wifiOff" title="Chưa gửi được ảnh">Ảnh đã được lưu trên máy. Bấm “Gửi lại” khi có mạng — không cần chụp lại.</Note>}
      </div>
      <StickyFooter>
        <button className={buttonClass("primary", "lg", true)} disabled={pending || (requiresPhoto && !photo)} onClick={submit}>
          {pending ? "Đang gửi…" : failed ? "Gửi lại" : requiresPhoto && !photo ? "Cần ảnh để hoàn thành" : "Đánh dấu đã xong"}
        </button>
      </StickyFooter>
    </>
  );
}
