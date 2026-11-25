import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { BrandBand, Page, PageTitle } from "@/components/shell";
import { Avatar, ButtonLink, cx, EmptyState, FilterChips, Pill, SectionTitle } from "@/components/ui";
import { formatPhone } from "@/lib/phone";
import { vnd } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Nhân viên" };

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ q?: string; tt?: string; vt?: string }> }) {
  const me = await requireMe(["owner", "manager"]);
  const { q = "", tt = "active", vt = "all" } = await searchParams;
  const db = admin();
  const [{ data: emps }, { data: positions }] = await Promise.all([
    // Chủ quán thấy cả tài khoản chủ quán; quản lý thì không. (Không so enum với giá trị giả — Postgres báo lỗi.)
    (me.role === "owner" ? db.from("employees").select("*, positions(name), employee_branches!inner(branch_id)") : db.from("employees").select("*, positions(name), employee_branches!inner(branch_id)").neq("role", "owner")).eq("employee_branches.branch_id", me.branchId).order("code"),
    db.from("positions").select("id, name").order("name"),
  ]);
  const all = (emps ?? []) as any[];
  const active = all.filter((e) => e.status === "active"), inactive = all.filter((e) => e.status !== "active");
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const probation = (e: any) => e.hired_on && (Date.parse(today) - Date.parse(e.hired_on)) / 864e5 < 60;
  let list = tt === "inactive" ? inactive : active;
  if (vt !== "all") list = list.filter((e) => e.position_id === vt);
  if (q) list = list.filter((e) => norm(`${e.full_name} ${e.code} ${e.phone} ${e.positions?.name ?? ""}`).includes(norm(q)));
  const groups = new Map<string, any[]>();
  for (const e of list) groups.set(e.positions?.name ?? "Chưa có vị trí", [...(groups.get(e.positions?.name ?? "Chưa có vị trí") ?? []), e]);
  const pay = (e: any) => (e.pay_type === "per_shift" ? `${vnd(e.shift_rate)}/ca` : e.pay_type === "hourly" ? `${vnd(e.hourly_rate)}/h` : `${vnd(e.monthly_salary)}/tháng`);
  const href = (o: Record<string, string>) => "/nhan-vien?" + new URLSearchParams({ q, tt, vt, ...o }).toString();
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={250}>
        <PageTitle caption={`${active.length} đang làm · ${inactive.length} đã nghỉ`} title="Nhân viên" right={<ButtonLink href="/nhan-vien/moi" variant="dark" size="md"><Icon name="userPlus" size={18} />Thêm</ButtonLink>} />
        <form action="/nhan-vien" className="flex items-center gap-2 rounded-full bg-surface px-4 py-1 shadow-[var(--shadow-low)]">
          <input type="hidden" name="tt" value={tt} /><input type="hidden" name="vt" value={vt} />
          <Icon name="search" size={18} className="text-ink-2" />
          <input name="q" defaultValue={q} placeholder="Tìm tên, mã NV, số điện thoại" className="t-body h-11 w-full bg-transparent outline-none placeholder:text-ink-3" />
        </form>
        <div className="mt-3 flex rounded-[28px] bg-surface py-4 shadow-[var(--shadow-low)]">
          {[[active.length, "Đang làm", "bg-green"], [active.filter((e) => e.role !== "staff").length, "Quản lý", "bg-yellow"], [inactive.length, "Đã nghỉ", "bg-ink-3"]].map(([n, l, c], i) => (
            <div key={l as string} className={cx("flex-1 text-center", i < 2 && "border-r border-line-soft")}>
              <p className="t-heading-sm tabular">{n}</p>
              <p className="t-caption flex items-center justify-center gap-1 text-ink-2"><span className={cx("size-1.5 rounded-full", c as string)} />{l}</p>
            </div>
          ))}
        </div>
      </BrandBand>
      <div className="mt-4 flex flex-col gap-4 px-4">
        <FilterChips active={tt === "inactive" ? "inactive" : vt} items={[{ key: "all", label: "Tất cả", href: href({ vt: "all", tt: "active" }) }, ...(positions ?? []).map((p) => ({ key: p.id, label: p.name, href: href({ vt: p.id, tt: "active" }) })), { key: "inactive", label: `Đã nghỉ · ${inactive.length}`, href: href({ tt: "inactive", vt: "all" }) }]} />
        {list.length === 0 && <EmptyState icon="users" title="Không có ai">{q ? `Không tìm thấy “${q}”.` : "Chưa có nhân viên trong nhóm này."}</EmptyState>}
        {[...groups.entries()].map(([g, rows]) => (
          <section key={g} className="flex flex-col gap-2">
            <SectionTitle>{g} · {rows.length}</SectionTitle>
            <div className="rounded-[28px] bg-surface px-4 shadow-[var(--shadow-low)]">
              {rows.map((e, i) => (
                <Link key={e.id} href={`/nhan-vien/${e.id}`} className={cx("flex items-center gap-3 py-3", i < rows.length - 1 && "border-b border-line-soft")}>
                  <Avatar name={e.full_name} size={42} tone={e.status !== "active" ? "soft" : "red"} />
                  <span className="min-w-0 flex-1">
                    <span className="t-title-sm flex items-center gap-1.5">{e.full_name}{e.role !== "staff" && <Pill tone="dark" dot>{e.role === "owner" ? "Chủ quán" : "Quản lý"}</Pill>}</span>
                    <span className="t-caption block truncate text-ink-2">{e.code} · {formatPhone(e.phone)}</span>
                  </span>
                  {e.locked_at && e.status === "active" ? <Pill tone="negative" icon="lock">Đang khoá</Pill> : probation(e) && e.status === "active" ? <Pill tone="warning" dot>Thử việc</Pill> : <span className="t-title-xs rounded-full bg-yellow-soft px-2.5 py-1 text-yellow-ink">{pay(e)}</span>}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}
