import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import path from "node:path";
import { BACKEND_URL } from "../playwright.config";

// Resolve at capture time so Playwright isolates each run, project and retry.
export function evidenceDir(id: string): string {
  return process.env.EVIDENCE_OUTPUT_DIR
    ? path.resolve(process.env.EVIDENCE_OUTPUT_DIR, id)
    : test.info().outputPath("evidence", id);
}

// resets the live backend session to a known, deterministic state via its own REST API -- the
// same session/reset + /pause + /speed calls used to stage every manual verification this suite
// grew out of. Pass `pause: true` to freeze the tick loop immediately after reset, when a test
// needs to control exactly when the simulation advances rather than racing real time.
export async function resetSession(
  request: APIRequestContext,
  opts: { difficulty?: "intern" | "standard" | "chaos"; pause?: boolean } = {}
): Promise<void> {
  await request.post(`${BACKEND_URL}/api/session/reset`, {
    data: { difficulty: opts.difficulty ?? null },
  });
  if (!opts.pause) return;
  // reset() restarts the tick loop internally via asyncio.create_task -- a pause issued
  // immediately afterward can race that restart and be overwritten, leaving the engine still
  // ticking. Poll pause+confirm rather than trusting a single call (a live tick loop would keep
  // advancing tick/state throughout a test that expects a frozen baseline, and can also make
  // Playwright's actionability checks see a moving target).
  for (let attempt = 0; attempt < 5; attempt++) {
    await request.post(`${BACKEND_URL}/api/session/pause`);
    const state = await getSessionState(request);
    if (state.is_running === false) return;
  }
  throw new Error("resetSession: could not confirm the engine paused after 5 attempts");
}

export async function getSessionState(request: APIRequestContext): Promise<Record<string, unknown>> {
  const resp = await request.get(`${BACKEND_URL}/api/session/state`);
  return resp.json();
}

// Selected language + a fresh onboarding-seen flag, so every spec starts from the same title screen
// regardless of what a previous manual session left in this browser's localStorage
export async function withCleanLocalStorage(page: Page, language: "en" | "pt-BR" | "es" = "en"): Promise<void> {
  await page.addInitScript((locale) => {
    try {
      localStorage.setItem("incidentzero.language", locale);
      localStorage.setItem("incidentzero.onboarding_seen", "true");
    } catch {
      // ignore -- a private/blocked-storage context just means onboarding shows once
    }
  }, language);
}

// the title screen's primary action: "Continue" when a run exists, otherwise "Start operation"
// (its accessible name also carries the hint / run details, hence no anchors)
export function titlePrimaryButton(page: Page) {
  return page.getByRole("button", { name: /Continue|Start operation/i }).first();
}

// navigates in, dismisses the title screen via its primary button, waits for the title to be
// gone (it plays a short exit, during which it ignores pointer events) and for the office HUD
export async function enterOffice(page: Page): Promise<void> {
  await page.goto("/");
  // by test id: the accessible name changes with the language (pt-BR / es specs use this too)
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
  await page.locator('[data-tour="office-canvas"]').waitFor({ state: "visible" });
  // the set slides back from behind the title wall: a click before it settles lands beside its target
  await expect.poll(() => page.locator(".scene-stage").evaluate((el) => getComputedStyle(el).translate)).toMatch(/^(none|0px)$/);
}
