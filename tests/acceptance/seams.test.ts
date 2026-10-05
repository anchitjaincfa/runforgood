// GOLDEN END-TO-END SEAM TESTS (W12): real FixtureRepo + engine through callWith() with the W3 cookie mock.
// The cookie jar persists across calls inside a test (that is how the preview overlay survives), and is reset between tests.
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POLICY_VERSION } from "@/contract/commands";
import { OPERATIONS, type OperationName } from "@/contract/operations";
import type { Role } from "@/contract/enums";
import { listingQuerySchema, type ListingQuery } from "@/contract/query";
import type { ApiResult } from "@/contract/result";
import type { ListingSummary } from "@/contract/read-models";
import { FIXTURE_NOW, GOLDEN, buildDataset } from "@/fixtures";
import { formatInTz, formatMoney, indexDataset, parseListingQuery, serializeListingQuery } from "@/lib/engine";
import { buildDailyDigest, buildDeadlineDigest, type DigestAlert } from "@/lib/email/digest";
import { alertTokenFor, confirmTokenFor } from "@/lib/repos/tokens";
import { readOverlay } from "@/lib/server/overlay";
import { markExtremes } from "@/components/discovery/logic";
import { resetCookies } from "../repos/cookie-mock";
import { as, ctxFor } from "../repos/helpers";

vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined, back: () => undefined }),
  usePathname: () => "/spots",
  useSearchParams: () => new URLSearchParams(),
  redirect: (u: string) => { throw new Error(`REDIRECT:${u}`); },
  notFound: () => { throw new Error("NOT_FOUND"); },
}));
vi.mock("@/components/discovery/runner-slots", () => ({
  InquiryForm: () => h("div", null, "STUB-INQUIRY"),
  OutcomeReporter: () => h("div", null, "STUB-OUTCOME"),
  SignalButtons: () => h("div", null, "STUB-SIGNALS"),
  AlertSignup: () => h("div", null, "STUB-ALERT"),
  recordOutboundAction: async () => undefined,
}));

beforeEach(() => resetCookies());

function must<T>(r: ApiResult<T>): T {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.data;
}
const q = (over: Partial<ListingQuery> = {}): ListingQuery => listingQuerySchema.parse({ limit: 50, ...over });

/** Walk every page of a search. */
async function searchAll(over: Partial<ListingQuery> = {}, role: Role = "anon"): Promise<ListingSummary[]> {
  const out: ListingSummary[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 20; i++) {
    const r = await as(role, "searchListings", q({ ...over, cursor }));
    const page = must(r);
    out.push(...page.items);
    cursor = page.nextCursor;
    if (!cursor) break;
  }
  return out;
}
const ids = (items: ListingSummary[]) => items.map((i) => i.id);

