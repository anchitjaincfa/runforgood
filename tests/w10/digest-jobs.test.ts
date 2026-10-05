import { describe, expect, it } from "vitest";
import { GOLDEN, FIXTURE_NOW, buildDataset } from "@/fixtures";
import { indexDataset } from "@/lib/engine";
import { buildDailyDigest, buildDeadlineDigest, inQuietHours, type DigestAlert } from "@/lib/email/digest";
import { createOutbox } from "@/lib/email/outbox";
import { runDailyJobs } from "@/lib/jobs/daily";

const DAY = 86_400_000;
const soon = new Date(Date.parse(FIXTURE_NOW) + 3 * DAY).toISOString();

function idxWithDeadlines() {
  const ds = buildDataset();
  for (const l of ds.listings) {
    if (l.id === GOLDEN.freshConfirmed || l.id === GOLDEN.rosterUnknown) { l.deadlineAt = soon; l.applicationStatus = "accepting"; }
  }
  return indexDataset(ds);
}
const alert = (over: Partial<DigestAlert> = {}): DigestAlert => ({ id: "al-1", email: "r@x.com", confirmed: true, frequency: "daily", query: {}, timezone: "UTC", ...over });

describe("digests", () => {
  const idx = idxWithDeadlines();
  it("includes deadline-soon listings and never roster-only", () => {
    const r = buildDeadlineDigest(idx, [alert()], FIXTURE_NOW);
    expect(r.ready).toHaveLength(1);
    const slugs = r.ready[0]!.data.items.map((i) => i.slug);
    expect(slugs).toContain(GOLDEN.freshConfirmed);
    expect(slugs).not.toContain(GOLDEN.rosterUnknown);
    const roster = idx.listingById.get(GOLDEN.rosterUnknown)!;
    expect(roster.listingKind).toBe("official_roster_only");
  });
  it("labels demo listings", () => {
    const items = buildDeadlineDigest(idx, [alert()], FIXTURE_NOW).ready[0]!.data.items;
    const l = idx.listingById.get(GOLDEN.freshConfirmed)!;
    expect(items.find((i) => i.slug === l.slug)?.isDemo).toBe(l.isDemo);
  });
  it("daily digest flags trust changes only after a baseline, never roster-only", () => {
    const none = buildDailyDigest(idx, [alert({ trustSeen: undefined })], "2026-10-05T12:00:00.000Z");
    expect(none.ready[0]!.data.items.every((i) => i.reason.startsWith("Deadline"))).toBe(true);
    const changed = buildDailyDigest(idx, [alert({ trustSeen: {} })], FIXTURE_NOW);
    expect(changed.ready[0]!.data.items.length).toBeGreaterThan(none.ready[0]!.data.items.length);
    expect(changed.ready[0]!.data.items.map((i) => i.slug)).not.toContain(GOLDEN.rosterUnknown);
  });
  it("key is per alert+day and stable", () => {
    const a = buildDeadlineDigest(idx, [alert()], FIXTURE_NOW).ready[0]!.key;
    expect(buildDeadlineDigest(idx, [alert()], FIXTURE_NOW).ready[0]!.key).toBe(a);
    expect(buildDeadlineDigest(idx, [alert()], new Date(Date.parse(FIXTURE_NOW) + DAY).toISOString()).ready[0]?.key).not.toBe(a);
    expect(buildDailyDigest(idx, [alert()], FIXTURE_NOW).ready[0]!.key).not.toBe(a);
  });
  it("skips unconfirmed and quiet hours", () => {
    expect(buildDailyDigest(idx, [alert({ confirmed: false })], FIXTURE_NOW).skipped[0]?.reason).toBe("unconfirmed");
    const q = buildDailyDigest(idx, [alert({ quietHours: { startHour: 10, endHour: 14 } })], FIXTURE_NOW);
    expect(q.ready).toHaveLength(0);
    expect(q.skipped[0]?.reason).toBe("quiet_hours");
    expect(buildDailyDigest(idx, [alert({ quietHours: { startHour: 10, endHour: 14 }, timezone: "Asia/Tokyo" })], FIXTURE_NOW).ready).toHaveLength(1);
  });
  it("quiet hours wrap midnight", () => {
    expect(inQuietHours("2026-10-05T23:00:00.000Z", "UTC", { startHour: 22, endHour: 7 })).toBe(true);
    expect(inQuietHours("2026-10-05T08:00:00.000Z", "UTC", { startHour: 22, endHour: 7 })).toBe(false);
  });
});

describe("runDailyJobs", () => {
  const idx = idxWithDeadlines();
  it("queues digests and reminders idempotently, reports stale count", () => {
    const roster = idx.listingById.get(GOLDEN.rosterUnknown)!;
    const state = { alerts: [alert()], outbox: createOutbox(), charityContacts: {} as Record<string, { email: string }> };
    const first = runDailyJobs(idx, state, FIXTURE_NOW);
    expect(first.alertsQueued).toBe(1);
    expect(first.remindersQueued).toBe(0);
    expect(first.hidden).toBeGreaterThanOrEqual(1); // gold-stale-hidden
    const prog = idx.ds.programs.find((p) => p.id === roster.programId)!;
    const slug = idx.ds.charities.find((c) => c.id === prog.charityId)!.slug;
    state.charityContacts[slug] = { email: "c@x.org" };
    const second = runDailyJobs(idx, state, FIXTURE_NOW);
    expect(second.alertsQueued).toBe(0);
    expect(second.remindersQueued).toBeGreaterThanOrEqual(1);
    expect(state.outbox.messages.some((m) => m.template === "confirm-listing-request" && m.ref === roster.id)).toBe(true);
    expect(state.outbox.messages.filter((m) => m.category === "service").every((m) => !m.hasConfirmedConsent)).toBe(true);
    const third = runDailyJobs(idx, state, FIXTURE_NOW);
    expect(third).toMatchObject({ alertsQueued: 0, remindersQueued: 0 });
  });
});
