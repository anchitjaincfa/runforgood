import { defineConfig, devices } from "@playwright/test";

// W12 acceptance suite. Runs against a DEPLOYED url (BASE_URL), never a local server.
// Every test gets its own browser context (Playwright's default), which matters here: the demo keeps ephemeral state in a
// signed cookie overlay, so journeys must never share cookies.
// testDir is "tests" with an explicit match so both tests/e2e and tests/a11y specs run under `npx playwright test`.
export default defineConfig({
  testDir: "tests",
  testMatch: /(e2e|a11y)\/.*\.spec\.ts$/,
  outputDir: "test-results",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  fullyParallel: true,
  reporter: process.env.CI ? [["list"]] : [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: process.env.BASE_URL || "https://runforgood-app.vercel.app",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
