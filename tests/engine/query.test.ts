import { describe, expect, it } from "vitest";
import { parseListingQuery, serializeListingQuery } from "@/lib/engine";
import { listingQuerySchema } from "@/contract";
import { q } from "./helpers";

describe("parseListingQuery", () => {
  it("applies defaults", () => {
    expect(parseListingQuery(new URLSearchParams())).toEqual(listingQuerySchema.parse({}));
    expect(parseListingQuery({})).toEqual(listingQuerySchema.parse({}));
  });
  it("repeated params, numbers and booleans", () => {
    const r = parseListingQuery(new URLSearchParams("cause=health&cause=youth&year=2026&year=2027&month=11&coaching=1&availableOnly=true&includeStale=0&minFundraisingMax=300000&limit=5&sort=minimum_asc&view=table"));
    expect(r.cause).toEqual(["health", "youth"]);
    expect(r.year).toEqual([2026, 2027]);
    expect(r.month).toEqual([11]);
    expect(r.coaching).toBe(true);
    expect(r.availableOnly).toBe(true);
    expect(r.includeStale).toBe(false);
    expect(r.minFundraisingMax).toBe(300000);
    expect(r.limit).toBe(5);
    expect(r.sort).toBe("minimum_asc");
    expect(r.view).toBe("table");
  });
  it("record input with arrays", () => {
    expect(parseListingQuery({ cause: ["animals", "arts"], q: "dogs", race: "nyc-marathon", missing: undefined }).cause).toEqual(["animals", "arts"]);
    expect(parseListingQuery({ race: "nyc-marathon" }).race).toEqual(["nyc-marathon"]);
  });
  it("invalid values are dropped, unknown params ignored", () => {
    const r = parseListingQuery(new URLSearchParams("cause=bogus&cause=health&kind=nope&sort=nope&view=grid&limit=999&month=13&year=abc&deadlineBefore=2026-02-30&coaching=maybe&zzz=1"));
    expect(r.cause).toEqual(["health"]);
    expect(r.kind).toEqual([]);
    expect(r.sort).toBe("deadline_asc");
    expect(r.view).toBe("cards");
    expect(r.limit).toBe(20);
    expect(r.month).toEqual([]);
    expect(r.year).toEqual([]);
    expect(r.deadlineBefore).toBeUndefined();
    expect(r.coaching).toBeUndefined();
    expect("zzz" in r).toBe(false);
  });
  it("accepts a valid deadlineBefore and trims q", () => {
    const r = parseListingQuery({ deadlineBefore: "2027-01-31", q: "  kids  " });
    expect(r.deadlineBefore).toBe("2027-01-31");
    expect(r.q).toBe("kids");
    expect(parseListingQuery({ q: "   " }).q).toBeUndefined();
  });
});

describe("serializeListingQuery", () => {
  it("omits defaults and has no leading ?", () => {
    expect(serializeListingQuery({})).toBe("");
    expect(serializeListingQuery(q())).toBe("");
    expect(serializeListingQuery({ sort: "deadline_asc", view: "cards", limit: 20, availableOnly: false })).toBe("");
  });
  it("sorted keys, repeated values keep order", () => {
    expect(serializeListingQuery({ sort: "minimum_asc", cause: ["youth", "health"], q: "a b" })).toBe("cause=youth&cause=health&q=a+b&sort=minimum_asc");
    expect(serializeListingQuery({ availableOnly: true, coaching: false })).toBe("availableOnly=1&coaching=0");
  });
  const cases = [
    {}, { cause: ["health"] }, { cause: ["youth", "health", "animals"], year: [2027, 2026] }, { q: "café & run, 5k" },
    { coaching: false }, { coaching: true, noExperienceNeeded: true }, { availableOnly: true, includeStale: true },
    { sort: "freshness_desc", view: "table", limit: 50 }, { month: [1, 12], minFundraisingMax: 0 },
    { deadlineBefore: "2027-12-31", location: "New York", race: ["nyc-marathon", "london-marathon"] },
    { kind: ["guaranteed_entry"], applicationStatus: ["accepting", "waitlist"], inventory: ["limited"], currency: ["GBP"], size: ["small"], event: ["half"] },
    { cursor: "MjA=", limit: 1 },
  ] as const;
  it("round-trips parse(serialize(q)) for many shapes", () => {
    for (const c of cases) {
      const full = q(c as never);
      const s = serializeListingQuery(full);
      expect(parseListingQuery(new URLSearchParams(s))).toEqual(full);
      expect(serializeListingQuery(parseListingQuery(new URLSearchParams(s)))).toBe(s);
    }
  });
  it("round-trips through a Record of repeated params", () => {
    const full = q({ cause: ["health", "youth"], q: "x" });
    const rec: Record<string, string[]> = {};
    for (const [k, v] of new URLSearchParams(serializeListingQuery(full))) (rec[k] ??= []).push(v);
    expect(parseListingQuery(rec)).toEqual(full);
  });
});
