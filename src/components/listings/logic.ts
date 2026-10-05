// Pure helpers for the listing UI (no React, no engine import) so they can be unit tested in node.
import type {
  ApplicationStatus, Cause, SourceType, CharitySize, Currency, InventoryLevel, ListingKind, RaceEventKind, ShortfallPolicy, SortKey,
} from "@/contract/enums";
import { listingQuerySchema, type ListingQuery } from "@/contract/query";
import type { ListingDetail, ListingSummary } from "@/contract/read-models";
import type { Tone } from "@/components/ui/badge";

export type MoneyFormatter = (minor: number, currency: Currency) => string;
export type Serializer = (q: Partial<ListingQuery>) => string;

/* ---------- label maps (text, never colour only) ---------- */
export const APPLICATION_LABEL: Record<ApplicationStatus, string> = {
  accepting: "Accepting applications", waitlist: "Waitlist only", paused: "Applications paused", closed: "Applications closed", filled: "Filled",
};
export const APPLICATION_TONE: Record<ApplicationStatus, Tone> = { accepting: "ok", waitlist: "info", paused: "warn", closed: "bad", filled: "bad" };
export const INVENTORY_LABEL: Record<InventoryLevel, string> = {
  available: "Spots available", limited: "Limited spots", unavailable: "No spots left", unknown: "Spots unknown",
};
export const INVENTORY_TONE: Record<InventoryLevel, Tone> = { available: "ok", limited: "warn", unavailable: "bad", unknown: "neutral" };
export const KIND_LABEL: Record<ListingKind, string> = {
  guaranteed_entry: "Guaranteed entry", application_required: "Application required", interest_form: "Interest form", official_roster_only: "Official roster only",
};
export const EVENT_LABEL: Record<RaceEventKind, string> = { marathon: "Marathon", half: "Half marathon", "10k": "10K", "5k": "5K", wheelchair: "Wheelchair", virtual: "Virtual" };
export const CAUSE_LABEL: Record<Cause, string> = {
  health: "Health", youth: "Youth", education: "Education", environment: "Environment", animals: "Animals", housing: "Housing",
  hunger: "Hunger", disability: "Disability", veterans: "Veterans", arts: "Arts", research: "Research", community: "Community",
};
export const SIZE_LABEL: Record<CharitySize, string> = { small: "Small charity", medium: "Medium charity", large: "Large charity" };
export const SORT_LABEL: Record<SortKey, string> = {
  deadline_asc: "Deadline (soonest first)", minimum_asc: "Minimum (lowest first)", freshness_desc: "Most recently confirmed", availability: "Availability",
};
export const SHORTFALL_LABEL: Record<ShortfallPolicy, string> = {
  charged_to_card: "Shortfall is charged to your card", none: "No charge if you fall short", unknown: "Unknown",
};
export const MONTH_LABEL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

export function eventLabel(k: string): string { return (EVENT_LABEL as Record<string, string>)[k] ?? k; }
export function monthLabel(m: number): string { return MONTH_LABEL[m - 1] ?? String(m); }

export type Chip = { label: string; tone: Tone };
export function statusChips(l: Pick<ListingSummary, "applicationStatus" | "inventoryLevel" | "listingKind">): Chip[] {
  return [
    { label: APPLICATION_LABEL[l.applicationStatus], tone: APPLICATION_TONE[l.applicationStatus] },
    { label: INVENTORY_LABEL[l.inventoryLevel], tone: INVENTORY_TONE[l.inventoryLevel] },
    { label: KIND_LABEL[l.listingKind], tone: l.listingKind === "official_roster_only" ? "warn" : "neutral" },
  ];
}

/* ---------- money / cost ---------- */
export function moneyLines(money: ListingSummary["money"], fmt: MoneyFormatter): { minimum: string; fee: string; liability: string } {
  return {
    minimum: money.minimumMinor === undefined ? "Minimum unknown" : `${fmt(money.minimumMinor, money.currency)} minimum`,
    fee: money.registrationFeeMinor === undefined ? "Registration fee unknown" : `${fmt(money.registrationFeeMinor, money.currency)} registration fee`,
    liability: money.fundraisingIsLiability === undefined ? "Shortfall policy unknown" : money.fundraisingIsLiability ? "Shortfall is your liability" : "No shortfall liability",
  };
}
export type CostRow = { label: string; value: string; unknown: boolean };
export const UNKNOWN = "Unknown";
export function costRows(d: Pick<ListingDetail, "money" | "policies">, fmt: MoneyFormatter): CostRow[] {
  const row = (label: string, v: string | undefined): CostRow => ({ label, value: v && v.trim() ? v : UNKNOWN, unknown: !(v && v.trim()) });
  const m = d.money;
  return [
    row("Fundraising minimum", m.minimumMinor === undefined ? undefined : fmt(m.minimumMinor, m.currency)),
    row("Registration fee", m.registrationFeeMinor === undefined ? undefined : fmt(m.registrationFeeMinor, m.currency)),
    row("Shortfall policy", d.policies.shortfall === undefined || d.policies.shortfall === "unknown" ? undefined : SHORTFALL_LABEL[d.policies.shortfall]),
    row("Fundraising counts as your liability", m.fundraisingIsLiability === undefined ? undefined : m.fundraisingIsLiability ? "Yes" : "No"),
    row("Refund policy", d.policies.refund),
    row("Transfer policy", d.policies.transfer),
    row("Deferral policy", d.policies.deferral),
    { label: "Travel and lodging", value: "Not included — budget separately", unknown: false },
  ];
}

