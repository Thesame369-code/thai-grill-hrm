import { BrandBand } from "@/components/shell";
import { Skeleton, SkeletonList } from "@/components/ui";

export default function Loading() {
  return (
    <main className="min-h-dvh pb-[120px]">
      <BrandBand height={290}>
        <div className="pt-2 pb-4"><Skeleton className="h-4 w-28 bg-white/40" /><Skeleton className="mt-2 h-8 w-40 bg-white/40" /></div>
        <div className="mb-3 grid grid-cols-2 gap-2.5"><Skeleton className="h-[72px] rounded-[20px]" /><Skeleton className="h-[72px] rounded-[20px]" /></div>
        <Skeleton className="h-12 rounded-full" />
      </BrandBand>
      <div className="mt-6 px-4"><SkeletonList rows={4} /></div>
    </main>
  );
}
