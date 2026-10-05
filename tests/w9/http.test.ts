import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);
import { ERROR_CODES, HTTP_STATUS, fail, ok } from "@/contract/result";
import { CACHE_NONE, CACHE_PUBLIC, MAX_BODY_BYTES, coerceScalars, optionsResponse, readJsonBody, respond, retryAfterSeconds, searchParamsToInput } from "@/lib/actions/http";
import { stripDemoForLive, handle } from "@/lib/actions/http";
import type { Runtime } from "@/contract/env";
import { resetCookies } from "../repos/cookie-mock";

beforeEach(() => resetCookies());

const jsonReq = (body: string, headers: Record<string, string> = { "content-type": "application/json" }) => new Request("http://x/api", { method: "POST", headers, body });

describe("respond: envelope + status mapping", () => {
  for (const code of ERROR_CODES) {
    it(`maps ${code}`, async () => {
      const r = fail(code, "m");
      const res = respond(r);
      expect(res.status).toBe(HTTP_STATUS[code]);
      expect(res.headers.get("x-request-id")).toBe(r.error.requestId);
      expect(res.headers.get("cache-control")).toBe(CACHE_NONE);
      const j = await res.json();
      expect(j.ok).toBe(false);
      expect(j.error.code).toBe(code);
    });
  }
  it("PREVIEW_SIMULATED is 200", () => { expect(respond(fail("PREVIEW_SIMULATED", "x")).status).toBe(200); });
  it("RATE_LIMITED carries Retry-After", () => {
    const res = respond(fail("RATE_LIMITED", "Too many requests. Try again in 42s."));
    expect(res.headers.get("retry-after")).toBe("42");
    expect(retryAfterSeconds({ code: "RATE_LIMITED", message: "slow down", requestId: "r", retryable: true })).toBe(60);
  });
  it("ok: public GET gets CORS but is NEVER shared-cached (reads the per-session overlay); write does not get CORS", async () => {
    const pub = respond(ok({ a: 1 }), { publicRead: true });
    expect(pub.headers.get("cache-control")).toBe("private, no-store");
    expect(CACHE_PUBLIC).toContain("s-maxage");
    expect(pub.headers.get("access-control-allow-origin")).toBe("*");
    const w = respond(ok({ a: 1 }), { publicRead: true, write: true });
    expect(w.headers.get("cache-control")).toBe(CACHE_NONE);
    expect(w.headers.get("access-control-allow-origin")).toBeNull();
    const priv = respond(ok(1));
    expect(priv.headers.get("access-control-allow-origin")).toBeNull();
  });
  it("adds meta.notice and keeps simulated", async () => {
    const j = await respond(ok({ a: 1 }, { simulated: true }), { notice: "N", status: 202 }).json();
    expect(j.meta.notice).toBe("N");
    expect(j.meta.simulated).toBe(true);
    expect(respond(ok(1), { status: 202 }).status).toBe(202);
  });
  it("transform + errorStatus", async () => {
    expect((await respond(ok({ a: 1 }), { transform: (d) => ({ ...(d as object), b: 2 }) }).json()).data).toEqual({ a: 1, b: 2 });
    expect(respond(fail("VALIDATION", "x"), { errorStatus: 413 }).status).toBe(413);
  });
});

describe("OPTIONS", () => {
  it("public preflight has CORS", () => {
    const r = optionsResponse(true);
    expect(r.status).toBe(204);
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
    expect(r.headers.get("access-control-allow-methods")).toContain("GET");
  });
  it("write route preflight has no ACAO", () => { expect(optionsResponse(false, "POST, OPTIONS").headers.get("access-control-allow-origin")).toBeNull(); });
});

describe("readJsonBody", () => {
  it("parses an object", async () => { const r = await readJsonBody(jsonReq('{"a":1}')); expect(r).toEqual({ ok: true, value: { a: 1 } }); });
  it("empty body is {}", async () => { expect(await readJsonBody(jsonReq(""))).toEqual({ ok: true, value: {} }); });
  it("malformed JSON => VALIDATION 400, never 500", async () => {
    const r = await readJsonBody(jsonReq("{nope"));
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.response.status).toBe(400); expect((await r.response.json()).error.code).toBe("VALIDATION"); }
  });
  it("array / scalar bodies rejected", async () => {
    for (const b of ["[1]", "5", "null"]) { const r = await readJsonBody(jsonReq(b)); expect(r.ok).toBe(false); }
  });
  it("wrong content type => 415", async () => {
    const r = await readJsonBody(jsonReq("{}", { "content-type": "text/plain" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(415);
  });
  it("size cap => 413 (real body, no content-length lie needed)", async () => {
    const big = JSON.stringify({ x: "a".repeat(MAX_BODY_BYTES + 10) });
    const r = await readJsonBody(jsonReq(big));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(413);
  });
  it("declared content-length over cap => 413", async () => {
    const r = await readJsonBody(jsonReq("{}", { "content-type": "application/json", "content-length": String(MAX_BODY_BYTES + 1) }));
    expect(r.ok).toBe(false);
  });
});

describe("query helpers", () => {
  it("repeated keys become arrays", () => { expect(searchParamsToInput(new URLSearchParams("a=1&a=2&b=x"))).toEqual({ a: ["1", "2"], b: "x" }); });
  it("coerces numbers and booleans only", () => { expect(coerceScalars({ n: "12", t: "true", s: "abc", l: ["1", "z"] })).toEqual({ n: 12, t: true, s: "abc", l: [1, "z"] }); });
});

describe("live-mode demo guard (J)", () => {
  const live: Runtime = { adapter: "fixture", writeCapable: false, mode: "live", mail: "sink", cronEnabled: false, llm: false, reasons: [] };
  it("strips demo items from searchListings and closing soon, 404s demo detail", () => {
    const s = stripDemoForLive("searchListings", ok({ items: [{ id: "a", isDemo: true }, { id: "b", isDemo: false }] }));
    expect(s.ok && (s.data as { items: unknown[] }).items).toEqual([{ id: "b", isDemo: false }]);
    const c = stripDemoForLive("getClosingSoon", ok([{ id: "a", isDemo: true }, { id: "b", isDemo: false }]));
    expect(c.ok && (c.data as unknown[]).length).toBe(1);
    const g = stripDemoForLive("getListing", ok({ id: "a", isDemo: true }));
    expect(g.ok).toBe(false);
    expect(stripDemoForLive("getListing", ok({ id: "b", isDemo: false })).ok).toBe(true);
  });
  it("handle() with an injected live runtime returns no demo rows", async () => {
    const res = await handle("searchListings", { limit: 5 }, undefined, { runtime: live });
    const j = await res.json();
    expect(j.data.items.length).toBe(0);
    expect(j.meta.notice).toBeUndefined();
  });
});
