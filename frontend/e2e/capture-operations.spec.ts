import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { evidenceDir, resetSession } from "./helpers";
import { replayUntil, state, type RecordedDecision } from "./supportHelpers";

// OFFICIAL CAPTURES OF M05, M07 and M06 at 1600x1000, EN and PT-BR, replayed from the reference
// decisions. The month-long games are replayed with CAPTURE_TICK_SECONDS (a shorter real support tick
// on the test server only); the images and the game state are the same. With CAPTURE_EVIDENCE=1 the
// training walk and the next day (M05), the signing and a client at risk (M07) and the crew
// leaving and the partial recovery (M06) are recorded in the test output folder.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const load = (name: string) => JSON.parse(readFileSync(path.join(HERE, "fixtures", name), "utf-8")) as { decisions: RecordedDecision[] };
const shots = (mode: string, testDir: string) =>
  process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), `../docs/screenshots/modos/${mode}`) : testDir;

async function openPage(browser: Browser, lang: string, playerId: string, videoDir?: string) {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    ...(videoDir ? { recordVideo: { dir: path.join(videoDir, "video-tmp"), size: { width: 1280, height: 800 } } } : {}),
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

async function enter(page: Page, request: APIRequestContext) {
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  if (await page.getByTestId("support-begin").isVisible().catch(() => false)) {
    await page.getByTestId("support-begin").click();
    await request.post(`${BACKEND_URL}/api/session/pause`);
  }
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
}

async function start(request: APIRequestContext, playerId: string, mode: string, seed: number, difficulty = "standard") {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: mode, difficulty, player_id: playerId, seed, replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

async function finishVideo(page: Page, dir: string, name: string) {
  const handle = page.video();
  await page.context().close();
  if (handle) renameSync(await handle.path(), path.join(dir, name));
}

// Only jump through time by loading real slots prepared on the disposable
// server. E2E_OPERATION_SAVES=0 also supports the full HTTP-only rehearsal.
async function resume(request: APIRequestContext, playerId: string, slot: number, tick: number) {
  if (process.env.E2E_OPERATION_SAVES === "0") return;
  // An in-office visit or leaving the title can resume the clock. Loading
  // a slot always requires a paused session, even on a fast capture server.
  const pause = await request.post(`${BACKEND_URL}/api/session/pause`);
  expect(pause.ok(), await pause.text()).toBe(true);
  const response = await request.post(`${BACKEND_URL}/api/saves/${slot}/load`, { data: { player_id: playerId } });
  expect(response.ok(), await response.text()).toBe(true);
  expect((await state(request)).support.tick).toBe(tick);
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  const record = lang === "en" && process.env.CAPTURE_EVIDENCE === "1";

  test(`capture IT management (${lang})`, async ({ browser, request }, testInfo) => {
    test.setTimeout(2_400_000);
    const root = shots("it_management", testInfo.outputDir);
    const fixture = load("it-management-505-standard.json");
    const playerId = `gallery-itm-${lang}`;
    if (record) mkdirSync(evidenceDir("M05"), { recursive: true });
    await resetSession(request, { pause: true });
    await start(request, playerId, "it_management", 505);
    let main = await openPage(browser, lang, playerId);
    await enter(main.page, request);
    await main.page.getByTestId("support-tab-management").click();
    await main.page.waitForTimeout(1200);
    await main.page.screenshot({ path: path.join(root, `shift-planning${suffix}.png`) });
    if (record) {
      // day 2: the training at the whiteboard (10:10) and the closing / next day
      await main.context.close();
      await resume(request, playerId, 1, 107);
      await replayUntil(request, fixture.decisions, 108, { playerId });
      main = await openPage(browser, lang, playerId, evidenceDir("M05"));
      await enter(main.page, request);
      await replayUntil(request, fixture.decisions, 116, { playerId });
      await main.page.waitForTimeout(2500);
      await replayUntil(request, fixture.decisions, 192, { playerId });
      await expect(main.page.getByTestId("management-summary")).toBeVisible({ timeout: 20_000 });
      await main.page.waitForTimeout(2500);
      await replayUntil(request, fixture.decisions, 196, { playerId });
      await main.page.waitForTimeout(2000);
      await finishVideo(main.page, evidenceDir("M05"), "training-and-next-day.webm");
      main = await openPage(browser, lang, playerId);
      await enter(main.page, request);
    }
    // day 6, 08:10: the N2 is away, three onboarding requests, the relief on duty
    await resume(request, playerId, 2, 479);
    await replayUntil(request, fixture.decisions, 482, { playerId });
    await main.page.getByTestId("support-tab-management").click();
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `staff-shortage${suffix}.png`) });
    // day 20, 16:00: the month review
    await resume(request, playerId, 3, 1919);
    await replayUntil(request, fixture.decisions, 1920, { playerId });
    await expect(main.page.getByTestId("support-result")).toBeVisible({ timeout: 30_000 });
    await expect(main.page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory");
    await main.page.waitForTimeout(1500);
    await expect(main.page.getByTestId("result-insights")).toContainText("ERP");
    await expect(main.page.getByTestId("result-insights")).not.toContainText("erp_p1");
    await main.page.screenshot({ path: path.join(root, `monthly-review${suffix}.png`) });
    await main.context.close();
  });

  test(`capture support company (${lang})`, async ({ browser, request }, testInfo) => {
    test.setTimeout(3_600_000);
    const root = shots("managed_services", testInfo.outputDir);
    const fixture = load("managed-services-707-standard.json");
    const playerId = `gallery-ms-${lang}`;
    if (record) mkdirSync(evidenceDir("M07"), { recursive: true });
    await resetSession(request, { pause: true });
    await start(request, playerId, "managed_services", 707);
    let main = await openPage(browser, lang, playerId, record ? evidenceDir("M07") : undefined);
    await enter(main.page, request);
    await main.page.getByTestId("support-tab-management").click();
    await main.page.waitForTimeout(1200);
    await main.page.screenshot({ path: path.join(root, `client-portfolio${suffix}.png`) });
    await main.page.getByTestId("offer-clinic").scrollIntoViewIfNeeded();
    await main.page.getByTestId("sign-clinic").click();
    await expect(main.page.getByTestId("offer-terms")).toContainText("80");
    await main.page.waitForTimeout(800);
    await main.page.screenshot({ path: path.join(root, `clinic-proposal${suffix}.png`) });
    await main.page.getByTestId("cancel-offer").click();
    await expect(main.page.getByTestId("contract-clinic")).toHaveCount(0);
    await expect(main.page.getByTestId("contract-visit")).toHaveCount(0);
    if (process.env.E2E_OPERATION_SAVES !== "0") {
      await main.page.getByTestId("sign-clinic").click();
      await main.page.getByTestId("confirm-offer").click();
      await expect(main.page.getByTestId("contract-clinic")).toHaveAttribute("data-status", "pending");
      const visit = main.page.getByTestId("contract-visit");
      await expect(visit).toHaveAttribute("data-client", "clinic");
      await expect(visit).toHaveAttribute("data-step", "sign");
      await main.page.screenshot({ path: path.join(root, `clinic-signing${suffix}.png`) });
      await expect(visit).toHaveCount(0, { timeout: 10_000 });
      if (record) {
        // An alternative first day. Delaying T-002 misses the supermarket SLA.
        // Only the clinic signature and the credit are issued from the browser.
        const delayed = fixture.decisions
          .filter((d) => d.action !== "sign_contract" && d.tick < 192)
          .map((d) => d.payload.ticket_id === "T-002" && (d.tick === 18 || d.tick === 19)
            ? { ...d, tick: d.tick + 10 } : d);
        const review = main.page.getByTestId("review-contract-market");
        await replayUntil(request, delayed, 96, { playerId });
        await expect(review).toHaveAttribute("data-status", "at_risk", { timeout: 20_000 });
        await expect(review).toContainText("50%");
        const summary = main.page.getByTestId("management-summary");
        const credit = summary.getByTestId("credit-market");
        await expect(credit).toContainText("200");
        await main.page.waitForTimeout(1500);
        await credit.click();
        await expect(credit).toHaveCount(0);
        await expect(review).toHaveAttribute("data-status", "at_risk");
        await replayUntil(request, delayed, 97, { playerId });
        await expect(summary).toBeHidden();
        const clinic = main.page.getByTestId("contract-clinic");
        await expect(clinic).toHaveAttribute("data-status", "active");
        await clinic.scrollIntoViewIfNeeded();
        await main.page.waitForTimeout(1500);
        await replayUntil(request, delayed, 192, { playerId });
        await expect(review).toHaveAttribute("data-status", "active", { timeout: 20_000 });
        await expect(review).toContainText("100%");
        await review.scrollIntoViewIfNeeded();
        await main.page.waitForTimeout(2000);
      }
    }
    // day 4 closed with the supermarket neglected: at risk, the reason and the credit offer
    await resume(request, playerId, 1, 383);
    await replayUntil(request, fixture.decisions, 384, { playerId });
    await expect(main.page.getByTestId("management-summary")).toBeVisible({ timeout: 20_000 });
    await expect(main.page.getByTestId("contract-call")).toHaveAttribute("data-status", "at_risk");
    await expect(main.page.getByTestId("review-contract-market")).toHaveAttribute("data-status", "at_risk");
    // the credit is offered in the day summary (the same button also sits in the portfolio behind it)
    await expect(main.page.getByTestId("management-summary").getByTestId("credit-market")).toBeVisible();
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `contract-at-risk${suffix}.png`) });
    // day 5: the second bad day without the credit cancels the supermarket
    await resume(request, playerId, 2, 479);
    await replayUntil(request, fixture.decisions, 480, { playerId });
    await expect(main.page.getByTestId("contract-market").first()).toHaveAttribute("data-status", "cancelled", { timeout: 20_000 });
    await main.page.waitForTimeout(1500);
    await expect(main.page.getByTestId("contract-call")).toHaveAttribute("data-status", "cancelled");
    await expect(main.page.getByTestId("review-contract-market")).toHaveAttribute("data-status", "cancelled");
    await main.page.screenshot({ path: path.join(root, `cancellation${suffix}.png`) });
    if (record) await finishVideo(main.page, evidenceDir("M07"), "portfolio-signing-risk.webm");
    else await main.context.close();
    main = await openPage(browser, lang, playerId);
    await enter(main.page, request);
    // day 40: the campaign statement
    await resume(request, playerId, 3, 3839);
    await replayUntil(request, fixture.decisions, 3840, { playerId });
    await expect(main.page.getByTestId("support-result")).toBeVisible({ timeout: 30_000 });
    await expect(main.page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory");
    await expect(main.page.getByTestId("support-result").locator(".ms-canvas")).toBeVisible();
    await main.page.screenshot({ animations: "disabled", path: path.join(root, `business-result${suffix}.png`) });
    await main.context.close();
  });

  test(`capture internet provider (${lang})`, async ({ browser, request }, testInfo) => {
    test.setTimeout(900_000);
    const root = shots("isp_support", testInfo.outputDir);
    const standard = load("isp-support-606-standard.json");
    const chaos = load("isp-support-606-chaos.json");
    const playerId = `gallery-isp-${lang}-${Date.now()}`;
    if (record) mkdirSync(evidenceDir("M06"), { recursive: true });
    await resetSession(request, { pause: true });
    await start(request, playerId, "isp_support", 606);
    await replayUntil(request, standard.decisions, 12, { playerId });
    const main = await openPage(browser, lang, playerId, record ? evidenceDir("M06") : undefined);
    await enter(main.page, request);
    await main.page.getByTestId("support-tab-network").click();
    // 09:05: the north reading, four collective reports and the fifth, local one
    await replayUntil(request, standard.decisions, 13, { playerId });
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `north-outage${suffix}.png`) });
    // the crew on its way: R$ 1,200 left, arrival and return visible
    await replayUntil(request, standard.decisions, 14, { playerId });
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `crew-dispatch${suffix}.png`) });
    if (record) {
      await replayUntil(request, standard.decisions, 21, { playerId });
      await main.page.waitForTimeout(2000);
    }
    await replayUntil(request, standard.decisions, 96, { playerId });
    await expect(main.page.getByTestId("support-result")).toBeVisible({ timeout: 20_000 });
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `impact-review${suffix}.png`) });
    if (record) await finishVideo(main.page, evidenceDir("M06"), "crew-and-recovery.webm");
    else await main.context.close();
    // chaos at 11:35: transit and south power together, 600 distinct subscribers
    const chaosId = `${playerId}-chaos`;
    await resetSession(request, { pause: true });
    await start(request, chaosId, "isp_support", 606, "chaos");
    await replayUntil(request, chaos.decisions, 43, { playerId: chaosId });
    const second = await openPage(browser, lang, chaosId);
    await enter(second.page, request);
    await second.page.getByTestId("support-tab-network").click();
    await second.page.waitForTimeout(1500);
    await second.page.screenshot({ path: path.join(root, `overlapping-faults${suffix}.png`) });
    await second.context.close();
  });
}
