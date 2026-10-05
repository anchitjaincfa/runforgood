"use client";
import { cn } from "@/components/ui/cn";

/** External apply link. Fires the (server action) outbound click recorder without blocking navigation. */
export function OutboundApplyLink({ href, listingId, outboundAction }: { href: string; listingId: string; outboundAction?: (listingId: string) => Promise<unknown> }) {
  function onClick() {
    try { void Promise.resolve(outboundAction?.(listingId)).catch(() => undefined); } catch { /* never block the click */ }
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" onClick={onClick}
      className={cn("inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primaryfg hover:opacity-90")}>
      Apply on the charity&apos;s site <span className="sr-only">(opens in a new tab)</span><span aria-hidden="true">↗</span>
    </a>
  );
}
