import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { saveLocation } from "@/lib/actions/settings";
import { requireMe } from "@/lib/server/auth";
import { getBranch } from "@/lib/server/domain";
import { SettingsTabs } from "../tabs";
import { LocationForm } from "./location-form";

export const metadata: Metadata = { title: "Cài đặt chấm công" };

export default async function LocationSettings() {
  const me = await requireMe(["owner"]);
  const b = await getBranch(me.branchId);
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand variant="soft" height={150}>
        <TopBar back="/quan-ly" title="Cài đặt" sub={(b as any).name} />
        <div className="mt-3"><SettingsTabs active="vi-tri" /></div>
      </BrandBand>
      <LocationForm b={{ lat: b.lat ?? 10.7769, lng: b.lng ?? 106.7009, radius: b.radius_m, acc: b.max_gps_accuracy_m, selfie: b.require_selfie, address: (b as any).address ?? "" }} action={saveLocation} />
    </Page>
  );
}
