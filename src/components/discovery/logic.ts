// Pure helpers for the discovery pages (no React, no server imports) so they can be unit tested in node.
import { listingQuerySchema, type ListingQuery } from "@/contract/query";
import type { ListingDetail, RaceIndexItem } from "@/contract/read-models";
import { ROUTES } from "@/contract/routes";
import { parseListingQuery, serializeListingQuery } from "@/lib/engine";
import type { ListingFacets } from "@/components/listings/logic";

export type RawSearchParams = Record<string, string | string[] | undefined>;

/** Facets for the filter panel, built from the race index (races, years, event slugs). */
export function buildFacets(races: RaceIndexItem[]): ListingFacets {
  const years = new Set<number>();
  const events = new Set<string>();
  for (const r of races) for (const e of r.editions) { years.add(e.year); for (const s of e.eventSlugs) events.add(s); }
  return {
    races: races.map((r) => ({ slug: r.seriesSlug, name: r.name })).sort((a, b) => a.name.localeCompare(b.name)),
    years: [...years].sort((a, b) => b - a),
    events: [...events].sort(),
  };
}

/** Flattens Next searchParams into a URLSearchParams (repeated keys preserved, order preserved). */
export function toUrlSearchParams(sp: RawSearchParams): URLSearchParams {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (Array.isArray(v)) for (const x of v) u.append(k, x);
    else if (v !== undefined) u.append(k, v);
  }
  return u;
}
const norm = (s: string) => new URLSearchParams(s).toString();

/** Returns the canonical URL to redirect to when the incoming query string is not canonical, else undefined. */
export function canonicalRedirectTarget(basePath: string, sp: RawSearchParams): string | undefined {
  const incoming = toUrlSearchParams(sp).toString();
  const canonical = serializeListingQuery(parseListingQuery(sp));
  if (norm(incoming) === norm(canonical)) return undefined;
  return canonical ? `${basePath}?${canonical}` : basePath;
}

/* ---------- compare ---------- */
export const MAX_COMPARE = 4;
export const MIN_COMPARE = 2;
export function toggleCompare(ids: string[], id: string, checked: boolean): string[] {
  const without = ids.filter((x) => x !== id);
  if (!checked) return without;
  if (ids.includes(id)) return ids;
  if (without.length >= MAX_COMPARE) return ids.includes(id) ? ids : without; // cap reached: ignore
  return [...without, id];
}
export function compareHref(ids: string[]): string | undefined {
  return ids.length >= MIN_COMPARE ? ROUTES.compare(ids.slice(0, MAX_COMPARE)) : undefined;
}
export function parseCompareIds(sp: RawSearchParams): string[] {
  const raw = sp.id;
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  return [...new Set(list.map((s) => s.trim()).filter(Boolean))].slice(0, MAX_COMPARE);
}

export type Extreme = "best" | "worst" | "none";
/** Marks lowest as best and highest as worst among entries of the SAME currency; ties / single values get none. */
export function markExtremes(entries: { value?: number; currency: string }[]): Extreme[] {
  const out: Extreme[] = entries.map(() => "none");
  const byCur = new Map<string, number[]>();
  entries.forEach((e, i) => { if (e.value !== undefined) byCur.set(e.currency, [...(byCur.get(e.currency) ?? []), i]); });
  for (const idxs of byCur.values()) {
    if (idxs.length < 2) continue;
    const vals = idxs.map((i) => entries[i].value as number);
    const lo = Math.min(...vals); const hi = Math.max(...vals);
    if (lo === hi) continue;
    idxs.forEach((i) => { if (entries[i].value === lo) out[i] = "best"; else if (entries[i].value === hi) out[i] = "worst"; });
  }
  return out;
}
export const EXTREME_TEXT: Record<Extreme, string> = { best: "Lowest", worst: "Highest", none: "" };

