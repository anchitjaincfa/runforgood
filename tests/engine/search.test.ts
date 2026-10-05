import { describe, expect, it } from "vitest";
import { searchListings, whyMatched } from "@/lib/engine";
import { CAUSE } from "@/contract";
import { GOLDEN, NOW, idx, row, q, pageAll } from "./helpers";

const count = (partial: Parameters<typeof q>[0]) => pageAll(idx, q(partial)).length;

describe("searchListings filters (tripwire: every major filter yields results)", () => {
  it("baseline", () => {
    expect(count({})).toBeGreaterThan(10);
  });
  const filters: [string, Parameters<typeof q>[0]][] = [
    ["race", { race: ["nyc-marathon"] }], ["year", { year: [2026] }], ["event", { event: ["marathon"] }],
    ["cause health", { cause: ["health"] }], ["cause housing", { cause: ["housing"] }], ["cause youth", { cause: ["youth"] }],
    ["kind", { kind: ["application_required"] }], ["applicationStatus", { applicationStatus: ["accepting"] }],
    ["inventory", { inventory: ["available"] }], ["currency usd", { currency: ["USD"] }], ["currency gbp", { currency: ["GBP"] }],
    ["size", { size: ["small"] }], ["month", { month: [11] }], ["location", { location: "new york" }],
    ["minFundraisingMax", { minFundraisingMax: 500000 }], ["deadlineBefore", { deadlineBefore: "2027-12-31" }],
    ["coaching", { coaching: true }], ["noExperienceNeeded", { noExperienceNeeded: true }], ["availableOnly", { availableOnly: true }],
    ["q", { q: "health" }], ["q synonym", { q: "kids" }],
  ];
  for (const [name, f] of filters) {
    it(`filter ${name} > 0`, () => {
      expect(count(f)).toBeGreaterThan(0);
    });
  }
  it("filters actually restrict", () => {
    for (const s of pageAll(idx, q({ race: ["nyc-marathon"], year: [2026] }))) {
      expect(s.race.seriesSlug).toBe("nyc-marathon");
      expect(s.race.year).toBe(2026);
    }
    for (const s of pageAll(idx, q({ currency: ["GBP"] }))) expect(s.money.currency).toBe("GBP");
    for (const s of pageAll(idx, q({ minFundraisingMax: 200000 }))) expect(s.money.minimumMinor).toBeLessThanOrEqual(200000);
    for (const s of pageAll(idx, q({ coaching: false }))) expect(s.capabilities.coaching).toBe(false);
    for (const s of pageAll(idx, q({ noExperienceNeeded: true }))) expect(s.capabilities.experienceRequired).toBe(false);
    for (const s of pageAll(idx, q({ deadlineBefore: "2026-12-01" }))) expect(Date.parse(s.deadlineAt as string)).toBeLessThan(Date.parse("2026-12-02"));
    expect(count({ race: ["no-such-race"] })).toBe(0);
    expect(count({ location: "atlantis" })).toBe(0);
    expect(count({ month: [2] })).toBe(0);
  });
  it("every cause value is a valid filter that never throws", () => {
    for (const c of CAUSE) expect(() => count({ cause: [c] })).not.toThrow();
  });
  it("availableOnly: accepting, available/limited, not roster, not expired", () => {
    const items = pageAll(idx, q({ availableOnly: true, includeStale: true }));
    expect(items.length).toBeGreaterThan(0);
    for (const s of items) {
      expect(s.applicationStatus).toBe("accepting");
      expect(["available", "limited"]).toContain(s.inventoryLevel);
      expect(s.listingKind).not.toBe("official_roster_only");
      expect(s.trust.freshnessStatus).not.toBe("expired");
    }
  });
});

describe("default board visibility", () => {
  it("hides stale and expired, keeps roster", () => {
    const ids = new Set(pageAll(idx, q()).map((s) => s.id));
    expect(ids.has(GOLDEN.staleHidden)).toBe(false);
    expect(ids.has(GOLDEN.expired)).toBe(false);
    expect(ids.has(GOLDEN.rosterUnknown)).toBe(true);
    expect(ids.has(GOLDEN.freshConfirmed)).toBe(true);
    expect(ids.has(GOLDEN.disputed)).toBe(true);
  });
  it("includeStale shows them", () => {
    const ids = new Set(pageAll(idx, q({ includeStale: true })).map((s) => s.id));
    expect(ids.has(GOLDEN.staleHidden)).toBe(true);
    expect(ids.has(GOLDEN.expired)).toBe(true);
  });
});

