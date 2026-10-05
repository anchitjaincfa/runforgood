import Link from "next/link";
import type { ReactNode } from "react";
import { Table, Td, Th } from "@/components/ui/table";
import type { SortKey } from "@/contract/enums";
import { ROUTES } from "@/contract/routes";
import type { ListingSummary } from "@/contract/read-models";
import { ariaSortFor, eventLabel } from "./logic";
import { DeadlineText, MoneyRange, StatusChips, TrustRow } from "./parts";
import { ListingCard } from "./listing-card";

type Col = { label: string; sort?: SortKey };
const COLS: Col[] = [{ label: "Race" }, { label: "Charity" }, { label: "Minimum", sort: "minimum_asc" }, { label: "Deadline", sort: "deadline_asc" }, { label: "Status", sort: "availability" }, { label: "Trust", sort: "freshness_desc" }];

/**
 * sortHref(key) returns the href for sorting by key; `currentSort` marks the active column via aria-sort.
 */
export function ListingTable({ listings, caption, sortHref, currentSort, renderActions }: {
  listings: ListingSummary[]; caption: string; sortHref?: (key: SortKey) => string; currentSort?: SortKey; renderActions?: (l: ListingSummary) => ReactNode;
}) {
  return (
    <Table caption={caption} className="min-w-[44rem]">
      <thead>
        <tr>
          {COLS.map((c) => (
            <Th key={c.label} aria-sort={c.sort && sortHref ? ariaSortFor(c.sort, currentSort ?? "deadline_asc") : undefined}>
              {c.sort && sortHref ? <Link href={sortHref(c.sort)} scroll={false} className="inline-flex min-h-10 items-center gap-1 hover:underline" aria-label={`Sort by ${c.label}`}>{c.label}<span aria-hidden="true">{currentSort === c.sort ? "▲" : "↕"}</span></Link> : c.label}
            </Th>
          ))}
          {renderActions ? <Th><span className="sr-only">Actions</span></Th> : null}
        </tr>
      </thead>
      <tbody>
        {listings.map((l) => (
          <tr key={l.id}>
            <Td>
              <Link href={ROUTES.spot(l.slug)} className="font-medium hover:underline">{l.race.name} {l.race.year}</Link>
              <div className="text-xs text-muted">{eventLabel(l.race.eventKind)} · {l.race.city}</div>
            </Td>
            <Td>{l.charity.name}</Td>
            <Td><MoneyRange money={l.money} /></Td>
            <Td><DeadlineText deadlineAt={l.deadlineAt} timezone={l.race.timezone} /></Td>
            <Td><StatusChips listing={l} /></Td>
            <Td><TrustRow trust={l.trust} isDemo={l.isDemo} /></Td>
            {renderActions ? <Td>{renderActions(l)}</Td> : null}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function ListingGrid({ listings, view, caption = "Charity spots", sortHref, currentSort, renderActions }: {
  listings: ListingSummary[]; view: "table" | "cards"; caption?: string; sortHref?: (key: SortKey) => string; currentSort?: SortKey; renderActions?: (l: ListingSummary) => ReactNode;
}) {
  if (view === "table") return <ListingTable listings={listings} caption={caption} sortHref={sortHref} currentSort={currentSort} renderActions={renderActions} />;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={caption}>
      {listings.map((l) => <li key={l.id}><ListingCard listing={l} actions={renderActions?.(l)} /></li>)}
    </ul>
  );
}
