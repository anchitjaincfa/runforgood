import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActiveFilterChips, ListingFilterPanel, ListingGrid, PresetBar, SaveButton, SortSelect, ViewToggle, resetFilters, listingsHref, sortHref } from "@/components/listings";
import { EmptyState, LiveRegion, LoadMoreLink, PageHeader } from "@/components/system";
import { ButtonLink } from "@/components/ui/button";
import { ROUTES } from "@/contract/routes";
import type { ListingSummary } from "@/contract/read-models";
import { parseListingQuery, serializeListingQuery } from "@/lib/engine";
import { call } from "@/lib/repos";
import { BoardCompareCheckbox, CompareProvider } from "@/components/discovery/compare-tray";
import { buildFacets, canonicalRedirectTarget } from "@/components/discovery/logic";
import { ResultError } from "@/components/discovery/result-error";
import { AlertSignup } from "@/components/discovery/runner-slots";
import { deletePresetAction, savePresetAction, toggleSaveAction } from "./actions";

export const metadata: Metadata = { title: "Open charity spots", description: "Filter charity marathon spots by race, fundraising minimum and deadline. Every spot shows who confirmed it and when." };

export default async function SpotsPage(props: PageProps<"/spots">) {
  const sp = await props.searchParams;
  const target = canonicalRedirectTarget(ROUTES.spots(), sp);
  if (target) redirect(target);
  const query = parseListingQuery(sp);
  const [res, races, saved, presets] = await Promise.all([call("searchListings", query), call("listRaces", {}), call("listSavedListings", {}), call("listPresets", {})]);
  if (!res.ok) return <><PageHeader title="Open charity spots" /><div className="mx-auto max-w-6xl px-4 pb-10"><ResultError error={res.error} /></div></>;
  const facets = races.ok ? buildFacets(races.data) : { races: [], years: [], events: [] };
  const savedIds = new Set(saved.ok ? saved.data.map((l) => l.id) : []);
  const { items, nextCursor, totalEstimate } = res.data;
  const count = totalEstimate ?? items.length;
  const base = ROUTES.spots();
  const renderActions = (l: ListingSummary) => (
    <>
      <SaveButton listingId={l.id} saved={savedIds.has(l.id)} action={toggleSaveAction} name={`${l.race.name} ${l.race.year}, ${l.charity.name}`} />
      <BoardCompareCheckbox listingId={l.id} name={`${l.race.name} ${l.race.year}, ${l.charity.name}`} />
    </>
  );
  return (
    <CompareProvider>
      <PageHeader
        title="Open charity spots"
        subtitle="Charity-confirmed spots are labelled. Partner-listed spots show that we cannot confirm current applications. Demo data is marked as demo."
        actions={<ButtonLink href={ROUTES.spotFinder()} variant="secondary">Take the spot finder quiz</ButtonLink>}
      />
      <div className="mx-auto max-w-6xl space-y-4 px-4 pb-24">
        <PresetBar presets={presets.ok ? presets.data : []} query={query} basePath={base} savePresetAction={savePresetAction} deletePresetAction={deletePresetAction} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <aside aria-label="Filters"><ListingFilterPanel query={query} facets={facets} basePath={base} resultCount={count} /></aside>
          <section aria-label="Results" className="min-w-0 space-y-4">
            <ActiveFilterChips query={query} basePath={base} facets={facets} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium">{count === 1 ? "1 spot" : `${count} spots`}{nextCursor ? " (more below)" : ""}</p>
              <div className="flex flex-wrap items-center gap-3"><SortSelect query={query} basePath={base} /><ViewToggle query={query} basePath={base} /></div>
            </div>
            <LiveRegion message={count === 1 ? "1 result" : `${count} results`} />
            {items.length === 0 ? (
              <EmptyState
                title="No spots match these filters"
                body={<p>Try removing a filter, or get an alert when a matching spot is confirmed.</p>}
                action={<ButtonLink href={listingsHref(base, resetFilters(query), serializeListingQuery)} variant="secondary">Reset filters</ButtonLink>}
              />
            ) : (
              <ListingGrid listings={items} view={query.view} caption="Charity spots" sortHref={(k) => sortHref(base, query, k, serializeListingQuery)} currentSort={query.sort} renderActions={renderActions} />
            )}
            {nextCursor ? <LoadMoreLink href={listingsHref(base, { ...query, cursor: nextCursor }, serializeListingQuery)} /> : null}
            {items.length === 0 ? <AlertSignup query={{ ...query, cursor: undefined }} /> : null}
          </section>
        </div>
      </div>
    </CompareProvider>
  );
}
