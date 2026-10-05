import { describe, expect, it } from "vitest";
import {
  deriveFreshness, trustLabel, isPublicVisible, toListingSummary, toListingDetail, computeCounters, searchListings,
  formatInTz,
} from "@/lib/engine";
import { GOLDEN, NOW, ago, idx, row, q, modified, pageAll } from "./helpers";

describe("deriveFreshness", () => {
  const base = { listingKind: "application_required" as const };
  it("boundaries: <=14 fresh, 15-30 aging, >30 stale", () => {
    expect(deriveFreshness({ ...base, lastConfirmedAt: ago(0) }, NOW)).toBe("fresh");
    expect(deriveFreshness({ ...base, lastConfirmedAt: ago(14) }, NOW)).toBe("fresh");
    expect(deriveFreshness({ ...base, lastConfirmedAt: ago(15) }, NOW)).toBe("aging");
    expect(deriveFreshness({ ...base, lastConfirmedAt: ago(30) }, NOW)).toBe("aging");
    expect(deriveFreshness({ ...base, lastConfirmedAt: ago(31) }, NOW)).toBe("stale");
  });
  it("never confirmed is stale, except roster-only which is aging", () => {
    expect(deriveFreshness(base, NOW)).toBe("stale");
    expect(deriveFreshness({ listingKind: "official_roster_only" }, NOW)).toBe("aging");
  });
  it("roster-only is never fresh even when recently confirmed", () => {
    expect(deriveFreshness({ listingKind: "official_roster_only", lastConfirmedAt: ago(1) }, NOW)).toBe("aging");
  });
  it("expired wins over everything", () => {
    expect(deriveFreshness({ ...base, lastConfirmedAt: ago(1), deadlineAt: ago(1) }, NOW)).toBe("expired");
    expect(deriveFreshness({ ...base, lastConfirmedAt: ago(1), deadlineAt: new Date(Date.parse(NOW) + 1000).toISOString() }, NOW)).toBe("fresh");
  });
});

describe("trustLabel", () => {
  const r = { verificationStatus: "charity_confirmed" as const, lastConfirmedAt: ago(3), listingKind: "application_required" as const, disputed: false, isDemo: false };
  it("charity confirmed / admin verified / unverified / source verified", () => {
    expect(trustLabel(r, "fresh", NOW)).toBe("Confirmed by charity · 3d ago");
    expect(trustLabel({ ...r, verificationStatus: "admin_verified" }, "fresh", NOW)).toBe("Verified by Run for Good · 3d ago");
    expect(trustLabel({ ...r, verificationStatus: "unverified" }, "aging", NOW)).toBe("Unconfirmed");
    expect(trustLabel({ ...r, verificationStatus: "source_verified" }, "fresh", NOW)).toBe("Verified from public source · 3d ago");
  });
  it("same-day confirmation reads today", () => {
    expect(trustLabel({ ...r, lastConfirmedAt: NOW }, "fresh", NOW)).toBe("Confirmed by charity · today");
  });
  it("roster-only, disputed, stale, expired, demo", () => {
    expect(trustLabel({ ...r, listingKind: "official_roster_only", verificationStatus: "source_verified", lastConfirmedAt: undefined }, "aging", NOW)).toBe("Partner listed; current applications unknown");
    expect(trustLabel({ ...r, disputed: true, verificationStatus: "disputed" }, "fresh", NOW)).toBe("Disputed — under review");
    expect(trustLabel({ ...r, lastConfirmedAt: ago(40) }, "stale", NOW)).toBe("Confirmed by charity · 40d ago · may be out of date");
    expect(trustLabel(r, "expired", NOW)).toBe("Confirmed by charity · 3d ago · deadline passed");
    expect(trustLabel({ ...r, isDemo: true }, "fresh", NOW)).toBe("Demo · Confirmed by charity · 3d ago");
  });
  it("is pure: same inputs same output", () => {
    expect(trustLabel(r, "fresh", NOW)).toBe(trustLabel({ ...r }, "fresh", NOW));
  });
});