/* ---------- query manipulation ---------- */
export type ArrayFilterKey = "race" | "year" | "event" | "cause" | "kind" | "applicationStatus" | "inventory" | "currency" | "size" | "month";
export type BoolFilterKey = "coaching" | "noExperienceNeeded" | "availableOnly" | "includeStale";
export type ScalarFilterKey = "location" | "q" | "deadlineBefore" | "minFundraisingMax";
export type FilterKey = ArrayFilterKey | BoolFilterKey | ScalarFilterKey;
export const ARRAY_KEYS: ArrayFilterKey[] = ["race", "year", "event", "cause", "kind", "applicationStatus", "inventory", "currency", "size", "month"];
export const BOOL_KEYS: BoolFilterKey[] = ["coaching", "noExperienceNeeded", "availableOnly", "includeStale"];
export const SCALAR_KEYS: ScalarFilterKey[] = ["q", "location", "deadlineBefore", "minFundraisingMax"];

export type ListingFacets = { races: { slug: string; name: string }[]; years: number[]; events: string[] };

function patch(q: ListingQuery, p: Record<string, unknown>): ListingQuery {
  return { ...q, ...p, cursor: undefined } as unknown as ListingQuery;
}
export function defaultQuery(over?: { sort?: SortKey; view?: ListingQuery["view"]; limit?: number }): ListingQuery {
  return listingQuerySchema.parse(over ?? {});
}
export function withToggled(q: ListingQuery, key: ArrayFilterKey, value: string | number, on: boolean): ListingQuery {
  const cur = q[key] as (string | number)[];
  const without = cur.filter((v) => v !== value);
  return patch(q, { [key]: on ? [...without, value] : without });
}
export function withBool(q: ListingQuery, key: BoolFilterKey, on: boolean): ListingQuery {
  return patch(q, { [key]: on ? true : key === "availableOnly" || key === "includeStale" ? false : undefined });
}
/** Converts a user-typed major-unit amount ("2500", "2,500.50") to integer minor units; undefined when blank/invalid/negative. */
export function majorToMinor(raw: string | null | undefined): number | undefined {
  if (raw === null || raw === undefined) return undefined;
  const t = raw.replace(/,/g, "").trim();
  if (t === "") return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n * 100);
}
export function minorToMajor(minor: number | undefined): string {
  if (minor === undefined) return "";
  const major = minor / 100;
  return Number.isInteger(major) ? String(major) : major.toFixed(2);
}
export function withScalar(q: ListingQuery, key: Exclude<ScalarFilterKey, "minFundraisingMax">, raw: string | null | undefined): ListingQuery {
  const t = (raw ?? "").trim();
  return patch(q, { [key]: t === "" ? undefined : t });
}
export function withMinFundraisingMajor(q: ListingQuery, raw: string | null | undefined): ListingQuery {
  return patch(q, { minFundraisingMax: majorToMinor(raw) });
}
/** Applies the four text/number fields of the filter form in one navigation. */
export function applyFormValues(q: ListingQuery, v: { q?: string | null; location?: string | null; deadlineBefore?: string | null; minFundraisingMax?: string | null }): ListingQuery {
  let next = withScalar(q, "q", v.q);
  next = withScalar(next, "location", v.location);
  next = withScalar(next, "deadlineBefore", v.deadlineBefore);
  return withMinFundraisingMajor(next, v.minFundraisingMax);
}
export function withSort(q: ListingQuery, sort: SortKey): ListingQuery { return patch(q, { sort }); }
export function withView(q: ListingQuery, view: ListingQuery["view"]): ListingQuery { return patch(q, { view }); }
/** Reset keeps presentation (sort/view/limit) and drops every filter + cursor. */
export function resetFilters(q: ListingQuery): ListingQuery { return defaultQuery({ sort: q.sort, view: q.view, limit: q.limit }); }

