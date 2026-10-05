import type { Metadata } from "next";
import { Breadcrumbs, SectionHeading } from "@/components/system";
import { EvidenceList, TrustRow } from "@/components/listings";
import { Banner } from "@/components/ui/banner";
import { call } from "@/lib/repos";
import { getCtx } from "@/lib/server/ctx";
import { ROUTES } from "@/contract/routes";
import { ErrorView } from "@/components/charity/guard";
import { ListingForm } from "@/components/charity/listing-form";
import { ListingRowActions } from "@/components/charity/listing-row-actions";
import { listingToFormValues, needsNudge, nudgeText } from "@/components/charity/logic";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditListingPage(props: PageProps<"/dashboard/charity/listings/[listingId]">) {
  const { listingId } = await props.params;
  const ctx = await getCtx();
  const res = await call("getMyListing", { id: listingId });
  if (!res.ok) return <ErrorView error={res.error} forbidden="resource" />;
  const d = res.data;
  const title = `${d.race.name} ${d.race.year}`;
  return (
    <div className="max-w-3xl space-y-6">
      <Breadcrumbs items={[{ label: "My listings", href: ROUTES.dash.listings() }, { label: title }]} />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Edit: {title}</h1>
        <TrustRow trust={d.trust} isDemo={d.isDemo} />
        <p className="text-sm text-muted">{nudgeText(d.trust.lastConfirmedAt, ctx.now)}</p>
      </div>
      {needsNudge(d.trust.lastConfirmedAt, ctx.now) && (d.applicationStatus === "accepting" || d.applicationStatus === "waitlist") ? <Banner tone="warn">This listing has not been confirmed recently. Confirm it below to keep its trust badge fresh.</Banner> : null}
      <section aria-labelledby="quick-h" className="space-y-2">
        <SectionHeading id="quick-h">Confirm status</SectionHeading>
        <p className="text-sm text-muted"><strong>Provenance note:</strong> confirming (still accepting, filled, paused or closed) records a dated charity confirmation and sets the listing to &ldquo;charity confirmed&rdquo;. Editing fields alone does <em>not</em> verify anything.</p>
        <ListingRowActions listingId={d.id} name={title} />
      </section>
      <section aria-labelledby="form-h" className="space-y-3">
        <SectionHeading id="form-h">Listing details</SectionHeading>
        <ListingForm mode="update" listingId={d.id} initial={listingToFormValues(d)} canDelete={ctx.role === "charity_owner" || ctx.role === "admin"} />
      </section>
      <section aria-labelledby="ev-h" className="space-y-2">
        <SectionHeading id="ev-h">Where this information comes from</SectionHeading>
        <EvidenceList evidence={d.evidence} />
      </section>
    </div>
  );
}
