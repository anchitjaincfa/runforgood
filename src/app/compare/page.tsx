import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { eventLabel, listingTitle } from "@/components/listings";
import { EmptyState, PageHeader } from "@/components/system";
import { ButtonLink } from "@/components/ui/button";
import { ROUTES } from "@/contract/routes";
import type { CostExposure, ListingDetail } from "@/contract/read-models";
import { formatInTz, formatMoney } from "@/lib/engine";
import { call } from "@/lib/repos";
import { EXTREME_TEXT, MIN_COMPARE, markExtremes, parseCompareIds } from "@/components/discovery/logic";
import { ResultError } from "@/components/discovery/result-error";

export const metadata: Metadata = { title: "Compare spots", description: "Compare up to four charity spots side by side, including the best and worst case cost." };

function Row({ label, cells }: { label: string; cells: ReactNode[] }) {
  return (
    <tr>
      <th scope="row" className="whitespace-nowrap border-b border-border p-2 text-left align-top font-medium">{label}</th>
      {cells.map((c, i) => <td key={i} className="border-b border-border p-2 align-top text-sm">{c}</td>)}
    </tr>
  );
}

export default async function ComparePage(props: PageProps<"/compare">) {
  const sp = await props.searchParams;
  const ids = parseCompareIds(sp);
  if (ids.length < MIN_COMPARE) {
    return (
      <>
        <PageHeader title="Compare spots" breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Compare" }]} />
        <div className="mx-auto max-w-4xl px-4 pb-10">
          <EmptyState title="Pick at least two spots to compare" body={<p>Tick &ldquo;Compare&rdquo; on two to four spots on the board, then open the comparison from the bar at the bottom of the page.</p>} action={<ButtonLink href={ROUTES.spots()}>Browse spots</ButtonLink>} />
        </div>
      </>
    );
  }
  const res = await call("compareListings", { ids });
  if (!res.ok) return <><PageHeader title="Compare spots" /><div className="mx-auto max-w-4xl px-4 pb-10"><ResultError error={res.error} /></div></>;
  const list: ListingDetail[] = res.data;
  const costs = await Promise.all(list.map((l) => call("calcCost", { listingId: l.id })));
  const exp: (CostExposure | undefined)[] = costs.map((c) => (c.ok ? c.data : undefined));
  const bestMarks = markExtremes(list.map((l, i) => ({ value: exp[i]?.bestCaseMinor, currency: l.money.currency })));
  const worstMarks = markExtremes(list.map((l, i) => ({ value: exp[i]?.worstCaseMinor, currency: l.money.currency })));
  const money = (v: number | undefined, cur: ListingDetail["money"]["currency"]) => (v === undefined ? "Unknown" : formatMoney(v, cur));
  return (
    <>
      <PageHeader title="Compare spots" subtitle="Cost rows use only facts we have. Unknown means unknown, not zero. Travel is not included." breadcrumbs={[{ label: "Home", href: ROUTES.home() }, { label: "Spots", href: ROUTES.spots() }, { label: "Compare" }]} actions={<ButtonLink href={ROUTES.spots()} variant="secondary">Back to board</ButtonLink>} />
      <div className="mx-auto max-w-6xl overflow-x-auto px-4 pb-10">
        <table className="w-full min-w-[40rem] border-collapse">
          <caption className="sr-only">Side-by-side comparison of {list.length} charity spots</caption>
          <thead>
            <tr>
              <td className="border-b border-border p-2" />
              {list.map((l) => <th key={l.id} scope="col" className="border-b border-border p-2 text-left align-top"><Link className="underline" href={ROUTES.spot(l.slug)}>{listingTitle(l)}</Link></th>)}
            </tr>
          </thead>
          <tbody>
            <Row label="Event" cells={list.map((l) => `${eventLabel(l.race.eventKind)}, ${l.race.city}`)} />
            <Row label="Trust" cells={list.map((l) => l.trust.label)} />
            <Row label="Application status" cells={list.map((l) => `${l.applicationStatus}; spots ${l.inventoryLevel}`)} />
            <Row label="Deadline" cells={list.map((l) => (l.deadlineAt ? formatInTz(l.deadlineAt, l.race.timezone, { withTime: true }) : "Not published"))} />
            <Row label="Fundraising minimum" cells={list.map((l) => money(l.money.minimumMinor, l.money.currency))} />
            <Row label="Registration fee" cells={list.map((l) => money(l.money.registrationFeeMinor, l.money.currency))} />
            <Row label="Shortfall liability" cells={list.map((l) => (l.money.fundraisingIsLiability === undefined ? "Unknown" : l.money.fundraisingIsLiability ? "Yes, you owe any shortfall" : "No"))} />
            <Row label="Effective cost, best case" cells={list.map((l, i) => <span key={l.id}>{money(exp[i]?.bestCaseMinor, l.money.currency)}{bestMarks[i] !== "none" ? <strong className="ml-1">({EXTREME_TEXT[bestMarks[i]]})</strong> : null}</span>)} />
            <Row label="Effective cost, worst case" cells={list.map((l, i) => <span key={l.id}>{money(exp[i]?.worstCaseMinor, l.money.currency)}{worstMarks[i] !== "none" ? <strong className="ml-1">({EXTREME_TEXT[worstMarks[i]]})</strong> : null}</span>)} />
            <Row label="Still unknown" cells={exp.map((e) => (e ? (e.unknowns.length ? e.unknowns.join("; ") : "Nothing flagged") : "Unknown"))} />
            <Row label="Coaching" cells={list.map((l) => (l.capabilities.coaching ? "Offered" : "Not listed"))} />
            <Row label="Experience needed" cells={list.map((l) => (l.capabilities.experienceRequired ? "Yes" : "No"))} />
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted">Best and worst are only marked between spots priced in the same currency.</p>
      </div>
    </>
  );
}
