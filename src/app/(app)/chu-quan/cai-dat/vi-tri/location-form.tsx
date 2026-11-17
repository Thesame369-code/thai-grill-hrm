"use client";
import { useState } from "react";
import { ActionForm, Submit, type Result } from "@/components/client";
import { Icon } from "@/components/icons";
import { StickyFooter } from "@/components/shell";
import { buttonClass, Card, Note, Toggle } from "@/components/ui";
import { toast } from "@/components/toast";

type B = { lat: number; lng: number; radius: number; acc: number; selfie: boolean; address: string };

export function LocationForm({ b, action }: { b: B; action: (s: unknown, fd: FormData) => Promise<Result> }) {
  const [lat, setLat] = useState(b.lat);
  const [lng, setLng] = useState(b.lng);
  const [r, setR] = useState(b.radius);
  const [locating, setLocating] = useState(false);
  // Khung bản đồ = 2,5 lần bán kính mỗi phía → vòng tròn luôn chiếm 40% chiều rộng
  const half = r * 2.5;
  const dLat = half / 111_320, dLng = half / (111_320 * Math.cos((lat * Math.PI) / 180));
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - dLng},${lat - dLat},${lng + dLng},${lat + dLat}&layer=mapnik&marker=${lat},${lng}`;
  const here = () => {
    if (!navigator.geolocation) return toast("Thiết bị không hỗ trợ định vị", "err");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setLat(+p.coords.latitude.toFixed(6)); setLng(+p.coords.longitude.toFixed(6)); setLocating(false); toast(`Đã lấy vị trí (±${Math.round(p.coords.accuracy)} m)`); },
      () => { setLocating(false); toast("Không lấy được vị trí — kiểm tra quyền truy cập vị trí", "err"); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  return (
    <ActionForm action={action} className="flex flex-col gap-4 px-4 pb-[140px] pt-4">
      <input type="hidden" name="lat" value={lat} /><input type="hidden" name="lng" value={lng} /><input type="hidden" name="radius_m" value={r} />
      <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-subtle shadow-[var(--shadow-low)]">
        <iframe title="Bản đồ vị trí quán" src={src} className="pointer-events-none absolute inset-0 h-full w-full border-0" loading="lazy" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[40%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-yellow-line bg-yellow/25" />
        <span className="t-title-xs absolute bottom-3 left-3 rounded-full bg-surface/95 px-3 py-1.5 tabular">{lat.toFixed(5)}, {lng.toFixed(5)}</span>
      </div>
      <button type="button" onClick={here} disabled={locating} className={buttonClass("outline", "md", true)}><Icon name="gps" size={18} />{locating ? "Đang lấy vị trí…" : "Đứng tại quán · dùng vị trí hiện tại"}</button>
      <label className="rounded-[20px] border-[1.5px] border-line-soft bg-surface px-4 py-2.5">
        <span className="t-caption text-ink-2">Địa chỉ hiển thị</span>
        <input name="address" defaultValue={b.address} className="t-body h-8 w-full bg-transparent outline-none" />
      </label>
      <Card>
        <div className="flex items-center justify-between"><p className="t-title-sm">Bán kính chấm công</p><p className="t-title tabular">{r} m</p></div>
        <input type="range" min={30} max={300} step={10} value={r} onChange={(e) => setR(Number(e.target.value))} aria-label="Bán kính" className="mt-3 w-full accent-[#facc15]" />
        <div className="t-caption flex justify-between text-ink-3"><span>30 m</span><span>300 m</span></div>
        <p className="t-caption mt-2 text-ink-2">Nên 50–100 m. Nhỏ quá dễ báo “ngoài khu vực” khi GPS lệch trong nhà.</p>
      </Card>
      <Card>
        <p className="t-title-sm">GPS tối thiểu</p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {[20, 50, 80, 100].map((v) => (
            <label key={v} className="t-title-sm cursor-pointer rounded-full border-[1.5px] border-line-soft py-2 text-center has-[:checked]:border-yellow has-[:checked]:bg-yellow">
              <input type="radio" name="max_gps_accuracy_m" value={v} defaultChecked={v === b.acc || (![20, 50, 80, 100].includes(b.acc) && v === 50)} className="sr-only" />±{v} m
            </label>
          ))}
        </div>
        <p className="t-caption mt-2 text-ink-2">Từ chối chấm công khi sai số GPS lớn hơn mức này.</p>
      </Card>
      <Card><Toggle name="require_selfie" defaultChecked={b.selfie} label="Bắt buộc selfie khi chấm công" sub="Áp dụng với nhân viên đã đồng ý chụp ảnh" /></Card>
      <Note icon="info">Thay đổi áp dụng ngay cho lần chấm công tiếp theo và được ghi vào nhật ký.</Note>
      <StickyFooter><Submit>Lưu cài đặt</Submit></StickyFooter>
    </ActionForm>
  );
}