/* ---------- detail ---------- */
/** Human-readable decision trace for why the trust label looks the way it does (derived only from the read model). */
export function decisionTrace(d: Pick<ListingDetail, "trust" | "listingKind" | "evidence" | "isDemo" | "applicationStatus" | "inventoryLevel" | "application">): string[] {
  const t = d.trust;
  const out = [`Label shown: "${t.label}".`];
  out.push(`Verification status: ${t.verificationStatus.replace(/_/g, " ")}.`);
  out.push(t.lastConfirmedAt ? `Last confirmed by the charity or our team: ${t.lastConfirmedAt.slice(0, 10)}.` : "No confirmation has been recorded yet.");
  out.push(`Freshness: ${t.freshnessStatus} (fresh is 14 days or less, aging 15 to 30 days, stale after 30 days).`);
  if (d.listingKind === "official_roster_only") out.push("This charity appears on the official race roster only, so we cannot say whether it is accepting applications.");
  out.push(d.evidence.length ? `${d.evidence.length} recorded source${d.evidence.length === 1 ? "" : "s"} back the facts on this page.` : "No sources are recorded for this listing.");
  if (!d.application.applyAllowed && d.application.blockedReason) out.push(`Apply link withheld: ${d.application.blockedReason}`);
  if (d.isDemo) out.push("This is a demo listing with illustrative data.");
  return out;
}

/** JSON-LD Event object for a listing; demo listings never emit structured data. */
export function listingJsonLd(d: ListingDetail, baseUrl: string): Record<string, unknown> | undefined {
  if (d.isDemo) return undefined;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: `${d.race.name} ${d.race.year} - ${d.charity.name} charity place`,
    startDate: d.race.startAt,
    location: { "@type": "Place", name: d.race.city, address: { "@type": "PostalAddress", addressLocality: d.race.city, ...(d.race.region ? { addressRegion: d.race.region } : {}), addressCountry: d.race.countryCode } },
    organizer: { "@type": "Organization", name: d.charity.name },
    url: `${baseUrl.replace(/\/$/, "")}${ROUTES.spot(d.slug)}`,
  };
}
export function safeJsonLd(o: Record<string, unknown>): string { return JSON.stringify(o).replace(/</g, "\\u003c"); }

/* ---------- races ---------- */
/** Picks a valid event slug for linking to another edition of a series (prefers the same event). */
export function editionTarget(index: RaceIndexItem[], seriesSlug: string, year: number, preferredEvent: string): { year: number; eventSlug: string } | undefined {
  const ed = index.find((r) => r.seriesSlug === seriesSlug)?.editions.find((e) => e.year === year);
  if (!ed || ed.eventSlugs.length === 0) return undefined;
  return { year, eventSlug: ed.eventSlugs.includes(preferredEvent) ? preferredEvent : ed.eventSlugs[0] };
}
export function raceBoardHref(seriesSlug: string, year: number, eventSlug: string): string {
  const q: Partial<ListingQuery> = { race: [seriesSlug], year: [year], event: [eventSlug] };
  const s = serializeListingQuery(q);
  return s ? `${ROUTES.spots()}?${s}` : ROUTES.spots();
}
export function parseYear(raw: string): number | undefined {
  return /^\d{4}$/.test(raw) ? Number(raw) : undefined;
}

/* ---------- saved presets ---------- */
export function presetHref(query: Record<string, unknown>): string {
  const p = listingQuerySchema.partial().safeParse(query);
  const s = p.success ? serializeListingQuery(p.data) : "";
  return s ? `${ROUTES.spots()}?${s}` : ROUTES.spots();
}

/* ---------- calendar route ---------- */
export type IcsParts = { status: 200; body: string; headers: Record<string, string> } | { status: 404; body: string; headers: Record<string, string> };
export function icsResponseParts<T extends { deadlineAt?: string }>(slug: string, detail: T | undefined, toIcs: (d: T) => string): IcsParts {
  if (!detail || !detail.deadlineAt) return { status: 404, body: "No application deadline is published for this listing.", headers: { "content-type": "text/plain; charset=utf-8" } };
  return {
    status: 200,
    body: toIcs(detail),
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${slug.replace(/[^a-z0-9-]/gi, "-")}-deadline.ics"`, "cache-control": "public, max-age=300" },
  };
}
