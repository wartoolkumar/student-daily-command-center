import { defineConfig, devices } from "@playwright/test";

const port = 3199;

// Runs against the production build, with an empty database each time.
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${port}`,
    // Set PLAYWRIGHT_CHANNEL=chrome to use an installed Chrome.
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "node tests/e2e/server.mjs",
    url: `http://localhost:${port}/health`,
    env: {
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      APP_URL: `http://localhost:${port}`,
      SETUP_CODE: "open-sesame",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "file:./test-results/e2e.db",
    },
  },
});
