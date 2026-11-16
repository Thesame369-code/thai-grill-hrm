/** Khoảng cách giữa 2 toạ độ (mét) — công thức haversine. */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)));
}

export type GeofenceVerdict =
  | { ok: true; distance: number }
  | { ok: false; reason: 'outside'; distance: number }
  | { ok: false; reason: 'inaccurate'; distance: number; accuracy: number }
  | { ok: false; reason: 'branch_not_configured' };

/**
 * Kiểm tra vị trí chấm công.
 * - Ngoài bán kính (tính cả sai số: lấy khoảng cách trừ sai số, có lợi cho nhân viên) → outside.
 * - Sai số GPS lớn hơn ngưỡng cho phép → inaccurate (yêu cầu bật vị trí chính xác).
 */
export function checkGeofence(
  branch: { lat: number | null; lng: number | null; radiusM: number; maxAccuracyM: number },
  pos: { lat: number; lng: number; accuracy: number },
): GeofenceVerdict {
  if (branch.lat == null || branch.lng == null) return { ok: false, reason: 'branch_not_configured' };
  const distance = distanceMeters({ lat: branch.lat, lng: branch.lng }, pos);
  if (pos.accuracy > branch.maxAccuracyM) return { ok: false, reason: 'inaccurate', distance, accuracy: Math.round(pos.accuracy) };
  if (distance - Math.min(pos.accuracy, branch.maxAccuracyM) > branch.radiusM) return { ok: false, reason: 'outside', distance };
  return { ok: true, distance };
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${m} m`;
  return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}
