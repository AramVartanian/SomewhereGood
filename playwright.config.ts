import { defineConfig, devices } from "@playwright/test";

const DEFAULT_PORT = 3100;
/** E2E_PORT lets a second checkout run its browser tests next to another one. */
const PORT = Number(process.env.E2E_PORT) || DEFAULT_PORT;

/** E2E runs against recorded plan streams (PLAN_FIXTURES=1): no API keys, no cost. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 }, channel: "chrome" } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: { PLAN_FIXTURES: "1", PRACTICE_SITES: "1" },
  },
});
