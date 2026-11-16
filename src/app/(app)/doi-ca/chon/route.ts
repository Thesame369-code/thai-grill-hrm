import { NextResponse, type NextRequest } from "next/server";

/** Tách lựa chọn "nhânviên:ca" của bước 2 thành query cho bước 3. */
export function GET(req: NextRequest) {
  const u = req.nextUrl;
  const [nv, ca2] = (u.searchParams.get("pick") ?? "").split(":");
  const to = new URL("/doi-ca", u);
  to.searchParams.set("ca", u.searchParams.get("ca") ?? "");
  to.searchParams.set("kieu", u.searchParams.get("kieu") ?? "doi");
  if (nv) to.searchParams.set("nv", nv);
  if (ca2) to.searchParams.set("ca2", ca2);
  return NextResponse.redirect(to);
}
