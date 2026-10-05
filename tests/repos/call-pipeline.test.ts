import { describe, it, expect, beforeEach, vi } from "vitest";
import { OPERATIONS } from "@/contract/operations";
import type { OperationName } from "@/contract/operations";
import type { Role } from "@/contract/enums";
import { POLICY_VERSION } from "@/contract/commands";
import { COMMAND_SCHEMAS, callWith } from "@/lib/repos";
import { analyticsCounts, resetAnalytics } from "@/lib/server/analytics";
import { createLimiter } from "@/lib/server/limiter";
import { readOverlay } from "@/lib/server/overlay";
import { resetCookies } from "./cookie-mock";
import { as, ctxFor, mkDeps, PREVIEW_RUNTIME } from "./helpers";

vi.mock("next/headers", async () => (await import("./cookie-mock")).headersMock);
beforeEach(() => { resetCookies(); resetAnalytics(); });

const alertInput = { email: "runner@example.com", query: {}, frequency: "weekly", consent: { policyVersion: POLICY_VERSION, acceptedAt: "2026-10-05T12:00:00.000Z" } };

describe("COMMAND_SCHEMAS", () => {
  it("covers every op that takes input (Void ops are the only gaps)", () => {
    const voidOps: OperationName[] = ["getCounters", "listRaces", "getAfterLottery", "listGuides", "getFeedListings", "listSavedListings", "listPresets", "getMyCharity", "listTemplates", "getCharityAnalytics", "getEmbedConfig", "adminListRaces", "adminListDuplicates", "adminListConflicts", "adminFreshnessAudit", "adminListOutreach", "adminListSources", "adminListTriage", "adminGetKpis", "adminListOrganizerClaims", "getHealth", "runDailyJobs", "dispatchOutbox"];
    const names = Object.keys(OPERATIONS) as OperationName[];
    for (const op of names) {
      if (voidOps.includes(op)) expect(COMMAND_SCHEMAS[op], op).toBeUndefined();
      else expect(COMMAND_SCHEMAS[op], op).toBeDefined();
    }
  });
});

describe("call(): role matrix", () => {
  const roles: Role[] = ["anon", "runner", "charity_member", "charity_owner", "moderator", "admin"];
  type Row = { op: OperationName; input: unknown; expect: Record<string, "ok" | "UNAUTHENTICATED" | "FORBIDDEN"> };
  const all = (v: "ok") => Object.fromEntries(roles.map((r) => [r, v]));
  const rows: Row[] = [
    { op: "getCounters", input: {}, expect: all("ok") },
    { op: "saveListing", input: { listingId: "gold-fresh-confirmed" }, expect: all("ok") },
    { op: "getMyCharity", input: {}, expect: { anon: "UNAUTHENTICATED", runner: "FORBIDDEN", charity_member: "ok", charity_owner: "ok", moderator: "FORBIDDEN", admin: "ok" } },
    { op: "deleteListing", input: { id: "gold-fresh-confirmed" }, expect: { anon: "UNAUTHENTICATED", runner: "FORBIDDEN", charity_member: "FORBIDDEN", charity_owner: "ok", moderator: "FORBIDDEN", admin: "ok" } },
    { op: "adminListReports", input: {}, expect: { anon: "UNAUTHENTICATED", runner: "FORBIDDEN", charity_member: "FORBIDDEN", charity_owner: "FORBIDDEN", moderator: "ok", admin: "ok" } },
    { op: "adminListAudit", input: {}, expect: { anon: "UNAUTHENTICATED", runner: "FORBIDDEN", charity_member: "FORBIDDEN", charity_owner: "FORBIDDEN", moderator: "FORBIDDEN", admin: "ok" } },
    { op: "adminModerateListing", input: { id: "gold-fresh-confirmed", action: "hide" }, expect: { anon: "UNAUTHENTICATED", runner: "FORBIDDEN", charity_member: "FORBIDDEN", charity_owner: "FORBIDDEN", moderator: "ok", admin: "ok" } },
    { op: "adminUpsertSource", input: { domain: "example.org", allowed: true }, expect: { anon: "UNAUTHENTICATED", runner: "FORBIDDEN", charity_member: "FORBIDDEN", charity_owner: "FORBIDDEN", moderator: "FORBIDDEN", admin: "ok" } },
    { op: "runDailyJobs", input: {}, expect: { anon: "UNAUTHENTICATED", runner: "FORBIDDEN", charity_member: "FORBIDDEN", charity_owner: "FORBIDDEN", moderator: "FORBIDDEN", admin: "ok" } },
  ];
  for (const row of rows) {
    for (const role of roles) {
      it(`${row.op} as ${role} => ${row.expect[role]}`, async () => {
        const r = await as(role, row.op, row.input);
        if (row.expect[role] === "ok") expect(r.ok, JSON.stringify(r)).toBe(true);
        else { expect(r.ok).toBe(false); if (!r.ok) expect(r.error.code).toBe(row.expect[role]); }
      });
    }
  }
  it("service role may run jobs", async () => { expect((await as("service", "runDailyJobs", {})).ok).toBe(true); });
});

