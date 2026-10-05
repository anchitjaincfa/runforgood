import { describe, expect, it } from "vitest";
import { rankFit, costExposure, planFundraising, toListingSummary } from "@/lib/engine";
import { spotFinderCommand, plannerCommand, FIT_REASON } from "@/contract";
import { GOLDEN, NOW, idx, row } from "./helpers";

const fit = (input: Record<string, unknown> = {}) => rankFit(idx, spotFinderCommand.parse(input), NOW);
const find = (r: ReturnType<typeof fit>, id: string) => r.find((x) => x.listing.id === id);

describe("rankFit", () => {
  it("is deterministic and sorted by score desc", () => {
    const a = fit({ causes: ["health"], beginner: true });
    expect(a).toEqual(fit({ causes: ["health"], beginner: true }));
    for (let i = 1; i < a.length; i++) expect(a[i - 1].score).toBeGreaterThanOrEqual(a[i].score);
  });
  it("excludes hidden, expired, closed, filled and paused non-roster", () => {
    const r = fit();
    expect(find(r, GOLDEN.expired)).toBeUndefined();
    for (const x of r) {
      expect(x.listing.trust.freshnessStatus).not.toBe("expired");
      if (x.listing.listingKind !== "official_roster_only") expect(["accepting", "waitlist"]).toContain(x.listing.applicationStatus);
    }
    const hidden = row(GOLDEN.freshConfirmed);
    expect(hidden.hidden).toBe(false);
  });
  it("every reason is a known code with a template sentence", () => {
    for (const x of fit({ budgetMinor: 300000, home: "new york", causes: ["health"], beginner: true, wantsCoaching: true }).slice(0, 40)) {
      expect(x.explanation).toHaveLength(x.reasons.length);
      for (const r of x.reasons) expect(FIT_REASON).toContain(r);
      for (const e of x.explanation) expect(e.length).toBeGreaterThan(10);
    }
  });
  it("golden fresh listing: deadline ok and verified recently", () => {
    const x = find(fit(), GOLDEN.freshConfirmed);
    expect(x?.reasons).toContain("DEADLINE_OK");
    expect(x?.reasons).toContain("VERIFIED_RECENTLY");
  });
  it("roster-only gets APPLICATIONS_UNKNOWN and scores lower", () => {
    const r = fit();
    const roster = find(r, GOLDEN.rosterUnknown);
    expect(roster?.reasons).toContain("APPLICATIONS_UNKNOWN");
    expect((roster?.score ?? 0)).toBeLessThan(find(r, GOLDEN.freshConfirmed)?.score ?? 0);
  });
  it("stale rows carry STALE_DATA and rank below the fresh twin", () => {
    const r = fit();
    expect(find(r, GOLDEN.staleHidden)?.reasons).toContain("STALE_DATA");
    expect((find(r, GOLDEN.staleHidden)?.score ?? 0)).toBeLessThan(find(r, GOLDEN.freshConfirmed)?.score ?? 0);
  });
  it("budget, cause, geography, beginner, coaching reasons", () => {
    expect(find(fit({ budgetMinor: 100000 }), GOLDEN.freshConfirmed)?.reasons).toContain("OVER_BUDGET");
    expect(find(fit({ budgetMinor: 300000 }), GOLDEN.freshConfirmed)?.reasons).toContain("WITHIN_BUDGET");
    expect(find(fit({ budgetMinor: 300000, currency: "GBP" }), GOLDEN.freshConfirmed)?.reasons).not.toContain("WITHIN_BUDGET");
    expect(find(fit({ causes: ["health"] }), GOLDEN.freshConfirmed)?.reasons).toContain("CAUSE_MATCH");
    expect(find(fit({ causes: ["arts"] }), GOLDEN.freshConfirmed)?.reasons).not.toContain("CAUSE_MATCH");
    expect(find(fit({ home: "New York" }), GOLDEN.freshConfirmed)?.reasons).toContain("GEOGRAPHY_MATCH");
    expect(find(fit({ home: "Paris" }), GOLDEN.freshConfirmed)?.reasons).toContain("GEOGRAPHY_MISMATCH");
    expect(find(fit({ beginner: true }), GOLDEN.freshConfirmed)?.reasons).toContain("BEGINNER_OK");
    expect(find(fit({ wantsCoaching: true }), GOLDEN.freshConfirmed)?.reasons).toContain("COACHING_MATCH");
  });
  it("race filter restricts results", () => {
    const r = fit({ race: ["london-marathon"] });
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) expect(x.listing.race.seriesSlug).toBe("london-marathon");
  });
});

