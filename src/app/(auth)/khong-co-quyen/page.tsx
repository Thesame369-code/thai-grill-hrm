import { BrandBand, Page } from "@/components/shell";
import { ButtonLink, EmptyState } from "@/components/ui";
import { requireMe } from "@/lib/server/auth";

export default async function NoAccess() {
  const me = await requireMe();
  return (
    <Page nav={{ role: me.role }}>
      <BrandBand height={240}>
        <div className="flex items-center gap-2 pt-2"><h1 className="t-title flex-1 text-center">Không có quyền</h1></div>
        <div className="h-[150px]" />
      </BrandBand>
      <EmptyState icon="lock" title="Chỉ chủ quán mới dùng được trang này" action={<ButtonLink href="/" variant="primary" size="md">Về trang chủ</ButtonLink>}>
        Tài khoản {me.role === "manager" ? "Quản lý" : "Nhân viên"} không mở được mục này. Nếu cần, hãy liên hệ chủ quán.
      </EmptyState>
    </Page>
  );
}
