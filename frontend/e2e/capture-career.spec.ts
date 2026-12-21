import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { playRound, state } from "./supportHelpers";

// OFFICIAL CAPTURES OF M11 (docs/screenshots/modos/career/) at 1600x1000, EN and PT-BR: first day,
// the badge handover of the first promotion and the panel with the next mission. The shift is
// played through the public API up to its last minutes, then the office finishes it on screen.
// Without UPDATE_SCREENSHOTS=1 the images go to the test output folder; with CAPTURE_EVIDENCE=1 the
// EN promotion is recorded in audits/reports/implementacoes/M11/evidencias/promotion.webm.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE = path.resolve(HERE, "../../audits/reports/implementacoes/M11/evidencias");

async function setup(page: Page, lang: string, playerId: string) {
  await page.addInitScript(
    ([l, id]) => {
      try {
        localStorage.setItem("incidentzero.language", l);
        localStorage.setItem("incidentzero.onboarding_seen", "true");
        localStorage.setItem("incidentzero.player_id", id);
      } catch {
        // storage unavailable
      }
    },
    [lang, playerId] as const
  );
}

// a career attempt of the first mission played through the HTTP contract until `stopAt` ticks
async function playCareerUntil(request: APIRequestContext, playerId: string, stopAt: number) {
  const current = await state(request);
  const started = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: "help_desk", difficulty: "intern", player_id: playerId, variant: "career",
      mission_id: "career_technician", replace_run_id: current.run_id },
  });
  expect(started.ok(), await started.text()).toBe(true);
  await request.post(`${BACKEND_URL}/api/session/start?player_id=${playerId}`);
  await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
  await expect
    .poll(async () => {
      await playRound(request);
      return (await state(request)).support.tick;
    }, { timeout: 240_000, intervals: [300] })
    .toBeGreaterThanOrEqual(stopAt);
  await request.post(`${BACKEND_URL}/api/session/pause`);
  await playRound(request);
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`capture career screens (${lang})`, async ({ browser, request }, testInfo) => {
    test.setTimeout(420_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/career") : testInfo.outputDir;
    const record = lang === "en" && process.env.CAPTURE_EVIDENCE === "1";
    const playerId = `gallery-career-${lang}-${Date.now()}`;
    await resetSession(request, { pause: true });

    // first day, from the title screen
    const first = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    const page1 = await first.newPage();
    await setup(page1, lang, playerId);
    await page1.goto("/");
    await page1.getByTestId("career").click();
    await expect(page1.getByTestId("career-first-day")).toBeVisible();
    await page1.waitForTimeout(900);
    await page1.screenshot({ path: path.join(root, `first-day${suffix}.png`) });
    await page1.getByTestId("career-begin").click();
    await expect(page1.getByTestId("career-rank")).toBeVisible();
    await first.close();

    // the shift runs through the API until its last minutes, then finishes on screen
    await playCareerUntil(request, playerId, 92);
    if (record) mkdirSync(EVIDENCE, { recursive: true });
    const context = await browser.newContext({
      viewport: { width: 1600, height: 1000 },
      ...(record ? { recordVideo: { dir: path.join(EVIDENCE, "video-tmp"), size: { width: 1280, height: 800 } } } : {}),
    });
    const page = await context.newPage();
    await setup(page, lang, playerId);
    await page.goto("/");
    await page.getByTestId("title-primary").click();
    await page.getByTestId("title-screen").waitFor({ state: "detached" });
    await page.waitForTimeout(800);
    await request.post(`${BACKEND_URL}/api/session/start?player_id=${playerId}`);
    await expect.poll(async () => {
      await playRound(request);
      return (await state(request)).support.phase;
    }, { timeout: 60_000, intervals: [300] }).toBe("finished");
    await expect(page.getByTestId("career-promotion")).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(1900); // the handover animation settles
    await page.screenshot({ path: path.join(root, `promotion${suffix}.png`) });

    // back to the office: colleagues applaud at the huddle space, then the panel with the next goal
    await page.getByTestId("career-promotion-continue").click();
    await page.getByTestId("support-result").waitFor();
    await page.getByTestId("result-career").click();
    await expect(page.getByTestId("career-panel")).toHaveAttribute("data-rank", "support_technician");
    await page.waitForTimeout(record ? 2500 : 900);
    await page.screenshot({ path: path.join(root, `mission-progress${suffix}.png`) });
    if (record) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(6000);
    }
    const video = page.video();
    await context.close();
    if (video) renameSync(await video.path(), path.join(EVIDENCE, "promotion.webm"));
  });
}

// Spanish is checked on screen (test output only), not published in the gallery
test("career panel in Spanish (inspection)", async ({ page, request }, testInfo) => {
  const playerId = `career-es-${Date.now()}`;
  await resetSession(request, { pause: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await setup(page, "es", playerId);
  await page.goto("/");
  await page.getByTestId("career").click();
  await expect(page.getByTestId("career-first-day")).toContainText("Primer día");
  await page.screenshot({ path: path.join(testInfo.outputDir, "first-day-es.png") });
  await page.getByTestId("career-begin").click();
  await expect(page.getByTestId("career-rank")).toHaveText("Becario de TI");
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(testInfo.outputDir, "panel-es.png") });
  // phone width: the panel stays readable without horizontal scroll
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: path.join(testInfo.outputDir, "panel-es-390.png") });
});
