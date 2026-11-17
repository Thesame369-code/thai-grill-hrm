import { LinkTabs } from "@/components/ui";
export function SettingsTabs({ active }: { active: "vi-tri" | "ngay-le" }) {
  return <LinkTabs active={active} tabs={[{ key: "vi-tri", label: "Chấm công", href: "/chu-quan/cai-dat/vi-tri" }, { key: "ngay-le", label: "Lương & ngày lễ", href: "/chu-quan/cai-dat/ngay-le" }]} />;
}