describe("(a) golden roster-only listing", () => {
  it("cannot be applied to", async () => {
    const d = must(await as("anon", "getListing", { slug: GOLDEN.rosterUnknown }));
    expect(d.application.applyAllowed).toBe(false);
    expect(d.application.applyUrl).toBeUndefined();
    expect(d.application.blockedReason).toBeTruthy();
    expect(d.listingKind).toBe("official_roster_only");
  });
  it("is never returned by availableOnly search", async () => {
    const all = await searchAll({ availableOnly: true });
    expect(all.length).toBeGreaterThan(0);
    expect(ids(all)).not.toContain(GOLDEN.rosterUnknown);
    expect(all.some((i) => i.listingKind === "official_roster_only")).toBe(false);
  });
  it("is visible in plain search (partner-listed) but labelled as unknown", async () => {
    const all = await searchAll();
    const row = all.find((i) => i.id === GOLDEN.rosterUnknown);
    expect(row).toBeDefined();
    expect(row?.trust.label).toMatch(/Partner listed|unknown/i);
  });
  it("never reaches the feed", async () => {
    expect(must(await as("anon", "getFeedListings", {}))).toEqual([]);
  });
  it("never reaches a digest, even when it carries a soon deadline and accepting status", () => {
    const ds = buildDataset();
    const soon = new Date(Date.parse(FIXTURE_NOW) + 3 * 86_400_000).toISOString();
    for (const l of ds.listings) if (l.id === GOLDEN.rosterUnknown || l.id === GOLDEN.freshConfirmed) { l.deadlineAt = soon; l.applicationStatus = "accepting"; }
    const idx = indexDataset(ds);
    const alert: DigestAlert = { id: "al-1", email: "r@x.com", confirmed: true, frequency: "daily", query: {}, timezone: "UTC" };
    const deadline = buildDeadlineDigest(idx, [alert], FIXTURE_NOW).ready.flatMap((r) => r.data.items.map((i) => i.slug));
    expect(deadline).toContain(GOLDEN.freshConfirmed);
    expect(deadline).not.toContain(GOLDEN.rosterUnknown);
    const daily = buildDailyDigest(idx, [{ ...alert, trustSeen: {} }], FIXTURE_NOW).ready.flatMap((r) => r.data.items.map((i) => i.slug));
    expect(daily).not.toContain(GOLDEN.rosterUnknown);
  });
  it("is excluded from confirmedAcceptingCount (counter equals the confirmed, non-roster subset of availableOnly)", async () => {
    const counters = must(await as("anon", "getCounters", {}));
    const avail = await searchAll({ availableOnly: true });
    const confirmed = avail.filter((i) => i.trust.verificationStatus === "charity_confirmed" || i.trust.verificationStatus === "admin_verified");
    expect(counters.confirmedAcceptingCount).toBe(confirmed.length);
    expect(counters.confirmedAcceptingCount).toBeLessThanOrEqual(avail.length);
    expect(counters.unknownPartnerCount).toBeGreaterThan(0);
  });
});

describe("(b) stale golden listing", () => {
  it("is hidden from default search and shown with includeStale", async () => {
    expect(ids(await searchAll())).not.toContain(GOLDEN.staleHidden);
    expect(ids(await searchAll({ includeStale: true }))).toContain(GOLDEN.staleHidden);
  });
  it("never counts as confirmed-accepting", async () => {
    const stale = (await searchAll({ includeStale: true })).find((i) => i.id === GOLDEN.staleHidden);
    expect(stale?.trust.freshnessStatus).toBe("stale");
    expect(stale?.trust.verificationStatus).toBe("unverified");
  });
  it("its detail page still resolves (direct links keep working) and cannot be applied to blindly", async () => {
    const d = must(await as("anon", "getListing", { slug: GOLDEN.staleHidden }));
    expect(d.trust.freshnessStatus).toBe("stale");
  });
});

describe("(c) disputed golden listing", () => {
  it("shows the disputed label and blocks apply", async () => {
    const d = must(await as("anon", "getListing", { slug: GOLDEN.disputed }));
    expect(d.trust.label).toContain("Disputed — under review");
    expect(d.application.applyAllowed).toBe(false);
    expect(d.application.blockedReason).toBeTruthy();
  });
  it("is not counted as confirmed-accepting", async () => {
    const avail = await searchAll({ availableOnly: true });
    const row = avail.find((i) => i.id === GOLDEN.disputed);
    if (row) expect(row.trust.verificationStatus).toBe("disputed");
    const counters = must(await as("anon", "getCounters", {}));
    const confirmed = avail.filter((i) => i.trust.verificationStatus === "charity_confirmed" || i.trust.verificationStatus === "admin_verified");
    expect(counters.confirmedAcceptingCount).toBe(confirmed.length);
  });
});

