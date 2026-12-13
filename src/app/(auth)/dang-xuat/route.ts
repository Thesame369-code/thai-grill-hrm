import { NextResponse, type NextRequest } from "next/server";
import { authClient } from "@/lib/supabase/server";

/** Đăng xuất rồi về trang đăng nhập (dùng cho nút quay lại ở màn đổi mật khẩu tạm). */
export async function GET(req: NextRequest) {
  const sb = await authClient();
  await sb.auth.signOut();
  return NextResponse.redirect(new URL("/dang-nhap", req.url));
}
