import { describe, it, expect, beforeEach, vi } from "vitest";
import { track, analyticsCounts, resetAnalytics } from "@/lib/server/analytics";
import { getCtx, demoRoles, FALLBACK_SESSION_ID } from "@/lib/server/ctx";
import { alertTokenFor, confirmTokenFor, parseAlertToken, parseConfirmToken, shortHash } from "@/lib/repos/tokens";
import { FIXTURE_NOW } from "@/fixtures";
import { getCookie, resetCookies, setCookie, setReadonly } from "./cookie-mock";

vi.mock("next/headers", async () => (await import("./cookie-mock")).headersMock);
const ctx = { role: "anon", charityIds: [], sessionId: "s", mode: "demo", now: FIXTURE_NOW } as const;
beforeEach(() => { resetCookies(); resetAnalytics(); });

describe("analytics", () => {
  it("counts valid events, drops unknown names and bad/extra props, never throws", async () => {
    await track({ ...ctx, charityIds: [] }, "listing_viewed", { listingSlug: "a-b" });
    await track({ ...ctx, charityIds: [] }, "listing_viewed", { listingSlug: "a-b" });
    await track({ ...ctx, charityIds: [] }, "alert_confirmed", {});
    await track({ ...ctx, charityIds: [] }, "listing_viewed", { listingSlug: "a", email: "x@y.z" }); // strict => dropped
    await track({ ...ctx, charityIds: [] }, "not_an_event", {});
    await track({ ...ctx, charityIds: [] }, "toString", {});
    await track({ ...ctx, charityIds: [] }, "listing_viewed", undefined);
    expect(analyticsCounts()).toEqual({ listing_viewed: 2, alert_confirmed: 1 });
  });
});

describe("tokens", () => {
  it("round-trips and satisfies the 16-char contract minimum", () => {
    for (const id of ["ls-001", "gold-fresh-confirmed", "x"]) {
      const t = confirmTokenFor(id);
      expect(t.length).toBeGreaterThanOrEqual(16);
      expect(parseConfirmToken(t)).toBe(id);
    }
    const a = alertTokenFor("al-1a2b3c4d");
    expect(a.length).toBeGreaterThanOrEqual(16);
    expect(parseAlertToken(a)).toBe("al-1a2b3c4d");
    expect(parseAlertToken(confirmTokenFor("ls-001"))).toBeNull();
    expect(parseConfirmToken("confirm-nopadding")).toBeNull();
    expect(parseConfirmToken("random-token-value-1234")).toBeNull();
    expect(shortHash("a")).toMatch(/^[0-9a-f]{8}$/);
    expect(shortHash("a")).toBe(shortHash("a"));
  });
});

describe("getCtx", () => {
  it("defaults to anon with a created session cookie", async () => {
    const c = await getCtx();
    expect(c.role).toBe("anon");
    expect(c.userId).toBeUndefined();
    expect(c.now).toBe(FIXTURE_NOW);
    expect(c.sessionId).toMatch(/^s_/);
    expect(getCookie("rf_sid")).toBe(c.sessionId);
  });
  it("falls back to a deterministic id when cookies are read-only", async () => {
    setReadonly(true);
    expect((await getCtx()).sessionId).toBe(FALLBACK_SESSION_ID);
  });
  it("honours rf_demo_role in demo mode; charity roles own ch-01; junk roles are ignored", async () => {
    setCookie("rf_sid", "session_12345678");
    setCookie("rf_demo_role", "charity_owner");
    expect(await getCtx()).toMatchObject({ role: "charity_owner", charityIds: ["ch-01"], sessionId: "session_12345678", userId: "demo-user-charity_owner", mode: "demo" });
    setCookie("rf_demo_role", "admin");
    expect(await getCtx()).toMatchObject({ role: "admin", charityIds: [] });
    setCookie("rf_demo_role", "service");
    expect((await getCtx()).role).toBe("anon");
    setCookie("rf_demo_role", "root");
    expect((await getCtx()).role).toBe("anon");
    expect(demoRoles()).toEqual(["anon", "runner", "charity_member", "charity_owner", "moderator", "admin"]);
  });
});