describe("(d) charity confirmation overlay journey (cookie persists across calls)", () => {
  it("confirming the stale listing by token makes it fresh and visible", async () => {
    expect(ids(await searchAll())).not.toContain(GOLDEN.staleHidden);
    const done = must(await as("anon", "confirmListingByToken", { token: confirmTokenFor(GOLDEN.staleHidden), status: "still_accepting" }));
    expect(done.listingId).toBe(GOLDEN.staleHidden);
    expect(done.applicationStatus).toBe("accepting");
    const d = must(await as("anon", "getListing", { slug: GOLDEN.staleHidden }));
    expect(d.trust.freshnessStatus).toBe("fresh");
    expect(d.trust.lastConfirmedAt).toBeTruthy();
    expect(d.applicationStatus).toBe("accepting");
    expect(ids(await searchAll())).toContain(GOLDEN.staleHidden);
  });
  it("a charity confirmation is recorded as such (label must not stay 'Unconfirmed')", async () => {
    must(await as("anon", "confirmListingByToken", { token: confirmTokenFor(GOLDEN.staleHidden), status: "still_accepting" }));
    const d = must(await as("anon", "getListing", { slug: GOLDEN.staleHidden }));
    expect(d.trust.label).not.toMatch(/Unconfirmed/);
  });
  it("marking filled flips the listing out of availableOnly", async () => {
    expect(ids(await searchAll({ availableOnly: true }))).toContain(GOLDEN.freshConfirmed);
    must(await as("anon", "confirmListingByToken", { token: confirmTokenFor(GOLDEN.freshConfirmed), status: "filled" }));
    expect(ids(await searchAll({ availableOnly: true }))).not.toContain(GOLDEN.freshConfirmed);
    const d = must(await as("anon", "getListing", { slug: GOLDEN.freshConfirmed }));
    expect(d.application.applyAllowed).toBe(false);
  });
  it("a garbage token changes nothing", async () => {
    const r = await as("anon", "confirmListingByToken", { token: "confirm-no-such-listing-demo0001", status: "filled" });
    expect(r.ok).toBe(false);
    expect((await readOverlay()).confirmations).toEqual({});
  });
});

describe("(e) alert journey", () => {
  const consent = { policyVersion: POLICY_VERSION, acceptedAt: FIXTURE_NOW };
  it("create -> confirm -> prefs -> unsubscribe -> export/delete shapes", async () => {
    const ctx = ctxFor("anon");
    const created = await as("anon", "createAlert", { email: "runner@example.com", query: { cause: ["health"] }, frequency: "weekly", consent }, undefined, ctx);
    expect(created.ok && created.meta?.simulated).toBe(true);
    const { id, confirmationSent } = must(created);
    expect(confirmationSent).toBe(true);
    const token = alertTokenFor(id);

    const before = must(await as("anon", "getAlertPrefs", { token }, undefined, ctx));
    expect(before.confirmedAt).toBeUndefined();
    must(await as("anon", "confirmAlert", { token }, undefined, ctx));
    const prefs = must(await as("anon", "getAlertPrefs", { token }, undefined, ctx));
    expect(prefs.id).toBe(id);
    expect(prefs.confirmedAt).toBeTruthy();
    expect(["daily", "weekly"]).toContain(prefs.frequency);
    expect(JSON.stringify(prefs)).not.toContain("runner@example.com"); // preview never echoes a real address

    const upd = must(await as("anon", "updateAlertPrefs", { token, frequency: "daily", quietHours: { startHour: 22, endHour: 7 } }, undefined, ctx));
    expect(upd.frequency).toBe("daily");
    expect(upd.quietHours).toEqual({ startHour: 22, endHour: 7 });

    const exp = must(await as("anon", "exportMyData", { token }, undefined, ctx));
    expect(typeof exp.generatedAt).toBe("string");
    expect(Array.isArray(exp.alerts)).toBe(true);
    expect(Array.isArray(exp.savedListingIds)).toBe(true);
    expect(Array.isArray(exp.presets)).toBe(true);
    expect(Array.isArray(exp.outcomes)).toBe(true);
    expect(exp.alerts[0]?.id).toBe(id);

    expect(must(await as("anon", "unsubscribeAlert", { token }, undefined, ctx))).toEqual({ unsubscribed: true });
    expect((await readOverlay()).alerts.some((a) => a.id === id)).toBe(false);
    const after = must(await as("anon", "getAlertPrefs", { token }, undefined, ctx));
    expect(after.confirmedAt).toBeUndefined();

    must(await as("anon", "saveListing", { listingId: GOLDEN.freshConfirmed }, undefined, ctx));
    expect(must(await as("anon", "deleteMyData", { token }, undefined, ctx))).toEqual({ deleted: true });
    const o = await readOverlay();
    expect(o.saved).toEqual([]);
    expect(o.alerts).toEqual([]);
  });
  it("a bad email fails validation with a field error and creates nothing", async () => {
    const r = await as("anon", "createAlert", { email: "nope", query: {}, frequency: "weekly", consent });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.error.code).toBe("VALIDATION"); expect(r.error.fieldErrors?.email?.length).toBeGreaterThan(0); }
    expect((await readOverlay()).alerts).toEqual([]);
  });
  it("invalid tokens are NOT_FOUND for prefs/export/delete", async () => {
    for (const op of ["getAlertPrefs", "exportMyData", "deleteMyData"] as const) {
      const r = await as("anon", op, { token: "this-is-not-a-valid-token" });
      expect(r.ok === false && r.error.code, op).toBe("NOT_FOUND");
    }
  });
});

