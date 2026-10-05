import { describe, expect, it } from "vitest";
import { extractFieldsFromHtml, listingToIcs, listingsToIcs, listingsToRss, toListingSummary } from "@/lib/engine";
import { icsEscape } from "@/lib/engine/feeds";
import { GOLDEN, NOW, idx, row } from "./helpers";

const SRC = "https://demo-charity-alpha.example/run";
const html = `<html><head><style>.x{color:red}</style><script>var m="minimum $9,999";</script></head><body>
<p>Fundraising minimum: <b>$2,500</b> per runner. A $50 shirt is optional.</p>
<p>Application deadline: March 15, 2027</p>
<a href="/apply/now">Apply here</a> <a href="http://insecure.example/apply">insecure</a> <a href="https://other.example/about">about</a>
</body></html>`;

describe("extractFieldsFromHtml", () => {
  const f = extractFieldsFromHtml(html, SRC);
  const by = (name: string) => f.filter((x) => x.field === name);
  it("finds the minimum near the keyword and ignores script text and unrelated amounts", () => {
    expect(by("minimum").map((x) => x.value)).toEqual(["250000 USD"]);
  });
  it("finds the deadline", () => {
    expect(by("deadline").map((x) => x.value)).toEqual(["2027-03-15"]);
  });
  it("finds https apply links, resolved against the source, and skips insecure ones", () => {
    expect(by("apply_url").map((x) => x.value)).toEqual(["https://demo-charity-alpha.example/apply/now"]);
  });
  it("excerpts are short and confidence is a probability, never verification", () => {
    for (const x of f) {
      expect(x.excerpt.length).toBeGreaterThan(0);
      expect(x.excerpt.length).toBeLessThanOrEqual(160);
      expect(x.confidence).toBeGreaterThan(0);
      expect(x.confidence).toBeLessThan(1);
      expect(x.field).not.toMatch(/verif/i);
    }
  });
  it("other currencies, ISO dates, and day-first dates", () => {
    const g = extractFieldsFromHtml("<p>You must raise at least £1,000.50 for us.</p><p>Apply by 5 April 2027 or 2027-05-01 deadline</p>", SRC);
    expect(g.find((x) => x.field === "minimum")?.value).toBe("100050 GBP");
    expect(g.filter((x) => x.field === "deadline").map((x) => x.value).sort()).toEqual(["2027-04-05", "2027-05-01"]);
  });
  it("rejects impossible dates and yields nothing for empty input", () => {
    expect(extractFieldsFromHtml("<p>deadline: February 30, 2027</p>", SRC)).toEqual([]);
    expect(extractFieldsFromHtml("", SRC)).toEqual([]);
  });
  it("caps huge input at 500KB", () => {
    const big = `${"x ".repeat(300_000)} <p>minimum $1,000 fundraising</p>`;
    expect(extractFieldsFromHtml(big, SRC)).toEqual([]);
    const small = `<p>minimum $1,000 fundraising</p>${"y".repeat(2_000_000)}`;
    expect(extractFieldsFromHtml(small, SRC).map((x) => x.value)).toEqual(["100000 USD"]);
  });
});

describe("ICS", () => {
  const fresh = toListingSummary(idx, row(GOLDEN.freshConfirmed), NOW);
  const roster = toListingSummary(idx, row(GOLDEN.rosterUnknown), NOW);
  it("escapes per RFC5545", () => {
    expect(icsEscape("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });
  it("valid calendar with CRLF, UID, UTC stamps; skips listings without deadline", () => {
    const ics = listingsToIcs([fresh, roster], NOW);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(1);
    expect(ics).toContain(`UID:${GOLDEN.freshConfirmed}@runforgood.example`);
    expect(ics).toContain("DTSTAMP:20261005T120000Z");
    const d = new Date(fresh.deadlineAt as string).toISOString().replace(/[-:]/g, "").replace(".000", "");
    expect(ics).toContain(`DTSTART:${d}`);
    expect(ics).toContain("[Demo] Application deadline");
  });
  it("lines are folded to 75 octets", () => {
    const long = { ...fresh, charity: { ...fresh.charity, name: "Ünïcödé ".repeat(30) } };
    const ics = listingsToIcs([long], NOW);
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("single listing and no-deadline listing", () => {
    expect(listingToIcs(fresh)).toContain("BEGIN:VEVENT");
    expect(listingToIcs(roster)).not.toContain("BEGIN:VEVENT");
  });
});

describe("RSS", () => {
  const fresh = toListingSummary(idx, row(GOLDEN.freshConfirmed), NOW);
  it("absolute links, escaped XML, one item per listing", () => {
    const evil = { ...fresh, id: "x", slug: "x", charity: { ...fresh.charity, name: "A & B <c>" } };
    const rss = listingsToRss([fresh, evil], "https://rfg.example/", NOW);
    expect(rss.startsWith('<?xml version="1.0"')).toBe(true);
    expect(rss).toContain(`<link>https://rfg.example/spots/${GOLDEN.freshConfirmed}</link>`);
    expect(rss).toContain("A &amp; B &lt;c&gt;");
    expect(rss).not.toContain("A & B");
    expect((rss.match(/<item>/g) ?? []).length).toBe(2);
    expect(rss).toContain("<lastBuildDate>Mon, 05 Oct 2026 12:00:00 GMT</lastBuildDate>");
  });
});
