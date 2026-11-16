import { Skeleton, SkeletonList } from "@/components/ui";

/** Khung chờ dùng chung: hiện ngay khi bấm chuyển trang, trong lúc máy chủ lấy dữ liệu. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Đang tải">
      <div className="rounded-b-[36px] bg-yellow-soft px-4 pb-8 pt-6">
        <Skeleton className="h-4 w-28 bg-white/70" />
        <Skeleton className="mt-2 h-9 w-52 bg-white/70" />
        <Skeleton className="mt-5 h-24 w-full rounded-[28px] bg-white/70" />
      </div>
      <div className="px-4 pt-5"><SkeletonList rows={5} /></div>
    </div>
  );
}
