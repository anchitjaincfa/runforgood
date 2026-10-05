import { describe, expect, it } from "vitest";
import { OPERATIONS, FEATURES, ROUTE_PATTERNS, ANALYTICS_EVENTS, EMAIL_POLICY, resolveRuntime, SUPABASE_REPO_IMPLEMENTED, listingQuerySchema, fail, ok, ERROR_CODES, HTTP_STATUS, createInquiryCommand, E } from "@/contract";
import { buildDataset, GOLDEN, FIXTURE_NOW } from "@/fixtures";

describe("operation inventory ↔ feature matrix", () => {
  const featureOps = new Set(FEATURES.flatMap((f) => f.ops));
  it("tripwire: matrix is non-trivial", () => { expect(FEATURES.length).toBeGreaterThanOrEqual(50); expect(Object.keys(OPERATIONS).length).toBeGreaterThanOrEqual(85); });
  it("feature ids unique", () => { expect(new Set(FEATURES.map((f) => f.id)).size).toBe(FEATURES.length); });
  it("every operation is claimed by a feature", () => { const orphan = Object.keys(OPERATIONS).filter((o) => !featureOps.has(o as never)); expect(orphan).toEqual([]); });
  it("every operation's feature id exists", () => { const ids = new Set(FEATURES.map((f) => f.id)); const bad = Object.entries(OPERATIONS).filter(([, m]) => !ids.has(m.feature)).map(([k]) => k); expect(bad).toEqual([]); });
  it("every feature route is a canonical route pattern", () => { const pats = new Set<string>(ROUTE_PATTERNS); const bad = FEATURES.flatMap((f) => f.routes.filter((r) => !pats.has(r)).map((r) => `${f.id}:${r}`)); expect(bad).toEqual([]); });
  it("every feature has owner, acceptance id, states", () => { for (const f of FEATURES) { expect(f.owner).toBeTruthy(); expect(f.acceptance).toMatch(/^AC-/); expect(f.states).toBeTruthy(); } });
  it("write ops default to simulated preview, reads real", () => { for (const m of Object.values(OPERATIONS)) expect(m.preview).toBe(m.kind === "write" ? "simulated" : "real"); });
  it("analytics events referenced by ops exist", () => { for (const m of Object.values(OPERATIONS)) if (m.event) expect(Object.keys(ANALYTICS_EVENTS)).toContain(m.event); });
});

describe("result envelope", () => {
  it("maps every error code to http", () => { for (const c of ERROR_CODES) expect(HTTP_STATUS[c]).toBeGreaterThan(0); });
  it("fail/ok shapes", () => { const f = fail("VALIDATION", "x", { fieldErrors: { a: ["b"] } }); expect(f.ok).toBe(false); expect(f.error.requestId).toMatch(/^req_/); expect(ok(1, { simulated: true }).meta?.simulated).toBe(true); });
});

describe("query schema", () => {
  it("defaults", () => { const q = listingQuerySchema.parse({}); expect(q.sort).toBe("deadline_asc"); expect(q.limit).toBe(20); expect(q.includeStale).toBe(false); expect(q.cause).toEqual([]); });
  it("rejects limit>50 and bad enum", () => { expect(listingQuerySchema.safeParse({ limit: 51 }).success).toBe(false); expect(listingQuerySchema.safeParse({ cause: ["nope"] }).success).toBe(false); });
});

describe("commands", () => {
  it("inquiry requires consent literal true and empty honeypot", () => {
    const base = { listingId: "x", runnerName: "A", runnerEmail: "a@b.co", message: "hi" };
    expect(createInquiryCommand.safeParse({ ...base, consentShare: false }).success).toBe(false);
    expect(createInquiryCommand.safeParse({ ...base, consentShare: true, hp: "bot" }).success).toBe(false);
    expect(createInquiryCommand.safeParse({ ...base, consentShare: true }).success).toBe(true);
  });
});

describe("analytics catalog is strict", () => {
  it("rejects unknown props", () => { expect(ANALYTICS_EVENTS.listing_viewed.safeParse({ listingSlug: "a", email: "x@y.z" }).success).toBe(false); expect(ANALYTICS_EVENTS.listing_viewed.safeParse({ listingSlug: "a" }).success).toBe(true); });
});

describe("email policy", () => {
  it("manual outreach is never auto-sent; transactional ignores suppression", () => { expect(EMAIL_POLICY.manual_outreach.autoSend).toBe(false); expect(EMAIL_POLICY.transactional.suppression).toBe("none"); expect(EMAIL_POLICY.subscription.requiresConfirmedConsent).toBe(true); });
});

