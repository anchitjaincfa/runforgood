import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GOLDEN } from "@/fixtures";
import { alertTokenFor } from "@/lib/repos/tokens";
import { resetCookies } from "../repos/cookie-mock";
import { AlertSignup, InquiryForm, OutcomeReporter, SignalButtons } from "@/components/runner";

vi.mock("next/headers", async () => (await import("../repos/cookie-mock")).headersMock);
beforeEach(() => resetCookies());

const r = (e: ReactElement) => renderToStaticMarkup(e);
const sp = (o: Record<string, string | string[]> = {}) => ({ searchParams: Promise.resolve(o), params: Promise.resolve({}) }) as never;

describe("runner components render", () => {
  it("InquiryForm: required consent, counter, honeypot", () => {
    const html = r(h(InquiryForm, { listingId: GOLDEN.freshConfirmed, listingSlug: "s" }));
    expect(html).toContain("1000 of 1000 characters left");
    expect(html).toContain('name="consentShare"');
    expect(html).toContain('name="hp"');
  });
  it("OutcomeReporter: five radios and the self-reported copy", () => {
    const html = r(h(OutcomeReporter, { listingId: GOLDEN.freshConfirmed }));
    expect(html.match(/type="radio"/g)?.length).toBe(5);
    expect(html).toContain("Self-reported, never inferred");
  });
  it("SignalButtons: counts and not-verification note", () => {
    const html = r(h(SignalButtons, { listingId: "x", signals: { contacted: 2, looksOpen: 3, looksClosed: 1 } }));
    expect(html).toContain("Community signals are not verification");
    expect(html).toContain("3 so far");
  });
  it("AlertSignup: summarises the query in words and carries consent", () => {
    const html = r(h(AlertSignup, { query: { cause: ["health"] } }));
    expect(html).toContain("Health");
    expect(html).toContain('name="consent"');
  });
});

describe("page smoke", () => {
  it("spot finder: empty form, then results with reason chips and the rules text", async () => {
    const { default: Page } = await import("@/app/spot-finder/page");
    const empty = r(await Page(sp()));
    expect(empty).toContain("not AI opinion");
    expect(empty).toContain("Answer the questions");
    const res = r(await Page(sp({ go: "1", budget: "5000", cause: ["health"] })));
    expect(res).toContain("Why this ranked here");
    expect(res).toMatch(/matching (spot|spots)|No spots match/);
  });
  it("spot finder: impossible quiz gives the no-match state", async () => {
    const { default: Page } = await import("@/app/spot-finder/page");
    const html = r(await Page(sp({ go: "1", race: "no-such-race" })));
    expect(html).toContain("No spots match");
  });
  it("planner: plan, templates, mock progress, cost", async () => {
    const { default: Page } = await import("@/app/fundraising-planner/page");
    const html = r(await Page(sp({ listing: GOLDEN.freshConfirmed, weeks: "10", network: "40", gift: "50" })));
    expect(html).toContain("Message templates");
    expect(html).toContain("Mock, not a live page");
    expect(html).toContain("0% of");
    expect(html).toContain("Cost calculator");
    expect(html).toContain("Best case");
  });
  it("planner: listing with no minimum does not crash", async () => {
    const { default: Page } = await import("@/app/fundraising-planner/page");
    const html = r(await Page(sp({ listing: GOLDEN.rosterUnknown })));
    expect(html).toContain("Cost calculator");
  });
  it("planner: unknown listing is a friendly empty state", async () => {
    const { default: Page } = await import("@/app/fundraising-planner/page");
    expect(r(await Page(sp({ listing: "nope-nope" })))).toContain("could not find that listing");
  });
  it("after the lottery", async () => {
    const { default: Page } = await import("@/app/after-the-lottery/page");
    const html = r(await Page());
    expect(html).toContain("What to do next");
    expect(html).toContain("Closing soon");
  });
  it("report page with and without a listing", async () => {
    const { default: Page } = await import("@/app/report/page");
    const some = r(await Page(sp({ listing: GOLDEN.freshConfirmed })));
    expect(some).toContain("Information looks out of date");
    expect(some).toContain('name="hp"');
    expect(r(await Page(sp()))).toContain("Which listing?");
    expect(r(await Page(sp({ listing: "zzz-missing" })))).toContain("could not find that listing");
  });
  it("alerts: confirm and manage pages, invalid token is a friendly state", async () => {
    const confirm = (await import("@/app/alerts/confirm/[token]/page")).default;
    const manage = (await import("@/app/alerts/manage/[token]/page")).default;
    const token = alertTokenFor("al-1a2b3c4d");
    expect(r(await confirm({ params: Promise.resolve({ token }) } as never))).toContain("Confirm my alerts");
    const m = r(await manage({ params: Promise.resolve({ token }) } as never));
    expect(m).toContain("Export my data");
    expect(m).toContain("Delete my data");
    expect(m).toContain("d***@example.com");
    const bad = r(await manage({ params: Promise.resolve({ token: "garbage-token-value-123" }) } as never));
    expect(bad).toContain("This link is not valid");
    expect(bad).not.toMatch(/@/);
  });
});

describe("server actions", () => {
  it("report action returns a reference id and rate limits are friendly", async () => {
    const { reportAction } = await import("@/app/report/actions");
    const f = new FormData();
    f.append("listingId", GOLDEN.freshConfirmed); f.append("reason", "stale"); f.append("hp", "");
    const s = await reportAction({ status: "idle" }, f);
    expect(s.status).toBe("ok");
    expect(s.id).toBeTruthy();
    const bad = new FormData(); bad.append("listingId", GOLDEN.freshConfirmed); bad.append("reason", "nonsense");
    expect((await reportAction({ status: "idle" }, bad)).fieldErrors?.reason).toBeTruthy();
  });
  it("honeypot is swallowed as success", async () => {
    const { inquiryAction } = await import("@/components/runner/actions");
    const f = new FormData(); f.append("hp", "bot");
    expect((await inquiryAction({ status: "idle" }, f)).status).toBe("ok");
  });
  it("alert signup then export, delete and bad-token paths", async () => {
    const { alertSignupAction } = await import("@/components/runner/actions");
    const a = await import("@/app/alerts/actions");
    const f = new FormData(); f.append("email", "x@example.com"); f.append("frequency", "weekly"); f.append("consent", "on"); f.append("query", "{}");
    expect((await alertSignupAction({ status: "idle" }, f)).status).toBe("ok");
    const noConsent = new FormData(); noConsent.append("email", "x@example.com");
    expect((await alertSignupAction({ status: "idle" }, noConsent)).fieldErrors?.consent).toBeTruthy();
    const t = new FormData(); t.append("token", alertTokenFor("al-1a2b3c4d"));
    const ex = await a.exportAction({ status: "idle" }, t);
    expect(ex.status).toBe("ok");
    expect(JSON.parse(ex.data as string).alerts).toHaveLength(1);
    expect((await a.deleteAction({ status: "idle" }, t)).status).toBe("ok");
    const bad = new FormData(); bad.append("token", "garbage-token-value-123");
    expect((await a.deleteAction({ status: "idle" }, bad)).status).toBe("error");
    expect((await a.unsubscribeAction({ status: "idle" }, bad)).status).toBe("ok"); // same answer for unknown tokens
  });
});
