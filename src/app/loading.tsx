import { ListingGridSkeleton, Skeleton } from "@/components/system/states";

export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <Skeleton className="h-8 w-1/3" />
      <ListingGridSkeleton />
    </div>
  );
}
