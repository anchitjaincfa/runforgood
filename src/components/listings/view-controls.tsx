import Link from "next/link";
import { cn } from "@/components/ui/cn";
import type { ListingQuery } from "@/contract/query";
import { serializeListingQuery } from "@/lib/engine";
import { activeChips, chipHref, listingsHref, resetFilters, viewHref, type ListingFacets } from "./logic";

export function ViewToggle({ query, basePath }: { query: ListingQuery; basePath: string }) {
  const opts: { v: ListingQuery["view"]; label: string }[] = [{ v: "cards", label: "Cards" }, { v: "table", label: "Table" }];
  return (
    <nav aria-label="Result view" className="inline-flex rounded-lg border border-border">
      {opts.map((o) => (
        <Link key={o.v} href={viewHref(basePath, query, o.v, serializeListingQuery)} scroll={false} aria-current={query.view === o.v ? "true" : undefined}
          className={cn("inline-flex min-h-10 items-center px-3 text-sm first:rounded-l-lg last:rounded-r-lg", query.view === o.v ? "bg-brand text-brandfg font-semibold" : "hover:bg-surface2")}>
          {o.label} view
        </Link>
      ))}
    </nav>
  );
}

export function ActiveFilterChips({ query, basePath, facets }: { query: ListingQuery; basePath: string; facets?: Pick<ListingFacets, "races"> }) {
  const chips = activeChips(query, facets);
  if (chips.length === 0) return null;
  const clearAll = listingsHref(basePath, resetFilters(query), serializeListingQuery);
  return (
    <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <li key={c.id}>
          <Link href={chipHref(basePath, query, c, serializeListingQuery)} scroll={false} aria-label={`Remove filter: ${c.label}`}
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-surface2 px-3 text-sm hover:bg-surface">
            {c.label}<span aria-hidden="true">×</span>
          </Link>
        </li>
      ))}
      <li><Link href={clearAll} scroll={false} className="inline-flex min-h-10 items-center px-2 text-sm underline">Clear all filters</Link></li>
    </ul>
  );
}
