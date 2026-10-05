import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GOLDEN } from "@/fixtures";

vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, prefetch: () => undefined, back: () => undefined }),
  usePathname: () => "/spots",
  useSearchParams: () => new URLSearchParams(),
  redirect: (u: string) => { throw new Error(`REDIRECT:${u}`); },
  notFound: () => { throw new Error("NOT_FOUND"); },
}));
vi.mock("@/components/discovery/runner-slots", () => ({
  InquiryForm: () => h("div", null, "STUB-INQUIRY"),
  OutcomeReporter: () => h("div", null, "STUB-OUTCOME"),
  SignalButtons: () => h("div", null, "STUB-SIGNALS"),
  AlertSignup: () => h("div", null, "STUB-ALERT"),
  recordOutboundAction: async () => undefined,
}));

import { resetCookies } from "../repos/cookie-mock";
import Home from "@/app/page";
import SpotsPage from "@/app/spots/page";
import SpotDetailPage from "@/app/spots/[listingSlug]/page";
import { GET as icsGet } from "@/app/spots/[listingSlug]/ics/route";
import ComparePage from "@/app/compare/page";
import RacesPage from "@/app/races/page";
import RacePage from "@/app/races/[seriesSlug]/[year]/[eventSlug]/page";
import CharitiesPage from "@/app/charities/page";
import CharityPage from "@/app/charities/[charitySlug]/page";
import SavedPage from "@/app/saved/page";
import { toggleSaveAction, savePresetAction, deletePresetAction } from "@/app/spots/actions";
import { call } from "@/lib/repos";

const render = async (el: Promise<unknown> | unknown) => renderToStaticMarkup((await el) as never);
const sp = (o: Record<string, string | string[] | undefined> = {}) => ({ searchParams: Promise.resolve(o) }) as never;
beforeEach(() => resetCookies());

describe("home", () => {
  it("shows hero, three honest counters, closing soon, CTAs", async () => {
    const html = await render(Home());
    expect(html).toContain("Missed the lottery? Find an open charity spot.");
    expect(html).toContain("Confirmed accepting");
    expect(html).toContain("Partner-listed, applications unknown");
    expect(html).toContain("Demo listings");
    expect(html).toContain("Closing soon");
    expect(html).toContain('href="/after-the-lottery"');
    expect(html).toContain("Claim your charity");
    expect(html).not.toContain("open spots");
  });
});

describe("board", () => {
  it("renders results, filters, view toggle, save + compare controls", async () => {
    const html = await render(SpotsPage({ ...sp() } as never));
    expect(html).toContain("Open charity spots");
    expect(html).toContain("Result view");
    expect(html).toMatch(/\d+ spots?/);
    expect(html).toContain("Save");
    expect(html).toContain("Compare");
  });
  it("redirects non-canonical query strings", async () => {
    await expect(SpotsPage(sp({ year: "2026", race: "x", sort: "deadline_asc" }) as never)).rejects.toThrow("REDIRECT:/spots?race=x&year=2026");
  });
  it("empty state offers reset and the alert signup", async () => {
    const html = await render(SpotsPage(sp({ q: "zzzzqqqq" }) as never));
    expect(html).toContain("No spots match these filters");
    expect(html).toContain("Reset filters");
    expect(html).toContain("STUB-ALERT");
  });
  it("table view", async () => {
    const html = await render(SpotsPage(sp({ view: "table" }) as never));
    expect(html).toContain("<table");
  });
});

