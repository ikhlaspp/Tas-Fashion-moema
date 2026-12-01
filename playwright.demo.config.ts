import { defineConfig, devices } from "@playwright/test";

// Isolated UI tests: no Supabase credentials or backend required.
export default defineConfig({
  testDir: "./tests/e2e", testMatch: "commerce-demo.spec.ts",
  timeout: 60_000, workers: 1, reporter: "list",
  use: {
    baseURL: "http://localhost:3100", screenshot: "only-on-failure", trace: "retain-on-failure",
    channel: process.env.PLAYWRIGHT_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined),
  },
  projects: [
    { name: "demo-desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "demo-mobile", use: { ...devices["Pixel 5"] } },
  ],
  webServer: {
    command: "node scripts/dev-demo.mjs --port 3100", url: "http://localhost:3100/login",
    reuseExistingServer: false, timeout: 180_000,
    env: { AUTH_SECRET: "local-demo-test-secret-not-for-production", AUTH_TRUST_HOST: "true" },
  },
});
