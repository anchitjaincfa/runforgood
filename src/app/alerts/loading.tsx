import { Skeleton } from "@/components/system";
export default function Loading() { return <div className="mx-auto max-w-2xl space-y-3 px-4 py-8" role="status" aria-busy="true"><span className="sr-only">Loading</span><Skeleton className="h-24 w-full" /><Skeleton className="h-40 w-full" /></div>; }
