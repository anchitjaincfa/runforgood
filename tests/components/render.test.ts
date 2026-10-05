import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApplyBox, ListingCard, ListingGrid, ListingTable, StatusChips, TrustRow, CostBreakdown, EvidenceList, SignalsBar, PolicyList } from "@/components/listings";
import { ConsentNote, EmptyState, ErrorState, ListingGridSkeleton, LoadMoreLink, SimulatedNotice, Unauthorized, PageHeader, Breadcrumbs } from "@/components/system";
import { Honeypot } from "@/components/ui/field";
import { fail } from "@/contract/result";
import { BLOCKED_DETAIL, DETAIL, SUMMARY, UNKNOWN_SUMMARY } from "./_fixtures";

const r = renderToStaticMarkup;

describe("ApplyBox", () => {
  it("shows an external noopener link only when applyAllowed", () => {
    const html = r(h(ApplyBox, { detail: DETAIL }));
    expect(html).toContain('href="https://example.org/apply"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain("noopener noreferrer nofollow");
  });
  it("shows the blocked reason and no link otherwise", () => {
    const html = r(h(ApplyBox, { detail: BLOCKED_DETAIL }));
    expect(html).not.toContain("example.org/apply");
    expect(html).toContain("Applications closed on the charity");
    expect(r(h(ApplyBox, { detail: { ...BLOCKED_DETAIL, application: { applyAllowed: false } } }))).toContain("not available");
  });
});

describe("listing views", () => {
  it("card links to the spot, shows trust, status text, tz deadline and demo badge", () => {
    const html = r(h(ListingCard, { listing: SUMMARY }));
    expect(html).toContain('href="/spots/demo-charity-a-boston-2027"');
    expect(html).toContain("Boston Marathon 2027"); expect(html).toContain("Demo Charity A");
    expect(html).toContain("Accepting applications"); expect(html).toContain("Limited spots"); expect(html).toContain("Application required");
    expect(html).toContain("Demo"); expect(html).toContain("Shortfall is your liability");
    expect(html).toMatch(/E[SD]T/);
  });
  it("card with unknowns is explicit", () => {
    const html = r(h(ListingCard, { listing: UNKNOWN_SUMMARY, compareChecked: true }));
    expect(html).toContain("Minimum unknown"); expect(html).toContain("Deadline not published"); expect(html).toContain("Spots unknown"); expect(html).toContain("Selected to compare");
  });
  it("table is semantic with caption, scope=col and aria-sort", () => {
    const html = r(h(ListingTable, { listings: [SUMMARY, UNKNOWN_SUMMARY], caption: "Open spots", sortHref: (k: string) => `/spots?sort=${k}`, currentSort: "minimum_asc" }));
    expect(html).toContain("<caption"); expect(html).toContain("Open spots"); expect(html).toContain('scope="col"');
    expect(html).toContain('aria-sort="ascending"'); expect(html).toContain('aria-sort="none"');
    expect(html).toContain("/spots?sort=deadline_asc");
  });
  it("table without sortHref has no aria-sort", () => { expect(r(h(ListingTable, { listings: [SUMMARY], caption: "c" }))).not.toContain("aria-sort"); });
  it("grid switches view", () => {
    expect(r(h(ListingGrid, { listings: [SUMMARY], view: "table" }))).toContain("<table");
    expect(r(h(ListingGrid, { listings: [SUMMARY], view: "cards" }))).not.toContain("<table");
  });
  it("trust row and chips", () => {
    expect(r(h(TrustRow, { trust: SUMMARY.trust, isDemo: true }))).toContain("Demo");
    expect(r(h(TrustRow, { trust: SUMMARY.trust, isDemo: false }))).not.toContain(">Demo<");
    expect(r(h(StatusChips, { listing: UNKNOWN_SUMMARY }))).toContain("Applications closed");
  });
  it("detail sections", () => {
    expect(r(h(CostBreakdown, { detail: DETAIL }))).toContain("Unknown");
    expect(r(h(EvidenceList, { evidence: DETAIL.evidence }))).toContain("Source (opens in a new tab)");
    expect(r(h(EvidenceList, { evidence: [] }))).toContain("No sources recorded");
    expect(r(h(SignalsBar, { signals: DETAIL.communitySignals }))).toContain("2 say it looks open");
    expect(r(h(PolicyList, { policies: DETAIL.policies, constraints: DETAIL.constraints }))).toContain("18+");
  });
});

describe("system components", () => {
  it("empty state", () => { const html = r(h(EmptyState, { title: "No spots", body: "Try again" })); expect(html).toContain("No spots"); expect(html).toContain("Try again"); });
  it("error state shows code, request id and retry hint", () => {
    const e = fail("RATE_LIMITED", "Slow down", { requestId: "req_abc" }).error;
    const html = r(h(ErrorState, { error: e }));
    expect(html).toContain('role="alert"'); expect(html).toContain("RATE_LIMITED"); expect(html).toContain("req_abc"); expect(html).toContain("try again");
    expect(r(h(ErrorState, { error: fail("INTERNAL", "x", { requestId: "r" }).error }))).not.toContain("temporary");
  });
  it("unauthorized links to sign in", () => { const html = r(h(Unauthorized, { role: "admin" })); expect(html).toContain('href="/sign-in"'); expect(html).toContain("admin"); });
  it("simulated notice only when simulated", () => { expect(r(h(SimulatedNotice, { simulated: true }))).toContain("Preview"); expect(r(h(SimulatedNotice, { simulated: false }))).toBe(""); });
  it("consent note links privacy; honeypot stays hidden", () => {
    expect(r(h(ConsentNote))).toContain('href="/privacy"');
    const hp = r(h(Honeypot)); expect(hp).toContain('aria-hidden="true"'); expect(hp).toContain('tabindex="-1"');
    expect(r(h(ListingCard, { listing: SUMMARY }))).not.toContain('name="hp"');
  });
  it("skeleton, pagination, header, breadcrumbs", () => {
    expect(r(h(ListingGridSkeleton, { count: 2 }))).toContain('aria-busy="true"');
    expect(r(h(LoadMoreLink, { href: "/spots?cursor=x", label: "More" }))).toContain('href="/spots?cursor=x"');
    const ph = r(h(PageHeader, { title: "Spots", breadcrumbs: [{ label: "Home", href: "/" }, { label: "Spots" }] }));
    expect(ph).toContain("<h1"); expect(ph).toContain('aria-current="page"'); expect(ph).toContain('aria-label="Breadcrumb"');
    expect(r(h(Breadcrumbs, { items: [] }))).toBe("");
  });
});
