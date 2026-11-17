import { describe, expect, it } from "vitest";
import { checkGeofence, distanceMeters, formatDistance } from "./geo";

const shop = { lat: 10.7712, lng: 106.6935, radiusM: 100, maxAccuracyM: 50 };
describe("geo", () => {
  it("khoảng cách ~24 m", () => {
    expect(distanceMeters(shop, { lat: 10.7714, lng: 106.6936 })).toBeGreaterThan(20);
    expect(distanceMeters(shop, { lat: 10.7714, lng: 106.6936 })).toBeLessThan(30);
  });
  it("trong quán → ok", () => {
    expect(checkGeofence(shop, { lat: 10.7714, lng: 106.6936, accuracy: 8 }).ok).toBe(true);
  });
  it("cách 1,2 km → ngoài khu vực", () => {
    const r = checkGeofence(shop, { lat: 10.7820, lng: 106.6935, accuracy: 10 });
    expect(r).toMatchObject({ ok: false, reason: "outside" });
  });
  it("sai số GPS 120 m → yêu cầu vị trí chính xác", () => {
    expect(checkGeofence(shop, { lat: 10.7714, lng: 106.6936, accuracy: 120 })).toMatchObject({ ok: false, reason: "inaccurate" });
  });
  it("chưa cấu hình vị trí quán", () => {
    expect(checkGeofence({ ...shop, lat: null }, { lat: 1, lng: 1, accuracy: 5 })).toMatchObject({ ok: false, reason: "branch_not_configured" });
  });
  it("format", () => { expect(formatDistance(24)).toBe("24 m"); expect(formatDistance(1200)).toBe("1,2 km"); });
});
