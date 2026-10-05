import { Banner } from "@/components/ui/banner";
import type { ListingDetail } from "@/contract/read-models";
import { SectionHeading } from "@/components/system/page-header";
import { OutboundApplyLink } from "./outbound-apply-link";

export function ApplyBox({ detail, outboundAction }: { detail: ListingDetail; outboundAction?: (listingId: string) => Promise<unknown> }) {
  const a = detail.application;
  return (
    <section aria-labelledby="apply-heading" className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <SectionHeading id="apply-heading">Apply</SectionHeading>
      {a.applyAllowed && a.applyUrl ? (
        <>
          <OutboundApplyLink href={a.applyUrl} listingId={detail.id} outboundAction={outboundAction} />
          <p className="text-xs text-muted">Opens the charity&apos;s own site in a new tab. We never take applications or payments. Confirm the minimum and deadline there.</p>
        </>
      ) : (
        <Banner tone="warn">{a.blockedReason ?? "Applications are not available for this listing right now."}</Banner>
      )}
    </section>
  );
}