describe("costExposure", () => {
  const l = row(GOLDEN.freshConfirmed);
  it("best and worst case", () => {
    const c = costExposure(l, { travelMinor: 50000, raisedSoFarMinor: 100000 });
    expect(c.currency).toBe("USD");
    expect(c.bestCaseMinor).toBe(50000);
    expect(c.worstCaseMinor).toBe(50000 + 250000 - 100000);
    expect(c.unknowns.some((u) => u.includes("registration fee"))).toBe(true);
    expect(c.unknowns.some((u) => u.includes("Travel"))).toBe(false);
  });
  it("registration fee adds to both; raised beyond minimum adds nothing", () => {
    const c = costExposure({ ...l, registrationFeeMinor: 15000 }, { travelMinor: 50000, raisedSoFarMinor: 999999 });
    expect(c.bestCaseMinor).toBe(65000);
    expect(c.worstCaseMinor).toBe(65000);
    expect(c.unknowns).toEqual([]);
  });
  it("no liability => worst equals best", () => {
    const c = costExposure({ ...l, shortfallPolicy: "none" }, { travelMinor: 1000 });
    expect(c.worstCaseMinor).toBe(c.bestCaseMinor);
  });
  it("unknown liability is listed, worst case withheld", () => {
    const c = costExposure({ ...l, shortfallPolicy: "unknown", fundraisingIsLiability: undefined }, {});
    expect(c.worstCaseMinor).toBeUndefined();
    expect(c.unknowns.some((u) => u.includes("personally charged"))).toBe(true);
    expect(c.unknowns.some((u) => u.includes("Travel"))).toBe(true);
  });
  it("roster listing has unknown minimum", () => {
    const c = costExposure(row(GOLDEN.rosterUnknown), {});
    expect(c.minimumMinor).toBeUndefined();
    expect(c.unknowns.some((u) => u.includes("minimum"))).toBe(true);
  });
});

describe("planFundraising", () => {
  const plan = (weeks: number, extra: Record<string, unknown> = {}, id: string = GOLDEN.freshConfirmed) =>
    planFundraising(idx, plannerCommand.parse({ listingId: id, weeksAvailable: weeks, ...extra }), NOW);
  it("weekly target and asks sum to the minimum", () => {
    const p = plan(10);
    if (!p) throw new Error("no plan");
    expect(p.weeklyTargetMinor).toBe(25000);
    expect(p.weeks).toBe(10);
    expect(p.currency).toBe("USD");
    expect(p.asks.reduce((s, a) => s + a.targetMinor, 0)).toBe(250000);
    expect(p.asks[0].week).toBe(1);
    expect(p.asks[p.asks.length - 1].week).toBe(10);
    const weeks = p.asks.map((a) => a.week);
    expect([...weeks].sort((a, b) => a - b)).toEqual(weeks);
    expect(new Set(weeks).size).toBe(weeks.length);
  });
  it("rounds weekly target up and handles tiny windows", () => {
    expect(plan(7)?.weeklyTargetMinor).toBe(35715);
    for (const w of [1, 2, 3, 52]) {
      const p = plan(w);
      expect(p?.asks.reduce((s, a) => s + a.targetMinor, 0)).toBe(250000);
      for (const a of p?.asks ?? []) expect(a.week).toBeLessThanOrEqual(w);
    }
    expect(plan(1)?.asks).toHaveLength(1);
  });
  it("templates have placeholders filled", () => {
    const p = plan(8, { networkSize: 40, avgGiftMinor: 5000 });
    expect(p?.templates.map((t) => t.channel)).toEqual(["email", "text", "social"]);
    for (const t of p?.templates ?? []) {
      expect(t.body).not.toMatch(/\{[a-z]+\}/);
      expect(t.body).toContain("$2,500");
    }
    expect(p?.templates[0].subject).toContain("Demo Charity Alpha");
  });
  it("progress page is a mock", () => {
    expect(plan(8)?.progressPage).toMatchObject({ slug: `planner-${GOLDEN.freshConfirmed}`, goalMinor: 250000, raisedMinor: 0, isMock: true });
  });
  it("undefined for no minimum or unknown listing", () => {
    expect(plan(8, {}, GOLDEN.rosterUnknown)).toBeUndefined();
    expect(plan(8, {}, "nope")).toBeUndefined();
  });
  it("summary sanity for the planned listing", () => {
    expect(toListingSummary(idx, row(GOLDEN.freshConfirmed), NOW).money.minimumMinor).toBe(250000);
  });
});
