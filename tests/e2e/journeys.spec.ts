import { expect, test, type Page } from "@playwright/test";
import { GOLD, alertTokenFor, expectClean, settle, setRole, watch } from "./helpers";

const resultsStatus = (page: Page) => page.getByRole("status").filter({ hasText: /\d+ results?/ }).first();
const countOf = async (page: Page): Promise<number> => {
  const t = (await resultsStatus(page).textContent()) ?? "";
  return Number(/(\d+) results?/.exec(t)?.[1] ?? NaN);
};

test.describe("(1) board", () => {
  test("filters via the UI update the canonical URL and the live region; view, sort and load more work", async ({ page }) => {
    const w = watch(page);
    await page.goto("/spots");
    await settle(page);
    const all = await countOf(page);
    expect(all).toBeGreaterThan(20);

    // checkbox filter: availableOnly
    await page.getByLabel("Confirmed available only").click(); // controlled checkbox: state follows the URL, so click (not check)
    await expect(page).toHaveURL(/availableOnly=true/);
    await expect.poll(() => countOf(page)).toBeLessThan(all);
    const avail = await countOf(page);

    // race filter
    await page.getByLabel("New York City Marathon", { exact: true }).click();
    await expect(page).toHaveURL(/race=nyc-marathon/);
    await expect.poll(() => countOf(page)).toBeLessThanOrEqual(avail);

    // deadline filter via the form
    await page.getByLabel("Deadline on or before").fill("2026-12-31");
    await page.getByRole("button", { name: "Apply search fields" }).click();
    await expect(page).toHaveURL(/deadlineBefore=2026-12-31/);
    // canonical: keys are sorted and defaults omitted
    const params = [...new URL(page.url()).searchParams.keys()];
    expect(params).toEqual([...params].sort());
    expect(page.url()).not.toMatch(/sort=deadline_asc|view=cards|limit=20/);
    // active filter chips mirror the URL
    await expect(page.getByRole("list", { name: "Active filters" })).toBeVisible();

    // reset
    await page.getByRole("button", { name: "Reset filters" }).click();
    await expect(page).toHaveURL(/\/spots$/);
    await expect.poll(() => countOf(page)).toBe(all);

    // table / cards
    await page.getByRole("link", { name: "Table view" }).click();
    await expect(page).toHaveURL(/view=table/);
    await expect(page.getByRole("table")).toBeVisible();
    await page.getByRole("link", { name: "Cards view" }).click();
    await expect(page).not.toHaveURL(/view=table/);
    await expect(page.getByRole("table")).toHaveCount(0);

    // sort
    await page.getByLabel("Sort by").selectOption("minimum_asc");
    await expect(page).toHaveURL(/sort=minimum_asc/);

    // load more
    await page.getByRole("link", { name: /^Load more/ }).click();
    await expect(page).toHaveURL(/cursor=/);
    expectClean(w);
  });

  test("open a detail page, Save it, and see it on /saved (overlay)", async ({ page }) => {
    await page.goto("/spots");
    await page.getByRole("link", { name: /^View details for / }).first().click();
    await expect(page).toHaveURL(/\/spots\/[a-z0-9-]+$/);
    await expect(page.locator("h1")).toHaveCount(1);
    const detailUrl = page.url();
    const save = page.getByRole("button", { name: /^Save / }).first();
    await save.click();
    await expect(page.getByRole("button", { name: /^Saved/ }).first()).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Saved.", { exact: true }).first()).toBeAttached();
    await page.goto("/saved");
    const slug = detailUrl.split("/").pop() ?? "";
    await expect(page.locator(`a[href="/spots/${slug}"]`).first()).toBeVisible();
  });

  test("a saved search preset persists in the overlay", async ({ page }) => {
    await page.goto("/spots?cause=health");
    await settle(page);
    await page.getByLabel("Name this search").fill("Health spots");
    await page.getByRole("button", { name: "Save this search" }).click();
    await expect(page.getByText('Saved search "Health spots".').first()).toBeAttached(); // wait for the server action before navigating away
    await page.goto("/saved");
    await expect(page.getByText("Health spots").first()).toBeVisible();
  });
});

