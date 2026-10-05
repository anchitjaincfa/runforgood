import { describe, expect, it } from "vitest";
import { createSafeFetch, pinnedLookup, type Pin, type PinnedTransport } from "@/lib/server/safe-fetch";

const html = (body: string, status = 200, headers: Record<string, string> = { "content-type": "text/html" }) => new Response(body, { status, headers });

describe("pinnedLookup", () => {
  it("answers with the validated address regardless of hostname (single form)", () => {
    const l = pinnedLookup({ address: "93.184.216.34", family: 4 });
    let got: unknown[] = [];
    l("evil.test", {}, (...a: unknown[]) => { got = a; });
    expect(got).toEqual([null, "93.184.216.34", 4]);
    l("evil.test", (...a: unknown[]) => { got = a; });
    expect(got).toEqual([null, "93.184.216.34", 4]);
  });
  it("supports opts.all (array form, as used by node's autoSelectFamily)", () => {
    const l = pinnedLookup({ address: "2606:4700:4700::1111", family: 6 });
    let got: unknown[] = [];
    l("evil.test", { all: true }, (...a: unknown[]) => { got = a; });
    expect(got).toEqual([null, [{ address: "2606:4700:4700::1111", family: 6 }]]);
  });
});

describe("safeFetch default transport is pinned to the validated IP", () => {
  it("connects only to the validated address; a hostname that later resolves to a private IP cannot reach it", async () => {
    // DNS rebinding simulation: first answer public, every later answer private.
    let calls = 0;
    const resolve = async () => (++calls === 1 ? ["93.184.216.34"] : ["169.254.169.254"]);
    const pins: { host: string; pin: Pin }[] = [];
    const transport: PinnedTransport = async (url, pin) => { pins.push({ host: url.hostname, pin }); return html(url.pathname === "/robots.txt" ? "" : "<p>ok</p>", url.pathname === "/robots.txt" ? 404 : 200); };
    const r = await createSafeFetch({ resolve, transport, isDemo: () => false })("https://rebind.test/page");
    expect(r.ok).toBe(true);
    expect(pins.length).toBe(2); // robots.txt + page
    expect(pins.every((p) => p.pin.address === "93.184.216.34" && p.host === "rebind.test")).toBe(true);
    expect(pins.some((p) => p.pin.address === "169.254.169.254")).toBe(false);
    expect(calls).toBe(1); // hostname resolved exactly once for this hop
  });
  it("a hostname that is private at validation time is refused before any connect", async () => {
    let connected = false;
    const transport: PinnedTransport = async () => { connected = true; return html("x"); };
    const r = await createSafeFetch({ resolve: async () => ["10.0.0.5"], transport, isDemo: () => false })("https://x.test/");
    expect(r).toEqual({ ok: false, reason: "blocked_ip" });
    expect(connected).toBe(false);
  });
  it("each redirect hop is re-validated and re-pinned", async () => {
    const answers: Record<string, string[]> = { "a.test": ["93.184.216.34"], "b.test": ["93.184.216.35"] };
    const pins: string[] = [];
    const transport: PinnedTransport = async (url, pin) => {
      pins.push(`${url.hostname}@${pin.address}`);
      if (url.pathname === "/robots.txt") return html("", 404);
      return url.hostname === "a.test" ? html("", 302, { location: "https://b.test/final" }) : html("done");
    };
    const r = await createSafeFetch({ resolve: async (h) => answers[h] ?? [], transport, isDemo: () => false })("https://a.test/");
    expect(r).toMatchObject({ ok: true, text: "done", finalUrl: "https://b.test/final" });
    expect(pins).toContain("a.test@93.184.216.34");
    expect(pins).toContain("b.test@93.184.216.35");
  });
  it("redirect to a host that now resolves private is blocked and never connected", async () => {
    const pins: string[] = [];
    const transport: PinnedTransport = async (url, pin) => {
      pins.push(`${url.hostname}@${pin.address}`);
      return url.pathname === "/robots.txt" ? html("", 404) : html("", 302, { location: "https://internal.test/admin" });
    };
    const resolve = async (h: string) => (h === "internal.test" ? ["10.0.0.9"] : ["93.184.216.34"]);
    expect(await createSafeFetch({ resolve, transport, isDemo: () => false })("https://a.test/")).toEqual({ ok: false, reason: "blocked_ip" });
    expect(pins.some((p) => p.startsWith("internal.test"))).toBe(false);
  });
});
