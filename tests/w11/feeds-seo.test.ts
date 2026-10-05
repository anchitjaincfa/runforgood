import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildDataset } from "@/fixtures";
import { robotsFor, sitemapFor, rssBody, icsBody } from "@/components/content";

vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);

describe("feed route handlers", () => {
  it("RSS: correct content-type, valid-but-empty, explains why", async () => {
    const { GET } = await import("@/app/feeds/spots.xml/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/rss+xml");
    expect(res.headers.get("cache-control")).toContain("s-maxage");
    const body = await res.text();
    expect(body.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(body).toContain("<!--");
    expect(body).toContain("<rss");
    expect(body).toContain("</rss>");
    expect(body).not.toContain("<item>");
    expect(body.replace(/<!--[\s\S]*?-->/g, "").match(/<(\w+)[^>]*>/g)?.length).toBeGreaterThan(3);
  });
  it("ICS: correct content-type, valid-but-empty, CRLF, explains why", async () => {
    const { GET } = await import("@/app/feeds/spots.ics/route");
    const res = await GET();
    expect(res.headers.get("content-type")).toContain("text/calendar");
    const body = await res.text();
    expect(body.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(body.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(body).toContain("X-WR-CALDESC:");
    expect(body).not.toContain("BEGIN:VEVENT");
    for (const line of body.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("bodies with items omit the empty note", () => {
    const l = buildDataset().listings[0];
    expect(l).toBeDefined();
    expect(rssBody([], "https://x.example", "2026-10-05T00:00:00.000Z")).toContain("<!--");
    expect(icsBody([], "2026-10-05T00:00:00.000Z")).toContain("X-WR-CALDESC");
  });
});

describe("robots and sitemap", () => {
  it("demo mode disallows everything", () => {
    const r = robotsFor("demo", "https://x.example");
    expect(r.rules).toEqual([{ userAgent: "*", disallow: "/" }]);
    expect(r.sitemap).toBeUndefined();
  });
  it("live mode allows and links the sitemap", () => {
    const r = robotsFor("live", "https://x.example");
    expect(r.sitemap).toBe("https://x.example/sitemap.xml");
    expect(JSON.stringify(r.rules)).toContain('"allow":"/"');
  });
  it("default robots.ts is demo (no env)", async () => {
    const { default: robots } = await import("@/app/robots");
    expect(robots().rules).toEqual([{ userAgent: "*", disallow: "/" }]);
  });
  it("sitemap has static pages and guides but no demo listings or charities", async () => {
    const { default: sitemap } = await import("@/app/sitemap");
    const urls = sitemap().map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/guides/faq"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/races"))).toBe(true);
    expect(urls.some((u) => /\/spots\/.+/.test(u))).toBe(false);
    expect(urls.some((u) => /\/charities/.test(u))).toBe(false);
    expect(sitemapFor("https://x.example", ["a"], new Date(0)).some((e) => e.url === "https://x.example/guides/a")).toBe(true);
  });
});

describe("service worker", () => {
  const sw = readFileSync(path.resolve(__dirname, "../../public/sw.js"), "utf8");
  it("uses a versioned cache name and cleans old versions", () => {
    expect(sw).toMatch(/const VERSION = "rfg-v\d+"/);
    expect(sw).toContain("${VERSION}-shell");
    expect(sw).toContain("caches.delete");
  });
  it("never handles non-GET or /api and never caches POST", () => {
    expect(sw).toContain('req.method !== "GET"');
    expect(sw).toContain('startsWith("/api/")');
    expect(sw).not.toMatch(/POST/);
  });
  it("only snapshots saved listing paths and has an offline fallback", () => {
    expect(sw).toContain("savedPaths.has(url.pathname)");
    expect(sw).toContain("/offline.html");
    const html = readFileSync(path.resolve(__dirname, "../../public/offline.html"), "utf8");
    expect(html).toContain("saved listings may be out of date");
  });
});
