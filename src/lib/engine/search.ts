import type { Iso, ListingQuery, ListingSummary, Page } from "@/contract";
import type { ListingRow } from "@/contract/models";
import { byDeadlineThenId, toListingSummary } from "./builders";
import { ctxOf, type DatasetIndex, type ListingCtx } from "./dataset";
import { monthInTz } from "./money-time";
import { deriveFreshness, isPublicVisible } from "./trust";

export const SYNONYMS: Record<string, string[]> = {
  kids: ["youth", "education"], children: ["youth", "education"], child: ["youth"], teens: ["youth"], school: ["education"],
  cancer: ["health", "research"], medical: ["health", "research"], disease: ["health", "research"], hospital: ["health"],
  dogs: ["animals"], dog: ["animals"], cats: ["animals"], pets: ["animals"], wildlife: ["animals", "environment"],
  vets: ["veterans"], military: ["veterans"], climate: ["environment"], nature: ["environment"],
  homeless: ["housing"], homelessness: ["housing"], food: ["hunger"], hungry: ["hunger"],
  disabled: ["disability"], accessibility: ["disability"], music: ["arts"], art: ["arts"],
};
const STOP = new Set(["a", "an", "the", "for", "of", "and", "in", "to", "on", "with", "run", "running"]);

export function tokenize(s: string): string[] {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9\s]+/g, " ").split(/\s+/).filter(Boolean);
}
function queryTokens(q: string): string[] {
  return tokenize(q).filter((t) => !STOP.has(t));
}
const tokMatch = (field: string, term: string) => field === term || (term.length >= 3 && field.startsWith(term));

type FieldSpec = { name: string; weight: number; values: string[] };
function fieldsFor(l: ListingRow, c: ListingCtx): FieldSpec[] {
  return [
    { name: "charity name", weight: 3, values: [c.charity.name] },
    { name: "causes", weight: 2, values: c.charity.causes },
    { name: "mission", weight: 1, values: [c.charity.mission] },
    { name: "commitments and perks", weight: 1, values: [...l.commitments, ...l.perks] },
    { name: "race name", weight: 2, values: [c.series.name] },
  ];
}
function terms(tok: string): string[] {
  return [tok, ...(SYNONYMS[tok] ?? [])];
}

export function scoreListing(l: ListingRow, c: ListingCtx, q: string): number {
  const toks = queryTokens(q);
  if (!toks.length) return 0;
  const fields = fieldsFor(l, c).map((f) => ({ ...f, toks: f.values.flatMap(tokenize) }));
  let score = 0;
  for (const tok of toks) {
    for (const f of fields) {
      let hits = 0;
      for (const term of terms(tok)) hits = Math.max(hits, f.toks.filter((ft) => tokMatch(ft, term)).length ? 1 : 0);
      score += hits * f.weight;
    }
  }
  return score;
}

/** Quoted structured fields only: which query words matched which field value. */
export function whyMatched(idx: DatasetIndex, l: ListingRow, q: string): string[] {
  const c = ctxOf(idx, l);
  const out: string[] = [];
  for (const tok of queryTokens(q)) {
    for (const f of fieldsFor(l, c)) {
      if (f.name === "mission") continue; // free text: never quoted back as a reason
      for (const v of f.values) {
        const vt = tokenize(v);
        const hit = terms(tok).find((term) => vt.some((x) => tokMatch(x, term)));
        if (hit) {
          const s = hit === tok ? `"${tok}" matches ${f.name}: "${v}"` : `"${tok}" (as "${hit}") matches ${f.name}: "${v}"`;
          if (!out.includes(s)) out.push(s);
        }
      }
    }
  }
  return out;
}

function norm(s: string): string {
  return tokenize(s).join(" ");
}

