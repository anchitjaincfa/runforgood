import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CostBreakdown, ApplyBox, EvidenceList, PolicyList, SaveButton, SignalsBar, StatusChips, TrustRow, DeadlineText, eventLabel, listingTitle } from "@/components/listings";
import { Breadcrumbs, SectionHeading, ShareButton } from "@/components/system";
import { ButtonLink } from "@/components/ui/button";
import { ROUTES } from "@/contract/routes";
import { formatMoney } from "@/lib/engine";
import { call } from "@/lib/repos";
import { decisionTrace, listingJsonLd, safeJsonLd } from "@/components/discovery/logic";
import { ResultError } from "@/components/discovery/result-error";
import { InquiryForm, OutcomeReporter, SignalButtons, recordOutboundAction } from "@/components/discovery/runner-slots";
import { toggleSaveAction } from "../actions";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://runforgood.example";

export async function generateMetadata(props: PageProps<"/spots/[listingSlug]">): Promise<Metadata> {
  const { listingSlug } = await props.params;
  const res = await call("getListing", { slug: listingSlug });
  if (!res.ok) return { title: "Spot not found", robots: { index: false, follow: false } };
  const d = res.data;
  return {
    title: `${d.race.name} ${d.race.year} ${eventLabel(d.race.eventKind)} · ${d.charity.name}`,
    description: `${d.charity.name} charity place for the ${d.race.name} ${d.race.year}. ${d.trust.label}. Check the minimum, deadline and sources before you apply.`,
    ...(d.isDemo ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function SpotDetailPage(props: PageProps<"/spots/[listingSlug]">) {
  const { listingSlug } = await props.params;
  const res = await call("getListing", { slug: listingSlug });
  if (!res.ok) {
    if (res.error.code === "NOT_FOUND") notFound();
    return <div className="mx-auto max-w-4xl px-4 py-8"><ResultError error={res.error} /></div>;
  }
  const d = res.data;
  const [cost, saved] = await Promise.all([call("calcCost", { listingId: d.id }), call("listSavedListings", {})]);
  const isSaved = saved.ok && saved.data.some((l) => l.id === d.id);
  const ld = listingJsonLd(d, SITE);
  const name = `${d.race.name} ${d.race.year}, ${d.charity.name}`;
  const trace = decisionTrace(d);
  return (
    <article className="mx-auto max-w-4xl space-y-8 px-4 py-6">
      {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(ld) }} /> : null}
      <Breadcrumbs items={[{ label: "Home", href: ROUTES.home() }, { label: "Spots", href: ROUTES.spots() }, { label: `${d.race.name} ${d.race.year}`, href: ROUTES.race(d.race.seriesSlug, d.race.year, d.race.eventSlug) }, { label: d.charity.name }]} />
      <header className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{listingTitle(d)}</h1>
        <p className="text-muted">{d.race.city}{d.race.region ? `, ${d.race.region}` : ""} · {d.race.countryCode} · <Link className="underline" href={ROUTES.charity(d.charity.slug)}>{d.charity.name}</Link></p>
        <TrustRow trust={d.trust} isDemo={d.isDemo} />
        <StatusChips listing={d} />
        <p><DeadlineText deadlineAt={d.deadlineAt} timezone={d.race.timezone} /></p>
        <div className="flex flex-wrap items-center gap-2">
          <SaveButton listingId={d.id} saved={isSaved} action={toggleSaveAction} name={name} />
          <ShareButton title={name} text={`Charity spot: ${name}`} />
          {d.deadlineAt ? <a href={`${ROUTES.spot(d.slug)}/ics`} download className="inline-flex min-h-10 items-center rounded-lg border border-border px-3 text-sm hover:bg-surface2">Add deadline to calendar</a> : null}
          <ButtonLink href={ROUTES.fundraisingPlanner(d.slug)} variant="secondary">Plan the fundraising</ButtonLink>
          <ButtonLink href={ROUTES.report(d.slug)} variant="ghost">Report a problem</ButtonLink>
        </div>
      </header>

      <ApplyBox detail={d} outboundAction={recordOutboundAction} />

      <section aria-labelledby="about-heading" className="space-y-2">
        <SectionHeading id="about-heading">About {d.charity.name}</SectionHeading>
        <p>{d.charityMission}</p>
        {d.perks.length ? <div><h3 className="font-medium">Perks</h3><ul className="list-disc pl-5 text-sm">{d.perks.map((p) => <li key={p}>{p}</li>)}</ul></div> : null}
        {d.commitments.length ? <div><h3 className="font-medium">What you commit to</h3><ul className="list-disc pl-5 text-sm">{d.commitments.map((p) => <li key={p}>{p}</li>)}</ul></div> : null}
      </section>

      <CostBreakdown detail={d} />
      {cost.ok ? (
        <section aria-labelledby="exposure-heading" className="space-y-2">
          <SectionHeading id="exposure-heading">What this could cost you</SectionHeading>
          <p className="text-sm">
            {cost.data.bestCaseMinor !== undefined ? <>Best case: <strong>{formatMoney(cost.data.bestCaseMinor, cost.data.currency)}</strong>. </> : null}
            {cost.data.worstCaseMinor !== undefined ? <>Worst case: <strong>{formatMoney(cost.data.worstCaseMinor, cost.data.currency)}</strong>. </> : null}
            {cost.data.bestCaseMinor === undefined && cost.data.worstCaseMinor === undefined ? "We cannot estimate your exposure from the facts we have." : null}
          </p>
          {cost.data.unknowns.length ? (
            <div><h3 className="text-sm font-medium">What we do not know yet</h3><ul className="list-disc pl-5 text-sm">{cost.data.unknowns.map((u) => <li key={u}>{u}</li>)}</ul></div>
          ) : <p className="text-sm text-muted">No missing cost facts.</p>}
        </section>
      ) : null}

      <PolicyList policies={d.policies} constraints={d.constraints} />

      <EvidenceList evidence={d.evidence} />
      <section aria-labelledby="trace-heading" className="space-y-2">
        <SectionHeading id="trace-heading">Why this label</SectionHeading>
        <ul className="list-disc pl-5 text-sm">{trace.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>

      <section aria-labelledby="community-heading" className="space-y-3">
        <SectionHeading id="community-heading">Community signals</SectionHeading>
        <SignalsBar signals={d.communitySignals} />
        <SignalButtons listingId={d.id} signals={d.communitySignals} />
      </section>

      <section aria-labelledby="alt-heading" className="space-y-2">
        <SectionHeading id="alt-heading">Other ways to register</SectionHeading>
        {d.alternatives.length ? (
          <ul className="list-disc pl-5 text-sm">
            {d.alternatives.map((a) => <li key={a.label}>{a.url ? <a className="underline" href={a.url} target="_blank" rel="noopener noreferrer nofollow">{a.label}<span className="sr-only"> (opens in a new tab)</span></a> : a.label}</li>)}
          </ul>
        ) : <p className="text-sm text-muted">No alternatives are listed for this race.</p>}
        <p className="text-xs text-muted">Informational only. We do not guarantee or recommend any route.</p>
      </section>

      <section aria-labelledby="inquiry-heading" className="space-y-3">
        <SectionHeading id="inquiry-heading">Ask the charity</SectionHeading>
        <InquiryForm listingId={d.id} listingSlug={d.slug} />
      </section>
      <section aria-labelledby="outcome-heading" className="space-y-3">
        <SectionHeading id="outcome-heading">Did you apply?</SectionHeading>
        <OutcomeReporter listingId={d.id} />
      </section>
    </article>
  );
}