test.describe("(2) detail", () => {
  test("roster-only page has no Apply link; disputed shows its label and no Apply", async ({ page }) => {
    await page.goto(`/spots/${GOLD.roster}`);
    await expect(page.getByRole("link", { name: /^Apply/ })).toHaveCount(0);
    await expect(page.locator('a[target="_blank"][href^="https://"]')).toHaveCount(0);
    await page.goto(`/spots/${GOLD.disputed}`);
    await expect(page.getByText("Disputed — under review").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /^Apply/ })).toHaveCount(0);
  });

  test("fresh confirmed page has an external Apply link with noopener", async ({ page }) => {
    await page.goto(`/spots/${GOLD.fresh}`);
    const apply = page.getByRole("link", { name: /^Apply on the charity/ });
    await expect(apply).toBeVisible();
    await expect(apply).toHaveAttribute("href", /^https:\/\//);
    await expect(apply).toHaveAttribute("rel", /noopener/);
    await expect(apply).toHaveAttribute("target", "_blank");
  });

  test("report-a-problem submit shows a reference and the preview notice; honeypot is hidden", async ({ page }) => {
    const w = watch(page);
    await page.goto(`/report?listing=${GOLD.fresh}`);
    const hp = page.locator('input[name="hp"]');
    await expect(hp).toHaveCount(1);
    const box = await hp.evaluate((el) => { const wrap = el.closest('[aria-hidden="true"]'); const r = (wrap ?? el).getBoundingClientRect(); return { w: r.width, h: r.height, hiddenParent: !!wrap }; });
    expect(box.hiddenParent).toBe(true);
    expect(box.w <= 1 && box.h <= 1, `honeypot must be visually hidden, got ${box.w}x${box.h}`).toBe(true);

    await page.getByLabel("What is wrong?").selectOption("wrong_deadline");
    await page.getByLabel(/^Details/).fill("The deadline on the charity site is different.");
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Preview — not submitted")).toBeVisible();
    await expect(page.getByText(/Your reference is/)).toBeVisible();
    await expect(page.locator("code").filter({ hasText: /^rp-/ })).toHaveCount(1);
    expectClean(w);
  });

  test("report form shows field errors when the reason is missing", async ({ page }) => {
    await page.goto("/report");
    await page.getByLabel("Which listing?").selectOption(GOLD.fresh);
    // bypass the browser's own required validation to prove the server validates too
    await page.evaluate(() => { document.querySelector("form")?.setAttribute("novalidate", ""); });
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText(/choose|required|invalid|something went wrong|check/i).first()).toBeVisible();
  });
});

