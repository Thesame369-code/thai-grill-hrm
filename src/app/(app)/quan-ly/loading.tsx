import { Skeleton, SkeletonList } from "@/components/ui";

export default function Loading() {
  return (
    <div className="px-4 pt-6">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-2 h-9 w-48" />
      <Skeleton className="mt-5 h-36 w-full rounded-[28px]" />
      <div className="mt-5 grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-[24px]" />)}</div>
      <div className="mt-5"><SkeletonList rows={4} /></div>
    </div>
  );
}
