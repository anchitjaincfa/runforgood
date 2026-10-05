import { Skeleton } from "@/components/system";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" className="space-y-3 p-4">
      <span className="sr-only">Loading admin data…</span>
      <Skeleton className="h-8 w-1/3" /><Skeleton className="h-24 w-full" /><Skeleton className="h-48 w-full" />
    </div>
  );
}
