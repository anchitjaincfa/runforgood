import { expect, test } from "@playwright/test";

// (8) API contract, exercised over HTTP with a fresh request context per test.
test("GET /api/v1/health is ok and reports demo mode on the fixture adapter", async ({ request }) => {
  const res = await request.get("/api/v1/health");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { ok: boolean; data: { status: string; mode: string; adapter: string; commit?: string }; meta: { notice?: string; requestId: string } };
  expect(body.ok).toBe(true);
  expect(body.data.status).toBe("ok");
  expect(body.data.mode).toBe("demo");
  expect(body.data.adapter).toBe("fixture");
  expect(body.meta.requestId).toBeTruthy();
  expect(res.headers()["x-robots-tag"] ?? "").toMatch(/noindex/);
});

test("GET /api/v1/listings returns the envelope, the demo notice, only demo items and CORS", async ({ request }) => {
  const res = await request.get("/api/v1/listings?limit=5");
  expect(res.status()).toBe(200);
  expect(res.headers()["access-control-allow-origin"]).toBe("*");
  const body = (await res.json()) as { ok: boolean; data: { items: { isDemo: boolean; id: string }[] }; meta: { notice?: string } };
  expect(body.ok).toBe(true);
  expect(body.meta.notice).toMatch(/Demo data/);
  expect(body.data.items.length).toBeGreaterThan(0);
  expect(body.data.items.length).toBeLessThanOrEqual(5);
  expect(body.data.items.every((i) => i.isDemo)).toBe(true);
});

test("GET /api/v1/listings/<id> and an unknown id", async ({ request }) => {
  const ok = await request.get("/api/v1/listings/gold-fresh-confirmed");
  expect(ok.status()).toBe(200);
  const nf = await request.get("/api/v1/listings/definitely-not-a-listing");
  expect(nf.status()).toBe(404);
  const body = (await nf.json()) as { ok: boolean; error: { code: string } };
  expect(body.ok).toBe(false);
  expect(body.error.code).toBe("NOT_FOUND");
});

test("OPTIONS preflight on a public read answers 204/200 with CORS headers", async ({ request }) => {
  const res = await request.fetch("/api/v1/listings", { method: "OPTIONS", headers: { origin: "https://example.com", "access-control-request-method": "GET" } });
  expect([200, 204]).toContain(res.status());
  expect(res.headers()["access-control-allow-origin"]).toBe("*");
  expect(res.headers()["access-control-allow-methods"]).toMatch(/GET/);
});

test("bad JSON POST returns a 400 VALIDATION envelope", async ({ request }) => {
  const res = await request.post("/api/v1/reports", { headers: { "content-type": "application/json" }, data: "{not json" });
  expect(res.status()).toBe(400);
  const body = (await res.json()) as { ok: boolean; error: { code: string; requestId: string; retryable: boolean } };
  expect(body.ok).toBe(false);
  expect(body.error.code).toBe("VALIDATION");
  expect(body.error.requestId).toBeTruthy();
});

test("validation errors carry field errors", async ({ request }) => {
  const res = await request.post("/api/v1/reports", { data: { listingId: "gold-fresh-confirmed", reason: "not-a-reason" } });
  expect(res.status()).toBe(400);
  const body = (await res.json()) as { error: { code: string; fieldErrors?: Record<string, string[]> } };
  expect(body.error.code).toBe("VALIDATION");
  expect(Object.keys(body.error.fieldErrors ?? {})).toContain("reason");
});

test("unknown operation is a 404 envelope", async ({ request }) => {
  const res = await request.post("/api/v1/op/nope", { data: {} });
  expect(res.status()).toBe(404);
  expect(((await res.json()) as { error: { code: string } }).error.code).toBe("NOT_FOUND");
});

test("admin operations over HTTP are 401 for visitors", async ({ request }) => {
  const res = await request.post("/api/v1/op/adminListAudit", { data: {} });
  expect(res.status()).toBe(401);
  expect(((await res.json()) as { error: { code: string } }).error.code).toBe("UNAUTHENTICATED");
});

test("a valid public read op over /api/v1/op works", async ({ request }) => {
  const res = await request.post("/api/v1/op/getCounters", { data: {} });
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { data: { confirmedAcceptingCount: number; demoCount: number } };
  expect(body.data.confirmedAcceptingCount).toBeGreaterThan(0);
  expect(body.data.demoCount).toBeGreaterThan(0);
});

test("OpenAPI document is served and lists the public paths", async ({ request }) => {
  const res = await request.get("/api/v1/openapi.json");
  expect(res.status()).toBe(200);
  const doc = (await res.json()) as { openapi: string; paths: Record<string, unknown> };
  expect(doc.openapi).toMatch(/^3\./);
  expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(["/api/v1/listings", "/api/v1/health"]));
});

test("analytics events endpoint rejects unknown event names without 500", async ({ request }) => {
  const res = await request.post("/api/v1/events", { data: { name: "definitely_not_an_event", sessionId: "s_e2e_12345678", props: {} } });
  expect(res.status()).toBeLessThan(500);
});