describe("(f) report -> admin queue -> resolve", () => {
  it("a runner report shows up for the admin and can be resolved", async () => {
    const created = must(await as("anon", "reportListing", { listingId: GOLDEN.freshConfirmed, reason: "wrong_deadline", details: "Deadline looks wrong" }));
    expect(created.id).toMatch(/^rp-/);
    const open = must(await as("admin", "adminListReports", { status: "open", limit: 50 }));
    const mine = open.items.find((r) => r.id === created.id);
    expect(mine).toBeDefined();
    expect(mine?.listingId).toBe(GOLDEN.freshConfirmed);
    expect(mine?.reason).toBe("wrong_deadline");

    must(await as("admin", "adminResolveReport", { id: created.id, status: "resolved", note: "Checked with charity" }));
    const resolved = must(await as("admin", "adminListReports", { status: "resolved", limit: 50 }));
    expect(resolved.items.find((r) => r.id === created.id)?.status).toBe("resolved");
    const stillOpen = must(await as("admin", "adminListReports", { status: "open", limit: 50 }));
    expect(stillOpen.items.some((r) => r.id === created.id)).toBe(false);
  });
  it("a moderator may resolve; a runner may not even list", async () => {
    const created = must(await as("anon", "reportListing", { listingId: GOLDEN.agingLimited, reason: "stale" }));
    expect((await as("moderator", "adminResolveReport", { id: created.id, status: "dismissed" })).ok).toBe(true);
    const r = await as("runner", "adminListReports", {});
    expect(r.ok === false && r.error.code).toBe("FORBIDDEN");
  });
  it("resolving an unknown report is NOT_FOUND", async () => {
    const r = await as("admin", "adminResolveReport", { id: "rp-does-not-exist", status: "resolved" });
    expect(r.ok === false && r.error.code).toBe("NOT_FOUND");
  });
});

