import type { Metadata } from "next";
import { BrandBand, Page, TopBar } from "@/components/shell";
import { ButtonLink, EmptyState } from "@/components/ui";
import { payoutScrap } from "@/lib/actions/scrap";
import { todayVN } from "@/lib/schedule";
import { requireMe } from "@/lib/server/auth";
import { scrapBalance } from "@/lib/server/scrap-data";
import { admin } from "@/lib/supabase/admin";
import { SplitForm, type Person } from "../fund-client";

export const metadata: Metadata = { title: "Chia quỹ ve chai" };

export default async function SplitScrap() {
  const me = await requireMe(["owner", "manager"]);
  const [balance, { data: emps }] = await Promise.all([
    scrapBalance(me.branchId),
    admin().from("employees").select("id, full_name, role, positions(name), employee_branches!inner(branch_id)").eq("status", "active").neq("role", "owner").eq("employee_branches.branch_id", me.branchId).order("full_name"),
  ]);
  const people: Person[] = ((emps ?? []) as any[]).map((e) => ({ id: e.id, name: e.full_name, position: e.positions?.name ?? (e.role === "manager" ? "Quản lý" : null) }));
  return (
    <Page>
      <BrandBand variant="soft" height={120}><TopBar back="/quan-ly/ve-chai" title="Chia quỹ ve chai" sub="Chọn những ai được nhận lần này" /></BrandBand>
      {balance < 1000 ? (
        <EmptyState icon="bottle" title="Quỹ chưa đủ để chia" action={<ButtonLink href="/quan-ly/ve-chai">Về quỹ ve chai</ButtonLink>}>Ghi thu tiền bán ve chai trước, rồi quay lại chia.</EmptyState>
      ) : (
        <SplitForm action={payoutScrap} balance={balance} people={people} today={todayVN()} />
      )}
    </Page>
  );
}
