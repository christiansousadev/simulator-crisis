import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, "../backend");
const pythonBin = process.platform === "win32"
  ? path.join(backendDir, ".venv", "Scripts", "python.exe")
  : "python";

// e2e/ drives the real, running app end-to-end (both servers, a real WebSocket, a real SQLite
// session) rather than mocking anything -- it exists specifically to catch the class of bug that
// unit tests structurally cannot: WanderingEmployee's interval never actually advancing, the
// ping-pong ball desyncing from the character's real position, a wheel-zoom handler whose
// preventDefault() was silently a no-op. Every spec here started life as an ad-hoc manual
// Playwright check during a debugging session; this file is where that verification work stays
// instead of being thrown away once the bug is fixed.
// overridable so the suite can run on a machine where 8000/5173 are taken (E2E_FRONTEND_PORT / E2E_BACKEND_PORT)
export const FRONTEND_PORT = Number(process.env.E2E_FRONTEND_PORT ?? 25179);
export const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT ?? 28031);
// Match the API listener and use one loopback address for Vite, Chromium and the PWA.
export const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 8_000 },
  // specs share one live backend session (each resets it in its own beforeEach), so they must
  // not run concurrently against each other
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://127.0.0.1:${FRONTEND_PORT}`,
    trace: "retain-on-failure",
    // this HUD has its own "hd" Tailwind breakpoint (1400px) that hides several labels below it
    // (Topbar.tsx) -- the game targets desktop, so test at a representative desktop width rather
    // than Playwright's narrower 1280x720 default, which would silently skip that whole layer
    viewport: { width: 1600, height: 1000 },
  },
  projects: [{ name: "chromium" }],
  // both servers must already have their dependencies installed (npm ci / pip install -r
  // requirements.txt) and, for the backend, its virtualenv active if using one locally -- exactly
  // the same prerequisite the README's "Testing & CI" section already states for pytest.
  webServer: [
    {
      command: `${process.platform === "win32" ? "npm.cmd" : "npm"} run dev -- --host 127.0.0.1 --port ${FRONTEND_PORT} --strictPort`,
      env: { IZ_BROWSER_TEST: "1", VITE_API_URL: `http://127.0.0.1:${BACKEND_PORT}`, VITE_WS_URL: `ws://127.0.0.1:${BACKEND_PORT}/ws/telemetry` },
      url: `http://127.0.0.1:${FRONTEND_PORT}`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `"${pythonBin}" e2e_server.py ${BACKEND_PORT}`,
      cwd: backendDir,
      // M11: career attempts use the fixture seed 1111 decided on the server
      env: {
        PYTHONPATH: backendDir,
        SUPPORT_FIXTURE_SEED: "1111",
        // M12: the daily challenge of 2026-01-04 (service sprint, seed 20260104) in every browser test
        DAILY_FIXED_DATE: "2026-01-04",
        // The isolated test server replays both long campaigns and stages real, loadable saves.
        E2E_OPERATION_SAVES: process.env.E2E_OPERATION_SAVES ?? "1",
        // only for long captures (M05/M07): CAPTURE_TICK_SECONDS=1.5 shortens the real support tick
        ...(process.env.CAPTURE_TICK_SECONDS ? { SUPPORT_TICK_SECONDS_OVERRIDE: process.env.CAPTURE_TICK_SECONDS } : {}),
      },
      url: `${BACKEND_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 90_000,
    },
  ],
});
