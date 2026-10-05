import { describe, it, expect, beforeEach, vi } from "vitest";
import { OPERATIONS, type OperationName } from "@/contract/operations";
import type { Role } from "@/contract/enums";
import { POLICY_VERSION } from "@/contract/commands";
import { buildDataset, FIXTURE_NOW, GOLDEN } from "@/fixtures";
import { alertTokenFor, confirmTokenFor } from "@/lib/repos/tokens";
import { resetAnalytics } from "@/lib/server/analytics";
import { resetCookies } from "./cookie-mock";
import { as } from "./helpers";

vi.mock("next/headers", async () => (await import("./cookie-mock")).headersMock);
beforeEach(() => { resetCookies(); resetAnalytics(); });

const LID = GOLDEN.freshConfirmed;
const consent = { policyVersion: POLICY_VERSION, acceptedAt: FIXTURE_NOW };
const tok = alertTokenFor("al-0123abcd");

/** One valid golden input per operation. */
const CASES: Record<OperationName, unknown> = {
  searchListings: {}, getListing: { slug: LID }, compareListings: { ids: [LID, GOLDEN.agingLimited] }, getClosingSoon: { limit: 5 }, getCounters: {}, listRaces: {},
  getRacePage: { seriesSlug: "nyc-marathon", year: 2026, eventSlug: "marathon" }, listCharities: {}, getCharityPage: { slug: "demo-charity-alpha" }, getAfterLottery: {},
  getGuide: { slug: "faq" }, listGuides: {}, getFeedListings: {}, getEmbedListings: { charitySlug: "demo-charity-alpha", maxItems: 4 },
  spotFinder: { causes: [], beginner: true }, planFundraising: { listingId: LID, weeksAvailable: 12 }, calcCost: { listingId: LID, travelMinor: 20000 },
  createAlert: { email: "runner@example.com", query: { cause: ["health"] }, frequency: "weekly", consent }, confirmAlert: { token: tok }, getAlertPrefs: { token: tok },
  updateAlertPrefs: { token: tok, frequency: "daily" }, unsubscribeAlert: { token: tok }, exportMyData: { token: tok }, deleteMyData: { token: tok },
  saveListing: { listingId: LID }, unsaveListing: { listingId: LID }, listSavedListings: {}, savePreset: { name: "My search", query: { cause: ["youth"] } },
  deletePreset: { id: "pr-x" }, listPresets: {}, reportListing: { listingId: LID, reason: "stale" }, recordOutbound: { listingId: LID },
  reportOutcome: { listingId: LID, outcome: "runner_reported_applied" }, postSignal: { listingId: LID, signal: "looks_open" },
  createInquiry: { listingId: LID, runnerName: "Sam", runnerEmail: "sam@example.com", message: "Hi", consentShare: true },
  confirmListingByToken: { token: confirmTokenFor(LID), status: "still_accepting" }, claimCharity: { charityName: "Demo Charity Omega", website: "https://omega.example", contactEmail: "a@omega.example" },
  getMyCharity: {}, listMyListings: {}, getMyListing: { id: LID },
  createListing: { eventId: "ev-nyc-marathon-2026-marathon", listingKind: "application_required", currency: "USD", applicationStatus: "accepting" },
  updateListing: { id: LID, patch: { coaching: false } }, setListingStatus: { id: LID, action: "paused" }, deleteListing: { id: LID }, inviteMember: { email: "m@example.com", role: "charity_member" },
  listInquiries: {}, updateInquiryStatus: { id: "inq-seed-1", status: "contacted" }, listTemplates: {}, saveTemplate: { name: "T", body: "Body" }, getCharityAnalytics: {},
  getEmbedConfig: {}, saveEmbedConfig: { theme: "dark", maxItems: 3 }, stageImport: { csv: "eventId,currency,minimumMinor,applyUrl\nev-nyc-marathon-2026-marathon,USD,250000,https://x.example/a\n,USD,abc," },
  getImport: { id: "imp-1-0123abcd" }, commitImport: { id: "imp-1-0123abcd" }, extractFromUrl: { url: "https://demo-charity-alpha.example/run" },
  reviewExtraction: { id: "ex-1", decision: "approve", eventId: "ev-nyc-marathon-2026-marathon" },
  adminListCharities: {}, adminVerifyCharity: { charityId: "ch-04", identityVerified: true, officialPartnerVerified: false, verification: "admin_verified" },
  adminListReports: {}, adminResolveReport: { id: "rp-seed-1", status: "resolved" }, adminListListings: {}, adminModerateListing: { id: LID, action: "mark_disputed" },
  adminListRaces: {}, adminUpsertRace: { series: { slug: "demo-race", name: "Demo Race", city: "X", countryCode: "US" }, edition: { year: 2027, startAt: FIXTURE_NOW, timezone: "UTC" }, events: [{ slug: "marathon", kind: "marathon", distanceM: 42195, currency: "USD" }] },
  adminListDuplicates: {}, adminResolveDuplicate: { id: "dup-none", decision: "dismiss" }, adminListConflicts: {}, adminResolveConflict: { id: "conf-none", chosenValue: "x" },
  adminFreshnessAudit: {}, adminListAudit: {}, adminPreviewEmail: { template: "alert-confirm" }, adminListOutreach: {},
  adminUpsertOutreach: { charityName: "Demo Charity Nu", status: "drafted" }, adminListSources: {}, adminUpsertSource: { domain: "example.org", allowed: true }, adminListTriage: {}, adminGetKpis: {},
  organizerClaim: { seriesSlug: "nyc-half", contactEmail: "o@example.com", role: "Race director" }, adminListOrganizerClaims: {}, adminDecideOrganizerClaim: { id: "oc-seed-1", status: "approved" },
  getHealth: {}, recordEvent: { name: "page_viewed", sessionId: "s1", props: { route: "/" } }, runDailyJobs: {}, dispatchOutbox: {},
};