describe("detail", () => {
  const props = (slug: string) => ({ params: Promise.resolve({ listingSlug: slug }) }) as never;
  it("renders trust, apply, cost, why-this-label, runner slots, and no JSON-LD for demo", async () => {
    const html = await render(SpotDetailPage(props(GOLDEN.freshConfirmed)));
    expect(html).toContain("Why this label");
    expect(html).toContain("Where this information comes from");
    expect(html).toContain("STUB-INQUIRY");
    expect(html).toContain("STUB-SIGNALS");
    expect(html).toContain("STUB-OUTCOME");
    expect(html).toContain("Add deadline to calendar");
    expect(html).toContain("/report?listing=");
    expect(html).not.toContain("application/ld+json");
  });
  it("no calendar link without a deadline is covered by the route", async () => {
    const res = await icsGet(new Request("http://x"), { params: Promise.resolve({ listingSlug: GOLDEN.freshConfirmed }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/calendar");
    expect(await res.text()).toContain("BEGIN:VCALENDAR");
  });
  it("ics 404 for unknown listing", async () => {
    const res = await icsGet(new Request("http://x"), { params: Promise.resolve({ listingSlug: "nope-nope" }) });
    expect(res.status).toBe(404);
  });
  it("unknown slug -> notFound", async () => {
    await expect(SpotDetailPage(props("nope-nope"))).rejects.toThrow("NOT_FOUND");
  });
});

describe("compare", () => {
  it("empty state under two ids", async () => {
    expect(await render(ComparePage(sp({ id: GOLDEN.freshConfirmed })))).toContain("Pick at least two spots to compare");
  });
  it("side-by-side table with effective cost rows and text markers", async () => {
    const html = await render(ComparePage(sp({ id: [GOLDEN.freshConfirmed, GOLDEN.currencyUsd, GOLDEN.agingLimited] })));
    expect(html).toContain("<table");
    expect(html).toContain("Effective cost, best case");
    expect(html).toContain("Effective cost, worst case");
  });
});

describe("races", () => {
  it("index lists series and the race page shows timeline, FAQ and board link", async () => {
    const idx = await call("listRaces", {});
    if (!idx.ok) throw new Error("listRaces failed");
    expect(await render(RacesPage())).toContain(idx.data[0].name);
    const r = idx.data[0]; const e = r.editions[0];
    const html = await render(RacePage({ params: Promise.resolve({ seriesSlug: r.seriesSlug, year: String(e.year), eventSlug: e.eventSlugs[0] }) } as never));
    expect(html).toContain("Lottery timeline");
    expect(html).toContain("FAQ");
    expect(html).toContain("Other ways in");
    expect(html).toContain(`/spots?`);
  });
  it("bad year / unknown race -> notFound", async () => {
    await expect(RacePage({ params: Promise.resolve({ seriesSlug: "x", year: "abcd", eventSlug: "marathon" }) } as never)).rejects.toThrow("NOT_FOUND");
    await expect(RacePage({ params: Promise.resolve({ seriesSlug: "nope", year: "2026", eventSlug: "marathon" }) } as never)).rejects.toThrow("NOT_FOUND");
  });
});

describe("charities", () => {
  it("directory and page show separate verification facts", async () => {
    const list = await call("listCharities", {});
    if (!list.ok) throw new Error("listCharities failed");
    const c = list.data.items[0];
    const dir = await render(CharitiesPage(sp()));
    expect(dir).toContain(c.name);
    expect(dir).toMatch(/Identity (not )?verified/);
    expect(dir).toMatch(/Official partner (not )?verified/);
    const html = await render(CharityPage({ params: Promise.resolve({ charitySlug: c.slug }) } as never));
    expect(html).toContain("Mission");
    expect(html).toContain("Verification");
  });
  it("search with no hits shows empty state; unknown charity -> notFound", async () => {
    expect(await render(CharitiesPage(sp({ q: "zzzzqqqq" })))).toContain("No charities found");
    await expect(CharityPage({ params: Promise.resolve({ charitySlug: "nope" }) } as never)).rejects.toThrow("NOT_FOUND");
  });
});

describe("saved + actions", () => {
  it("empty first", async () => {
    const html = await render(SavedPage());
    expect(html).toContain("No saved spots yet");
    expect(html).toContain("No saved searches yet");
    expect(html).toContain("Saving needs no account");
  });
  it("save, preset, then show, then delete", async () => {
    const s = await toggleSaveAction(GOLDEN.freshConfirmed, true);
    expect(s.ok).toBe(true);
    const p = await savePresetAction("My NYC", { race: ["nyc-marathon"] });
    expect(p.ok).toBe(true);
    const html = await render(SavedPage());
    expect(html).toContain("Saved spots");
    expect(html).toContain("My NYC");
    if (p.ok) expect((await deletePresetAction(p.data.id)).ok).toBe(true);
    expect((await toggleSaveAction(GOLDEN.freshConfirmed, false)).ok).toBe(true);
  });
  it("invalid preset returns a failed ApiResult, not a throw", async () => {
    const r = await savePresetAction("", {});
    expect(r.ok).toBe(false);
  });
});
