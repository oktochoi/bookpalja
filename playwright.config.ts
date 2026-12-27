import { defineConfig } from "@playwright/test";

const PORT = 3100;
export default defineConfig({
  testDir: "e2e",
  workers: 1, // the lab stores a single book
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  expect: { timeout: 5_000 },
  use: { actionTimeout: 5_000, baseURL: `http://localhost:${PORT}`, channel: "chrome" },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/lab/book-editor`,
    env: { LAB_DATA_DIR: ".poc-data/e2e", NEXT_TELEMETRY_DISABLED: "1" },
    timeout: 60_000,
  },
});
