"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useHrm } from "@/lib/demo/store";

export default function Root() {
  const { ready, me } = useHrm();
  const router = useRouter();
  useEffect(() => {
    if (ready) router.replace(me ? "/hom-nay" : "/dang-nhap");
  }, [ready, me, router]);
  return null;
}