describe("call(): validation", () => {
  it("returns VALIDATION with field errors", async () => {
    const r = await as("anon", "createAlert", { ...alertInput, email: "nope" });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.error.code).toBe("VALIDATION"); expect(r.error.fieldErrors?.email?.length).toBeGreaterThan(0); expect(r.error.retryable).toBe(false); }
  });
  it("validates read inputs too (search limit) and rejects non-objects for command ops", async () => {
    const a = await as("anon", "searchListings", { limit: 500 });
    expect(a.ok).toBe(false);
    const b = await as("anon", "getListing", "not-an-object");
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.error.code).toBe("VALIDATION");
  });
  it("applies schema defaults (limit)", async () => {
    const r = await as("anon", "getClosingSoon", {});
    expect(r.ok).toBe(true);
  });
  it("auth is checked before validation (no schema detail leaks to anon)", async () => {
    const r = await as("anon", "createListing", { junk: true });
    expect(r.ok === false && r.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("call(): honeypot", () => {
  it("silently succeeds with no side effects", async () => {
    const r = await as("anon", "createInquiry", { listingId: "gold-fresh-confirmed", runnerName: "Bot", runnerEmail: "bot@example.com", message: "buy now", consentShare: true, hp: "http://spam" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.meta?.simulated).toBe(true);
    expect((await readOverlay()).inquiries).toHaveLength(0);
    expect(analyticsCounts().inquiry_submitted).toBeUndefined();
    const a = await as("anon", "createAlert", { ...alertInput, hp: "x" });
    expect(a.ok).toBe(true);
    expect((await readOverlay()).alerts).toHaveLength(0);
  });
  it("an empty hp passes through to the real op", async () => {
    const r = await as("anon", "reportListing", { listingId: "gold-fresh-confirmed", reason: "stale", hp: "" });
    expect(r.ok).toBe(true);
    expect((await readOverlay()).reports).toHaveLength(1);
  });
});

describe("call(): rate limiting", () => {
  it("5 per 10 min for createAlert / reportListing / createInquiry, then RATE_LIMITED (retryable); refills later", async () => {
    let t = 0;
    const deps = mkDeps({ limiter: createLimiter(() => t) });
    const ctx = ctxFor("anon");
    for (let i = 0; i < 5; i++) expect((await callWith(deps, ctx, "createAlert", alertInput)).ok).toBe(true);
    const r = await callWith(deps, ctx, "createAlert", alertInput);
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.error.code).toBe("RATE_LIMITED"); expect(r.error.retryable).toBe(true); }
    // other ops and other sessions are unaffected
    expect((await callWith(deps, ctx, "saveListing", { listingId: "gold-fresh-confirmed" })).ok).toBe(true);
    expect((await callWith(deps, ctxFor("anon"), "createAlert", alertInput)).ok).toBe(true);
    t += 130_000;
    expect((await callWith(deps, ctx, "createAlert", alertInput)).ok).toBe(true);
  });
  it("20 per 10 min for generic writes; reads are never limited", async () => {
    const deps = mkDeps();
    const ctx = ctxFor("anon");
    for (let i = 0; i < 20; i++) expect((await callWith(deps, ctx, "saveListing", { listingId: "gold-fresh-confirmed" })).ok).toBe(true);
    const r = await callWith(deps, ctx, "saveListing", { listingId: "gold-fresh-confirmed" });
    expect(r.ok === false && r.error.code).toBe("RATE_LIMITED");
    for (let i = 0; i < 30; i++) expect((await callWith(deps, ctx, "getCounters", {})).ok).toBe(true);
  });
  it("honeypot and validation failures do not consume budget", async () => {
    const deps = mkDeps();
    const ctx = ctxFor("anon");
    for (let i = 0; i < 10; i++) await callWith(deps, ctx, "createAlert", { ...alertInput, hp: "x" });
    for (let i = 0; i < 10; i++) await callWith(deps, ctx, "createAlert", { ...alertInput, email: "bad" });
    for (let i = 0; i < 5; i++) expect((await callWith(deps, ctx, "createAlert", alertInput)).ok).toBe(true);
  });
});

describe("call(): simulated flag + analytics", () => {
  it("writes are simulated in preview and emit preview_mutation_simulated + the op event", async () => {
    const r = await as("anon", "saveListing", { listingId: "gold-fresh-confirmed" });
    expect(r.ok && r.meta?.simulated).toBe(true);
    expect(analyticsCounts().preview_mutation_simulated).toBe(1);
    expect(analyticsCounts().listing_saved).toBe(1);
  });
  it("reads are not simulated", async () => {
    const r = await as("anon", "getCounters", {});
    expect(r.ok && r.meta?.simulated).toBeUndefined();
    expect(analyticsCounts().preview_mutation_simulated).toBeUndefined();
  });
  it("write-capable runtime does not flag simulated", async () => {
    const r = await as("anon", "saveListing", { listingId: "gold-fresh-confirmed" }, mkDeps({ runtime: { ...PREVIEW_RUNTIME, writeCapable: true } }));
    expect(r.ok && r.meta?.simulated).toBeUndefined();
  });
  it("tracks reads with event props and never records failures", async () => {
    await as("anon", "getListing", { slug: "gold-fresh-confirmed" });
    await as("anon", "getListing", { slug: "does-not-exist" });
    await as("anon", "searchListings", {});
    await as("anon", "createAlert", alertInput);
    expect(analyticsCounts()).toMatchObject({ listing_viewed: 1, board_viewed: 1, alert_requested: 1 });
  });
});

describe("call(): errors are contained", () => {
  it("repo exceptions become INTERNAL", async () => {
    const repo = { ...mkDeps().repo, getCounters: async () => { throw new Error("boom"); } };
    const r = await callWith(mkDeps({ repo }), ctxFor("anon"), "getCounters", {});
    expect(r.ok === false && r.error.code).toBe("INTERNAL");
  });
});
