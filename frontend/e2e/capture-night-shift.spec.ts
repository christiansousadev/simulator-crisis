/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { applyDecisions, replayUntil, state, type RecordedDecision } from "./supportHelpers";

// OFFICIAL CAPTURES OF M04 (docs/screenshots/modos/night_shift/) at 1600x1000, EN and PT-BR, with
// the reference night of seed 404 (standard) replayed through HTTP. Without UPDATE_SCREENSHOTS=1 the
// images go to the test output folder; with CAPTURE_EVIDENCE=1 the date change and the morning
// team's arrival are recorded in audits/reports/implementacoes/M04/evidencias/.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE = path.resolve(HERE, "../../audits/reports/implementacoes/M04/evidencias");
const FIXTURE = JSON.parse(readFileSync(path.join(HERE, "fixtures/night-shift-404-standard.json"), "utf-8")) as {
  decisions: RecordedDecision[];
};
const noHandoff = (d: RecordedDecision) => d.action === "handoff_shift";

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

async function startNight(request: APIRequestContext, playerId: string) {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: "night_shift", difficulty: "standard", player_id: playerId, seed: 404,
      replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

async function enter(page: Page) {
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
}

async function openPage(browser: Browser, lang: string, playerId: string, video?: string) {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    ...(video ? { recordVideo: { dir: path.join(EVIDENCE, "video-tmp"), size: { width: 1280, height: 800 } } } : {}),
  });
  const page = await context.newPage();
  await setup(page, lang, playerId);
  return { context, page };
}

async function closeWithVideo(page: Page, video: string | undefined) {
  const handle = page.video();
  await page.context().close();
  if (handle && video) renameSync(await handle.path(), path.join(EVIDENCE, video));
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`capture night shift screens (${lang})`, async ({ browser, request }, testInfo) => {
    test.setTimeout(900_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/night_shift") : testInfo.outputDir;
    const record = lang === "en" && process.env.CAPTURE_EVIDENCE === "1";
    if (record) mkdirSync(EVIDENCE, { recursive: true });
    const playerId = `gallery-night-${lang}-${Date.now()}`;
    await resetSession(request, { pause: true });

    // briefing at 22:00, through the catalog
    const first = await openPage(browser, lang, playerId);
    await first.page.goto("/");
    await first.page.getByTestId("new-game").click();
    await first.page.getByTestId("mode-night_shift").click();
    await first.page.getByTestId("mode-difficulty-standard").click();
    await first.page.getByTestId("catalog-next").click();
    await first.page.getByTestId("catalog-start").click();
    await expect(first.page.getByTestId("night-briefing")).toBeVisible();
    await first.page.waitForTimeout(900);
    await first.page.screenshot({ path: path.join(root, `briefing${suffix}.png`) });
    await first.context.close();

    // the night from the reference decisions (the catalog game is replaced by the seeded one)
    await startNight(request, playerId);
    await replayUntil(request, FIXTURE.decisions, 22, { playerId, skip: noHandoff });
    const mid = await openPage(browser, lang, playerId, record ? "midnight.webm" : undefined);
    await enter(mid.page);
    await mid.page.waitForTimeout(1500);
    await replayUntil(request, FIXTURE.decisions, 24, { playerId, skip: noHandoff });
    await mid.page.waitForTimeout(1800);
    await mid.page.screenshot({ path: path.join(root, `midnight${suffix}.png`) });
    if (record) {
      await replayUntil(request, FIXTURE.decisions, 27, { playerId, skip: noHandoff });
      await mid.page.waitForTimeout(2500);
    }
    await closeWithVideo(mid.page, record ? "midnight.webm" : undefined);

    // 03:30: the P1 arrives while the paged N3 covers remotely
    await replayUntil(request, FIXTURE.decisions, 66, { playerId, skip: noHandoff });
    await applyDecisions(request, FIXTURE.decisions, 66, noHandoff);
    const late = await openPage(browser, lang, playerId);
    await enter(late.page);
    const p1 = (await state(request)).support.tickets.find((t: any) => t.night_kind === "critical");
    await late.page.getByTestId("support-tab-queue").click();
    await late.page.getByTestId(`ticket-${p1.ticket_id}`).click({ timeout: 10_000 });
    await late.page.getByTestId("support-tab-night").click();
    await late.page.waitForTimeout(1500);
    await late.page.screenshot({ path: path.join(root, `on-call${suffix}.png`) });
    await late.context.close();

    // 05:30: the vendor item and the hand-off written by the player
    // the decisions of 66 were applied above for the screenshot: never twice
    await replayUntil(request, FIXTURE.decisions, 88, { playerId, skip: (d) => noHandoff(d) || d.tick === 66 });
    const dawn = await openPage(browser, lang, playerId, record ? "morning.webm" : undefined);
    await enter(dawn.page);
    await replayUntil(request, FIXTURE.decisions, 90, { playerId, skip: noHandoff });
    await dawn.page.getByTestId("support-tab-night").click();
    const handoff = dawn.page.getByTestId("night-handoff");
    await expect(handoff).toHaveAttribute("data-open", "true");
    await dawn.page.getByTestId("handoff-save").click();
    await expect(handoff).toHaveAttribute("data-complete", "true");
    await dawn.page.waitForTimeout(1200);
    await dawn.page.screenshot({ path: path.join(root, `handoff${suffix}.png`) });

    // 06:00: dawn light, the morning team at the desks, the final goals
    await replayUntil(request, FIXTURE.decisions, 96, { playerId, skip: noHandoff });
    await expect(dawn.page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory", { timeout: 20_000 });
    await dawn.page.keyboard.press("Escape");
    await expect(dawn.page.getByTestId("support-result")).toHaveCount(0);
    await dawn.page.waitForTimeout(record ? 6000 : 2500);
    await dawn.page.screenshot({ path: path.join(root, `dawn${suffix}.png`) });
    await closeWithVideo(dawn.page, record ? "morning.webm" : undefined);
  });
}

// Spanish is checked on screen (test output only)
test("night shift panel in Spanish (inspection)", async ({ browser, request }, testInfo) => {
  test.setTimeout(300_000);
  const playerId = `night-es-${Date.now()}`;
  await resetSession(request, { pause: true });
  await startNight(request, playerId);
  await replayUntil(request, FIXTURE.decisions, 90, { playerId, skip: noHandoff });
  const { context, page } = await openPage(browser, "es", playerId);
  await page.setViewportSize({ width: 1366, height: 768 });
  await enter(page);
  await page.getByTestId("support-tab-night").click();
  await expect(page.getByTestId("night-handoff")).toContainText("Relevo para la mañana");
  await expect(page.getByTestId("night-day")).toContainText("Día 2");
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(testInfo.outputDir, "handoff-es-1366.png") });
  await context.close();
});
