import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { todayVN } from "@/lib/schedule";
import { EmployeeForm } from "../employee-form";

export const metadata: Metadata = { title: "Thêm nhân viên" };

export default async function NewEmployee() {
  const me = await requireMe(["owner", "manager"]);
  const { data: positions } = await admin().from("positions").select("id, name").order("name");
  return (
    <Page>
      <BrandBand variant="soft" height={140}>
        <TopBar back="/nhan-vien" title="Thêm nhân viên" />
        <div className="h-4" />
      </BrandBand>
      <div className="mt-2 px-4"><EmployeeForm positions={positions ?? []} isOwner={me.role === "owner"} today={todayVN()} /></div>
    </Page>
  );
}
