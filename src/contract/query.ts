import { z } from "zod";
import { E } from "./enums";

// Repeated query params (?cause=health&cause=youth) NEVER comma-joined.
// Money in minor units, dates ISO (YYYY-MM-DD). Canonical parse/serialize lives in src/lib/engine/query.ts (W2).
export const listingQuerySchema = z.object({
  race: z.array(z.string()).default([]),             // series slug
  year: z.array(z.number().int()).default([]),
  event: z.array(z.string()).default([]),            // event slug (marathon, half, ...)
  cause: z.array(E.cause.schema).default([]),
  kind: z.array(E.listingKind.schema).default([]),
  applicationStatus: z.array(E.applicationStatus.schema).default([]),
  inventory: z.array(E.inventoryLevel.schema).default([]),
  currency: z.array(E.currency.schema).default([]),
  size: z.array(E.charitySize.schema).default([]),
  month: z.array(z.number().int().min(1).max(12)).default([]),
  location: z.string().max(80).optional(),           // free text matched against normalized city/region/country
  minFundraisingMax: z.number().int().nonnegative().optional(),
  deadlineBefore: z.iso.date().optional(),
  coaching: z.boolean().optional(),
  noExperienceNeeded: z.boolean().optional(),
  availableOnly: z.boolean().default(false),         // confirmed-accepting only; roster-only never counts
  includeStale: z.boolean().default(false),          // stale (>30d) hidden by default
  q: z.string().max(120).optional(),
  sort: E.sortKey.schema.default("deadline_asc"),
  view: E.viewMode.schema.default("cards"),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(50).default(20),
});
export type ListingQuery = z.infer<typeof listingQuerySchema>;
export type ListingQueryInput = z.input<typeof listingQuerySchema>;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
