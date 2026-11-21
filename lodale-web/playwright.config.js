import { defineConfig } from "@playwright/test";

const DEFAULT_MOCK_PORT = process.env.PLAYWRIGHT_MOCK_PORT || "5176";
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://localhost:${DEFAULT_MOCK_PORT}`;

export default defineConfig({
  testDir: "./qa",
  timeout: 120000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: `npx vite --mode mock --port ${DEFAULT_MOCK_PORT}`,
        url: `http://localhost:${DEFAULT_MOCK_PORT}`,
        reuseExistingServer: false,
        timeout: 60000,
      },
});

