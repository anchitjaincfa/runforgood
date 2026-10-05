import Link from "next/link";
import { ListingCard, eventLabel } from "@/components/listings";
import { EmptyState, SectionHeading, StatCounter } from "@/components/system";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROUTES } from "@/contract/routes";
import { formatInTz } from "@/lib/engine";
import { call } from "@/lib/repos";
import { ResultError } from "@/components/discovery/result-error";

const STEPS = [
  { title: "Filter", body: "Narrow by race, fundraising minimum, deadline and cause. Every spot shows who confirmed it and when." },
  { title: "Check the facts", body: "Open a spot to see the cost breakdown, policies and sources. Unknown facts are marked unknown, never guessed." },
  { title: "Apply with the charity", body: "We send you to the charity's own application page. We do not take applications or promise a place." },
];

export default async function Home() {
  const [counters, closing, races] = await Promise.all([call("getCounters", {}), call("getClosingSoon", { limit: 6 }), call("listRaces", {})]);
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-10">
      <section aria-labelledby="hero-heading" className="space-y-4">
        <h1 id="hero-heading" className="text-3xl font-semibold tracking-tight sm:text-5xl">Missed the lottery? Find an open charity spot.</h1>
        <p className="max-w-2xl text-lg text-muted">A live board of charity marathon places with the fundraising minimum, the deadline and who last confirmed it. Demo build: all charities and data are illustrative.</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={ROUTES.spots()}>Browse open spots</ButtonLink>
          <ButtonLink href={ROUTES.spotFinder()} variant="secondary">Take the spot finder quiz</ButtonLink>
        </div>
      </section>

      <section aria-labelledby="counters-heading" className="space-y-3">
        <SectionHeading id="counters-heading">What the board knows right now</SectionHeading>
        {!counters.ok ? <ResultError error={counters.error} /> : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <StatCounter label="Confirmed accepting" value={counters.data.confirmedAcceptingCount} hint="A charity or our team confirmed it is accepting, with spots left." />
              <StatCounter label="Partner-listed, applications unknown" value={counters.data.unknownPartnerCount} hint="On an official race roster. We cannot confirm current applications." />
              <StatCounter label="Demo listings" value={counters.data.demoCount} hint="Illustrative data in this demo build; not real places." />
            </div>
            <p className="text-sm text-muted">{counters.data.charityCount} charities across {counters.data.raceCount} races.{counters.data.soonestDeadlineAt ? <> Soonest deadline: <time dateTime={counters.data.soonestDeadlineAt}>{formatInTz(counters.data.soonestDeadlineAt, "UTC")}</time> (UTC).</> : null} These three numbers are never added together.</p>
          </>
        )}
      </section>

      <section aria-labelledby="closing-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <SectionHeading id="closing-heading">Closing soon</SectionHeading>
          <Link className="text-sm underline" href={ROUTES.spots()}>See all spots</Link>
        </div>
        {!closing.ok ? <ResultError error={closing.error} /> : closing.data.length === 0 ? (
          <EmptyState title="Nothing is closing soon" body={<p>No listed deadlines are coming up. Browse all spots instead.</p>} action={<ButtonLink href={ROUTES.spots()} variant="secondary">Browse spots</ButtonLink>} />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Closing soon">{closing.data.map((l) => <li key={l.id}><ListingCard listing={l} /></li>)}</ul>
        )}
      </section>

      <section aria-labelledby="races-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <SectionHeading id="races-heading">Races</SectionHeading>
          <Link className="text-sm underline" href={ROUTES.races()}>All races</Link>
        </div>
        {!races.ok ? <ResultError error={races.error} /> : races.data.length === 0 ? <EmptyState title="No races yet" /> : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {races.data.map((r) => {
              const ed = r.editions.find((e) => e.status !== "past" && e.eventSlugs.length) ?? r.editions.find((e) => e.eventSlugs.length);
              return (
                <li key={r.seriesSlug}>
                  <Card className="h-full space-y-1">
                    <h3 className="text-base font-semibold">{ed ? <Link className="hover:underline" href={ROUTES.race(r.seriesSlug, ed.year, ed.eventSlugs[0])}>{r.name}</Link> : r.name}</h3>
                    <p className="text-sm text-muted">{r.city} · {r.countryCode}{ed ? ` · ${ed.year} ${eventLabel(ed.eventSlugs[0])}` : ""}</p>
                    <p className="text-sm">{r.confirmedAcceptingCount} confirmed accepting · {r.unknownPartnerCount} partner-listed, applications unknown</p>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="how-heading" className="space-y-3">
        <SectionHeading id="how-heading">How it works</SectionHeading>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title}><Card className="h-full space-y-1"><h3 className="text-base font-semibold">{i + 1}. {s.title}</h3><p className="text-sm text-muted">{s.body}</p></Card></li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="lottery-heading" className="space-y-3 rounded-xl border border-border bg-surface p-6">
        <SectionHeading id="lottery-heading">Didn&apos;t get in through the lottery?</SectionHeading>
        <p className="text-muted">Here is what to do next, what it costs, and which options are still open.</p>
        <ButtonLink href={ROUTES.afterTheLottery()}>Go to the after-the-lottery guide</ButtonLink>
      </section>

      <section aria-labelledby="trust-heading" className="space-y-2">
        <SectionHeading id="trust-heading">How we label trust</SectionHeading>
        <p className="max-w-3xl text-sm text-muted">Each spot shows its source and the last confirmation date. A charity confirmation is different from an official roster listing, and old listings are hidden by default. We never invent a number: if a fact is missing it says unknown. <Link className="underline" href={ROUTES.methodology()}>Read the methodology</Link>.</p>
      </section>

      <section aria-labelledby="charity-heading" className="space-y-2">
        <SectionHeading id="charity-heading">Are you a charity?</SectionHeading>
        <p className="max-w-3xl text-sm text-muted">Claim your charity and keep your spots current in one click, so runners see accurate information.</p>
        <ButtonLink href={ROUTES.charityClaim()} variant="secondary">Claim your charity</ButtonLink>
      </section>
    </div>
  );
}
