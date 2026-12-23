import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { applyDecisions, replayUntil, state, type RecordedDecision } from "./supportHelpers";

// OFFICIAL CAPTURES OF M10 (docs/screenshots/modos/survival/) at 1600x1000, EN and PT-BR, with the
// reference operation of seed 1010 (standard) and the chaos collapse replayed through HTTP. With
// CAPTURE_EVIDENCE=1 the reserve arriving, the change of team and the resumption are recorded in
// audits/reports/implementacoes/M10/evidencias/shift-change.webm.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE = path.resolve(HERE, "../../audits/reports/implementacoes/M10/evidencias");
const load = (name: string) => JSON.parse(readFileSync(path.join(HERE, "fixtures", name), "utf-8")) as { decisions: RecordedDecision[] };
const REFERENCE = load("survival-1010-standard.json");
const COLLAPSE = load("survival-1010-chaos-collapse.json");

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

async function start(request: APIRequestContext, playerId: string, difficulty: string) {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: "survival", difficulty, player_id: playerId, seed: 1010, replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`capture survival screens (${lang})`, async ({ browser, request }, testInfo) => {
    test.setTimeout(900_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/survival") : testInfo.outputDir;
    const record = lang === "en" && process.env.CAPTURE_EVIDENCE === "1";
    if (record) mkdirSync(EVIDENCE, { recursive: true });
    const playerId = `gallery-survival-${lang}-${Date.now()}`;
    await resetSession(request, { pause: true });
    await start(request, playerId, "standard");

    // 09:40-12:00: the reserve is called and walks in; the last token, the queue with an N2 busy
    await replayUntil(request, REFERENCE.decisions, 18, { playerId });
    let first = await openPage(browser, lang, playerId, record);
    await enter(first.page);
    await first.page.getByTestId("support-tab-operation").click();
    if (record) {
      await replayUntil(request, REFERENCE.decisions, 24, { playerId });
      await first.page.waitForTimeout(2500);
    }
    await replayUntil(request, REFERENCE.decisions, 48, { playerId });
    await applyDecisions(request, REFERENCE.decisions, 48);
    const firstClock = first.page.getByTestId("support-clock");
    await expect(firstClock).toContainText("12:00");
    await expect(firstClock).toContainText("240 min");
    await expect(firstClock.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "96");
    await expect(firstClock.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "48");
    await expect(first.page.getByTestId("survival-handoff")).toContainText("15:00");
    await first.page.waitForTimeout(1500);
    await first.page.screenshot({ path: path.join(root, `reserve${suffix}.png`) });
    if (record) {
      // the change of team at 16:00: the summary holds the clock, then the next shift resumes
      await replayUntil(request, REFERENCE.decisions, 93, { playerId, skip: (d) => d.tick === 48 });
      await replayUntil(request, REFERENCE.decisions, 96, { playerId });
      await expect(first.page.getByTestId("survival-summary")).toBeVisible({ timeout: 20_000 });
      await first.page.waitForTimeout(3000);
      await replayUntil(request, REFERENCE.decisions, 99, { playerId });
      await first.page.waitForTimeout(2500);
      const handle = first.page.video();
      await first.context.close();
      if (handle) renameSync(await handle.path(), path.join(EVIDENCE, "shift-change.webm"));
      first = await openPage(browser, lang, playerId);
      await enter(first.page);
      await first.page.getByTestId("support-tab-operation").click();
    }
    const main = first;
    const skip48 = (d: RecordedDecision) => d.tick === 48;

    // 23:00: the hand-off to the night team with one pending ticket and its original deadline
    await replayUntil(request, REFERENCE.decisions, 180, { playerId, skip: skip48 });
    await applyDecisions(request, REFERENCE.decisions, 180);
    const secondClock = main.page.getByTestId("support-clock");
    await expect(secondClock).toContainText("23:00");
    await expect(secondClock).toContainText("60 min");
    await expect(secondClock.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "84");
    await expect(main.page.getByTestId("survival-handoff")).toHaveAttribute("data-complete", "true");
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `night-handoff${suffix}.png`) });

    // 00:00: the summary of shift 2, eligible to retire, with stability and the score at stake
    await replayUntil(request, REFERENCE.decisions, 192, { playerId, skip: (d) => d.tick === 180 || d.action === "survival_retire" });
    await expect(main.page.getByTestId("survival-summary")).toBeVisible({ timeout: 20_000 });
    await main.page.waitForTimeout(record ? 3000 : 1500);
    await main.page.screenshot({ path: path.join(root, `shift-summary${suffix}.png`) });

    // retiring: the record and its parts
    await main.page.getByTestId("survival-retire").click();
    await expect(main.page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory", { timeout: 20_000 });
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `retirement${suffix}.png`) });
    await main.context.close();

    // chaos: the queue goes over the limit of 16 right after the first change of team
    const collapseId = `${playerId}-collapse`;
    await resetSession(request, { pause: true });
    await start(request, collapseId, "chaos");
    await replayUntil(request, COLLAPSE.decisions, 200, { playerId: collapseId });
    const end = await openPage(browser, lang, collapseId);
    await enter(end.page);
    await expect(end.page.getByTestId("support-result")).toHaveAttribute("data-outcome", "defeat", { timeout: 20_000 });
    await expect(end.page.getByTestId("result-insights")).toContainText(lang === "en" ? "The queue reached 20" : "20");
    await expect(end.page.getByTestId("result-insights")).not.toContainText("P1");
    await expect(end.page.getByTestId("survival-previous-best")).toBeVisible();
    await end.page.waitForTimeout(1500);
    await end.page.screenshot({ path: path.join(root, `collapse${suffix}.png`) });
    await end.context.close();
  });
}

// Spanish and a narrow layout are checked on screen (test output only)
test("survival panel in Spanish at 390 px (inspection)", async ({ browser, request }, testInfo) => {
  test.setTimeout(300_000);
  const playerId = `survival-es-${Date.now()}`;
  await resetSession(request, { pause: true });
  await start(request, playerId, "standard");
  await replayUntil(request, REFERENCE.decisions, 30, { playerId });
  const { context, page } = await openPage(browser, "es", playerId);
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page);
  await page.getByTestId("support-tab-operation").click();
  await expect(page.getByTestId("survival-reserve")).toContainText("Refuerzo N2");
  await expect(page.getByTestId("survival-handoff")).toContainText("15:00");
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(testInfo.outputDir, "survival-es-390.png") });
  await context.close();
});
