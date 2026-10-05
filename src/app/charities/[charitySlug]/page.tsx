import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CAUSE_LABEL, ListingGrid, SIZE_LABEL } from "@/components/listings";
import { EmptyState, PageHeader, SectionHeading } from "@/components/system";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ROUTES } from "@/contract/routes";
import { formatMoney } from "@/lib/engine";
import { call } from "@/lib/repos";
import { ResultError } from "@/components/discovery/result-error";
import { VerificationChips } from "@/components/discovery/verification-chips";

type P = PageProps<"/charities/[charitySlug]">;

export async function generateMetadata(props: P): Promise<Metadata> {
  const { charitySlug } = await props.params;
  const res = await call("getCharityPage", { slug: charitySlug });
  if (!res.ok) return { title: "Charity not found", robots: { index: false, follow: false } };
  return { title: res.data.name, description: res.data.mission.slice(0, 160), ...(res.data.isDemo ? { robots: { index: false, follow: false } } : {}) };
}

export default async function CharityPage(props: P) {
  const { charitySlug } = await props.params;
  const res = await call("getCharityPage", { slug: charitySlug });
  if (!res.ok) {
    if (res.error.code === "NOT_FOUND") notFound();
    return <div className="mx-auto max-w-4xl px-4 py-8"><ResultError error={res.error} /></div>;
  }
  const c = res.data;
  return (
    <>
      <PageHeader title={c.name} subtitle={`${SIZE_LABEL[c.size]}${c.isDemo ? " · Demo charity (fictional)" : ""}`} breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Charities", href: ROUTES.charities() }, { label: c.name }]} />
      <div className="mx-auto max-w-6xl space-y-8 px-4 pb-10">
        <section aria-labelledby="mission-heading" className="space-y-2">
          <SectionHeading id="mission-heading">Mission</SectionHeading>
          <p>{c.mission}</p>
          <p className="flex flex-wrap gap-1">{c.causes.map((x) => <Badge key={x}>{CAUSE_LABEL[x]}</Badge>)}</p>
          {c.website ? <p className="text-sm"><a className="underline" href={c.website} target="_blank" rel="noopener noreferrer nofollow">Charity website<span className="sr-only"> (opens in a new tab)</span></a></p> : null}
        </section>
        <section aria-labelledby="verify-heading" className="space-y-2">
          <SectionHeading id="verify-heading">Verification</SectionHeading>
          <VerificationChips identityVerified={c.identityVerified} officialPartnerVerified={c.officialPartnerVerified} />
          <p className="text-xs text-muted">Identity verification means we checked who runs the charity. Official partner verification means the race lists it as a partner. They are separate.</p>
        </section>
        <section aria-labelledby="listings-heading" className="space-y-3">
          <SectionHeading id="listings-heading">Spots from {c.name}</SectionHeading>
          {c.listings.length === 0 ? <EmptyState title="No open spots" body={<p>This charity has no listings right now.</p>} action={<ButtonLink href={ROUTES.spots()} variant="secondary">Browse all spots</ButtonLink>} /> : <ListingGrid listings={c.listings} view="cards" caption={`Spots from ${c.name}`} />}
        </section>
        {c.pastResults?.length ? (
          <section aria-labelledby="past-heading" className="space-y-2">
            <SectionHeading id="past-heading">Past results (illustrative)</SectionHeading>
            <ul className="space-y-1 text-sm">{c.pastResults.map((p) => <li key={p.year}>{p.year}: {formatMoney(p.raisedMinor, p.currency)} raised. <span className="text-muted">{p.label} Illustrative figure, not a verified result.</span></li>)}</ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