/** Documented, expected non-ok results with these golden inputs (ids that only exist when the engine reports them). */
const EXPECT_ERROR: Partial<Record<OperationName, string>> = { adminResolveDuplicate: "NOT_FOUND", adminResolveConflict: "NOT_FOUND", deletePreset: undefined };

function roleFor(op: OperationName): Role {
  const roles = OPERATIONS[op].roles;
  for (const r of ["anon", "charity_owner", "moderator", "admin", "service"] as Role[]) if (roles.includes(r)) return r;
  return "admin";
}

describe("FixtureRepo smoke: every operation", () => {
  it("has a golden case for every OperationName (tripwire)", () => {
    expect(Object.keys(CASES).sort()).toEqual(Object.keys(OPERATIONS).sort());
  });
  for (const op of Object.keys(CASES) as OperationName[]) {
    it(`${op} as ${roleFor(op)}`, async () => {
      const r = await as(roleFor(op), op, CASES[op]);
      const want = EXPECT_ERROR[op];
      if (want) { expect(r.ok).toBe(false); if (!r.ok) expect(r.error.code).toBe(want); }
      else expect(r.ok, JSON.stringify(r)).toBe(true);
      if (r.ok && OPERATIONS[op].kind === "write") expect(r.meta?.simulated).toBe(true);
    });
  }
});

describe("public reads", () => {
  it("search honours filters; stale hidden by default; roster-only never counted as available", async () => {
    const all = await as("anon", "searchListings", { limit: 50 });
    expect(all.ok && all.data.items.some((i) => i.id === GOLDEN.staleHidden)).toBe(false);
    const stale = await as("anon", "searchListings", { includeStale: true, limit: 50 });
    expect(stale.ok && stale.data.items.some((i) => i.id === GOLDEN.staleHidden)).toBe(true);
    const avail = await as("anon", "searchListings", { availableOnly: true, limit: 50 });
    expect(avail.ok && avail.data.items.some((i) => i.listingKind === "official_roster_only")).toBe(false);
  });
  it("getListing: 404 for unknown; detail for golden", async () => {
    const nf = await as("anon", "getListing", { slug: "nope" });
    expect(nf.ok === false && nf.error.code).toBe("NOT_FOUND");
    const d = await as("anon", "getListing", { slug: GOLDEN.rosterUnknown });
    expect(d.ok && d.data.application.applyAllowed).toBe(false);
  });
  it("getFeedListings excludes demo rows", async () => {
    const r = await as("anon", "getFeedListings", {});
    expect(r.ok && r.data).toEqual([]);
  });
});

describe("enumeration safety", () => {
  it("createAlert answers with the same shape for known and unknown emails; unsubscribe is shape-stable", async () => {
    const a = await as("anon", "createAlert", CASES.createAlert);
    const b = await as("anon", "createAlert", { ...(CASES.createAlert as object), email: "someone.else@example.com" });
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) { expect(Object.keys(a.data).sort()).toEqual(Object.keys(b.data).sort()); expect(a.data.confirmationSent).toBe(true); expect(b.data.confirmationSent).toBe(true); }
    const u1 = await as("anon", "unsubscribeAlert", { token: alertTokenFor("al-known") });
    const u2 = await as("anon", "unsubscribeAlert", { token: "totally-unknown-token-value" });
    expect(u1.ok && u2.ok && JSON.stringify(u1.data) === JSON.stringify(u2.data)).toBe(true);
  });
  it("confirm tokens only work for the documented format and existing listings", async () => {
    for (const token of ["random-token-value-123456", confirmTokenFor("no-such-listing"), "confirm-bad", alertTokenFor("al-1")]) {
      const r = await as("anon", "confirmListingByToken", { token: token.padEnd(16, "x"), status: "filled" });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(["NOT_FOUND", "VALIDATION"]).toContain(r.error.code);
    }
  });
});