test.describe("(3) alert signup", () => {
  test("empty-state signup -> simulated notice -> demo confirm link -> manage page", async ({ page, context }) => {
    const w = watch(page);
    await page.goto("/spots?q=zzzzqqqq");
    await expect(page.getByText("No spots match these filters")).toBeVisible();
    await page.getByRole("textbox", { name: "Email" }).fill("runner@example.com");
    await page.getByRole("checkbox", { name: /I agree to receive these alert emails/ }).check();
    await page.getByRole("button", { name: "Sign up for alerts" }).click();
    await expect(page.getByText(/Check your inbox/)).toBeVisible();
    await expect(page.getByText("Preview — not submitted")).toBeVisible();

    // The alert id is derived from (session, email); the same session via the API yields the demo token.
    const res = await context.request.post("/api/v1/alerts", {
      data: { email: "runner@example.com", query: {}, frequency: "weekly", timezone: "UTC", consent: { policyVersion: "2026-10-05", acceptedAt: new Date().toISOString() } },
    });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { ok: boolean; data: { id: string; confirmationSent: boolean } };
    expect(body.data.confirmationSent).toBe(true);
    const token = alertTokenFor(body.data.id);

    await page.goto(`/alerts/confirm/${token}`);
    await expect(page.locator("h1")).toHaveText(/Confirm your alerts/);
    await page.getByRole("button", { name: "Confirm my alerts" }).click();
    await expect(page.getByText(/You will get alerts/)).toBeVisible();
    await page.getByRole("link", { name: "Manage your alert preferences" }).click();
    await expect(page).toHaveURL(/\/alerts\/manage\//);
    await expect(page.getByRole("heading", { name: "Preferences" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Unsubscribe" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Export my data" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Delete my data" })).toBeVisible();
    expectClean(w);
  });

  test("an invalid confirm token shows an invalid-link state, not an error page", async ({ page }) => {
    const res = await page.goto("/alerts/confirm/not-a-real-token-at-all");
    expect(res?.status()).toBe(200);
    await expect(page.getByText(/invalid|expired/i).first()).toBeVisible();
  });
});

test.describe("(4) spot finder", () => {
  test("quiz yields ranked results with reason chips", async ({ page }) => {
    await page.goto("/spot-finder");
    await page.getByLabel("Health", { exact: true }).check();
    await page.getByRole("checkbox", { name: /I am a beginner/ }).check();
    await page.getByRole("button", { name: "Find my spots" }).click();
    await expect(page).toHaveURL(/go=1/);
    await expect(page.getByRole("heading", { name: /matching spots, best fit first/ })).toBeVisible();
    await expect(page.getByText(/#1 · fit score \d+/)).toBeVisible();
    await expect(page.getByText(/\+\d+ Matches a cause you picked/).first()).toBeVisible();
    // ranking is deterministic: the same answers give the same first result
    const first = await page.locator('a[href^="/spots/"]').first().getAttribute("href");
    await page.reload();
    expect(await page.locator('a[href^="/spots/"]').first().getAttribute("href")).toBe(first);
  });
});

test.describe("(5) planner and cost calculator", () => {
  test("plan and cost are computed for a chosen spot", async ({ page }) => {
    await page.goto("/fundraising-planner");
    await page.getByLabel("Which spot?").selectOption(GOLD.fresh);
    await page.getByRole("button", { name: "Build my plan" }).click();
    await expect(page.getByRole("heading", { name: "Your plan" })).toBeVisible();
    await expect(page.getByText(/Aim to raise about \$208\.34 a week for 12 weeks/)).toBeVisible();
    await expect(page.getByRole("table", { name: "Ask schedule" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Can I afford it\? Cost calculator/ })).toBeVisible();
    await expect(page.getByText(/Best case/).first()).toBeVisible();
    await expect(page.getByText(/Worst case/).first()).toBeVisible();
    await expect(page.getByText(/Mock, not a live page/)).toBeVisible();
  });
});

test.describe("(6) charity owner", () => {
  test("sign in as charity owner via the UI -> listings -> confirm still accepting -> freshness updates", async ({ page }) => {
    const w = watch(page);
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Use the Charity owner role" }).click();
    await expect(page.getByText("Current role:").first()).toContainText("charity_owner");
    await page.goto("/dashboard/charity/listings");
    await expect(page.getByRole("heading", { name: "My listings", level: 1 })).toBeVisible();
    const aging = page.getByRole("table").getByText("Last confirmed 20 days ago");
    const before = await aging.count();
    expect(before, "fixture should contain a listing last confirmed 20 days ago").toBeGreaterThan(0);
    const row = page.getByRole("row").filter({ hasText: "Last confirmed 20 days ago" }).first();
    await row.getByRole("button", { name: /^Confirm still accepting/ }).click();
    await expect(page.getByText("Confirmed as still accepting.").first()).toBeVisible();
    await expect.poll(async () => aging.count()).toBe(before - 1);
    await expect(page.getByRole("table").getByText("Last confirmed 0 days ago").first()).toBeVisible();
    expectClean(w);
  });

  test("a charity owner cannot open the admin area", async ({ page, context }) => {
    await setRole(context, "charity_owner");
    await page.goto("/admin");
    await expect(page.getByText(/Forbidden|Sign in required|do not have access/i).first()).toBeVisible();
    await expect(page.getByText("Key metrics")).toHaveCount(0);
  });

  test("the one-click charity confirmation link works without signing in", async ({ page }) => {
    await page.goto(`/charity/confirm/confirm-${GOLD.stale}-demo0001`);
    await expect(page.locator("h1")).toHaveCount(1);
    const btn = page.getByRole("button", { name: /still accepting|confirm/i }).first();
    await expect(btn).toBeVisible();
  });
});

test.describe("(7) admin", () => {
  test("admin overview shows KPI tiles and the guardrail panel; a report can be resolved", async ({ page, context }) => {
    const w = watch(page);
    await setRole(context, "admin");
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin overview" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Key metrics" })).toBeVisible();
    await expect(page.getByText("Verified coverage", { exact: true })).toBeVisible();
    await expect(page.getByText("Median confirmation age", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Live-mode guardrail" })).toBeVisible();
    await expect(page.getByText(/PASS|FAIL/).first()).toBeVisible();

    await page.goto("/admin/reports");
    await expect(page.getByRole("table", { name: "Reported listing problems" })).toBeVisible();
    const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Save" }) }).first();
    await row.getByLabel("Resolution note").fill("Checked against the official site");
    await row.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(/^Saved:/).first()).toBeVisible();
    await expect(page.getByText("Preview — not submitted").first()).toBeVisible();
    expectClean(w);
  });

  test("moderator can open reports but is forbidden on /admin/audit", async ({ page, context }) => {
    await setRole(context, "moderator");
    await page.goto("/admin/reports");
    await expect(page.getByRole("table", { name: "Reported listing problems" })).toBeVisible();
    await page.goto("/admin/audit");
    await expect(page.getByRole("heading", { name: "Forbidden" })).toBeVisible();
    await expect(page.getByRole("table", { name: /Audit log/ })).toHaveCount(0);
  });

  test("admin can read the audit log", async ({ page, context }) => {
    await setRole(context, "admin");
    await page.goto("/admin/audit");
    await expect(page.getByRole("table", { name: /Audit log/ })).toBeVisible();
  });
});

test.describe("(10) theme", () => {
  test("toggle persists in localStorage and switches data-theme; dark is actually dark", async ({ page }, testInfo) => {
    await page.goto("/");
    await settle(page);
    const html = page.locator("html");
    const toggle = page.getByRole("button", { name: /^Theme:/ });
    await toggle.click(); // system -> light
    await expect(html).toHaveAttribute("data-theme", "light");
    expect(await page.evaluate(() => localStorage.getItem("rf-theme"))).toBe("light");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
    await toggle.click(); // light -> dark
    await expect(html).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => localStorage.getItem("rf-theme"))).toBe("dark");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
    const lum = await page.evaluate(() => {
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(document.body).backgroundColor);
      if (!m) return 1;
      return (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
    });
    expect(lum, "dark theme background luminance").toBeLessThan(0.3);
    await testInfo.attach("dark-home", { body: await page.screenshot(), contentType: "image/png" });
    await toggle.click(); // dark -> system
    await expect(html).not.toHaveAttribute("data-theme", /.+/);
    expect(await page.evaluate(() => localStorage.getItem("rf-theme"))).toBeNull();
  });
});
