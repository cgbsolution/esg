import { defineConfig, devices } from "@playwright/test";

// Browser tests against a running portal. Start the API and the web app first,
// then: E2E_BASE_URL=http://localhost:3031 ESG_API_URL=http://127.0.0.1:8031 npx playwright test
export default defineConfig({
  testDir: "./e2e/specs",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 2,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3031",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
