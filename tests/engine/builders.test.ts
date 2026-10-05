import { describe, expect, it } from "vitest";
import {
  toListingDetail, toListingSummary, computeCounters, closingSoon, racePageView, raceIndex, charityCard, charityPageView,
  compareListings, isPublicVisible,
} from "@/lib/engine";
import { GOLDEN, NOW, idx, row, ds } from "./helpers";

describe("toListingSummary", () => {
  it("builds race, charity, money, capabilities, trust", () => {
    const s = toListingSummary(idx, row(GOLDEN.freshConfirmed), NOW);
    expect(s.race).toMatchObject({ seriesSlug: "nyc-marathon", name: "New York City Marathon", year: 2026, eventSlug: "marathon", eventKind: "marathon", city: "New York", region: "NY", countryCode: "US", timezone: "America/New_York" });
    expect(s.charity).toEqual({ slug: "demo-charity-alpha", name: "Demo Charity Alpha", size: "small", causes: ["health", "housing"] });
    expect(s.money).toMatchObject({ currency: "USD", minimumMinor: 250000, fundraisingIsLiability: true });
    expect(s.capabilities).toEqual({ coaching: true, experienceRequired: false });
    expect(s.trust.verificationStatus).toBe("charity_confirmed");
    expect(s.trust.lastConfirmedAt).toBeTruthy();
    expect(s.slug).toBe(GOLDEN.freshConfirmed);
  });
  it("throws on dangling references", () => {
    expect(() => toListingSummary(idx, { ...row(GOLDEN.freshConfirmed), programId: "nope" }, NOW)).toThrow();
  });
});

describe("toListingDetail", () => {
  it("has mission, perks, policies, evidence, signals, alternatives", () => {
    const d = toListingDetail(idx, row(GOLDEN.freshConfirmed), NOW, { contacted: 2, looksOpen: 3, looksClosed: 1 });
    expect(d.charityMission).toContain("Fictional demo organization");
    expect(d.perks).toEqual(["Team jersey"]);
    expect(d.commitments).toEqual(["Fundraise the minimum"]);
    expect(d.policies.shortfall).toBe("charged_to_card");
    expect(d.constraints.residency).toEqual([]);
    expect(d.communitySignals).toEqual({ contacted: 2, looksOpen: 3, looksClosed: 1 });
    expect(toListingDetail(idx, row(GOLDEN.freshConfirmed), NOW).communitySignals).toEqual({ contacted: 0, looksOpen: 0, looksClosed: 0 });
    expect(d.alternatives.length).toBeGreaterThanOrEqual(3);
    for (const a of d.alternatives) expect(Object.keys(a)).toEqual(["label"]);
    expect(Array.isArray(d.evidence)).toBe(true);
  });
});

describe("counters and closingSoon", () => {
  it("counts are coherent", () => {
    const c = computeCounters(idx, NOW);
    expect(c.confirmedAcceptingCount).toBeGreaterThan(0);
    expect(c.charityCount).toBeGreaterThan(0);
    expect(c.raceCount).toBeGreaterThan(0);
    const visible = ds.listings.filter((l) => isPublicVisible(l, NOW, false));
    expect(c.demoCount).toBe(visible.length);
    expect(c.soonestDeadlineAt && Date.parse(c.soonestDeadlineAt) >= Date.parse(NOW)).toBe(true);
    const manual = visible.filter((l) => l.applicationStatus === "accepting" && l.listingKind !== "official_roster_only" && ["charity_confirmed", "admin_verified"].includes(l.verificationStatus) && ["available", "limited"].includes(l.inventoryLevel) && !l.disputed).length;
    expect(c.confirmedAcceptingCount).toBe(manual);
  });
  it("closingSoon is sorted, future-only, limited, open only", () => {
    const xs = closingSoon(idx, NOW, 4);
    expect(xs.length).toBeGreaterThan(0);
    expect(xs.length).toBeLessThanOrEqual(4);
    for (let i = 0; i < xs.length; i++) {
      expect(Date.parse(xs[i].deadlineAt as string)).toBeGreaterThanOrEqual(Date.parse(NOW));
      expect(["accepting", "waitlist"]).toContain(xs[i].applicationStatus);
      if (i > 0) expect((xs[i].deadlineAt as string) >= (xs[i - 1].deadlineAt as string)).toBe(true);
    }
    expect(closingSoon(idx, NOW, 0)).toEqual([]);
    expect(closingSoon(idx, NOW, 100).some((s) => s.id === GOLDEN.expired)).toBe(false);
  });
});

describe("race and charity views", () => {
  it("racePageView", () => {
    const v = racePageView(idx, { seriesSlug: "nyc-marathon", year: 2026, eventSlug: "marathon" }, NOW);
    expect(v).toBeDefined();
    expect(v?.listings.some((l) => l.id === GOLDEN.freshConfirmed)).toBe(true);
    for (const l of v?.listings ?? []) expect(l.race.eventSlug).toBe("marathon");
    expect(v?.minimumRange && v.minimumRange.lowMinor <= v.minimumRange.highMinor).toBe(true);
    expect(v?.otherEditions.map((e) => e.year)).toContain(2027);
    expect(v?.faq.length).toBeGreaterThan(0);
    expect(v?.alternativeWays.length).toBeGreaterThan(0);
    expect(v?.lottery.opensAt).toBeTruthy();
    expect(v?.isDemo).toBe(true);
    expect(racePageView(idx, { seriesSlug: "nope", year: 2026, eventSlug: "marathon" }, NOW)).toBeUndefined();
    expect(racePageView(idx, { seriesSlug: "nyc-marathon", year: 1999, eventSlug: "marathon" }, NOW)).toBeUndefined();
    expect(racePageView(idx, { seriesSlug: "nyc-marathon", year: 2026, eventSlug: "nope" }, NOW)).toBeUndefined();
  });
  it("raceIndex", () => {
    const ri = raceIndex(idx, NOW);
    expect(ri).toHaveLength(ds.series.length);
    expect(ri.map((r) => r.name)).toEqual([...ri.map((r) => r.name)].sort());
    const nyc = ri.find((r) => r.seriesSlug === "nyc-marathon");
    expect(nyc?.editions.map((e) => e.year)).toEqual([2026, 2027]);
    expect(nyc?.editions[0].eventSlugs).toContain("marathon");
    expect(nyc?.confirmedAcceptingCount).toBeGreaterThan(0);
  });
  it("charityCard and charityPageView", () => {
    const card = charityCard(idx, "ch-01", NOW);
    expect(card).toMatchObject({ slug: "demo-charity-alpha", isDemo: true });
    expect(card.openListingCount).toBeGreaterThan(0);
    expect(() => charityCard(idx, "nope", NOW)).toThrow();
    const page = charityPageView(idx, "demo-charity-alpha", NOW);
    expect(page?.listings.length).toBeGreaterThan(0);
    for (const l of page?.listings ?? []) expect(l.charity.slug).toBe("demo-charity-alpha");
    expect(page?.mission).toContain("Fictional");
    expect(charityPageView(idx, "nope", NOW)).toBeUndefined();
  });
});

describe("compareListings", () => {
  it("keeps order and skips unknown ids", () => {
    const r = compareListings(idx, [GOLDEN.rosterUnknown, "nope", GOLDEN.freshConfirmed], NOW);
    expect(r.map((d) => d.id)).toEqual([GOLDEN.rosterUnknown, GOLDEN.freshConfirmed]);
    expect(r[0].application.applyAllowed).toBe(false);
  });
});
