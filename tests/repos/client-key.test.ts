import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", async () => (await import("./cookie-mock")).headersMock);
import { resetCookies, setHeaders, setCookie } from "./cookie-mock";
import { clientIpOf, deriveClientKey, getCtx } from "@/lib/server/ctx";
import { createLimiter } from "@/lib/server/limiter";
import { ctxFor, mkDeps, as } from "./helpers";

beforeEach(() => resetCookies());

const report = { listingId: "gold-fresh-confirmed", reason: "stale" };

describe("clientKey derivation", () => {
  it("prefers x-vercel-forwarded-for, then first hop of x-forwarded-for, then x-real-ip; ignores junk", () => {
    expect(clientIpOf(new Headers({ "x-vercel-forwarded-for": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
    expect(clientIpOf(new Headers({ "x-forwarded-for": "2.2.2.2, 3.3.3.3" }))).toBe("2.2.2.2");
    expect(clientIpOf(new Headers({ "x-real-ip": "4.4.4.4" }))).toBe("4.4.4.4");
    expect(clientIpOf(new Headers({ "x-forwarded-for": "<script>" }))).toBeUndefined();
    expect(clientIpOf(new Headers())).toBeUndefined();
  });
  it("is a salted hash: never the raw IP, stable within a UTC day, rotates across days, differs per IP", () => {
    const h = new Headers({ "x-forwarded-for": "9.9.9.9" });
    const a = deriveClientKey(h, new Date("2026-10-05T01:00:00Z"));
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toContain("9.9.9.9");
    expect(deriveClientKey(h, new Date("2026-10-05T23:00:00Z"))).toBe(a);
    expect(deriveClientKey(h, new Date("2026-10-06T00:00:01Z"))).not.toBe(a);
    expect(deriveClientKey(new Headers({ "x-forwarded-for": "9.9.9.8" }), new Date("2026-10-05T01:00:00Z"))).not.toBe(a);
  });
  it("getCtx sets clientKey from request headers", async () => {
    setHeaders({ "x-forwarded-for": "7.7.7.7" });
    const c = await getCtx();
    expect(c.clientKey).toMatch(/^[0-9a-f]{32}$/);
    setCookie("rf_sid", "abcdefgh12");
    expect((await getCtx()).clientKey).toBe(c.clientKey);
  });
  it("getCtx omits clientKey without IP headers", async () => {
    expect((await getCtx()).clientKey).toBeUndefined();
  });
});

describe("rate limit keyed by clientKey", () => {
  it("rotating rf_sid with the same clientKey does NOT reset the bucket", async () => {
    const deps = mkDeps({ limiter: createLimiter(() => 0) });
    let blocked = false;
    for (let i = 0; i < 7; i++) {
      const r = await as("anon", "reportListing", report, deps, ctxFor("anon", { sessionId: `rotating-${i}-abcdefgh`, clientKey: "ck-same" }));
      if (!r.ok && r.error.code === "RATE_LIMITED") blocked = true;
    }
    expect(blocked).toBe(true);
  });
  it("different clientKeys are independent", async () => {
    const deps = mkDeps({ limiter: createLimiter(() => 0) });
    for (let i = 0; i < 5; i++) await as("anon", "reportListing", report, deps, ctxFor("anon", { clientKey: "ck-a" }));
    const a = await as("anon", "reportListing", report, deps, ctxFor("anon", { clientKey: "ck-a" }));
    expect(!a.ok && a.error.code).toBe("RATE_LIMITED");
    const b = await as("anon", "reportListing", report, deps, ctxFor("anon", { clientKey: "ck-b" }));
    expect(!b.ok && b.error.code === "RATE_LIMITED").toBe(false);
  });
  it("aggregate bucket caps all write ops per client at 60 / 10 min", async () => {
    const deps = mkDeps({ limiter: createLimiter(() => 0) });
    const c = () => ctxFor("anon", { clientKey: "ck-agg" });
    for (const op of ["saveListing", "unsaveListing", "recordOutbound"] as const) {
      for (let i = 0; i < 20; i++) {
        const r = await as("anon", op, { listingId: "gold-fresh-confirmed" }, deps, c());
        expect(!r.ok && r.error.code === "RATE_LIMITED").toBe(false);
      }
    }
    // 60 writes consumed across ops; a fresh op (own per-op bucket still full) is now blocked by the aggregate bucket
    const r = await as("anon", "reportListing", report, deps, c());
    expect(!r.ok && r.error.code).toBe("RATE_LIMITED");
  });
});
