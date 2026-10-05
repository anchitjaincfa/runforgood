import { describe, it, expect } from "vitest";
import { isBlockedIp, createSafeFetch, robotsDisallows } from "@/lib/server/safe-fetch";

describe("isBlockedIp", () => {
  const blocked = [
    "0.0.0.0", "0.1.2.3", "10.0.0.1", "10.255.255.255", "100.64.0.1", "100.127.255.254", "127.0.0.1", "127.8.8.8", "169.254.169.254", "169.254.0.1",
    "172.16.5.5", "172.31.255.255", "192.0.0.8", "192.168.1.1", "198.18.0.1", "198.19.255.255", "224.0.0.1", "239.1.1.1", "255.255.255.255",
    "::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "febf::1", "fd00:ec2::254", "::ffff:127.0.0.1", "::ffff:10.1.2.3", "::ffff:7f00:1", "::ffff:169.254.169.254",
    "0:0:0:0:0:ffff:192.168.0.1", "[::1]", "64:ff9b::7f00:1", "2002:7f00:1::1", "ff02::1", "not-an-ip", "",
  ];
  for (const ip of blocked) it(`blocks ${ip || "(empty)"}`, () => expect(isBlockedIp(ip)).toBe(true));

  const allowed = ["93.184.216.34", "8.8.8.8", "1.1.1.1", "100.63.255.255", "100.128.0.1", "172.15.0.1", "172.32.0.1", "198.17.0.1", "198.20.0.1", "223.255.255.255", "2606:4700:4700::1111", "::ffff:93.184.216.34", "2001:4860:4860::8888"];
  for (const ip of allowed) it(`allows ${ip}`, () => expect(isBlockedIp(ip)).toBe(false));

  it("tripwire: must reject every private/metadata class and accept a public address", () => {
    for (const ip of ["127.0.0.1", "10.0.0.1", "172.16.5.5", "192.168.1.1", "169.254.169.254", "::1", "fd00:ec2::254", "fc00::1", "::ffff:127.0.0.1"]) expect(isBlockedIp(ip)).toBe(true);
    expect(isBlockedIp("93.184.216.34")).toBe(false);
  });
});

type Resp = { status?: number; headers?: Record<string, string>; body?: string };
function mkFetch(map: Record<string, Resp | (() => Resp)>, log: string[] = []) {
  const impl = (async (input: RequestInfo | URL) => {
    const u = String(input);
    log.push(u);
    const r = map[u];
    if (!r) return new Response("not found", { status: 404, headers: { "content-type": "text/plain" } });
    const v = typeof r === "function" ? r() : r;
    return new Response(v.body ?? "", { status: v.status ?? 200, headers: v.headers ?? { "content-type": "text/html" } });
  }) as unknown as typeof fetch;
  return impl;
}
const pub = async () => ["93.184.216.34"];
const mk = (map: Record<string, Resp | (() => Resp)>, resolve = pub, log: string[] = []) => createSafeFetch({ resolve, fetchImpl: mkFetch(map, log), isDemo: () => false });