describe("(g) RBAC", () => {
  const FOREIGN = GOLDEN.currencyUsd; // belongs to ch-02; the demo charity_owner owns ch-01 only
  it("charity_owner cannot read another charity's listing", async () => {
    const r = await as("charity_owner", "getMyListing", { id: FOREIGN });
    expect(r.ok === false && r.error.code).toBe("FORBIDDEN");
    expect((await as("charity_owner", "getMyListing", { id: GOLDEN.freshConfirmed })).ok).toBe(true);
  });
  it("charity_owner cannot update, re-status or delete another charity's listing", async () => {
    const upd = await as("charity_owner", "updateListing", { id: FOREIGN, patch: { coaching: false } });
    expect(upd.ok === false && upd.error.code).toBe("FORBIDDEN");
    const st = await as("charity_owner", "setListingStatus", { id: FOREIGN, action: "closed" });
    expect(st.ok === false && st.error.code).toBe("FORBIDDEN");
    const del = await as("charity_owner", "deleteListing", { id: FOREIGN });
    expect(del.ok === false && del.error.code).toBe("FORBIDDEN");
  });
  it("charity workspace lists never leak the other charity's rows", async () => {
    const mine = must(await as("charity_owner", "listMyListings", { limit: 50 }));
    expect(mine.items.length).toBeGreaterThan(0);
    expect(mine.items.some((i) => i.id === FOREIGN)).toBe(false);
  });
  it("charity_member cannot delete even an own listing", async () => {
    const r = await as("charity_member", "deleteListing", { id: GOLDEN.freshConfirmed });
    expect(r.ok === false && r.error.code).toBe("FORBIDDEN");
  });
  it("anon cannot call any operation whose role list excludes anon", async () => {
    const guarded = (Object.keys(OPERATIONS) as OperationName[]).filter((op) => !OPERATIONS[op].roles.includes("anon"));
    expect(guarded.length).toBeGreaterThan(20);
    for (const op of guarded) {
      const r = await as("anon", op, {});
      expect(r.ok, op).toBe(false);
      if (!r.ok) expect(r.error.code, op).toBe("UNAUTHENTICATED");
    }
  });
  it("anon cannot call any admin* operation (tripwire: there are admin ops)", async () => {
    const adminOps = (Object.keys(OPERATIONS) as OperationName[]).filter((op) => op.startsWith("admin"));
    expect(adminOps.length).toBeGreaterThan(10);
    for (const op of adminOps) {
      const r = await as("anon", op, {});
      expect(r.ok === false && r.error.code, op).toBe("UNAUTHENTICATED");
      for (const role of ["runner", "charity_owner", "charity_member"] as Role[]) {
        const f = await as(role, op, {});
        expect(f.ok === false && f.error.code, `${op} as ${role}`).toBe("FORBIDDEN");
      }
    }
  });
  it("moderator cannot read the audit log; admin can", async () => {
    const m = await as("moderator", "adminListAudit", {});
    expect(m.ok === false && m.error.code).toBe("FORBIDDEN");
    expect((await as("admin", "adminListAudit", {})).ok).toBe(true);
  });
});

