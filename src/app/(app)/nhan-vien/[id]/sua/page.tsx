import { notFound } from "next/navigation";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { todayVN } from "@/lib/schedule";
import { EmployeeForm } from "../../employee-form";

export default async function EditEmployee({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMe(["owner", "manager"]);
  const db = admin();
  const [{ data: e }, { data: positions }] = await Promise.all([db.from("employees").select("*").eq("id", id).single(), db.from("positions").select("id, name").order("name")]);
  if (!e) notFound();
  return (
    <Page>
      <BrandBand variant="soft" height={140}>
        <TopBar back={`/nhan-vien/${id}`} title="Sửa hồ sơ" sub={e.full_name} />
        <div className="h-4" />
      </BrandBand>
      <div className="mt-2 px-4"><EmployeeForm init={e} positions={positions ?? []} isOwner={me.role === "owner"} today={todayVN()} /></div>
    </Page>
  );
}