describe("sorting", () => {
  const items = (sort: "deadline_asc" | "minimum_asc" | "freshness_desc" | "availability") => pageAll(idx, q({ sort }));
  it("deadline_asc, listings without a deadline last", () => {
    const xs = items("deadline_asc");
    let seenNone = false;
    let prev = "";
    for (const s of xs) {
      if (!s.deadlineAt) { seenNone = true; continue; }
      expect(seenNone).toBe(false);
      expect(s.deadlineAt >= prev).toBe(true);
      prev = s.deadlineAt;
    }
    expect(seenNone).toBe(true);
  });
  it("minimum_asc, unknown last", () => {
    const xs = items("minimum_asc");
    let seenNone = false;
    let prev = -1;
    for (const s of xs) {
      if (s.money.minimumMinor === undefined) { seenNone = true; continue; }
      expect(seenNone).toBe(false);
      expect(s.money.minimumMinor).toBeGreaterThanOrEqual(prev);
      prev = s.money.minimumMinor;
    }
  });
  it("freshness_desc, never confirmed last", () => {
    const xs = items("freshness_desc");
    let seenNone = false;
    let prev = "9";
    for (const s of xs) {
      if (!s.trust.lastConfirmedAt) { seenNone = true; continue; }
      expect(seenNone).toBe(false);
      expect(s.trust.lastConfirmedAt <= prev).toBe(true);
      prev = s.trust.lastConfirmedAt;
    }
  });
  it("availability puts accepting+available first and roster last", () => {
    const xs = items("availability");
    expect(xs[0].applicationStatus).toBe("accepting");
    expect(xs[0].inventoryLevel).toBe("available");
    const firstRoster = xs.findIndex((s) => s.listingKind === "official_roster_only");
    expect(firstRoster).toBeGreaterThan(-1);
    expect(xs.slice(firstRoster).every((s) => s.listingKind === "official_roster_only")).toBe(true);
  });
  it("is deterministic with an id tiebreak", () => {
    expect(items("deadline_asc").map((s) => s.id)).toEqual(items("deadline_asc").map((s) => s.id));
  });
});

describe("pagination", () => {
  it("opaque cursor walks all items without overlap", () => {
    const all = pageAll(idx, q());
    const p1 = searchListings(idx, q({ limit: 5 }), NOW);
    expect(p1.items).toHaveLength(5);
    expect(p1.nextCursor).toBeTruthy();
    expect(p1.totalEstimate).toBe(all.length);
    const p2 = searchListings(idx, q({ limit: 5, cursor: p1.nextCursor }), NOW);
    expect(p2.items.map((s) => s.id)).toEqual(all.slice(5, 10).map((s) => s.id));
    expect(new Set([...p1.items, ...p2.items].map((s) => s.id)).size).toBe(10);
    const last = searchListings(idx, q({ limit: 50, cursor: btoa(String(all.length - 1)) }), NOW);
    expect(last.items).toHaveLength(1);
    expect(last.nextCursor).toBeUndefined();
  });
  it("garbage cursor restarts at 0", () => {
    expect(searchListings(idx, q({ limit: 3, cursor: "%%%" }), NOW).items.map((s) => s.id)).toEqual(searchListings(idx, q({ limit: 3 }), NOW).items.map((s) => s.id));
  });
});

describe("keyword scoring", () => {
  it("charity name outranks other matches", () => {
    const r = searchListings(idx, q({ q: "Demo Charity Alpha", limit: 5 }), NOW);
    expect(r.items[0].charity.name).toBe("Demo Charity Alpha");
  });
  it("synonyms: kids -> youth/education, dogs -> animals, vets -> veterans", () => {
    const expected: [string, string[]][] = [["kids", ["youth", "education"]], ["dogs", ["animals"]], ["vets", ["veterans"]]];
    for (const [word, causes] of expected) {
      const items = pageAll(idx, q({ q: word, includeStale: true }));
      expect(items.length).toBeGreaterThan(0);
      for (const s of items) expect(s.charity.causes.some((c) => causes.includes(c))).toBe(true);
    }
  });
  it("cancer maps to health/research", () => {
    expect(pageAll(idx, q({ q: "cancer" })).length).toBeGreaterThan(0);
  });
  it("punctuation and case are ignored; nonsense yields nothing", () => {
    expect(count({ q: "HEALTH!!!" })).toBe(count({ q: "health" }));
    expect(count({ q: "zzzzqqq" })).toBe(0);
    expect(count({ q: "the of" })).toBe(count({}));
  });
  it("whyMatched quotes structured fields only", () => {
    const why = whyMatched(idx, row(GOLDEN.freshConfirmed), "alpha health");
    expect(why).toContain('"alpha" matches charity name: "Demo Charity Alpha"');
    expect(why).toContain('"health" matches causes: "health"');
    expect(why.some((w) => w.includes("mission"))).toBe(false);
    expect(whyMatched(idx, row(GOLDEN.freshConfirmed), "kids")).toEqual([]);
    expect(whyMatched(idx, row(GOLDEN.currencyUsd), "kids")[0]).toContain('"kids" (as "youth") matches causes');
  });
});
