import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // A reproducible default on small Windows/CI hosts. Opt into parallelism via --workers.
  workers: 1,
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    ["json", { outputFile: "test-results/results.json" }],
  ],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:4324",
    trace: "retain-on-failure",
    // Explicit diagnostic override only; normal runs use Playwright's pinned browser.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : undefined,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        env: { PUBLIC_FEEDBACK_MODE: "disabled", PUBLIC_SITE_URL: "" },
        command: "node node_modules/astro/bin/astro.mjs dev --ignore-lock --host 127.0.0.1 --port 4324",
        url: "http://localhost:4324",
        reuseExistingServer: false,
        timeout: 120000,
      },
});
