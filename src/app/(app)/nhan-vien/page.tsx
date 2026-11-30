import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { BrandBand, Page, PageTitle } from "@/components/shell";
import { Avatar, ButtonLink, cx, EmptyState, FilterChips, Pill, SectionTitle } from "@/components/ui";
import { formatPhone } from "@/lib/phone";
import { vnd } from "@/lib/format";
import { requireMe } from "@/lib/server/auth";
import { admin } from "@/lib/supabase/admin";
import { byPosition } from "@/lib/positions";
import { RowControls } from "./list-edit";

export const metadata: Metadata = { title: "Nhân viên" };

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ q?: string; tt?: string; vt?: string; sua?: string }> }) {
  const me = await requireMe(["owner", "manager"]);
  const { q = "", tt = "active", vt = "all", sua } = await searchParams;
  const editing = sua === "1";
  const db = admin();
  const [{ data: emps }, { data: positions }] = await Promise.all([
    // Chủ quán thấy cả tài khoản chủ quán; quản lý thì không. (Không so enum với giá trị giả — Postgres báo lỗi.)
    (me.role === "owner" ? db.from("employees").select("*, positions(name), employee_branches!inner(branch_id)") : db.from("employees").select("*, positions(name), employee_branches!inner(branch_id)").neq("role", "owner")).eq("employee_branches.branch_id", me.branchId).order("code"),
    db.from("positions").select("id, name").order("name"),
  ]);
  const posSorted = [...(positions ?? [])].sort(byPosition((p) => p.name));
  // Ai được bật/tắt: chủ quán → mọi người trừ chủ quán & chính mình; quản lý → chỉ nhân viên.
  const canToggle = (e: any) => e.id !== me.id && e.role !== "owner" && (me.role === "owner" || e.role === "staff") && e.status === "active";
  const all = (emps ?? []) as any[];
  const active = all.filter((e) => e.status === "active"), inactive = all.filter((e) => e.status !== "active");
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const probation = (e: any) => e.hired_on && (Date.parse(today) - Date.parse(e.hired_on)) / 864e5 < 60;
  let list = tt === "inactive" ? inactive : active;
  if (vt !== "all") list = list.filter((e) => e.position_id === vt);
  if (q) list = list.filter((e) => norm(`${e.full_name} ${e.code} ${e.phone} ${e.positions?.name ?? ""}`).includes(norm(q)));
  list = [...list].sort(byPosition((e: any) => e.positions?.name));
  const groups = new Map<string, any[]>();
  for (const e of list) groups.set(e.positions?.name ?? "Chưa có vị trí", [...(groups.get(e.positions?.name ?? "Chưa có vị trí") ?? []), e]);
  const pay = (e: any) => (e.pay_type === "per_shift" ? `${vnd(e.shift_rate)}/ca` : e.pay_type === "hourly" ? `${vnd(e.hourly_rate)}/h` : `${vnd(e.monthly_salary)}/tháng`);
  const href = (o: Record<string, string>) => "/nhan-vien?" + new URLSearchParams({ q, tt, vt, ...(editing ? { sua: "1" } : {}), ...o }).toString();
  const editHref = "/nhan-vien?" + new URLSearchParams({ q, tt, vt, ...(editing ? {} : { sua: "1" }) }).toString();
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={250}>
        <PageTitle caption={`${active.length} đang làm · ${inactive.length} nghỉ`} title="Nhân viên" right={
          <div className="flex items-center gap-2">
            <ButtonLink href="/nhan-vien/moi" variant="dark" size="sm" className="!h-10 !px-3"><Icon name="userPlus" size={16} />Thêm</ButtonLink>
            <ButtonLink href={editHref} variant={editing ? "primary" : "outline"} size="sm" className={cx("!h-10 !px-3", editing ? "ring-2 ring-inverted" : "bg-surface")}>{editing ? <><Icon name="check" size={15} />Xong</> : <><Icon name="userX" size={16} />Loại bỏ</>}</ButtonLink>
          </div>
        } />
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
        <FilterChips active={tt === "inactive" ? "inactive" : vt} items={[{ key: "all", label: "Tất cả", href: href({ vt: "all", tt: "active" }) }, ...posSorted.map((p) => ({ key: p.id, label: p.name, href: href({ vt: p.id, tt: "active" }) })), { key: "inactive", label: `Đã nghỉ · ${inactive.length}`, href: href({ tt: "inactive", vt: "all" }) }]} />
        {editing && <p className="t-caption rounded-[20px] bg-yellow-soft px-4 py-3">Tắt <b>Hoạt động</b> = tạm ngưng: không đăng nhập được, lịch & lương giữ nguyên. Bật lại bất cứ lúc nào. Nút <b>thùng rác</b> chỉ xoá được tài khoản tạo nhầm.</p>}
        {list.length === 0 && <EmptyState icon="users" title="Không có ai">{q ? `Không tìm thấy “${q}”.` : "Chưa có nhân viên trong nhóm này."}</EmptyState>}
        {[...groups.entries()].map(([g, rows]) => (
          <section key={g} className="flex flex-col gap-2">
            <SectionTitle>{g} · {rows.length}</SectionTitle>
            <div className="rounded-[28px] bg-surface px-4 shadow-[var(--shadow-low)]">
              {rows.map((e, i) => {
                const inner = (
                  <>
                    <Avatar name={e.full_name} size={42} tone={e.status !== "active" || e.locked_at ? "soft" : "red"} />
                    <span className="min-w-0 flex-1">
                      <span className="t-title-sm block truncate">{e.full_name}</span>
                      <span className="t-caption flex items-center gap-1.5 truncate text-ink-2">{e.role !== "staff" && <span className="t-title-xs shrink-0 rounded-full bg-inverted px-1.5 py-px text-[10px] text-white">{e.role === "owner" ? "Chủ quán" : "Quản lý"}</span>}<span className="truncate">{e.code} · {formatPhone(e.phone)}</span></span>
                    </span>
                  </>
                );
                const cls = cx("flex items-center gap-3 py-3", i < rows.length - 1 && "border-b border-line-soft");
                if (editing) return (
                  <div key={e.id} className={cls}>
                    {inner}
                    {canToggle(e) ? <RowControls id={e.id} name={e.full_name} active={!e.locked_at} /> : <span className="t-caption shrink-0 text-ink-3">{e.id === me.id ? "Bạn" : "—"}</span>}
                  </div>
                );
                return (
                  <Link key={e.id} href={`/nhan-vien/${e.id}`} className={cls}>
                    {inner}
                    {e.locked_at && e.status === "active" ? <Pill tone="negative" icon="lock">Tạm ngưng</Pill> : probation(e) && e.status === "active" ? <Pill tone="warning" dot>Thử việc</Pill> : <span className="t-title-xs rounded-full bg-yellow-soft px-2.5 py-1 text-yellow-ink">{pay(e)}</span>}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}
