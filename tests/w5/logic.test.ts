import { describe, expect, it } from "vitest";
import type { ListingDetail, RaceIndexItem } from "@/contract/read-models";
import {
  MAX_COMPARE, buildFacets, canonicalRedirectTarget, compareHref, decisionTrace, editionTarget, icsResponseParts, listingJsonLd, markExtremes,
  parseCompareIds, parseYear, presetHref, raceBoardHref, safeJsonLd, toUrlSearchParams, toggleCompare,
} from "@/components/discovery/logic";

const RACES: RaceIndexItem[] = [
  { seriesSlug: "zeta", name: "Zeta Run", city: "A", countryCode: "US", editions: [{ year: 2026, status: "current", startAt: "2026-11-01T12:00:00.000Z", eventSlugs: ["marathon", "half"], events: [{ eventId: "ev-z-m", slug: "marathon", kind: "marathon" }, { eventId: "ev-z-h", slug: "half", kind: "half" }] }], confirmedAcceptingCount: 1, unknownPartnerCount: 0 },
  { seriesSlug: "alpha", name: "Alpha Run", city: "B", countryCode: "GB", editions: [{ year: 2027, status: "upcoming", startAt: "2027-04-01T12:00:00.000Z", eventSlugs: ["marathon"], events: [{ eventId: "ev-a-m", slug: "marathon", kind: "marathon" }] }, { year: 2026, status: "past", startAt: "2026-04-01T12:00:00.000Z", eventSlugs: ["5k"], events: [{ eventId: "ev-a-5", slug: "5k", kind: "5k" }] }], confirmedAcceptingCount: 0, unknownPartnerCount: 2 },
];

describe("buildFacets", () => {
  it("sorts races by name, years desc, unique event slugs", () => {
    const f = buildFacets(RACES);
    expect(f.races.map((r) => r.slug)).toEqual(["alpha", "zeta"]);
    expect(f.years).toEqual([2027, 2026]);
    expect(f.events).toEqual(["5k", "half", "marathon"]);
  });
  it("handles empty", () => expect(buildFacets([])).toEqual({ races: [], years: [], events: [] }));
});

describe("canonicalRedirectTarget", () => {
  it("no redirect for empty and for canonical query", () => {
    expect(canonicalRedirectTarget("/spots", {})).toBeUndefined();
    expect(canonicalRedirectTarget("/spots", { race: "nyc" })).toBeUndefined();
  });
  it("redirects non-canonical order, defaults, junk", () => {
    const t = canonicalRedirectTarget("/spots", { year: "2026", race: "nyc" });
    expect(t).toBe("/spots?race=nyc&year=2026");
  });
  it("drops default values and unknown params", () => {
    expect(canonicalRedirectTarget("/spots", { sort: "deadline_asc", view: "cards" })).toBe("/spots");
    expect(canonicalRedirectTarget("/spots", { utm_source: "x" })).toBe("/spots");
  });
  it("is idempotent: following the redirect yields no further redirect", () => {
    const t = canonicalRedirectTarget("/spots", { year: ["2027", "2026"], race: "nyc", availableOnly: "true", junk: "1" }) as string;
    const sp = Object.fromEntries(new URL(t, "http://x").searchParams.entries());
    expect(t.startsWith("/spots?")).toBe(true);
    expect(canonicalRedirectTarget("/spots", new URL(t, "http://x").searchParams.getAll("year").length > 1 ? { ...sp, year: new URL(t, "http://x").searchParams.getAll("year") } : sp)).toBeUndefined();
  });
  it("toUrlSearchParams keeps repeated keys", () => {
    expect(toUrlSearchParams({ a: ["1", "2"], b: "3", c: undefined }).toString()).toBe("a=1&a=2&b=3");
  });
});

describe("compare helpers", () => {
  it("toggle adds, removes, caps at four", () => {
    let ids: string[] = [];
    for (const id of ["a", "b", "c", "d", "e"]) ids = toggleCompare(ids, id, true);
    expect(ids).toEqual(["a", "b", "c", "d"]);
    expect(ids.length).toBe(MAX_COMPARE);
    expect(toggleCompare(ids, "b", false)).toEqual(["a", "c", "d"]);
    expect(toggleCompare(ids, "a", true)).toEqual(ids);
  });
  it("href needs two ids and encodes", () => {
    expect(compareHref(["a"])).toBeUndefined();
    expect(compareHref(["a", "b c"])).toBe("/compare?id=a&id=b%20c");
    expect(compareHref(["a", "b", "c", "d", "e"])).toBe("/compare?id=a&id=b&id=c&id=d");
  });
  it("parses and dedupes ids", () => {
    expect(parseCompareIds({ id: ["a", "a", " b ", ""] })).toEqual(["a", "b"]);
    expect(parseCompareIds({ id: "x" })).toEqual(["x"]);
    expect(parseCompareIds({})).toEqual([]);
  });
  it("markExtremes marks lowest/highest within a currency only", () => {
    expect(markExtremes([{ value: 100, currency: "USD" }, { value: 300, currency: "USD" }, { value: 200, currency: "USD" }])).toEqual(["best", "worst", "none"]);
    expect(markExtremes([{ value: 100, currency: "USD" }, { value: 100, currency: "USD" }])).toEqual(["none", "none"]);
    expect(markExtremes([{ value: 100, currency: "USD" }, { value: 300, currency: "GBP" }])).toEqual(["none", "none"]);
    expect(markExtremes([{ value: undefined, currency: "USD" }, { value: 5, currency: "USD" }, { value: 9, currency: "USD" }])).toEqual(["none", "best", "worst"]);
  });
});