export type ActiveChip = { id: string; key: FilterKey; value?: string | number; label: string };
export function activeChips(q: ListingQuery, facets?: Pick<ListingFacets, "races">): ActiveChip[] {
  const out: ActiveChip[] = [];
  const raceName = (slug: string) => facets?.races.find((r) => r.slug === slug)?.name ?? slug;
  const add = (key: FilterKey, value: string | number | undefined, label: string) => out.push({ id: `${key}:${value ?? ""}`, key, ...(value === undefined ? {} : { value }), label });
  for (const v of q.race) add("race", v, `Race: ${raceName(v)}`);
  for (const v of q.year) add("year", v, `Year: ${v}`);
  for (const v of q.event) add("event", v, `Event: ${eventLabel(v)}`);
  for (const v of q.cause) add("cause", v, `Cause: ${CAUSE_LABEL[v]}`);
  for (const v of q.kind) add("kind", v, `Type: ${KIND_LABEL[v]}`);
  for (const v of q.applicationStatus) add("applicationStatus", v, `Status: ${APPLICATION_LABEL[v]}`);
  for (const v of q.inventory) add("inventory", v, `Spots: ${INVENTORY_LABEL[v]}`);
  for (const v of q.currency) add("currency", v, `Currency: ${v}`);
  for (const v of q.size) add("size", v, `Size: ${SIZE_LABEL[v]}`);
  for (const v of q.month) add("month", v, `Month: ${monthLabel(v)}`);
  if (q.location) add("location", undefined, `Location: ${q.location}`);
  if (q.q) add("q", undefined, `Search: ${q.q}`);
  if (q.minFundraisingMax !== undefined) add("minFundraisingMax", undefined, `Minimum up to ${Number(minorToMajor(q.minFundraisingMax)).toLocaleString("en-US")}`);
  if (q.deadlineBefore) add("deadlineBefore", undefined, `Deadline before ${q.deadlineBefore}`);
  if (q.coaching) add("coaching", undefined, "Coaching offered");
  if (q.noExperienceNeeded) add("noExperienceNeeded", undefined, "No experience needed");
  if (q.availableOnly) add("availableOnly", undefined, "Confirmed available only");
  if (q.includeStale) add("includeStale", undefined, "Including stale listings");
  return out;
}
export function removeChip(q: ListingQuery, chip: Pick<ActiveChip, "key" | "value">): ListingQuery {
  if ((ARRAY_KEYS as string[]).includes(chip.key)) return withToggled(q, chip.key as ArrayFilterKey, chip.value as string | number, false);
  if ((BOOL_KEYS as string[]).includes(chip.key)) return withBool(q, chip.key as BoolFilterKey, false);
  return patch(q, { [chip.key]: undefined });
}
export function countActiveFilters(q: ListingQuery): number { return activeChips(q).length; }

/* ---------- hrefs ---------- */
export function listingsHref(basePath: string, q: Partial<ListingQuery>, serialize: Serializer): string {
  const s = serialize(q);
  return s ? `${basePath}?${s}` : basePath;
}
export function sortHref(basePath: string, q: ListingQuery, key: SortKey, serialize: Serializer): string { return listingsHref(basePath, withSort(q, key), serialize); }
export function viewHref(basePath: string, q: ListingQuery, view: ListingQuery["view"], serialize: Serializer): string { return listingsHref(basePath, withView(q, view), serialize); }
export function chipHref(basePath: string, q: ListingQuery, chip: Pick<ActiveChip, "key" | "value">, serialize: Serializer): string { return listingsHref(basePath, removeChip(q, chip), serialize); }

export type AriaSort = "ascending" | "descending" | "other" | "none";
export const SORT_DIRECTION: Record<SortKey, AriaSort> = { deadline_asc: "ascending", minimum_asc: "ascending", freshness_desc: "descending", availability: "other" };
export function ariaSortFor(column: SortKey, current: SortKey): AriaSort { return column === current ? SORT_DIRECTION[column] : "none"; }

/* ---------- misc a11y / behaviour ---------- */
export function resultsMessage(n: number | undefined): string {
  if (n === undefined) return "";
  return n === 1 ? "1 result" : `${n} results`;
}
/** Focus-trap helper: index of the element to focus after Tab / Shift+Tab inside a container with `count` focusables. */
export function nextFocusIndex(count: number, current: number, shift: boolean): number {
  if (count <= 0) return -1;
  if (current < 0) return shift ? count - 1 : 0;
  return shift ? (current - 1 + count) % count : (current + 1) % count;
}
export function isFailedResult(r: unknown): boolean {
  return typeof r === "object" && r !== null && "ok" in r && (r as { ok: unknown }).ok === false;
}
export function failedMessage(r: unknown, fallback: string): string {
  if (typeof r === "object" && r !== null && "error" in r) {
    const e = (r as { error?: { message?: unknown } }).error;
    if (e && typeof e.message === "string") return e.message;
  }
  return fallback;
}
export function saveLabel(saved: boolean, name: string): string { return saved ? `Remove ${name} from saved spots` : `Save ${name} to saved spots`; }
export function compareLabel(name: string): string { return `Add ${name} to comparison`; }
export function listingTitle(l: Pick<ListingSummary, "race" | "charity">): string { return `${l.race.name} ${l.race.year} ${eventLabel(l.race.eventKind)} — ${l.charity.name}`; }
export function signalTotal(s: ListingDetail["communitySignals"]): number { return s.looksOpen + s.looksClosed; }

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  official_roster: "Official race roster", charity_confirmed: "Confirmed by charity", admin_verified: "Verified by our team", community_report: "Community report", demo_seed: "Demo seed data",
};
