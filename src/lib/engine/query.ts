import { E, listingQuerySchema, type ListingQuery } from "@/contract";

type SP = URLSearchParams | Record<string, string | string[] | undefined>;

function all(sp: SP, key: string): string[] {
  if (sp instanceof URLSearchParams) return sp.getAll(key);
  if (!Object.prototype.hasOwnProperty.call(sp, key)) return [];
  const v = sp[key];
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

function bool(vals: string[]): boolean | undefined {
  const v = vals[vals.length - 1];
  if (v === "1" || v === "true") return true;
  if (v === "0" || v === "false") return false;
  return undefined;
}

function enumArr<T extends string>(vals: string[], allowed: readonly T[]): T[] {
  const out: T[] = [];
  for (const v of vals) if ((allowed as readonly string[]).includes(v) && !out.includes(v as T)) out.push(v as T);
  return out;
}

function intArr(vals: string[], min: number, max: number): number[] {
  const out: number[] = [];
  for (const v of vals) {
    if (!/^-?\d+$/.test(v.trim())) continue;
    const n = Number(v);
    if (n >= min && n <= max && !out.includes(n)) out.push(n);
  }
  return out;
}

function strArr(vals: string[]): string[] {
  const out: string[] = [];
  for (const v of vals) {
    const t = v.trim();
    if (t && t.length <= 120 && !out.includes(t)) out.push(t);
  }
  return out;
}

function lastStr(vals: string[], max: number): string | undefined {
  const v = vals[vals.length - 1]?.trim();
  if (!v) return undefined;
  return v.slice(0, max);
}

function validDate(v: string | undefined): string | undefined {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(`${v}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? undefined : v;
}

/** Repeated params, booleans "1"/"true", numbers coerced, unknown params ignored, invalid enum values dropped, defaults applied. */
export function parseListingQuery(sp: SP): ListingQuery {
  const minFund = lastStr(all(sp, "minFundraisingMax"), 20);
  const limitRaw = lastStr(all(sp, "limit"), 10);
  const sort = lastStr(all(sp, "sort"), 40);
  const view = lastStr(all(sp, "view"), 40);
  const raw = {
    race: strArr(all(sp, "race")),
    year: intArr(all(sp, "year"), 1900, 2200),
    event: strArr(all(sp, "event")),
    cause: enumArr(all(sp, "cause"), E.cause.values),
    kind: enumArr(all(sp, "kind"), E.listingKind.values),
    applicationStatus: enumArr(all(sp, "applicationStatus"), E.applicationStatus.values),
    inventory: enumArr(all(sp, "inventory"), E.inventoryLevel.values),
    currency: enumArr(all(sp, "currency"), E.currency.values),
    size: enumArr(all(sp, "size"), E.charitySize.values),
    month: intArr(all(sp, "month"), 1, 12),
    location: lastStr(all(sp, "location"), 80),
    minFundraisingMax: minFund && /^\d+$/.test(minFund) ? Number(minFund) : undefined,
    deadlineBefore: validDate(lastStr(all(sp, "deadlineBefore"), 10)),
    coaching: bool(all(sp, "coaching")),
    noExperienceNeeded: bool(all(sp, "noExperienceNeeded")),
    availableOnly: bool(all(sp, "availableOnly")) ?? false,
    includeStale: bool(all(sp, "includeStale")) ?? false,
    q: lastStr(all(sp, "q"), 120),
    sort: sort && (E.sortKey.values as readonly string[]).includes(sort) ? sort : undefined,
    view: view && (E.viewMode.values as readonly string[]).includes(view) ? view : undefined,
    cursor: lastStr(all(sp, "cursor"), 200),
    limit: limitRaw && /^\d+$/.test(limitRaw) && Number(limitRaw) >= 1 && Number(limitRaw) <= 50 ? Number(limitRaw) : undefined,
  };
  const r = listingQuerySchema.safeParse(raw);
  return r.success ? r.data : listingQuerySchema.parse({});
}

function rawPairs(q: Partial<ListingQuery>): URLSearchParams {
  const p = new URLSearchParams();
  const arr = (k: string, v: readonly (string | number)[] | undefined) => (v ?? []).forEach((x) => p.append(k, String(x)));
  arr("race", q.race); arr("year", q.year); arr("event", q.event); arr("cause", q.cause); arr("kind", q.kind);
  arr("applicationStatus", q.applicationStatus); arr("inventory", q.inventory); arr("currency", q.currency);
  arr("size", q.size); arr("month", q.month);
  const one = (k: string, v: string | number | boolean | undefined) => {
    if (v === undefined) return;
    p.set(k, typeof v === "boolean" ? (v ? "1" : "0") : String(v));
  };
  one("location", q.location); one("minFundraisingMax", q.minFundraisingMax); one("deadlineBefore", q.deadlineBefore);
  one("coaching", q.coaching); one("noExperienceNeeded", q.noExperienceNeeded); one("availableOnly", q.availableOnly);
  one("includeStale", q.includeStale); one("q", q.q); one("sort", q.sort); one("view", q.view); one("cursor", q.cursor); one("limit", q.limit);
  return p;
}

/** Canonical: sorted keys, repeated params, defaults omitted, no leading "?". parse(serialize(q)) === parse(q). */
export function serializeListingQuery(q: Partial<ListingQuery>): string {
  const n = parseListingQuery(rawPairs(q));
  const pairs: [string, string][] = [];
  const arr = (k: string, v: readonly (string | number)[]) => v.forEach((x) => pairs.push([k, String(x)]));
  arr("race", n.race); arr("year", n.year); arr("event", n.event); arr("cause", n.cause); arr("kind", n.kind);
  arr("applicationStatus", n.applicationStatus); arr("inventory", n.inventory); arr("currency", n.currency);
  arr("size", n.size); arr("month", n.month);
  if (n.location !== undefined) pairs.push(["location", n.location]);
  if (n.minFundraisingMax !== undefined) pairs.push(["minFundraisingMax", String(n.minFundraisingMax)]);
  if (n.deadlineBefore !== undefined) pairs.push(["deadlineBefore", n.deadlineBefore]);
  if (n.coaching !== undefined) pairs.push(["coaching", n.coaching ? "1" : "0"]);
  if (n.noExperienceNeeded !== undefined) pairs.push(["noExperienceNeeded", n.noExperienceNeeded ? "1" : "0"]);
  if (n.availableOnly) pairs.push(["availableOnly", "1"]);
  if (n.includeStale) pairs.push(["includeStale", "1"]);
  if (n.q !== undefined) pairs.push(["q", n.q]);
  if (n.sort !== "deadline_asc") pairs.push(["sort", n.sort]);
  if (n.view !== "cards") pairs.push(["view", n.view]);
  if (n.cursor !== undefined) pairs.push(["cursor", n.cursor]);
  if (n.limit !== 20) pairs.push(["limit", String(n.limit)]);
  // stable sort by key only (value order within a repeated key is preserved)
  const idx = pairs.map((p, i) => ({ p, i }));
  idx.sort((a, b) => (a.p[0] < b.p[0] ? -1 : a.p[0] > b.p[0] ? 1 : a.i - b.i));
  return new URLSearchParams(idx.map((x) => x.p)).toString();
}
