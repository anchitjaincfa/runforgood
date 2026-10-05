import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@/contract/routes";
import { PageHeader } from "@/components/system";
import { DocSection, JsonLd, Toc, breadcrumbJsonLd, organizationJsonLd } from "@/components/content";

export const metadata: Metadata = {
  title: "Methodology",
  description: "How Run for Good sources listings, labels trust, handles freshness and ranks results.",
  robots: { index: false, follow: false }, // demo build
};

const TOC = [
  { id: "sourcing", label: "How listings are sourced" }, { id: "badges", label: "Provenance badges" }, { id: "freshness", label: "Freshness rules" },
  { id: "roster", label: "Why roster-only rows are not open spots" }, { id: "verification", label: "Verification tiers" }, { id: "community", label: "Community signals" },
  { id: "ranking", label: "Ranking and money" }, { id: "fit", label: "Fit is a calculation, not AI" }, { id: "corrections", label: "Corrections and takedowns" }, { id: "limits", label: "Limitations" },
];

export default function MethodologyPage() {
  return (
    <>
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: ROUTES.home() }, { name: "Methodology", path: ROUTES.methodology() }])} />
      <PageHeader title="Methodology" subtitle="How we collect, label and rank listings. This is a demo build; everything here describes the intended behaviour." breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Methodology" }]} />
      <div className="mx-auto max-w-3xl space-y-8 px-4 pb-12">
        <Toc items={TOC} />
        <DocSection id="sourcing" heading="How listings are sourced">
          <p>Listings come from three kinds of source: public rosters published by races, information confirmed by the charity itself, and checks by a human moderator. Community reports can raise a question but never confirm a fact. In this demo all charities and listings are fictional and are labelled as demo data.</p>
        </DocSection>
        <DocSection id="badges" heading="Provenance badges">
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Official roster:</strong> the race publishes the charity as a partner. We do not know if a place is currently available.</li>
            <li><strong>Charity confirmed:</strong> the charity used its confirmation link to say the listing is current, on a stated date.</li>
            <li><strong>Admin verified:</strong> a moderator checked the listing against a source and recorded the evidence.</li>
            <li><strong>Community report:</strong> a visitor told us something. It is shown as a signal only.</li>
            <li><strong>Demo data:</strong> fictional or illustrative. Never treat it as real.</li>
          </ul>
        </DocSection>
        <DocSection id="freshness" heading="Freshness rules">
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Fresh:</strong> last confirmed 14 days ago or less.</li>
            <li><strong>Aging:</strong> 15 to 30 days. Shown with a warning.</li>
            <li><strong>Stale:</strong> more than 30 days. Hidden by default; you can choose to include stale listings.</li>
            <li><strong>Expired:</strong> past its end date or closed. Not shown as open.</li>
          </ul>
          <p>Freshness is calculated from the last confirmation date when you load the page. It is never stored, so it cannot go out of date on its own.</p>
        </DocSection>
        <DocSection id="roster" heading="Why roster-only rows are not open spots">
          <p>A race naming a charity as a partner tells us the partnership exists. It does not tell us whether the charity has any places left, or whether it takes applications. So roster-only rows are shown as a pointer to ask the charity and are never counted as open spots.</p>
        </DocSection>
        <DocSection id="verification" heading="Verification tiers">
          <p>We keep three questions separate, because answering one does not answer the others.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Identity:</strong> is this charity who it says it is?</li>
            <li><strong>Official partner:</strong> does the race list this charity as a partner?</li>
            <li><strong>Availability:</strong> does the charity say it has a place now?</li>
          </ul>
          <p>A listing can pass one and not the others. Labels use these words exactly so you can see which question has been answered.</p>
        </DocSection>
        <DocSection id="community" heading="Community signals are not verification">
          <p>Visitors can say they contacted a charity or that a listing looks open or closed. We show counts as context. They never change a verification label, ranking or freshness.</p>
        </DocSection>
        <DocSection id="ranking" heading="Ranking and money">
          <p>Paid placement never changes organic ranking. A featured slot, if one ever exists, would be labelled Sponsored and kept apart from organic results. Nothing is charged in this demo, and no charity pays to be listed.</p>
        </DocSection>
        <DocSection id="fit" heading="Fit is a calculation, not AI">
          <p>The fit score is deterministic. It compares your chosen filters with the listing details using fixed rules and shows the reasons. No machine learning model decides what you see, and the same inputs always give the same result.</p>
        </DocSection>
        <DocSection id="corrections" heading="Corrections and takedowns">
          <p>If a listing is wrong, use the <Link className="underline" href={ROUTES.report()}>report page</Link>. A person reviews reports, and wrong or unsafe listings can be hidden while we check. Charities can claim a listing and ask for correction or removal at any time. Reports and outcomes are recorded in an audit log.</p>
        </DocSection>
        <DocSection id="limits" heading="Limitations">
          <ul className="list-disc space-y-1 pl-5">
            <li>This is a demo with fictional charities and illustrative dates.</li>
            <li>We cannot see charity inboxes, so we cannot know a place is certain.</li>
            <li>Sources can change without notice. Always confirm with the charity and the official race site.</li>
            <li>We are independent and not affiliated with any race or charity. We do not sell bibs.</li>
          </ul>
        </DocSection>
      </div>
    </>
  );
}
