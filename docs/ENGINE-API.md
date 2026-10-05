# Engine API (W2 implements, W3/W5/W6/W8/W10/W11 consume) — FROZEN signatures
All exports from `src/lib/engine/index.ts`. Pure functions, no I/O, no `Date.now()` (take `now: Iso`). Types come from `@/contract`.
```ts
import type { FixtureDataset, ListingRow } from "@/contract/models";
export type DatasetIndex = { ds: FixtureDataset; listingById: Map<string, ListingRow>; /* + any lookup maps W2 wants; consumers treat as opaque except `ds` */ [k: string]: unknown };
export function indexDataset(ds: FixtureDataset): DatasetIndex;

// query
export function parseListingQuery(sp: URLSearchParams | Record<string, string | string[] | undefined>): ListingQuery; // repeated params; numbers/booleans coerced; invalid values dropped; defaults applied
export function serializeListingQuery(q: Partial<ListingQuery>): string; // canonical, sorted keys, omits defaults, NO leading "?"; parse(serialize(q)) round-trips

// trust (the ONLY place badges/labels are computed)
export function deriveFreshness(l: { lastConfirmedAt?: string; deadlineAt?: string; listingKind: ListingKind }, now: Iso): FreshnessStatus; // expired if deadline<now; else fresh<=14d, aging 15-30d, stale>30d or never confirmed => "stale" EXCEPT roster-only => "aging" label handled by trustLabel
export function trustLabel(l: Pick<ListingRow,"verificationStatus"|"lastConfirmedAt"|"listingKind"|"disputed"|"isDemo">, freshness: FreshnessStatus, now: Iso): string; // e.g. "Confirmed by charity · 3d ago", "Partner listed; current applications unknown", "Unconfirmed", "Disputed — under review", prefix "Demo · " when isDemo

// read-model builders
export function toListingSummary(idx: DatasetIndex, l: ListingRow, now: Iso): ListingSummary;
export function toListingDetail(idx: DatasetIndex, l: ListingRow, now: Iso, signals?: {contacted:number;looksOpen:number;looksClosed:number}): ListingDetail; // application.applyAllowed=false + blockedReason when no apply_url / roster-only / closed / filled / expired / disputed
export function isPublicVisible(l: ListingRow, now: Iso, includeStale: boolean): boolean; // not hidden, not soft-deleted, stale(>30d) hidden unless includeStale; roster-only visible

// search/sort
export function searchListings(idx: DatasetIndex, q: ListingQuery, now: Iso): Page<ListingSummary>; // all filters; availableOnly = applicationStatus accepting AND inventory in (available,limited) AND kind != official_roster_only AND not expired; q = keyword+synonym scoring over charity name/mission/causes/commitments/perks/race name; cursor = opaque base64 offset; stable sort with id tiebreak; totalEstimate = full match count
export function whyMatched(idx: DatasetIndex, l: ListingRow, q: string): string[]; // quoted structured fields only
export function computeCounters(idx: DatasetIndex, now: Iso): CountersView; // confirmedAcceptingCount = visible, accepting, kind!=roster, verification charity_confirmed|admin_verified, inventory available|limited, not expired; unknownPartnerCount = roster-only or inventory unknown unconfirmed; demoCount = isDemo visible
export function closingSoon(idx: DatasetIndex, now: Iso, limit: number): ListingSummary[];
export function racePageView(idx: DatasetIndex, input:{seriesSlug:string;year:number;eventSlug:string}, now: Iso): RacePageView | undefined;
export function raceIndex(idx: DatasetIndex, now: Iso): RaceIndexItem[];
export function charityCard(idx: DatasetIndex, charityId: string, now: Iso): CharityCard;
export function charityPageView(idx: DatasetIndex, slug: string, now: Iso): CharityPageView | undefined;

// guidance
export function rankFit(idx: DatasetIndex, a: z.output<typeof spotFinderCommand>, now: Iso): FitResult[]; // deterministic reason codes (FIT_REASON); explanation[] = template strings per reason; NEVER LLM ranking; excludes hidden/expired
export function costExposure(l: ListingRow, input:{travelMinor?:number;raisedSoFarMinor?:number}): CostExposure; // unknowns[] lists each missing fact
export function planFundraising(idx: DatasetIndex, input: z.output<typeof plannerCommand>, now: Iso): PlannerOutput | undefined;
export function compareListings(idx, ids: string[], now: Iso): ListingDetail[];

// money/time
export function formatMoney(minor: number, currency: Currency, locale?: string): string; // integer minor -> "$2,500" / "£2,000"; no decimals when whole
export function formatInTz(iso: Iso, timeZone: string, opts?: {withTime?: boolean}): string; // DST-correct, includes tz abbreviation when withTime
export function daysBetween(a: Iso, b: Iso): number;

// admin/trust
export function findDuplicates(idx: DatasetIndex): DuplicateView[];
export function buildTriage(idx: DatasetIndex, now: Iso): TriageItem[];
export function freshnessAudit(idx: DatasetIndex, now: Iso): FreshnessAuditRow[];
export function computeKpis(idx: DatasetIndex, now: Iso): KpiView; // liveModeGuardrail uses: >=25 verified listings, >=3 editions, audit>=90% (auditPassPct from fixture constant), median age<=14d
export function detectEvidenceConflicts(idx: DatasetIndex): EvidenceConflictView[];

// extraction (deterministic, no network): pass already-fetched text
export function extractFieldsFromHtml(html: string, sourceUrl: string): ExtractionField[]; // regex for minimum ($/£/€ amounts near "minimum|raise|fundrais"), deadline dates, "apply" links; each with excerpt+confidence; NEVER sets verification

// calendar/feeds helpers (pure strings)
export function listingToIcs(l: ListingSummary): string; // VEVENT for the application deadline, UTC, escapes per RFC5545
export function listingsToIcs(ls: ListingSummary[], now: Iso): string;
export function listingsToRss(ls: ListingSummary[], baseUrl: string, now: Iso): string;
```
Invariants W2 tests must prove: roster-only never counts in confirmedAcceptingCount nor `availableOnly`; stale hidden by default; demo rows flagged; each golden scenario (see `src/fixtures/data.ts` GOLDEN) maps to the expected trust label / freshness / applyAllowed.
