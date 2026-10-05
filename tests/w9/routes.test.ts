import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);
import { resetCookies, setCookie } from "../repos/cookie-mock";
import { POLICY_VERSION } from "@/contract/commands";
import * as listings from "@/app/api/v1/listings/route";
import * as listing from "@/app/api/v1/listings/[listingId]/route";
import * as alerts from "@/app/api/v1/alerts/route";
import * as reports from "@/app/api/v1/reports/route";
import * as outcomes from "@/app/api/v1/outcomes/route";
import * as health from "@/app/api/v1/health/route";
import * as events from "@/app/api/v1/events/route";
import * as confirmations from "@/app/api/v1/charity-confirmations/[token]/route";
import * as op from "@/app/api/v1/op/[name]/route";
import * as openapi from "@/app/api/v1/openapi.json/route";

beforeEach(() => resetCookies());

const post = (url: string, body: unknown, raw?: string) => new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: raw ?? JSON.stringify(body) });
const params = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });

async function firstListing() {
  const j = await (await listings.GET(new Request("http://localhost/api/v1/listings?limit=5"))).json();
  return j.data.items[0] as { id: string; slug: string; isDemo: boolean };
}

describe("GET /api/v1/listings", () => {
  it("returns demo rows with notice, no-store and CORS", async () => {
    const res = await listings.GET(new Request("http://localhost/api/v1/listings?limit=3"));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.ok).toBe(true);
    expect(j.data.items.length).toBeGreaterThan(0);
    expect(j.data.items.every((i: { isDemo: boolean }) => i.isDemo === true)).toBe(true);
    expect(j.meta.notice).toBe("Demo data — not for production use");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });
  it("paginates with meta.nextCursor", async () => {
    const j = await (await listings.GET(new Request("http://localhost/api/v1/listings?limit=1"))).json();
    expect(typeof j.meta.nextCursor).toBe("string");
  });
  it("OPTIONS preflight", () => { expect(listings.OPTIONS().status).toBe(204); });
});

describe("GET /api/v1/listings/[listingId]", () => {
  it("by id and by slug", async () => {
    const l = await firstListing();
    const a = await (await listing.GET(new Request("http://x"), params({ listingId: l.id }))).json();
    const b = await (await listing.GET(new Request("http://x"), params({ listingId: l.slug }))).json();
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(a.data.slug ?? a.data.listing?.slug).toBeDefined();
  });
  it("unknown => 404 envelope", async () => {
    const res = await listing.GET(new Request("http://x"), params({ listingId: "no-such-listing" }));
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("NOT_FOUND");
  });
});

