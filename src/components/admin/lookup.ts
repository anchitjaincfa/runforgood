import { buildDataset } from "@/fixtures";

let slugs: Map<string, string> | undefined;
/** Demo-only: listing id -> slug via the fixture dataset (TriageItem/FreshnessAuditRow carry ids; links need slugs). */
export function listingSlugById(id: string | undefined): string | undefined {
  if (!id) return undefined;
  slugs ??= new Map(buildDataset().listings.map((l) => [l.id, l.slug]));
  return slugs.get(id);
}
