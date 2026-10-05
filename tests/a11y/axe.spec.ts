import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { settle, setRole } from "../e2e/helpers";

// axe-core (wcag2a, wcag2aa, wcag21aa) on ~25 representative pages in light, dark and mobile. Serious/critical violations fail the run.
// Violations that live in another workstream's component are NOT silenced by weakening the rule: each is listed in KNOWN below
// with a reason, filed in docs/requests/w12.jsonl, and printed in the log so the debt stays visible.

type Mode = "light" | "dark" | "mobile";
// `match` narrows an exception: it must match the failure summary of EVERY offending node, so a new, different contrast problem on the same page still fails.
type Known = { page: string; rule: string; modes?: Mode[]; match: RegExp; reason: string };

const KNOWN: Known[] = []; // all earlier exceptions (primary-button and dark danger-button contrast) were fixed in the product

type Target = { path: string; role?: "admin" | "charity_owner" | "moderator" };
const PAGES: Target[] = [
  { path: "/" }, { path: "/spots" }, { path: "/spots?view=table" }, { path: "/spots/gold-fresh-confirmed" }, { path: "/spots/gold-roster-unknown" },
  { path: "/spots/gold-disputed" }, { path: "/compare?id=gold-currency-usd&id=gold-currency-gbp" }, { path: "/spot-finder?go=1&cause=health&beginner=1" },
  { path: "/fundraising-planner?listing=gold-fresh-confirmed&weeks=12" }, { path: "/races" }, { path: "/races/nyc-marathon/2026/marathon" },
  { path: "/charities" }, { path: "/charities/demo-charity-alpha" }, { path: "/after-the-lottery" }, { path: "/guides" }, { path: "/guides/faq" },
  { path: "/saved" }, { path: "/methodology" }, { path: "/report?listing=gold-fresh-confirmed" }, { path: "/sign-in" }, { path: "/charity/claim" },
  { path: "/alerts/manage/alert-al-12345678-demo0001" }, { path: "/spots?q=zzzzqqqq" }, { path: "/admin" },
  { path: "/dashboard/charity/listings", role: "charity_owner" }, { path: "/admin", role: "admin" }, { path: "/admin/reports", role: "admin" },
  { path: "/admin/kpis", role: "admin" },
];

const BLOCKING = new Set(["serious", "critical"]);

function runSuite(mode: Mode): void {
  test.describe(`axe ${mode}`, () => {
    if (mode === "dark") test.use({ colorScheme: "dark" });
    if (mode === "mobile") test.use({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
    for (const { path, role } of PAGES) {
      const label = `${path}${role ? ` as ${role}` : ""}`;
      test(`${label}`, async ({ page, context }, testInfo) => {
        if (role) await setRole(context, role);
        await page.goto(path);
        await settle(page);
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        const blocking = results.violations.filter((v) => v.impact && BLOCKING.has(v.impact));
        const known: string[] = [];
        const unexpected = blocking.filter((v) => {
          const k = KNOWN.find((e) => e.page === path && e.rule === v.id && (!e.modes || e.modes.includes(mode)) && v.nodes.every((n) => e.match.test(n.failureSummary ?? "")));
          if (k) known.push(`${v.id} (${v.impact}) on ${label} [${mode}]: ${k.reason}`);
          return !k;
        });
        for (const line of known) console.log(`[a11y KNOWN] ${line}`);
        const summary = unexpected.map((v) => ({ rule: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map((n) => `${n.target.join(" ")} :: ${(n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 160)}`) }));
        if (summary.length) await testInfo.attach("axe-violations", { body: JSON.stringify(summary, null, 2), contentType: "application/json" });
        expect(summary, `axe serious/critical violations on ${label} [${mode}]\n${JSON.stringify(summary, null, 1)}`).toEqual([]);
      });
    }
  });
}

runSuite("light");
runSuite("dark");
runSuite("mobile");

test("every KNOWN a11y exception carries a reason and points at a page we test", () => {
  const paths = new Set(PAGES.map((p) => p.path));
  for (const k of KNOWN) { expect(k.reason.length, `${k.page}/${k.rule}`).toBeGreaterThan(10); expect(paths.has(k.page), `${k.page} is not an audited page`).toBe(true); }
});
