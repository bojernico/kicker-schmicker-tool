import path from "node:path";
import bcrypt from "bcryptjs";
import { defineConfig, devices } from "@playwright/test";

const port = 3101;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      APP_USERNAME: "e2e-user",
      APP_PASSWORD_HASH: bcrypt.hashSync("e2e-password", 4),
      SESSION_SECRET: "e2e-only-session-secret-at-least-32-characters",
      E2E_PERSIST_PATH: path.resolve(".wrangler/e2e/v3"),
    },
  },
  projects: [{
    name: "chromium",
    use: { ...devices["Desktop Chrome"] },
  }],
});