describe("charity ownership (charity_owner owns ch-01 only)", () => {
  const ds = buildDataset();
  const owner = (id: string) => ds.programs.find((p) => p.id === ds.listings.find((l) => l.id === id)!.programId)!.charityId;
  const FOREIGN = GOLDEN.currencyUsd; // belongs to ch-02
  it("fixtures sanity", () => { expect(owner(LID)).toBe("ch-01"); expect(owner(FOREIGN)).toBe("ch-02"); });

  it("listMyListings only returns ch-01 rows", async () => {
    const r = await as("charity_owner", "listMyListings", { limit: 50 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.items.length).toBeGreaterThan(0);
      for (const row of r.data.items) expect(owner(row.id)).toBe("ch-01");
      expect(r.data.items.some((i) => i.id === FOREIGN)).toBe(false);
    }
  });
  for (const [op, input] of [
    ["getMyListing", { id: FOREIGN }], ["updateListing", { id: FOREIGN, patch: { coaching: true } }],
    ["setListingStatus", { id: FOREIGN, action: "filled" }], ["deleteListing", { id: FOREIGN }],
  ] as [OperationName, unknown][]) {
    it(`${op} on another charity's listing is FORBIDDEN`, async () => {
      for (const role of ["charity_owner"] as Role[]) {
        const r = await as(role, op, input);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(["FORBIDDEN", "NOT_FOUND"]).toContain(r.error.code);
      }
    });
    it(`${op} on a missing listing is NOT_FOUND`, async () => {
      const r = await as("charity_owner", op, { ...(input as object), id: "does-not-exist" });
      expect(r.ok === false && r.error.code).toBe("NOT_FOUND");
    });
  }
  it("a foreign listing's status is NOT changed by a rejected setListingStatus", async () => {
    await as("charity_owner", "setListingStatus", { id: FOREIGN, action: "filled" });
    const d = await as("anon", "getListing", { slug: "gold-currency-usd" });
    expect(d.ok && d.data.applicationStatus).toBe("accepting");
  });
  it("inquiries only include own listings; unknown inquiry id is NOT_FOUND", async () => {
    await as("anon", "createInquiry", { ...(CASES.createInquiry as object), listingId: FOREIGN });
    await as("anon", "createInquiry", { ...(CASES.createInquiry as object), listingId: LID });
    const r = await as("charity_owner", "listInquiries", {});
    expect(r.ok).toBe(true);
    if (r.ok) { for (const i of r.data.items) expect(owner(i.listingId)).toBe("ch-01"); expect(r.data.items.some((i) => i.listingId === LID)).toBe(true); }
    const u = await as("charity_owner", "updateInquiryStatus", { id: "inq-unknown", status: "contacted" });
    expect(u.ok === false && u.error.code).toBe("NOT_FOUND");
  });
  it("owner can manage own listing; a member cannot delete or invite", async () => {
    expect((await as("charity_owner", "getMyListing", { id: LID })).ok).toBe(true);
    expect((await as("charity_member", "deleteListing", { id: LID })).ok).toBe(false);
    expect((await as("charity_member", "inviteMember", { email: "m@example.com", role: "charity_member" })).ok).toBe(false);
  });
  it("createListing rejects an unknown event with field errors", async () => {
    const r = await as("charity_owner", "createListing", { ...(CASES.createListing as object), eventId: "ev-nope" });
    expect(r.ok === false && r.error.code).toBe("VALIDATION");
  });
  it("admin (staff override) may open any charity's listing", async () => {
    expect((await as("admin", "getMyListing", { id: FOREIGN })).ok).toBe(true);
  });
});

