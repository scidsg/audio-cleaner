import { defineConfig, devices } from "@playwright/test";
const baseURL = `http://127.0.0.1:4173${process.env.BASE_PATH || "/audio-cleaner/"}`;
export default defineConfig({
  testDir: "tests/browser",
  timeout: 90000,
  maxFailures: process.env.CI ? 3 : undefined,
  workers: 1,
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run preview -- --port 4173",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chromium" },
    },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  ],
});
