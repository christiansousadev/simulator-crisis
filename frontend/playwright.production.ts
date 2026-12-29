import { defineConfig } from "@playwright/test";
import base, { FRONTEND_PORT } from "./playwright.config";

const servers = base.webServer;
if (!Array.isArray(servers)) throw new Error("Separate Vite and API test servers are required");

export default defineConfig({
  ...base,
  testDir: "./production",
  outputDir: "./test-results/production",
  webServer: [
    {
      ...servers[0],
      command: `node production/preview.mjs ${FRONTEND_PORT}`,
      timeout: 180_000,
    },
    {
      ...servers[1],
      // The offline shell test starts a fresh sandbox. Replaying month-long
      // campaigns first restores a paused session instead of a first launch.
      env: { ...servers[1].env, E2E_OPERATION_SAVES: "0" },
    },
  ],
});