describe("safeFetch (injected resolver + fetch)", () => {
  it("fetches a public https page", async () => {
    const r = await mk({ "https://a.test/x": { body: "<p>hi</p>" } })("https://a.test/x");
    expect(r).toMatchObject({ ok: true, status: 200, contentType: "text/html", text: "<p>hi</p>", finalUrl: "https://a.test/x" });
  });
  it("rejects http, non-443 ports, bad urls", async () => {
    const f = mk({});
    expect(await f("http://a.test/")).toEqual({ ok: false, reason: "not_https" });
    expect(await f("https://a.test:8443/")).toEqual({ ok: false, reason: "bad_port" });
    expect(await f("nonsense")).toEqual({ ok: false, reason: "not_https" });
    expect((await f("https://a.test:443/")).ok).toBe(false); // 404 content type is text/plain "not found" -> ok? status 404 text/plain
  });
  it("blocks hosts resolving to private IPs (any record) and IP literals", async () => {
    expect(await mk({}, async () => ["127.0.0.1"])("https://evil.test/")).toEqual({ ok: false, reason: "blocked_ip" });
    expect(await mk({}, async () => ["93.184.216.34", "10.0.0.5"])("https://evil.test/")).toEqual({ ok: false, reason: "blocked_ip" });
    expect(await mk({}, pub)("https://169.254.169.254/latest/meta-data")).toEqual({ ok: false, reason: "blocked_ip" });
    expect(await mk({}, pub)("https://[::1]/")).toEqual({ ok: false, reason: "blocked_ip" });
  });
  it("dns failure", async () => {
    expect(await mk({}, async () => { throw new Error("ENOTFOUND"); })("https://x.test/")).toEqual({ ok: false, reason: "dns" });
    expect(await mk({}, async () => [])("https://x.test/")).toEqual({ ok: false, reason: "dns" });
  });
  it("allowDomains", async () => {
    const f = mk({ "https://ok.example.com/": { body: "x" } });
    expect((await f("https://ok.example.com/", { allowDomains: ["example.com"] })).ok).toBe(true);
    expect(await f("https://other.test/", { allowDomains: ["example.com"] })).toEqual({ ok: false, reason: "not_allowed_domain" });
    expect(await f("https://badexample.com/", { allowDomains: ["example.com"] })).toEqual({ ok: false, reason: "not_allowed_domain" });
  });
  it("follows redirects and re-checks each hop (redirect to private IP is blocked)", async () => {
    const resolve = async (h: string) => (h === "internal.test" ? ["10.0.0.9"] : ["93.184.216.34"]);
    const f = mk({ "https://a.test/": { status: 302, headers: { location: "https://internal.test/admin" } }, "https://internal.test/admin": { body: "secret" } }, resolve);
    expect(await f("https://a.test/")).toEqual({ ok: false, reason: "blocked_ip" });
    const g = mk({ "https://a.test/": { status: 301, headers: { location: "/b" } }, "https://a.test/b": { body: "done" } });
    expect(await g("https://a.test/")).toMatchObject({ ok: true, text: "done", finalUrl: "https://a.test/b" });
    const h = mk({ "https://a.test/": { status: 302, headers: { location: "http://a.test/plain" } } });
    expect(await h("https://a.test/")).toEqual({ ok: false, reason: "not_https" });
  });
  it("redirect limit of 3", async () => {
    const map: Record<string, Resp> = {};
    for (let i = 0; i < 6; i++) map[`https://a.test/${i}`] = { status: 302, headers: { location: `https://a.test/${i + 1}` } };
    expect(await mk(map)("https://a.test/0")).toEqual({ ok: false, reason: "redirect_limit" });
    const ok3: Record<string, Resp> = { "https://a.test/0": { status: 302, headers: { location: "/1" } }, "https://a.test/1": { status: 302, headers: { location: "/2" } }, "https://a.test/2": { status: 302, headers: { location: "/3" } }, "https://a.test/3": { body: "end" } };
    expect((await mk(ok3)("https://a.test/0")).ok).toBe(true);
  });
  it("content type + size", async () => {
    expect(await mk({ "https://a.test/i": { headers: { "content-type": "image/png" }, body: "x" } })("https://a.test/i")).toEqual({ ok: false, reason: "bad_content_type" });
    expect((await mk({ "https://a.test/j": { headers: { "content-type": "application/json; charset=utf-8" }, body: "{}" } })("https://a.test/j")).ok).toBe(true);
    expect(await mk({ "https://a.test/big": { body: "x".repeat(1_000_001) } })("https://a.test/big")).toEqual({ ok: false, reason: "too_large" });
  });
  it("robots.txt disallow", async () => {
    const f = mk({ "https://a.test/robots.txt": { headers: { "content-type": "text/plain" }, body: "User-agent: *\nDisallow: /private" }, "https://a.test/private/x": { body: "x" }, "https://a.test/public": { body: "ok" } });
    expect(await f("https://a.test/private/x")).toEqual({ ok: false, reason: "robots" });
    expect((await f("https://a.test/public")).ok).toBe(true);
    expect(robotsDisallows("User-agent: otherbot\nDisallow: /", "/x")).toBe(false);
    expect(robotsDisallows("User-agent: RunForGoodBot\nDisallow: /", "/x")).toBe(true);
  });
  it("timeout when fetch never resolves before abort", async () => {
    const hang = ((_u: unknown, init?: RequestInit) => new Promise((_res, rej) => { init?.signal?.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))); })) as unknown as typeof fetch;
    const f = createSafeFetch({ resolve: pub, fetchImpl: hang, isDemo: () => false });
    const { vi } = await import("vitest");
    vi.useFakeTimers();
    const p = f("https://slow.test/");
    await vi.advanceTimersByTimeAsync(10_001);
    expect(await p).toEqual({ ok: false, reason: "timeout" });
    vi.useRealTimers();
  });
  it("demo mode: preview_mode, except *.example returns a canned page", async () => {
    const f = createSafeFetch({ resolve: pub, fetchImpl: mkFetch({}), isDemo: () => true });
    expect(await f("https://real.org/")).toEqual({ ok: false, reason: "preview_mode" });
    const r = await f("https://demo-charity-alpha.example/run");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.text).toContain("$2,500");
  });
});
