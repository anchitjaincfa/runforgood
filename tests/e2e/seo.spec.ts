import { expect, test } from "@playwright/test";

// (11) SEO / demo isolation over HTTP.
test("robots.txt disallows everything in demo", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const txt = await res.text();
  expect(txt).toMatch(/User-Agent: \*/i);
  expect(txt).toMatch(/Disallow: \/\s*$/m);
  expect(txt).not.toMatch(/^Allow:/im);
  expect(txt).not.toMatch(/Sitemap:/i);
});

test("sitemap.xml has no listing or charity URLs but does list guides", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? "");
  expect(locs.length).toBeGreaterThan(5);
  expect(locs.filter((l) => l.includes("/spots/"))).toEqual([]);
  expect(locs.filter((l) => l.includes("/charities/"))).toEqual([]);
  expect(locs.some((l) => l.includes("/guides/"))).toBe(true);
});

test("RSS feed is valid XML and empty on purpose in demo", async ({ request }) => {
  const res = await request.get("/feeds/spots.xml");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/xml/);
  const xml = await res.text();
  expect(xml.startsWith("<?xml")).toBe(true);
  expect(xml).toContain("<rss");
  expect(xml).toContain("</rss>");
  expect(xml).not.toContain("<item>");
});

test("ICS feed is a valid, empty calendar in demo", async ({ request }) => {
  const res = await request.get("/feeds/spots.ics");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/text\/calendar/);
  const ics = await res.text();
  expect(ics.startsWith("BEGIN:VCALENDAR")).toBe(true);
  expect(ics.trim().endsWith("END:VCALENDAR")).toBe(true);
  expect(ics).not.toContain("BEGIN:VEVENT");
});

test("per-listing ICS download works for a dated listing", async ({ request }) => {
  const res = await request.get("/spots/gold-fresh-confirmed/ics");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("BEGIN:VEVENT");
});

for (const slug of ["faq", "how-charity-spots-work"]) {
  test(`guide ${slug} carries FAQPage JSON-LD`, async ({ page }) => {
    await page.goto(`/guides/${slug}`);
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = blocks.flatMap((b) => { try { const j = JSON.parse(b) as { "@type"?: string }; return [j["@type"] ?? ""]; } catch { return ["INVALID_JSON"]; } });
    expect(types).not.toContain("INVALID_JSON");
    expect(types).toContain("FAQPage");
  });
}

test("demo listing pages carry no JSON-LD and no index signal", async ({ page }) => {
  const res = await page.goto("/spots/gold-fresh-confirmed");
  expect(res?.headers()["x-robots-tag"] ?? "").toMatch(/noindex/);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("web manifest is served", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  expect(((await res.json()) as { name?: string }).name).toBeTruthy();
});
