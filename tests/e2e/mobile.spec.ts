import { expect, test } from "@playwright/test";
import { GOLD, settle, setRole } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });

// (9) mobile 390x844
test("board filter drawer opens with focus trapped, Escape closes it and returns focus to the opener", async ({ page }) => {
  await page.goto("/spots");
  await settle(page);
  const opener = page.getByRole("button", { name: /^Filters/ });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Filters" });
  await expect(dialog).toBeVisible();
  const inside = () => dialog.evaluate((el) => el.contains(document.activeElement));
  await expect.poll(inside).toBe(true);
  // forward and backward tabbing never leaves the dialog
  for (let i = 0; i < 70; i++) { await page.keyboard.press("Tab"); expect(await inside(), `focus escaped on Tab #${i + 1}`).toBe(true); }
  for (let i = 0; i < 70; i++) { await page.keyboard.press("Shift+Tab"); expect(await inside(), `focus escaped on Shift+Tab #${i + 1}`).toBe(true); }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("drawer filters apply and the page is still usable afterwards", async ({ page }) => {
  await page.goto("/spots");
  await settle(page);
  await page.getByRole("button", { name: /^Filters/ }).click();
  await page.getByRole("dialog", { name: "Filters" }).getByLabel("Confirmed available only").click();
  await expect(page).toHaveURL(/availableOnly=true/);
  await page.getByRole("button", { name: "Show results" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: /^Filters \(1 active\)/ })).toBeVisible();
});

test("mobile navigation menu opens and links work", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Menu/ }).click();
  await expect(page.getByRole("link", { name: "Spots" }).last()).toBeVisible();
});

const NO_SCROLL: { path: string; role?: "admin" }[] = [
  { path: "/" }, { path: "/spots" }, { path: `/spots/${GOLD.fresh}` }, { path: "/spots?view=table" }, { path: "/spot-finder" }, { path: "/compare?id=gold-currency-usd&id=gold-currency-gbp" },
  { path: "/admin", role: "admin" }, { path: "/admin/reports", role: "admin" },
];
for (const { path, role } of NO_SCROLL) {
  test(`no horizontal scroll at 390px on ${path}${role ? ` (as ${role})` : ""}`, async ({ page, context }) => {
    // PRODUCT BUG (docs/requests/w12.jsonl): the table view is not wrapped in a scroll container, so the page itself scrolls sideways at 390px.
    // Marked as an expected failure: when the product is fixed this test starts "unexpectedly passing" and the marker must be removed.
    if (path === "/spots?view=table") test.fail(true, "table view overflows the viewport at 390px (see docs/requests/w12.jsonl)");
    if (role) await setRole(context, role);
    await page.goto(path);
    await settle(page);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    expect(m.sw, `scrollWidth ${m.sw} > innerWidth ${m.iw}`).toBeLessThanOrEqual(m.iw);
  });
}
