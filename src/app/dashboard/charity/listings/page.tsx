import Link from "next/link";
import type { Metadata } from "next";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, LoadMoreLink, SectionHeading, StatCounter } from "@/components/system";
import { ListingTable } from "@/components/listings";
import { call } from "@/lib/repos";
import { confirmTokenFor } from "@/lib/repos/tokens";
import { getCtx } from "@/lib/server/ctx";
import { ROUTES } from "@/contract/routes";
import type { AdminListingRow } from "@/contract/read-models";
import { ErrorView } from "@/components/charity/guard";
import { ListingRowActions } from "@/components/charity/listing-row-actions";
import { InviteForm } from "@/components/charity/invite-form";
import { filledSummary, needsNudge, nudgeText, NUDGE_DAYS } from "@/components/charity/logic";

export const metadata: Metadata = { title: "My listings" };
const NUDGE_STATUSES = new Set(["accepting", "waitlist", "paused"]);

export default async function MyListingsPage(props: PageProps<"/dashboard/charity/listings">) {
  const sp = await props.searchParams;
  const cursor = typeof sp.cursor === "string" ? sp.cursor : undefined;
  const ctx = await getCtx();
  const [res, charity] = await Promise.all([call("listMyListings", { limit: 50, ...(cursor ? { cursor } : {}) }), call("getMyCharity", {})]);
  if (!res.ok) return <ErrorView error={res.error} />;
  const rows = res.data.items;
  const sum = filledSummary(rows);
  const stale = rows.filter((l) => NUDGE_STATUSES.has(l.applicationStatus) && needsNudge(l.trust.lastConfirmedAt, ctx.now));
  const isOwner = ctx.role === "charity_owner" || ctx.role === "admin";
  const members = charity.ok ? charity.data.members : [];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">My listings</h1>
          <ButtonLink href={ROUTES.dash.newListing()}>Add a listing</ButtonLink>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatCounter label="Listings" value={sum.total} />
          <StatCounter label="Accepting now" value={sum.open} />
          <StatCounter label="Spots filled" value={sum.filled} hint="Listings you marked filled" />
        </div>
        {stale.length > 0 ? (
          <Banner tone="warn" role="status">
            <p className="font-medium">{stale.length} listing{stale.length === 1 ? "" : "s"} not confirmed in more than {NUDGE_DAYS} days.</p>
            <p>Runners trust fresh listings more. Use &ldquo;Confirm still accepting&rdquo; (or mark filled/closed) so the board stays accurate:</p>
            <ul className="mt-1 list-disc pl-5">{stale.map((l) => <li key={l.id}><Link href={ROUTES.dash.listing(l.id)} className="underline">{l.race.name} {l.race.year}</Link> — {nudgeText(l.trust.lastConfirmedAt, ctx.now)}</li>)}</ul>
          </Banner>
        ) : null}
        {rows.length === 0 ? (
          <EmptyState title="No listings yet" body="Add your first listing, or import several from a CSV file." action={<ButtonLink href={ROUTES.dash.newListing()}>Add a listing</ButtonLink>} />
        ) : (
          <ListingTable
            listings={rows}
            caption="My charity's listings"
            renderActions={(row) => { const l = row as AdminListingRow; return (
              <div className="min-w-56 space-y-2">
                <p className="text-xs text-muted">{nudgeText(l.trust.lastConfirmedAt, ctx.now)}{l.hidden ? " · Hidden by a moderator" : ""}{l.disputed ? " · Disputed" : ""}</p>
                <ListingRowActions listingId={l.id} name={`${l.race.name} ${l.race.year}`} />
                <Link href={ROUTES.dash.listing(l.id)} className="inline-flex min-h-9 items-center text-sm underline">Edit<span className="sr-only"> {l.race.name} {l.race.year}</span></Link>
                <details className="text-xs">
                  <summary className="cursor-pointer">Send me a confirmation link</summary>
                  <p className="mt-1 text-muted">Demo link (in production this is emailed, single-use):</p>
                  <Link href={ROUTES.confirmListing(confirmTokenFor(l.id))} className="break-all underline">{ROUTES.confirmListing(confirmTokenFor(l.id))}</Link>
                </details>
              </div>
            ); }}
          />
        )}
        {res.meta?.nextCursor ? <LoadMoreLink href={`${ROUTES.dash.listings()}?cursor=${encodeURIComponent(res.meta.nextCursor)}`} label="Load more listings" /> : null}
      </div>

      <aside aria-label="Team members" className="space-y-4 lg:border-l lg:border-border lg:pl-6">
        <SectionHeading>Team members</SectionHeading>
        {members.length === 0 ? <p className="text-sm text-muted">No members listed.</p> : (
          <ul className="space-y-2 text-sm">{members.map((m) => <li key={m.userId} className="rounded-lg border border-border bg-surface p-2"><span className="break-all font-medium">{m.email}</span><br /><span className="text-muted">{m.role.replace("_", " ")}{m.acceptedAt ? "" : " · invited"}</span></li>)}</ul>
        )}
        {isOwner ? (
          <div className="space-y-2"><SectionHeading as="h3">Invite someone</SectionHeading><InviteForm /></div>
        ) : <p className="text-xs text-muted">Only charity owners can invite members.</p>}
      </aside>
    </div>
  );
}
