import { describe, expect, it } from "vitest";
import { closingSoon, computeCounters, charityCard, isActionableAvailability, isActionableSummary, isConfirmedAccepting, isPublicVisible, toListingSummary } from "@/lib/engine";
import { GOLDEN, NOW, idx, modified, row, ds } from "./helpers";

const act = (id: string) => isActionableAvailability(row(id), NOW);
const DAY = 86_400_000;

describe("isActionableAvailability: one predicate per GOLDEN scenario", () => {
  it("fresh confirmed: actionable", () => expect(act(GOLDEN.freshConfirmed)).toBe(true));
  it("aging + limited: actionable", () => expect(act(GOLDEN.agingLimited)).toBe(true));
  it("stale: not actionable", () => expect(act(GOLDEN.staleHidden)).toBe(false));
  it("roster-only: not actionable", () => expect(act(GOLDEN.rosterUnknown)).toBe(false));
  it("disputed: not actionable", () => expect(act(GOLDEN.disputed)).toBe(false));
  it("expired (deadline passed): not actionable", () => expect(act(GOLDEN.expired)).toBe(false));
  it("waitlist with unavailable inventory: not actionable", () => expect(act(GOLDEN.guaranteedWaitlist)).toBe(false));
  it("waitlist with limited inventory: actionable (waitlist is counted)", () => {
    const i = modified((d) => { const l = d.listings.find((x) => x.id === GOLDEN.guaranteedWaitlist)!; l.inventoryLevel = "limited"; l.lastConfirmedAt = new Date(Date.parse(NOW) - DAY).toISOString(); });
    expect(isActionableAvailability(i.listingById.get(GOLDEN.guaranteedWaitlist)!, NOW)).toBe(true);
  });
  it("unknown inventory on an otherwise fresh accepting row: not actionable", () => {
    const i = modified((d) => { d.listings.find((x) => x.id === GOLDEN.freshConfirmed)!.inventoryLevel = "unknown"; });
    expect(isActionableAvailability(i.listingById.get(GOLDEN.freshConfirmed)!, NOW)).toBe(false);
  });
  it("closed / filled / paused: not actionable; hidden / soft-deleted: not actionable", () => {
    for (const s of ["closed", "filled", "paused"] as const) {
      const i = modified((d) => { d.listings.find((x) => x.id === GOLDEN.freshConfirmed)!.applicationStatus = s; });
      expect(isActionableAvailability(i.listingById.get(GOLDEN.freshConfirmed)!, NOW)).toBe(false);
    }
    const h = modified((d) => { d.listings.find((x) => x.id === GOLDEN.freshConfirmed)!.hidden = true; });
    expect(isActionableAvailability(h.listingById.get(GOLDEN.freshConfirmed)!, NOW)).toBe(false);
    const s = modified((d) => { d.listings.find((x) => x.id === GOLDEN.freshConfirmed)!.softDeletedAt = NOW; });
    expect(isActionableAvailability(s.listingById.get(GOLDEN.freshConfirmed)!, NOW)).toBe(false);
  });
  it("demo handling is separate: demo rows can be actionable (callers filter isDemo)", () => {
    expect(row(GOLDEN.freshConfirmed).isDemo).toBe(true);
    expect(act(GOLDEN.freshConfirmed)).toBe(true);
  });
  it("summary variant agrees with the row variant for every fixture listing", () => {
    for (const l of ds.listings) {
      if (!isPublicVisible(l, NOW, true)) continue;
      expect(isActionableSummary(toListingSummary(idx, l, NOW)), l.id).toBe(isActionableAvailability(l, NOW));
    }
  });
});

describe("surfaces use the predicate", () => {
  it("closingSoon contains only actionable rows with a future deadline", () => {
    const out = closingSoon(idx, NOW, 100);
    expect(out.length).toBeGreaterThan(0);
    for (const s of out) expect(isActionableAvailability(row(s.id), NOW), s.id).toBe(true);
    const ids = out.map((s) => s.id);
    for (const bad of [GOLDEN.disputed, GOLDEN.rosterUnknown, GOLDEN.expired, GOLDEN.staleHidden, GOLDEN.guaranteedWaitlist]) expect(ids).not.toContain(bad);
  });
  it("charity openListingCount equals the number of visible actionable rows", () => {
    for (const c of ds.charities) {
      const expected = ds.listings.filter((l) => isPublicVisible(l, NOW, false) && idx.programById.get(l.programId)?.charityId === c.id && isActionableAvailability(l, NOW)).length;
      expect(charityCard(idx, c.id, NOW).openListingCount, c.id).toBe(expected);
    }
  });
  it("counters stay consistent with the predicate: every confirmed-accepting row is actionable, and the count never exceeds actionable rows", () => {
    const vis = ds.listings.filter((l) => isPublicVisible(l, NOW, false));
    for (const l of vis) if (isConfirmedAccepting(l, NOW)) expect(isActionableAvailability(l, NOW), l.id).toBe(true);
    expect(computeCounters(idx, NOW).confirmedAcceptingCount).toBeLessThanOrEqual(vis.filter((l) => isActionableAvailability(l, NOW)).length);
  });
});