describe("GOLDEN scenarios", () => {
  const sum = (id: string) => toListingSummary(idx, row(id), NOW);
  const det = (id: string) => toListingDetail(idx, row(id), NOW);
  it("freshConfirmed", () => {
    expect(sum(GOLDEN.freshConfirmed).trust).toMatchObject({ freshnessStatus: "fresh", label: "Demo · Confirmed by charity · 3d ago" });
    expect(det(GOLDEN.freshConfirmed).application.applyAllowed).toBe(true);
    expect(det(GOLDEN.freshConfirmed).application.applyUrl).toContain("https://");
  });
  it("agingLimited", () => {
    expect(sum(GOLDEN.agingLimited).trust).toMatchObject({ freshnessStatus: "aging", label: "Demo · Confirmed by charity · 20d ago" });
    expect(det(GOLDEN.agingLimited).application.applyAllowed).toBe(true);
  });
  it("staleHidden", () => {
    expect(sum(GOLDEN.staleHidden).trust).toMatchObject({ freshnessStatus: "stale", label: "Demo · Unconfirmed · may be out of date" });
    expect(isPublicVisible(row(GOLDEN.staleHidden), NOW, false)).toBe(false);
    expect(isPublicVisible(row(GOLDEN.staleHidden), NOW, true)).toBe(true);
    expect(pageAll(idx, q()).some((s) => s.id === GOLDEN.staleHidden)).toBe(false);
    expect(pageAll(idx, q({ includeStale: true })).some((s) => s.id === GOLDEN.staleHidden)).toBe(true);
  });
  it("rosterUnknown", () => {
    const s = sum(GOLDEN.rosterUnknown);
    expect(s.trust).toMatchObject({ freshnessStatus: "aging", label: "Demo · Partner listed; current applications unknown" });
    const d = det(GOLDEN.rosterUnknown);
    expect(d.application.applyAllowed).toBe(false);
    expect(d.application.blockedReason).toBe("Partner listed; current applications unknown");
    expect(d.application.applyUrl).toBeUndefined();
    expect(isPublicVisible(row(GOLDEN.rosterUnknown), NOW, false)).toBe(true);
  });
  it("disputed", () => {
    expect(sum(GOLDEN.disputed).trust.label).toBe("Demo · Disputed — under review");
    expect(det(GOLDEN.disputed).application).toMatchObject({ applyAllowed: false, blockedReason: "Under review" });
    expect(det(GOLDEN.disputed).application.applyUrl).toBeUndefined();
  });
  it("expired: hidden from default board, visible with includeStale, apply blocked", () => {
    expect(sum(GOLDEN.expired).trust.freshnessStatus).toBe("expired");
    expect(det(GOLDEN.expired).application).toMatchObject({ applyAllowed: false, blockedReason: "Deadline passed" });
    expect(isPublicVisible(row(GOLDEN.expired), NOW, false)).toBe(false);
    expect(isPublicVisible(row(GOLDEN.expired), NOW, true)).toBe(true);
  });
  it("guaranteedWaitlist stays applicable", () => {
    expect(sum(GOLDEN.guaranteedWaitlist).listingKind).toBe("guaranteed_entry");
    expect(det(GOLDEN.guaranteedWaitlist).application.applyAllowed).toBe(true);
  });
  it("dstBoundary formats in the edition timezone", () => {
    const s = sum(GOLDEN.dstBoundary);
    expect(s.deadlineAt).toBe("2026-11-01T05:30:00.000Z");
    expect(formatInTz(s.deadlineAt as string, s.race.timezone, { withTime: true })).toBe("Nov 1, 2026, 1:30 AM EDT");
  });
  it("currency pair keeps each currency", () => {
    expect(sum(GOLDEN.currencyUsd).money.currency).toBe("USD");
    expect(sum(GOLDEN.currencyGbp).money.currency).toBe("GBP");
    expect(sum(GOLDEN.currencyGbp).race.timezone).toBe("Europe/London");
  });
});

describe("blocked reasons", () => {
  const mk = (patch: Parameters<typeof modified>[0]) => modified(patch);
  it("closed, filled, paused, no link", () => {
    for (const status of ["closed", "filled", "paused"] as const) {
      const i = mk((d) => { const l = d.listings.find((x) => x.id === GOLDEN.freshConfirmed)!; l.applicationStatus = status; });
      const det = toListingDetail(i, i.listingById.get(GOLDEN.freshConfirmed)!, NOW);
      expect(det.application).toMatchObject({ applyAllowed: false, blockedReason: "Applications closed" });
    }
    const i = mk((d) => { const l = d.listings.find((x) => x.id === GOLDEN.freshConfirmed)!; l.applyUrl = undefined; });
    expect(toListingDetail(i, i.listingById.get(GOLDEN.freshConfirmed)!, NOW).application.blockedReason).toBe("No current application link");
  });
});

describe("invariants", () => {
  it("roster-only never counts in confirmedAcceptingCount nor availableOnly", () => {
    const base = computeCounters(idx, NOW);
    const i = modified((d) => {
      const l = d.listings.find((x) => x.id === GOLDEN.rosterUnknown)!;
      Object.assign(l, { verificationStatus: "charity_confirmed", inventoryLevel: "available", applicationStatus: "accepting", lastConfirmedAt: ago(1) });
    });
    expect(computeCounters(i, NOW).confirmedAcceptingCount).toBe(base.confirmedAcceptingCount);
    expect(searchListings(i, q({ availableOnly: true, limit: 50 }), NOW).items.some((s) => s.id === GOLDEN.rosterUnknown)).toBe(false);
    expect(base.unknownPartnerCount).toBeGreaterThanOrEqual(1);
  });
  it("all rows are flagged demo", () => {
    expect(computeCounters(idx, NOW).demoCount).toBeGreaterThan(0);
    for (const s of pageAll(idx, q({ includeStale: true }))) {
      expect(s.isDemo).toBe(true);
      expect(s.trust.label.startsWith("Demo · ")).toBe(true);
    }
  });
  it("hidden and soft-deleted are never visible", () => {
    const l = row(GOLDEN.freshConfirmed);
    expect(isPublicVisible({ ...l, hidden: true }, NOW, true)).toBe(false);
    expect(isPublicVisible({ ...l, softDeletedAt: NOW }, NOW, true)).toBe(false);
    expect(isPublicVisible(l, NOW, false)).toBe(true);
  });
  it("optional props are omitted, never null", () => {
    const s = toListingSummary(idx, row(GOLDEN.rosterUnknown), NOW);
    expect("deadlineAt" in s).toBe(false);
    expect("minimumMinor" in s.money).toBe(false);
    expect(JSON.stringify(s)).not.toContain("null");
  });
  it("slugs and ids are unique and every listing summarises", () => {
    const slugs = new Set(idx.ds.listings.map((l) => l.slug));
    expect(slugs.size).toBe(idx.ds.listings.length);
    expect(idx.listingById.size).toBe(idx.ds.listings.length);
    for (const l of idx.ds.listings) expect(() => toListingSummary(idx, l, NOW)).not.toThrow();
  });
});
