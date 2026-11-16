"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Avatar, Badge, cx } from "@/components/ui";
import { useHrm } from "@/lib/demo/store";
import { ROLE_LABEL, type Role } from "@/lib/types";

/**
 * Chế độ demo: chọn một người để đăng nhập thay họ.
 * Khi nối Supabase, trang này đổi thành đăng nhập bằng số điện thoại + mật khẩu / OTP.
 */
export default function LoginPage() {
  const { ready, me, employees, positions, login } = useHrm();
  const router = useRouter();
  const [role, setRole] = useState<Role>("staff");

  useEffect(() => {
    if (ready && me) router.replace("/hom-nay");
  }, [ready, me, router]);

  const posName = useMemo(() => new Map(positions.map((p) => [p.id, p.name])), [positions]);
  const people = employees.filter((e) => e.status === "active" && e.role === role);

  return (
    <main className="min-h-dvh bg-char-900 text-white">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-14 pb-8">
        <div className="mb-8">
          <img src="/icon.svg" alt="" width={56} height={56} className="mb-5 rounded-2xl" />
          <h1 className="text-3xl font-bold leading-tight">
            Quán nướng Thái
            <span className="block text-ember-500">Nhân sự</span>
          </h1>
          <p className="mt-2 text-sm text-white/60">Xếp ca · Chấm công · Lương</p>
        </div>

        <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          Bản demo — chưa có đăng nhập thật. Chọn vai trò và một người để xem app dưới góc nhìn của họ.
        </div>

        <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-white/5 p-1">
          {(["owner", "manager", "staff"] as Role[]).map((r) => (
            <button
              key={r}
              onClick={() => setRole(r)}
              className={cx(
                "h-10 rounded-lg text-sm font-semibold transition",
                role === r ? "bg-ember-500 text-white" : "text-white/60 hover:text-white",
              )}
            >
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>

        <ul className="space-y-2">
          {!ready && <li className="h-16 animate-pulse rounded-2xl bg-white/5" />}
          {people.map((p) => (
            <li key={p.id}>
              <button
                onClick={() => {
                  login(p.id);
                  router.replace("/hom-nay");
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-white/5 px-3 py-3 text-left transition hover:bg-white/10 active:scale-[0.99]"
              >
                <Avatar name={p.fullName} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.fullName}</span>
                  <span className="block text-xs text-white/50">
                    {p.code} · {p.positionId ? posName.get(p.positionId) : "—"}
                  </span>
                </span>
                <Badge className="bg-white/10 text-white/70">{ROLE_LABEL[p.role]}</Badge>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
