/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { replayUntil, state, type RecordedDecision } from "./supportHelpers";

// OFFICIAL CAPTURES OF M09 (docs/screenshots/modos/time_attack/) at 1600x1000, EN and PT-BR, with the
// reference morning of seed 909 (standard) replayed through HTTP. Without UPDATE_SCREENSHOTS=1 the
// images go to the test output folder; with CAPTURE_EVIDENCE=1 the last wave, a speed change and
// the early end are recorded in audits/reports/implementacoes/M09/evidencias/countdown.webm.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE = path.resolve(HERE, "../../audits/reports/implementacoes/M09/evidencias");
const FIXTURE = JSON.parse(readFileSync(path.join(HERE, "fixtures/time-attack-909-standard.json"), "utf-8")) as {
  decisions: RecordedDecision[];
};

async function openPage(browser: Browser, lang: string, playerId: string, video = false) {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    ...(video ? { recordVideo: { dir: path.join(EVIDENCE, "video-tmp"), size: { width: 1280, height: 800 } } } : {}),
  });
  const page = await context.newPage();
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
  return { context, page };
}

async function enter(page: Page) {
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
}

async function startClock(request: APIRequestContext, playerId: string) {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: "time_attack", difficulty: "standard", player_id: playerId, seed: 909,
      replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`capture time attack screens (${lang})`, async ({ browser, request }, testInfo) => {
    test.setTimeout(600_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/time_attack") : testInfo.outputDir;
    const record = lang === "en" && process.env.CAPTURE_EVIDENCE === "1";
    if (record) mkdirSync(EVIDENCE, { recursive: true });
    const playerId = `gallery-clock-${lang}-${Date.now()}`;
    await resetSession(request, { pause: true });
    await startClock(request, playerId);

    // 08:00 paused: four hours, three cases and the strip with four marks
    const first = await openPage(browser, lang, playerId);
    await first.page.goto("/");
    await first.page.getByTestId("title-primary").click();
    // continuing at 08:00 shows the briefing; begin and pause at once so the clock stays at tick 0
    await first.page.getByTestId("support-begin").click();
    await request.post(`${BACKEND_URL}/api/session/pause`);
    expect((await state(request)).support.tick).toBe(0);
    await expect(first.page.getByTestId("support-briefing")).toHaveCount(0);
    await first.page.getByTestId("support-tab-clock").click();
    await first.page.waitForTimeout(1200);
    await first.page.screenshot({ path: path.join(root, `start${suffix}.png`) });
    await first.context.close();

    // 08:50: the sales P1 arrives while the N3 is still on the ERP profile
    await replayUntil(request, FIXTURE.decisions, 10, { playerId });
    const rush = await openPage(browser, lang, playerId);
    await enter(rush.page);
    const p1 = (await state(request)).support.tickets.find((t: any) => t.report_id === "stores_down");
    await rush.page.getByTestId(`ticket-${p1.ticket_id}`).click({ timeout: 10_000 });
    await rush.page.waitForTimeout(1500);
    await rush.page.screenshot({ path: path.join(root, `rush${suffix}.png`) });
    await rush.context.close();

    // 11:30: thirty minutes left with items pending
    await replayUntil(request, FIXTURE.decisions, record ? 32 : 42, { playerId });
    const late = await openPage(browser, lang, playerId, record);
    await enter(late.page);
    if (record) {
      // Let the browser finish both start and speed requests before arming the
      // exact test stop. No decisions are scheduled between ticks 32 and 37.
      await late.page.waitForTimeout(1500);
      for (const [button, target] of [["2x", 35], ["5x", 38]] as const) {
        const [change] = await Promise.all([
          late.page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/api/session/speed")),
          late.page.getByRole("button", { name: button, exact: true }).click(),
        ]);
        expect(change.ok()).toBeTruthy();
        const advancing = await request.post(`${BACKEND_URL}/api/session/start?player_id=${encodeURIComponent(playerId)}&pause_at=${target}`);
        expect(advancing.ok()).toBeTruthy();
        await expect.poll(async () => {
          const current = await state(request);
          return [current.support.tick, current.is_running];
        }, { timeout: 30_000, intervals: [100] }).toEqual([target, false]);
        await late.page.waitForTimeout(700);
      }
      await replayUntil(request, FIXTURE.decisions, 42, { playerId });
    }
    await expect(late.page.getByTestId("time-final")).toBeVisible();
    await late.page.getByTestId("support-tab-clock").click();
    await late.page.waitForTimeout(1500);
    await late.page.screenshot({ path: path.join(root, `final-minutes${suffix}.png`) });

    // 11:40: everything closed early, the time bonus and the parts of the total
    await replayUntil(request, FIXTURE.decisions, 48, { playerId });
    await expect(late.page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory", { timeout: 20_000 });
    await expect(late.page.getByTestId("time-score")).toHaveAttribute("data-total", "840");
    await late.page.waitForTimeout(record ? 4000 : 1500);
    await expect(late.page.getByTestId("support-result")).toBeVisible();
    await late.page.screenshot({ path: path.join(root, `score${suffix}.png`) });
    await expect(late.page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory");
    const handle = late.page.video();
    await late.context.close();
    if (handle && record) renameSync(await handle.path(), path.join(EVIDENCE, "countdown.webm"));
  });
}

// Spanish and the narrow layout are checked on screen (test output only)
test("time attack panel in Spanish at 390 px (inspection)", async ({ browser, request }, testInfo) => {
  test.setTimeout(240_000);
  const playerId = `clock-es-${Date.now()}`;
  await resetSession(request, { pause: true });
  await startClock(request, playerId);
  await replayUntil(request, FIXTURE.decisions, 42, { playerId });
  const { context, page } = await openPage(browser, "es", playerId);
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page);
  await expect(page.getByTestId("time-final")).toContainText("Últimos 30 min");
  await page.getByTestId("support-tab-clock").click();
  await expect(page.getByTestId("time-panel")).toContainText("Todas las olas llegaron");
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(testInfo.outputDir, "clock-es-390.png"), fullPage: false });
  await context.close();
});
