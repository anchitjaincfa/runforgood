import { expect, type BrowserContext, type Page, type Response } from "@playwright/test";

export const BASE_URL = (process.env.BASE_URL || "https://runforgood-app.vercel.app").replace(/\/$/, "");
export const DEMO_ROLE_COOKIE = "rf_demo_role";

/** Console messages we knowingly tolerate. Each entry MUST say why. */
export const CONSOLE_ALLOWLIST: { match: RegExp; reason: string }[] = [
  { match: /\/_vercel\/(insights|speed-insights)/, reason: "Vercel analytics beacons are not served on every deployment" },
];
/** Same-origin request failures we knowingly tolerate. */
export const REQUEST_ALLOWLIST: { match: RegExp; reason: string }[] = [
  { match: /\/_vercel\//, reason: "Vercel analytics beacons are not served on every deployment" },
];

export type Watch = { consoleErrors: string[]; pageErrors: string[]; failedRequests: string[]; badResponses: string[] };

/** Collects console errors, uncaught exceptions and failed same-origin requests. Aborted requests (navigation/prefetch cancellation) are ignored. */
export function watch(page: Page): Watch {
  const w: Watch = { consoleErrors: [], pageErrors: [], failedRequests: [], badResponses: [] };
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const where = m.location().url || "";
    const text = m.text();
    if (CONSOLE_ALLOWLIST.some((a) => a.match.test(where) || a.match.test(text))) return;
    w.consoleErrors.push(`${text} @ ${where}`);
  });
  page.on("pageerror", (e) => w.pageErrors.push(e.message));
  page.on("requestfailed", (r) => {
    const url = r.url();
    if (!url.startsWith(BASE_URL)) return;
    const err = r.failure()?.errorText ?? "";
    if (/ERR_ABORTED|NS_BINDING_ABORTED/.test(err)) return;
    if (REQUEST_ALLOWLIST.some((a) => a.match.test(url))) return;
    w.failedRequests.push(`${r.method()} ${url} ${err}`);
  });
  page.on("response", (r: Response) => {
    const url = r.url();
    if (!url.startsWith(BASE_URL) || r.status() < 400) return;
    if (REQUEST_ALLOWLIST.some((a) => a.match.test(url))) return;
    // The document under test may itself be an intentional 404 (see smoke spec); callers pass their own expectations.
    w.badResponses.push(`${r.status()} ${r.request().method()} ${url}`);
  });
  return w;
}

export function expectClean(w: Watch, opts: { allowBad?: RegExp } = {}): void {
  const bad = opts.allowBad ? w.badResponses.filter((b) => !opts.allowBad?.test(b)) : w.badResponses;
  expect(w.pageErrors, "uncaught page errors").toEqual([]);
  expect(w.consoleErrors, "console errors").toEqual([]);
  expect(w.failedRequests, "failed same-origin requests").toEqual([]);
  expect(bad, "same-origin 4xx/5xx responses").toEqual([]);
}

/** Switch the demo actor by setting the (unsigned) demo-role cookie directly. The UI path is covered in the sign-in journey. */
export async function setRole(context: BrowserContext, role: "anon" | "runner" | "charity_member" | "charity_owner" | "moderator" | "admin"): Promise<void> {
  await context.addCookies([{ name: DEMO_ROLE_COOKIE, value: role, url: BASE_URL }]);
}

/** Wait for the network to settle, but never fail the test just because a beacon keeps the connection busy. */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
}

export const GOLD = {
  fresh: "gold-fresh-confirmed", aging: "gold-aging-limited", stale: "gold-stale-hidden", roster: "gold-roster-unknown", disputed: "gold-disputed",
  expired: "gold-expired", waitlist: "gold-guaranteed-waitlist", dst: "gold-dst-boundary", usd: "gold-currency-usd", gbp: "gold-currency-gbp",
} as const;
export const alertTokenFor = (id: string): string => `alert-${id}-demo0001`;
export const confirmTokenFor = (id: string): string => `confirm-${id}-demo0001`;

export const PUBLIC_ROUTES: string[] = [
  "/", "/spots", "/spots/gold-fresh-confirmed", "/spots/gold-roster-unknown", "/spots/gold-disputed", "/spots/gold-dst-boundary",
  `/compare?id=${GOLD.usd}&id=${GOLD.gbp}`, "/compare", "/spot-finder", "/spot-finder?go=1&cause=health&beginner=1", "/fundraising-planner",
  "/fundraising-planner?listing=gold-fresh-confirmed&weeks=12", "/races", "/races/nyc-marathon/2026/marathon", "/charities", "/charities/demo-charity-alpha",
  "/after-the-lottery", "/guides", "/guides/faq", "/guides/how-charity-spots-work", "/saved", "/methodology", "/terms", "/privacy", "/report",
  "/report?listing=gold-fresh-confirmed", "/charity/claim", "/organizer/claim", "/sign-in",
];
