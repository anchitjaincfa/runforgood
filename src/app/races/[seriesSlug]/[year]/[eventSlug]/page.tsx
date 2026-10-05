import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingGrid, eventLabel } from "@/components/listings";
import { EmptyState, PageHeader, SectionHeading } from "@/components/system";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ROUTES } from "@/contract/routes";
import { formatInTz, formatMoney } from "@/lib/engine";
import { call } from "@/lib/repos";
import { editionTarget, parseYear, raceBoardHref } from "@/components/discovery/logic";
import { ResultError } from "@/components/discovery/result-error";

type P = PageProps<"/races/[seriesSlug]/[year]/[eventSlug]">;

async function load(props: P) {
  const { seriesSlug, year, eventSlug } = await props.params;
  const y = parseYear(year);
  if (y === undefined) return undefined;
  return call("getRacePage", { seriesSlug, year: y, eventSlug });
}

export async function generateMetadata(props: P): Promise<Metadata> {
  const res = await load(props);
  if (!res || !res.ok) return { title: "Race not found", robots: { index: false, follow: false } };
  const r = res.data;
  return {
    title: `${r.name} ${r.year} ${eventLabel(r.eventKind)} charity spots`,
    description: `Charity spots for the ${r.name} ${r.year}: lottery timeline, fundraising minimums and ${r.listings.length} listings.`,
    ...(r.isDemo ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function RacePage(props: P) {
  const res = await load(props);
  if (!res) notFound();
  if (!res.ok) {
    if (res.error.code === "NOT_FOUND") notFound();
    return <div className="mx-auto max-w-4xl px-4 py-8"><ResultError error={res.error} /></div>;
  }
  const r = res.data;
  const index = await call("listRaces", {});
  const idx = index.ok ? index.data : [];
  const tz = r.timezone;
  const when = (iso?: string) => (iso ? formatInTz(iso, tz, { withTime: true }) : "Not published");
  const title = `${r.name} ${r.year} ${eventLabel(r.eventKind)}`;
  return (
    <>
      <PageHeader title={title} subtitle={<>{r.city} · {r.countryCode}. {r.isDemo ? "Demo race data, illustrative only." : null}</>} breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Races", href: ROUTES.races() }, { label: title }]} actions={<ButtonLink href={raceBoardHref(r.seriesSlug, r.year, r.eventSlug)}>Filter on the board</ButtonLink>} />
      <div className="mx-auto max-w-6xl space-y-8 px-4 pb-10">
        <section aria-labelledby="facts-heading" className="space-y-2">
          <SectionHeading id="facts-heading">Race facts</SectionHeading>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div><dt className="text-muted">Race day</dt><dd><time dateTime={r.startAt}>{formatInTz(r.startAt, tz, { withTime: true })}</time></dd></div>
            <div><dt className="text-muted">Event</dt><dd>{eventLabel(r.eventKind)}</dd></div>
            <div><dt className="text-muted">Confirmed accepting</dt><dd>{r.confirmedAcceptingCount}</dd></div>
            <div><dt className="text-muted">Partner-listed, applications unknown</dt><dd>{r.unknownPartnerCount}</dd></div>
            <div><dt className="text-muted">Typical fundraising minimum</dt><dd>{r.minimumRange ? `${formatMoney(r.minimumRange.lowMinor, r.minimumRange.currency)} to ${formatMoney(r.minimumRange.highMinor, r.minimumRange.currency)}` : "Unknown"}</dd></div>
            {r.officialUrl ? <div><dt className="text-muted">Official race site</dt><dd><a className="underline" href={r.officialUrl} target="_blank" rel="noopener noreferrer nofollow">Official site<span className="sr-only"> (opens in a new tab)</span></a></dd></div> : null}
          </dl>
        </section>

        <section aria-labelledby="timeline-heading" className="space-y-2">
          <SectionHeading id="timeline-heading">Lottery timeline</SectionHeading>
          <p className="text-xs text-muted">Times are shown in the race&apos;s own time zone.</p>
          <ol className="space-y-1 text-sm">
            <li><strong>Opens:</strong> {when(r.lottery.opensAt)}</li>
            <li><strong>Closes:</strong> {when(r.lottery.closesAt)}</li>
            <li><strong>Results:</strong> {when(r.lottery.resultsAt)}</li>
          </ol>
        </section>

        <section aria-labelledby="listings-heading" className="space-y-3">
          <SectionHeading id="listings-heading">Charity spots for this race</SectionHeading>
          {r.listings.length === 0 ? <EmptyState title="No listings yet" body={<p>No charities have listed a spot for this event.</p>} action={<ButtonLink href={ROUTES.spots()} variant="secondary">Browse all spots</ButtonLink>} /> : <ListingGrid listings={r.listings} view="cards" caption={`Charity spots for ${title}`} />}
        </section>

        <section aria-labelledby="alt-heading" className="space-y-2">
          <SectionHeading id="alt-heading">Other ways in</SectionHeading>
          <Badge tone="info">Informational</Badge>
          {r.alternativeWays.length ? <ul className="list-disc pl-5 text-sm">{r.alternativeWays.map((a) => <li key={a.label}><strong>{a.label}.</strong> {a.note}</li>)}</ul> : <p className="text-sm text-muted">None listed.</p>}
        </section>

        <section aria-labelledby="faq-heading" className="space-y-2">
          <SectionHeading id="faq-heading">FAQ</SectionHeading>
          {r.faq.length ? <dl className="space-y-3 text-sm">{r.faq.map((f) => <div key={f.q}><dt className="font-medium">{f.q}</dt><dd className="text-muted">{f.a}</dd></div>)}</dl> : <p className="text-sm text-muted">No questions yet.</p>}
        </section>

        <section aria-labelledby="more-heading" className="space-y-2">
          <SectionHeading id="more-heading">Other events and editions</SectionHeading>
          <ul className="flex flex-wrap gap-2 text-sm">
            {r.otherEvents.map((o) => <li key={`e-${o.eventSlug}`}><Link className="inline-flex min-h-8 items-center rounded-lg border border-border px-2 underline" href={ROUTES.race(r.seriesSlug, r.year, o.eventSlug)}>{eventLabel(o.eventKind)} {r.year}</Link></li>)}
            {r.otherEditions.map((o) => {
              const t = editionTarget(idx, r.seriesSlug, o.year, r.eventSlug);
              return <li key={`y-${o.year}`}>{t ? <Link className="inline-flex min-h-8 items-center rounded-lg border border-border px-2 underline" href={ROUTES.race(r.seriesSlug, t.year, t.eventSlug)}>{o.year} edition ({o.status})</Link> : <span>{o.year} edition ({o.status})</span>}</li>;
            })}
            {r.otherEvents.length === 0 && r.otherEditions.length === 0 ? <li className="text-muted">None.</li> : null}
          </ul>
        </section>
      </div>
    </>
  );
}