describe("overlay persistence journeys", () => {
  it("confirmListingByToken freshens the listing and shows up in audit", async () => {
    const before = await as("anon", "getListing", { slug: GOLDEN.staleHidden });
    expect(before.ok && before.data.trust.freshnessStatus).toBe("stale");
    const c = await as("anon", "confirmListingByToken", { token: confirmTokenFor(GOLDEN.staleHidden), status: "still_accepting", inventoryLevel: "limited" });
    expect(c.ok && c.data).toEqual({ listingId: GOLDEN.staleHidden, applicationStatus: "accepting" });
    const after = await as("anon", "getListing", { slug: GOLDEN.staleHidden });
    expect(after.ok).toBe(true);
    if (after.ok && before.ok) {
      expect(after.data.trust.lastConfirmedAt).toBe(FIXTURE_NOW);
      expect(after.data.trust.lastConfirmedAt).not.toBe(before.data.trust.lastConfirmedAt);
      expect(after.data.trust.freshnessStatus).toBe("fresh");
      expect(after.data.trust.verificationStatus).toBe("charity_confirmed");
      expect(after.data.inventoryLevel).toBe("limited");
    }
    const search = await as("anon", "searchListings", { limit: 50 });
    expect(search.ok && search.data.items.some((i) => i.id === GOLDEN.staleHidden)).toBe(true); // no longer stale-hidden
    const audit = await as("admin", "adminListAudit", { limit: 50 });
    expect(audit.ok && audit.data.items.some((a) => a.action === "listing.confirmed" && a.target === GOLDEN.staleHidden)).toBe(true);
    const mine = await as("charity_owner", "listMyListings", { limit: 50 });
    expect(mine.ok && mine.data.items.find((i) => i.id === GOLDEN.staleHidden)?.decisionTrace.join(" ")).toContain("charity confirmation");
  });
  it("charity marking a listing filled changes the public status", async () => {
    await as("charity_owner", "setListingStatus", { id: LID, action: "filled" });
    const d = await as("anon", "getListing", { slug: LID });
    expect(d.ok && d.data.applicationStatus).toBe("filled");
    const o = await as("anon", "recordOutbound", { listingId: LID });
    expect(o.ok).toBe(false); // apply is blocked for a filled listing
  });
  it("report -> admin queue -> resolve", async () => {
    const r = await as("anon", "reportListing", { listingId: LID, reason: "already_full", details: "Seems full" });
    expect(r.ok).toBe(true);
    const id = r.ok ? r.data.id : "";
    const q = await as("moderator", "adminListReports", { status: "open", limit: 50 });
    expect(q.ok && q.data.items.some((x) => x.id === id && x.listingSlug === LID)).toBe(true);
    expect((await as("moderator", "adminResolveReport", { id, status: "resolved" })).ok).toBe(true);
    const open = await as("moderator", "adminListReports", { status: "open", limit: 50 });
    expect(open.ok && open.data.items.some((x) => x.id === id)).toBe(false);
    const done = await as("moderator", "adminListReports", { status: "resolved", limit: 50 });
    expect(done.ok && done.data.items.some((x) => x.id === id)).toBe(true);
    expect((await as("moderator", "adminResolveReport", { id: "rp-missing", status: "resolved" })).ok).toBe(false);
  });
  it("moderation: hide removes from public, unhide restores", async () => {
    await as("moderator", "adminModerateListing", { id: LID, action: "hide" });
    const gone = await as("anon", "getListing", { slug: LID });
    expect(gone.ok === false && gone.error.code).toBe("NOT_FOUND");
    const adminRows = await as("moderator", "adminListListings", { limit: 50 });
    expect(adminRows.ok).toBe(true);
    await as("moderator", "adminModerateListing", { id: LID, action: "unhide" });
    expect((await as("anon", "getListing", { slug: LID })).ok).toBe(true);
  });
  it("admin verify charity is reflected in adminListCharities", async () => {
    await as("admin", "adminVerifyCharity", { charityId: "ch-04", identityVerified: true, officialPartnerVerified: true, verification: "rejected" });
    const r = await as("admin", "adminListCharities", { status: "rejected", limit: 50 });
    expect(r.ok && r.data.items.map((c) => c.slug)).toContain("demo-charity-delta");
  });
  it("claim shows up as a pending charity; organizer claim can be decided", async () => {
    await as("anon", "claimCharity", CASES.claimCharity);
    const r = await as("moderator", "adminListCharities", { status: "pending", limit: 50 });
    expect(r.ok && r.data.items.some((c) => c.name === "Demo Charity Omega")).toBe(true);
    const oc = await as("anon", "organizerClaim", CASES.organizerClaim);
    const id = oc.ok ? oc.data.id : "";
    expect((await as("admin", "adminDecideOrganizerClaim", { id, status: "approved" })).ok).toBe(true);
    const list = await as("moderator", "adminListOrganizerClaims", {});
    expect(list.ok && list.data.find((c) => c.id === id)?.status).toBe("approved");
    expect((await as("admin", "adminDecideOrganizerClaim", { id: "oc-missing", status: "approved" })).ok).toBe(false);
  });
  it("saved listings + presets + signals + outcomes round-trip and delete-my-data clears them", async () => {
    await as("anon", "saveListing", { listingId: LID });
    await as("anon", "saveListing", { listingId: LID });
    await as("anon", "saveListing", { listingId: "no-such" }).then((r) => expect(r.ok).toBe(false));
    const saved = await as("anon", "listSavedListings", {});
    expect(saved.ok && saved.data.map((s) => s.id)).toEqual([LID]);
    const p = await as("anon", "savePreset", { name: "Health", query: { cause: ["health"], availableOnly: false } });
    expect(p.ok && p.data.query).toEqual({ cause: ["health"] });
    const presets = await as("anon", "listPresets", {});
    expect(presets.ok && presets.data).toHaveLength(1);
    await as("anon", "postSignal", { listingId: LID, signal: "looks_open" });
    const d = await as("anon", "getListing", { slug: LID });
    expect(d.ok && d.data.communitySignals.looksOpen).toBe(1);
    await as("anon", "reportOutcome", { listingId: LID, outcome: "accepted" });
    const exp = await as("anon", "exportMyData", { token: tok });
    expect(exp.ok && exp.data.outcomes.map((o) => o.outcome)).toEqual(["accepted"]);
    await as("anon", "unsaveListing", { listingId: LID });
    expect((await as("anon", "listSavedListings", {})).ok).toBe(true);
    await as("anon", "deleteMyData", { token: tok });
    const after = await as("anon", "listPresets", {});
    expect(after.ok && after.data).toHaveLength(0);
  });
  it("alert lifecycle: create -> confirm via demo token -> prefs show confirmed -> unsubscribe", async () => {
    const c = await as("anon", "createAlert", CASES.createAlert);
    const id = c.ok ? c.data.id : "";
    const token = alertTokenFor(id);
    expect((await as("anon", "getAlertPrefs", { token })).ok && true).toBe(true);
    const p0 = await as("anon", "getAlertPrefs", { token });
    expect(p0.ok && p0.data.confirmedAt).toBeUndefined();
    expect((await as("anon", "confirmAlert", { token })).ok).toBe(true);
    const p1 = await as("anon", "getAlertPrefs", { token });
    expect(p1.ok && p1.data.confirmedAt).toBe(FIXTURE_NOW);
    await as("anon", "unsubscribeAlert", { token });
    const p2 = await as("anon", "getAlertPrefs", { token });
    expect(p2.ok && p2.data.confirmedAt).toBeUndefined();
    const bad = await as("anon", "confirmAlert", { token: "this-is-not-a-valid-token" });
    expect(bad.ok === false && bad.error.code).toBe("NOT_FOUND");
  });
  it("the overlay stays bounded under many writes", async () => {
    for (let i = 0; i < 30; i++) await as("anon", "reportListing", { listingId: LID, reason: "stale" });
    const { readOverlay, encodeOverlay } = await import("@/lib/server/overlay");
    const o = await readOverlay();
    expect(encodeOverlay(o).length).toBeLessThanOrEqual(3500);
  });
});