const DETAIL = {
  id: "l1", slug: "l1", isDemo: false, listingKind: "application_required", applicationStatus: "accepting", inventoryLevel: "available", deadlineAt: "2026-11-01T05:30:00.000Z",
  race: { seriesSlug: "nyc", name: "NYC", year: 2026, eventSlug: "marathon", eventKind: "marathon", city: "New York", region: "NY", countryCode: "US", startAt: "2026-11-01T14:00:00.000Z", timezone: "America/New_York" },
  charity: { slug: "c", name: "Charity </script>", size: "small", causes: [] },
  trust: { verificationStatus: "charity_confirmed", freshnessStatus: "fresh", label: "Confirmed by charity · 3d ago", lastConfirmedAt: "2026-10-01T00:00:00.000Z" },
  evidence: [{ field: "minimum", sourceType: "charity_confirmed", observedAt: "2026-10-01T00:00:00.000Z" }],
  application: { applyAllowed: true, applyUrl: "https://example.org" },
} as unknown as ListingDetail;

describe("detail helpers", () => {
  it("decision trace explains label, freshness, sources, demo and roster", () => {
    const t = decisionTrace(DETAIL).join(" ");
    expect(t).toContain("Confirmed by charity");
    expect(t).toContain("charity confirmed");
    expect(t).toContain("1 recorded source ");
    const d2 = decisionTrace({ ...DETAIL, isDemo: true, listingKind: "official_roster_only", evidence: [], trust: { ...DETAIL.trust, lastConfirmedAt: undefined }, application: { applyAllowed: false, blockedReason: "Roster only" } } as ListingDetail).join(" ");
    expect(d2).toContain("official race roster only");
    expect(d2).toContain("No confirmation has been recorded");
    expect(d2).toContain("No sources are recorded");
    expect(d2).toContain("Apply link withheld: Roster only");
    expect(d2).toContain("demo listing");
  });
  it("JSON-LD never for demo, escaped for non-demo", () => {
    expect(listingJsonLd({ ...DETAIL, isDemo: true }, "https://x.test")).toBeUndefined();
    const ld = listingJsonLd(DETAIL, "https://x.test/");
    expect(ld).toMatchObject({ "@type": "Event", url: "https://x.test/spots/l1" });
    expect(safeJsonLd(ld as Record<string, unknown>)).not.toContain("</script>");
  });
});

describe("races helpers", () => {
  it("editionTarget prefers same event, else first, else undefined", () => {
    expect(editionTarget(RACES, "zeta", 2026, "half")).toEqual({ year: 2026, eventSlug: "half" });
    expect(editionTarget(RACES, "alpha", 2026, "marathon")).toEqual({ year: 2026, eventSlug: "5k" });
    expect(editionTarget(RACES, "alpha", 1999, "marathon")).toBeUndefined();
    expect(editionTarget(RACES, "nope", 2026, "marathon")).toBeUndefined();
  });
  it("board href is canonical", () => expect(raceBoardHref("nyc", 2026, "marathon")).toBe("/spots?event=marathon&race=nyc&year=2026"));
  it("parseYear", () => { expect(parseYear("2026")).toBe(2026); expect(parseYear("26")).toBeUndefined(); expect(parseYear("2026x")).toBeUndefined(); });
});

describe("presetHref", () => {
  it("serializes valid, falls back on invalid", () => {
    expect(presetHref({ race: ["nyc"] })).toBe("/spots?race=nyc");
    expect(presetHref({})).toBe("/spots");
    expect(presetHref({ year: "bad" })).toBe("/spots");
  });
});

describe("icsResponseParts", () => {
  const toIcs = (d: { deadlineAt?: string }) => `BEGIN:VCALENDAR\n${d.deadlineAt}`;
  it("404 without deadline or listing", () => {
    expect(icsResponseParts("x", undefined, toIcs).status).toBe(404);
    expect(icsResponseParts("x", {}, toIcs).status).toBe(404);
  });
  it("200 text/calendar with safe filename", () => {
    const r = icsResponseParts("a/b c", { deadlineAt: "2026-01-01T00:00:00.000Z" }, toIcs);
    expect(r.status).toBe(200);
    expect(r.headers["content-type"]).toContain("text/calendar");
    expect(r.headers["content-disposition"]).toContain('filename="a-b-c-deadline.ics"');
    expect(r.body).toContain("BEGIN:VCALENDAR");
  });
});