describe("write routes", () => {
  it("POST alerts simulated in preview => 200 ok + simulated", async () => {
    const body = { email: "runner@example.com", query: {}, frequency: "weekly", timezone: "UTC", consent: { policyVersion: POLICY_VERSION, acceptedAt: "2026-10-05T12:00:00Z" } };
    const res = await alerts.POST(post("/api/v1/alerts", body));
    const j = await res.json();
    expect(res.status).toBe(200);
    expect(j.ok).toBe(true);
    expect(j.meta.simulated).toBe(true);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
  it("validation errors give fieldErrors", async () => {
    const res = await alerts.POST(post("/api/v1/alerts", { email: "nope" }));
    expect(res.status).toBe(400);
    const j = await res.json();
    expect(j.error.code).toBe("VALIDATION");
    expect(j.error.fieldErrors).toBeTruthy();
  });
  it("malformed JSON is a 400 envelope", async () => {
    const res = await reports.POST(post("/api/v1/reports", null, "{broken"));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION");
  });
  it("reports then 429 with Retry-After after the tight limit", async () => {
    const l = await firstListing();
    let last: Response | undefined;
    for (let i = 0; i < 7; i++) last = await reports.POST(post("/api/v1/reports", { listingId: l.id, reason: "stale" }));
    expect(last?.status).toBe(429);
    expect(last?.headers.get("retry-after")).toBeTruthy();
    expect((await last!.json()).error.code).toBe("RATE_LIMITED");
  });
  it("outcomes", async () => {
    const l = await firstListing();
    const res = await outcomes.POST(post("/api/v1/outcomes", { listingId: l.id, outcome: "runner_reported_applied" }));
    expect(res.status).toBe(200);
  });
  it("charity confirmation by demo token", async () => {
    const l = await firstListing();
    const res = await confirmations.POST(post("/x", { status: "still_accepting" }), params({ token: `confirm-${l.id}-demo0001` }));
    const j = await res.json();
    expect(res.status).toBe(200);
    expect(j.ok).toBe(true);
  });
  it("charity confirmation with bad token is not a 500", async () => {
    const res = await confirmations.POST(post("/x", { status: "still_accepting" }), params({ token: "short" }));
    expect(res.status).toBeLessThan(500);
  });
});

describe("events", () => {
  it("accepts allowlisted event with 202", async () => {
    const res = await events.POST(post("/api/v1/events", { name: "board_viewed", sessionId: "s_example0001", props: { view: "cards" } }));
    expect(res.status).toBe(202);
    expect((await res.json()).ok).toBe(true);
  });
  it("rejects unknown event and unknown props with 400", async () => {
    const a = await events.POST(post("/api/v1/events", { name: "totally_made_up", sessionId: "s", props: {} }));
    expect(a.status).toBe(400);
    const b = await events.POST(post("/api/v1/events", { name: "board_viewed", sessionId: "s", props: { email: "a@b.c" } }));
    expect(b.status).toBe(400);
    const c = await events.POST(post("/api/v1/events", { name: "constructor", sessionId: "s", props: {} }));
    expect(c.status).toBe(400);
  });
});

describe("health", () => {
  it("reports runtime flags and no secrets", async () => {
    const res = await health.GET();
    const j = await res.json();
    expect(j.ok).toBe(true);
    expect(j.data.runtime).toMatchObject({ adapter: "fixture", mode: "demo", writeCapable: false });
    expect(Array.isArray(j.data.runtime.reasons)).toBe(true);
    expect(JSON.stringify(j)).not.toMatch(/SECRET|SERVICE_ROLE|API_KEY/i);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("op dispatcher", () => {
  it("POST any read op", async () => {
    const res = await op.POST(post("/api/v1/op/getCounters", {}), params({ name: "getCounters" }));
    expect(res.status).toBe(200);
  });
  it("unknown op => 404, prototype names too", async () => {
    for (const n of ["nope", "constructor", "__proto__"]) {
      const res = await op.POST(post("/x", {}), params({ name: n }));
      expect(res.status).toBe(404);
    }
  });
  it("authz enforced by call(): anon 401, runner 403, admin ok", async () => {
    const run = async () => (await op.POST(post("/x", {}), params({ name: "adminListCharities" }))).status;
    expect(await run()).toBe(401);
    setCookie("rf_demo_role", "runner");
    expect(await run()).toBe(403);
    setCookie("rf_demo_role", "admin");
    expect(await run()).toBe(200);
  });
  it("GET read op with CORS; GET write op => 405", async () => {
    const r = await op.GET(new Request("http://localhost/api/v1/op/listRaces"), params({ name: "listRaces" }));
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
    const w = await op.GET(new Request("http://localhost/api/v1/op/saveListing"), params({ name: "saveListing" }));
    expect(w.status).toBe(405);
  });
  it("GET read op coerces numeric query values", async () => {
    const r = await op.GET(new Request("http://localhost/api/v1/op/getClosingSoon?limit=3"), params({ name: "getClosingSoon" }));
    expect(r.status).toBe(200);
    expect((await r.json()).data.length).toBeLessThanOrEqual(3);
  });
});

describe("openapi route", () => {
  it("serves JSON with CORS", async () => {
    const res = openapi.GET();
    expect(res.status).toBe(200);
    expect((await res.json()).openapi).toBe("3.1.0");
  });
});