describe("misc ops", () => {
  it("extractFromUrl: .example host returns fields in demo; other hosts fail closed with a failed extraction", async () => {
    const ok1 = await as("charity_owner", "extractFromUrl", { url: "https://demo-charity-alpha.example/run" });
    expect(ok1.ok && ok1.data.status).toBe("pending_review");
    const bad = await as("moderator", "extractFromUrl", { url: "https://www.nyrr.org/" });
    expect(bad.ok && bad.data.status).toBe("failed");
  });
  it("adminPreviewEmail rejects unknown templates; recordEvent never errors on unknown events", async () => {
    expect((await as("moderator", "adminPreviewEmail", { template: "nope" })).ok).toBe(false);
    expect((await as("anon", "recordEvent", { name: "made_up_event", sessionId: "s", props: { a: 1 } })).ok).toBe(true);
  });
  it("import staging flags row errors and commit count follows valid rows", async () => {
    const s = await as("charity_owner", "stageImport", CASES.stageImport);
    expect(s.ok).toBe(true);
    if (s.ok) {
      expect(s.data.rows).toHaveLength(2);
      expect(s.data.rows[1].errors.length).toBeGreaterThan(0);
      const c = await as("charity_owner", "commitImport", { id: s.data.id });
      expect(c.ok && c.data.created).toBe(1);
    }
  });
});
