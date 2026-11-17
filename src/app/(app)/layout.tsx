import { redirect } from "next/navigation";
import { OfflineBanner } from "@/components/client";
import { requireMe } from "@/lib/server/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  if (me.mustChangePassword) redirect("/quen-mat-khau?b=moi");
  return (
    <>
      <div className="fixed top-2 left-1/2 z-50 w-full max-w-[480px] -translate-x-1/2">
        <OfflineBanner />
      </div>
      {children}
    </>
  );
}
