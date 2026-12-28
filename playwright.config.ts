import { defineConfig } from "@playwright/test";

const PORT = 3100;
// Tests never reach the real Supabase project; see e2e/fake-supabase.ts.
const SUPABASE_PORT = 54399;
export default defineConfig({
  testDir: "e2e",
  workers: 3, // files run side by side; tests in one file share a book or fault switches
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  expect: { timeout: 5_000 },
  use: { actionTimeout: 5_000, baseURL: `http://localhost:${PORT}`, channel: "chrome" },
  webServer: [
    {
      command: `node e2e/fake-supabase.ts ${SUPABASE_PORT}`,
      url: `http://127.0.0.1:${SUPABASE_PORT}/health`,
    },
    {
      command: `npx next dev -p ${PORT}`,
      url: `http://localhost:${PORT}/lab/book-editor`,
      env: {
        LAB_DATA_DIR: ".poc-data/e2e",
        NEXT_TELEMETRY_DISABLED: "1",
        NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${SUPABASE_PORT}`,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
        // Toss is imitated too; see the same file.
        TOSS_CLIENT_KEY: "test_ck_e2e",
        TOSS_SECRET_KEY: "test_sk_e2e",
        PAYMENT_SERVER_KEY: "e2e-server-key-e2e-server-key-e2e",
        TOSS_API_URL: `http://127.0.0.1:${SUPABASE_PORT}/toss`,
      },
      timeout: 60_000,
    },
  ],
});