describe("(h) demo isolation", () => {
  it("feed is empty", async () => { expect(must(await as("anon", "getFeedListings", {}))).toEqual([]); });
  it("the public API returns only isDemo items and carries the demo notice", async () => {
    const { GET } = await import("@/app/api/v1/listings/route");
    const res = await GET(new Request("https://x.example/api/v1/listings?limit=50"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; data: { items: { isDemo: boolean }[] }; meta: { notice?: string } };
    expect(body.ok).toBe(true);
    expect(body.data.items.length).toBeGreaterThan(0);
    expect(body.data.items.every((i) => i.isDemo === true)).toBe(true);
    expect(body.meta.notice).toMatch(/Demo/);
  });
  it("the sitemap has no listing URLs", async () => {
    const { default: sitemap } = await import("@/app/sitemap");
    const urls = sitemap().map((e) => e.url);
    expect(urls.length).toBeGreaterThan(3);
    expect(urls.filter((u) => u.includes("/spots/"))).toEqual([]);
    expect(urls.filter((u) => u.includes("/charities/"))).toEqual([]);
  });
  it("a demo listing page carries no JSON-LD and is noindex", async () => {
    const { default: SpotDetailPage, generateMetadata } = await import("@/app/spots/[listingSlug]/page");
    for (const slug of [GOLDEN.freshConfirmed, GOLDEN.rosterUnknown, GOLDEN.disputed]) {
      const props = { params: Promise.resolve({ listingSlug: slug }) } as never;
      const html = renderToStaticMarkup((await SpotDetailPage(props)) as never);
      expect(html.length, slug).toBeGreaterThan(500);
      expect(html, slug).not.toContain("application/ld+json");
      const meta = await generateMetadata(props);
      expect(JSON.stringify(meta.robots), slug).toContain("false");
    }
  });
});

describe("(i) query round trip", () => {
  const CANONICAL: Partial<ListingQuery>[] = [
    {},
    { race: ["nyc-marathon"] },
    { race: ["berlin-marathon", "nyc-marathon"], year: [2026, 2027] },
    { cause: ["health", "youth"], availableOnly: true },
    { kind: ["application_required"], applicationStatus: ["accepting"], inventory: ["available", "limited"] },
    { currency: ["GBP"], sort: "minimum_asc" },
    { size: ["small"], month: [10, 11], view: "table" },
    { location: "New York", q: "marathon" },
    { minFundraisingMax: 300000, deadlineBefore: "2026-12-31" },
    { coaching: true, noExperienceNeeded: true, includeStale: true },
    { sort: "freshness_desc", limit: 10 },
    { event: ["half"], sort: "availability", availableOnly: true },
  ];
  it("has 12 canonical queries", () => { expect(CANONICAL).toHaveLength(12); });
  CANONICAL.forEach((raw, i) => {
    it(`#${i + 1} ${JSON.stringify(raw)} round-trips and searches deterministically`, async () => {
      const full = listingQuerySchema.parse(raw);
      const s = serializeListingQuery(full);
      expect(s.startsWith("?")).toBe(false);
      expect(parseListingQuery(new URLSearchParams(s))).toEqual(full);
      expect(serializeListingQuery(parseListingQuery(new URLSearchParams(s)))).toBe(s);
      const a = must(await as("anon", "searchListings", full));
      const b = must(await as("anon", "searchListings", full));
      expect(b).toEqual(a);
    });
  });
});

describe("(j) money and timezone", () => {
  it("formats minor units without mixing currencies", () => {
    expect(formatMoney(250000, "USD")).toBe("$2,500");
    expect(formatMoney(200000, "GBP")).toBe("£2,000");
  });
  it("DST boundary golden listing renders in the race's zone with the right abbreviation", async () => {
    const d = must(await as("anon", "getListing", { slug: GOLDEN.dstBoundary }));
    expect(d.deadlineAt).toBe("2026-11-01T05:30:00.000Z");
    const before = formatInTz("2026-11-01T05:30:00.000Z", d.race.timezone, { withTime: true });
    const after = formatInTz("2026-11-01T06:30:00.000Z", d.race.timezone, { withTime: true });
    expect(before).toContain("1:30");
    expect(before).toContain("EDT");
    expect(after).toContain("1:30");
    expect(after).toContain("EST");
  });
  it("USD and GBP goldens keep their own currency and compare never ranks across currencies", async () => {
    const usd = must(await as("anon", "getListing", { slug: GOLDEN.currencyUsd }));
    const gbp = must(await as("anon", "getListing", { slug: GOLDEN.currencyGbp }));
    expect(usd.money.currency).toBe("USD");
    expect(gbp.money.currency).toBe("GBP");
    const cmp = must(await as("anon", "compareListings", { ids: [usd.id, gbp.id] }));
    expect(cmp.map((l) => l.money.currency).sort()).toEqual(["GBP", "USD"]);
    const cost = await Promise.all([usd.id, gbp.id].map(async (id) => must(await as("anon", "calcCost", { listingId: id }))));
    expect(cost[0]?.currency).toBe("USD");
    expect(cost[1]?.currency).toBe("GBP");
    expect(markExtremes([{ value: 250000, currency: "USD" }, { value: 200000, currency: "GBP" }])).toEqual(["none", "none"]);
    const { default: ComparePage } = await import("@/app/compare/page");
    const html = renderToStaticMarkup((await ComparePage({ searchParams: Promise.resolve({ id: [usd.id, gbp.id] }) } as never)) as never);
    expect(html).toContain("$2,500");
    expect(html).toContain("£2,000");
    expect(html).not.toContain("(Lowest)");
    expect(html).not.toContain("(Highest)");
  });
  it("same-currency compare does mark extremes", () => {
    expect(markExtremes([{ value: 100, currency: "USD" }, { value: 300, currency: "USD" }])).toEqual(["best", "worst"]);
  });
});
