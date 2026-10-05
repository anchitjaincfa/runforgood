import { buildDataset, FIXTURE_NOW, GOLDEN } from "@/fixtures";
import { listingQuerySchema, type ListingQuery, type ListingQueryInput, type ListingSummary } from "@/contract";
import type { FixtureDataset, ListingRow } from "@/contract/models";
import { indexDataset, searchListings, type DatasetIndex } from "@/lib/engine";

export const NOW = FIXTURE_NOW;
export { GOLDEN };
export const DAY = 86_400_000;
export const ds = buildDataset();
export const idx = indexDataset(ds);
export function row(id: string): ListingRow {
  const r = idx.listingById.get(id);
  if (!r) throw new Error(`missing ${id}`);
  return r;
}
export function modified(mut: (d: FixtureDataset) => void): DatasetIndex {
  const d = buildDataset();
  mut(d);
  return indexDataset(d);
}
export function q(partial: ListingQueryInput = {}): ListingQuery {
  return listingQuerySchema.parse(partial);
}
/** Walk every page of a search and return all items. */
export function pageAll(i: DatasetIndex, query: ListingQuery, now = NOW): ListingSummary[] {
  const out: ListingSummary[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < 50; n++) {
    const p = searchListings(i, { ...query, cursor, limit: 50 }, now);
    out.push(...p.items);
    if (!p.nextCursor) break;
    cursor = p.nextCursor;
  }
  return out;
}
export function ago(days: number): string {
  return new Date(Date.parse(NOW) - days * DAY).toISOString();
}
