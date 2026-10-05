import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EMAIL_POLICY } from "@/contract/email";
import { JsonLd, serializeJsonLd, retentionRows, faqJsonLd } from "@/components/content";

vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);

describe("JSON-LD", () => {
  it("escapes angle brackets, ampersands and line separators", () => {
    const s = serializeJsonLd({ a: "</script><script>alert(1)</script>", b: "x & y", c: " " });
    expect(s).not.toContain("<");
    expect(s).not.toContain(">");
    expect(s).not.toContain(" ");
    expect(JSON.parse(s).a).toBe("</script><script>alert(1)</script>");
  });
  it("component never emits a raw closing script tag from data", () => {
    const html = renderToStaticMarkup(createElement(JsonLd, { data: faqJsonLd([{ q: "</script>x", a: "<b>" }]) }));
    expect(html.match(/<\/script>/g)?.length).toBe(1);
    expect(html).toContain("application/ld+json");
  });
});

describe("retention table", () => {
  it("is generated from EMAIL_POLICY", () => {
    const rows = retentionRows();
    for (const [cat, p] of Object.entries(EMAIL_POLICY)) {
      expect(rows.some((r) => r.kept === `${p.retentionDays} days`), cat).toBe(true);
    }
    expect(rows.filter((r) => /email|outreach/i.test(r.data)).length).toBe(Object.keys(EMAIL_POLICY).length);
    expect(rows.some((r) => r.data === "Analytics events" && r.kept === "90 days")).toBe(true);
  });
  it("privacy page renders the table, cookies and the demo statement", async () => {
    const { default: Privacy } = await import("@/app/privacy/page");
    const html = renderToStaticMarkup(Privacy());
    for (const c of ["rf_sid", "rf_preview", "rf_demo_role", "rf-theme"]) expect(html).toContain(c);
    for (const p of Object.values(EMAIL_POLICY)) expect(html).toContain(`${p.retentionDays} days`);
    expect(html).toMatch(/not legal advice/);
  });
});

describe("pages smoke", () => {
  it("guides index and a guide render", async () => {
    const idx = await (await import("@/app/guides/page")).default();
    expect(renderToStaticMarkup(idx)).toContain("Guides");
    const page = (await import("@/app/guides/[slug]/page")).default;
    const el = await page({ params: Promise.resolve({ slug: "faq" }) } as never);
    const html = renderToStaticMarkup(el);
    expect(html).toContain("Do you sell bibs?");
    expect(html).toContain("FAQPage");
    const missing = await page({ params: Promise.resolve({ slug: "nope" }) } as never);
    expect(renderToStaticMarkup(missing)).toContain("not found");
  });
  it("methodology renders disclosure text", async () => {
    const html = renderToStaticMarkup((await import("@/app/methodology/page")).default());
    expect(html).toContain("Paid placement never changes organic ranking");
    expect(html).toContain("Organization");
  });
});
