import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { ListingCard, listingsHref } from "@/components/listings";
import { EmptyState, PageHeader, SectionHeading, StatCounter } from "@/components/system";
import { ResultError } from "@/components/runner";
import { ROUTES } from "@/contract/routes";
import { serializeListingQuery } from "@/lib/engine";
import { call } from "@/lib/repos";

export const metadata: Metadata = { title: "Missed the lottery? What to do next", description: "Steps to take after a race lottery, and charity spots that are confirmed accepting right now." };

export default async function AfterTheLotteryPage() {
  const res = await call("getAfterLottery", {});
  if (!res.ok) return <div className="mx-auto max-w-3xl px-4 py-8"><ResultError error={res.error} /></div>;
  const v = res.data;
  const boardHref = listingsHref(ROUTES.spots(), { applicationStatus: ["accepting"], availableOnly: true }, serializeListingQuery);
  return (
    <>
      <PageHeader title={v.headline} subtitle="A lottery rejection is not the end. Charity places are one of the other routes in, but they are limited and not guaranteed." breadcrumbs={[{ label: "Home", href: "/" }, { label: "After the lottery" }]} />
      <div className="mx-auto max-w-6xl space-y-8 px-4 pb-10">
        <section aria-labelledby="atl-steps" className="space-y-3">
          <SectionHeading id="atl-steps">What to do next</SectionHeading>
          <ol className="space-y-3">
            {v.steps.map((s, i) => (
              <li key={s.title} className="flex gap-3 rounded-xl border border-border bg-surface p-4">
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand font-semibold text-brandfg">{i + 1}</span>
                <div><h3 className="font-medium"><span className="sr-only">Step {i + 1}: </span>{s.title}</h3><p className="text-sm text-muted">{s.body}</p></div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="atl-counts" className="space-y-3">
          <SectionHeading id="atl-counts">The board right now</SectionHeading>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCounter label="Confirmed accepting" value={v.counters.confirmedAcceptingCount} hint="Charity or admin confirmed recently" />
            <StatCounter label="Partner, applications unknown" value={v.counters.unknownPartnerCount} hint="Listed on an official roster; ask the charity" />
            <StatCounter label="Races covered" value={v.counters.raceCount} />
          </div>
          <p className="text-sm text-muted">Honest framing: a spot listed here may fill before you apply, and being listed is not an offer. {v.counters.demoCount > 0 ? "Entries marked Demo are fictional and illustrative." : ""}</p>
        </section>

        <section aria-labelledby="atl-closing" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionHeading id="atl-closing">Closing soon</SectionHeading>
            <ButtonLink href={boardHref}>See every spot that is accepting</ButtonLink>
          </div>
          {v.closingSoon.length === 0 ? (
            <EmptyState title="Nothing is closing soon" body="No confirmed-accepting spot has an upcoming deadline right now. Check the full board." action={<ButtonLink href={boardHref}>Browse accepting spots</ButtonLink>} />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{v.closingSoon.map((l) => <li key={l.id}><ListingCard listing={l} /></li>)}</ul>
          )}
        </section>
      </div>
    </>
  );
}
