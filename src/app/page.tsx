import { redirect } from "next/navigation";
import { getMe } from "@/lib/server/auth";

export default async function Root() {
  const me = await getMe();
  if (!me) redirect("/dang-nhap");
  redirect(me.role === "staff" ? "/hom-nay" : "/quan-ly");
}