describe("env guard fails closed", () => {
  it("preview never writes", () => { const r = resolveRuntime({ VERCEL_ENV: "preview", NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", SUPABASE_PROJECT_REF: "abc", RFG_EXPECTED_SUPABASE_REF: "abc", RFG_ENABLE_LIVE_WRITES: "1" }); expect(r.writeCapable).toBe(false); expect(r.adapter).toBe("fixture"); expect(r.mode).toBe("demo"); });
  it("prod with mismatched ref fails closed", () => { const r = resolveRuntime({ VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", SUPABASE_PROJECT_REF: "abc", RFG_EXPECTED_SUPABASE_REF: "zzz", RFG_ENABLE_LIVE_WRITES: "1" }); expect(r.writeCapable).toBe(false); expect(r.adapter).toBe("fixture"); });
  it("prod with all conditions stays fixture/demo until a SupabaseRepo exists", () => { const r = resolveRuntime({ VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", SUPABASE_PROJECT_REF: "abc", RFG_EXPECTED_SUPABASE_REF: "abc", RFG_ENABLE_LIVE_WRITES: "1", RFG_LIVE_MODE: "1", RESEND_API_KEY: "r" }); expect(SUPABASE_REPO_IMPLEMENTED).toBe(false); expect(r.adapter).toBe("fixture"); expect(r.mode).toBe("demo"); expect(r.writeCapable).toBe(false); expect(r.mail).toBe("sink"); expect(r.reasons).toContain("supabase-repo-not-implemented"); });
});

describe("fixture dataset integrity", () => {
  const d = buildDataset();
  it("tripwire: sizes", () => { expect(d.series.length).toBeGreaterThanOrEqual(8); expect(d.editions.length).toBeGreaterThanOrEqual(14); expect(d.charities.length).toBe(18); expect(d.listings.length).toBeGreaterThanOrEqual(90); });
  it("deterministic", () => { expect(JSON.stringify(buildDataset())).toBe(JSON.stringify(d)); });
  it("all demo", () => { expect(d.listings.every((l) => l.isDemo)).toBe(true); expect(d.charities.every((c) => c.isDemo && c.name.startsWith("Demo Charity"))).toBe(true); });
  it("foreign keys resolve", () => {
    const ev = new Set(d.events.map((e) => e.id)); const pg = new Set(d.programs.map((p) => p.id)); const ed = new Set(d.editions.map((e) => e.id)); const ch = new Set(d.charities.map((c) => c.id)); const se = new Set(d.series.map((s) => s.id));
    expect(d.listings.filter((l) => !ev.has(l.eventId) || !pg.has(l.programId))).toEqual([]);
    expect(d.programs.filter((p) => !ed.has(p.editionId) || !ch.has(p.charityId))).toEqual([]);
    expect(d.editions.filter((e) => !se.has(e.seriesId))).toEqual([]);
    expect(d.events.filter((e) => !ed.has(e.editionId))).toEqual([]);
  });
  it("unique ids and slugs", () => { expect(new Set(d.listings.map((l) => l.id)).size).toBe(d.listings.length); expect(new Set(d.listings.map((l) => l.slug)).size).toBe(d.listings.length); });
  it("golden scenarios exist", () => { const ids = new Set(d.listings.map((l) => l.id)); for (const g of Object.values(GOLDEN)) expect(ids.has(g)).toBe(true); });
  it("golden roster-only has no apply url and unknown inventory", () => { const l = d.listings.find((x) => x.id === GOLDEN.rosterUnknown)!; expect(l.applyUrl).toBeUndefined(); expect(l.inventoryLevel).toBe("unknown"); expect(l.listingKind).toBe("official_roster_only"); });
  it("covers multiple currencies, editions per series, past+upcoming", () => {
    expect(new Set(d.events.map((e) => e.currency)).size).toBeGreaterThanOrEqual(5);
    expect(d.editions.filter((e) => e.seriesId === "rs-nyc-marathon").length).toBeGreaterThanOrEqual(2);
    expect(d.editions.some((e) => e.status === "past") && d.editions.some((e) => e.status === "upcoming")).toBe(true);
  });
  it("covers all application statuses and kinds", () => {
    for (const s of E.applicationStatus.values) expect(d.listings.some((l) => l.applicationStatus === s)).toBe(true);
    for (const k of E.listingKind.values) expect(d.listings.some((l) => l.listingKind === k)).toBe(true);
  });
  it("fixture clock is fixed", () => { expect(FIXTURE_NOW).toBe("2026-10-05T12:00:00.000Z"); });
});