function matches(l: ListingRow, c: ListingCtx, q: ListingQuery, now: Iso): boolean {
  if (q.race.length && !q.race.includes(c.series.slug)) return false;
  if (q.year.length && !q.year.includes(c.edition.year)) return false;
  if (q.event.length && !q.event.includes(c.event.slug)) return false;
  if (q.cause.length && !q.cause.some((x) => c.charity.causes.includes(x))) return false;
  if (q.kind.length && !q.kind.includes(l.listingKind)) return false;
  if (q.applicationStatus.length && !q.applicationStatus.includes(l.applicationStatus)) return false;
  if (q.inventory.length && !q.inventory.includes(l.inventoryLevel)) return false;
  if (q.currency.length && !q.currency.includes(l.currency)) return false;
  if (q.size.length && !q.size.includes(c.charity.size)) return false;
  if (q.month.length && !q.month.includes(monthInTz(c.event.startAt, c.edition.timezone))) return false;
  if (q.location) {
    const hay = norm(`${c.series.city} ${c.series.region ?? ""} ${c.series.countryCode} ${c.charity.city ?? ""}`);
    const toks = tokenize(q.location);
    if (!toks.every((t) => hay.split(" ").some((h) => h === t || (t.length >= 3 && h.startsWith(t))))) return false;
  }
  if (q.minFundraisingMax !== undefined && (l.minimumMinor === undefined || l.minimumMinor > q.minFundraisingMax)) return false;
  if (q.deadlineBefore !== undefined) {
    if (!l.deadlineAt) return false;
    if (Date.parse(l.deadlineAt) >= Date.parse(`${q.deadlineBefore}T00:00:00.000Z`) + 86_400_000) return false;
  }
  if (q.coaching !== undefined && l.coaching !== q.coaching) return false;
  if (q.noExperienceNeeded && l.experienceRequired) return false;
  if (q.availableOnly) {
    // availableOnly = accepting AND inventory available/limited AND not roster-only AND not expired
    if (l.applicationStatus !== "accepting" || l.listingKind === "official_roster_only") return false;
    if (l.inventoryLevel !== "available" && l.inventoryLevel !== "limited") return false;
    if (deriveFreshness(l, now) === "expired") return false;
  }
  return true;
}

const cmpOpt = (a?: string, b?: string) => (a === b ? 0 : a === undefined ? 1 : b === undefined ? -1 : a < b ? -1 : 1);
const cmpId = (a: ListingRow, b: ListingRow) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function availabilityRank(l: ListingRow): number {
  if (l.listingKind === "official_roster_only") return 9;
  if (l.applicationStatus === "accepting") return l.inventoryLevel === "available" ? 0 : l.inventoryLevel === "limited" ? 1 : l.inventoryLevel === "unknown" ? 3 : 5;
  if (l.applicationStatus === "waitlist") return 2;
  if (l.applicationStatus === "paused") return 6;
  return 7;
}

function encodeCursor(offset: number): string {
  return btoa(String(offset));
}
function decodeCursor(c: string | undefined): number {
  if (!c) return 0;
  try {
    const n = Number(atob(c));
    return Number.isInteger(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function searchListings(idx: DatasetIndex, q: ListingQuery, now: Iso): Page<ListingSummary> {
  const hasQ = !!q.q && queryTokens(q.q).length > 0;
  const rows: { l: ListingRow; score: number }[] = [];
  for (const l of idx.ds.listings) {
    if (!isPublicVisible(l, now, q.includeStale)) continue;
    const c = ctxOf(idx, l);
    if (!matches(l, c, q, now)) continue;
    const score = hasQ ? scoreListing(l, c, q.q as string) : 0;
    if (hasQ && score <= 0) continue;
    rows.push({ l, score });
  }
  rows.sort((a, b) => {
    let r = 0;
    if (hasQ && q.sort === "deadline_asc") r = b.score - a.score || byDeadlineThenId(a.l, b.l);
    else if (q.sort === "deadline_asc") r = byDeadlineThenId(a.l, b.l);
    else if (q.sort === "minimum_asc") {
      const x = a.l.minimumMinor, y = b.l.minimumMinor;
      r = x === y ? 0 : x === undefined ? 1 : y === undefined ? -1 : x - y;
    } else if (q.sort === "freshness_desc") r = cmpOpt(a.l.lastConfirmedAt ? invert(a.l.lastConfirmedAt) : undefined, b.l.lastConfirmedAt ? invert(b.l.lastConfirmedAt) : undefined);
    else if (q.sort === "availability") r = availabilityRank(a.l) - availabilityRank(b.l) || byDeadlineThenId(a.l, b.l);
    return r || cmpId(a.l, b.l);
  });
  const offset = decodeCursor(q.cursor);
  const slice = rows.slice(offset, offset + q.limit);
  const next = offset + q.limit < rows.length ? encodeCursor(offset + q.limit) : undefined;
  return {
    items: slice.map((r) => toListingSummary(idx, r.l, now)),
    ...(next ? { nextCursor: next } : {}),
    totalEstimate: rows.length,
  };
}

/** Most recent first with undefined last: compare epoch complements as zero-padded strings. */
function invert(iso: string): string {
  return String(9_999_999_999_999 - Date.parse(iso)).padStart(13, "0");
}
