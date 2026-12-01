import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";

dotenv.config();

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ["list"],
    ["html", { outputFolder: "test-results/html-report", open: "never" }],
  ],
  outputDir: "test-results/artifacts",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "api", testMatch: /tests\/api\/.*\.spec\.ts/ },
    { name: "db", testMatch: /tests\/db\/.*\.spec\.ts/ },
    { name: "security", testMatch: /tests\/security\/.*\.spec\.ts/ },
    {
      name: "ui-chromium",
      testDir: "./tests/ui",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "ui-firefox",
      testDir: "./tests/ui",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "ui-webkit",
      testDir: "./tests/ui",
      use: { ...devices["Desktop Safari"] },
    },
  ],
});
