/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { applyDecisions, replayUntil, state, type RecordedDecision } from "./supportHelpers";

// OFFICIAL CAPTURES OF M08 (docs/screenshots/modos/crisis_room/) at 1600x1000, EN and PT-BR, with the
// reference crisis of seed 808 (standard) replayed through HTTP. With CAPTURE_EVIDENCE=1 the focus
// switching between outages, the lead walking to the team and the first restore are recorded in
// audits/reports/implementacoes/M08/evidencias/coordination.webm.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE = path.resolve(HERE, "../../audits/reports/implementacoes/M08/evidencias");
const FIXTURE = JSON.parse(readFileSync(path.join(HERE, "fixtures/crisis-room-808-standard.json"), "utf-8")) as {
  decisions: RecordedDecision[];
};
const identified = (d: RecordedDecision) =>
  d.tick === 6 && d.action === "publish_update" && d.payload.incident_id === "INV-02" && d.payload.template_id === "identified";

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

async function startCrisis(request: APIRequestContext, playerId: string) {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: "crisis_room", difficulty: "standard", player_id: playerId, seed: 808,
      replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`capture crisis room screens (${lang})`, async ({ browser, request }, testInfo) => {
    test.setTimeout(600_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/crisis_room") : testInfo.outputDir;
    const record = lang === "en" && process.env.CAPTURE_EVIDENCE === "1";
    if (record) mkdirSync(EVIDENCE, { recursive: true });
    const playerId = `gallery-crisis-${lang}-${Date.now()}`;
    await resetSession(request, { pause: true });
    await startCrisis(request, playerId);

    // 08:20: authentication under its lead, payments just arrived without one
    await replayUntil(request, FIXTURE.decisions, 3, { playerId });
    const main = await openPage(browser, lang, playerId, record);
    await enter(main.page);
    await main.page.getByTestId("support-tab-investigations").click();
    await replayUntil(request, FIXTURE.decisions, 4, { playerId });
    await expect(main.page.getByTestId("crisis-lead-INV-02")).toBeVisible();
    await main.page.getByTestId("crisis-lead-select-INV-02").scrollIntoViewIfNeeded();
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `parallel-incidents${suffix}.png`) });

    // 08:30: the payment diagnosis is backed and "Identified" is offered, deadline in sight
    await replayUntil(request, FIXTURE.decisions, 6, { playerId });
    const six = FIXTURE.decisions.filter((d) => d.tick === 6);
    const cut = six.findIndex(identified);
    for (const d of six.slice(0, cut)) await applyDecisions(request, [d], 6);
    await expect(main.page.getByTestId("crisis-publish-INV-02")).toBeVisible();
    await main.page.getByTestId("crisis-publish-INV-02").scrollIntoViewIfNeeded();
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `status-update${suffix}.png`) });
    for (const d of six.slice(cut)) await applyDecisions(request, [d], 6);

    // 08:35: authentication restored, the individual confirmations still pending
    await replayUntil(request, FIXTURE.decisions, 7, { playerId, skip: (d) => d.tick === 6 });
    await expect(main.page.getByTestId("crisis-INV-01")).toHaveAttribute("data-status", "recovered");
    await main.page.getByTestId("support-tab-queue").click();
    const pending = (await state(request)).support.tickets.find((t: any) => t.status === "resolved");
    if (pending) await main.page.getByTestId(`ticket-${pending.ticket_id}`).click({ timeout: 10_000 });
    await main.page.waitForTimeout(1500);
    await main.page.screenshot({ path: path.join(root, `recovery${suffix}.png`) });
    if (record) {
      await main.page.keyboard.press("Escape");
      await main.page.getByTestId("support-tab-investigations").click();
      await replayUntil(request, FIXTURE.decisions, 14, { playerId });
      await main.page.waitForTimeout(2500);
    }

    // the debrief: victory, confidence, restores, updates, SLA and points
    await replayUntil(request, FIXTURE.decisions, 96, { playerId });
    await expect(main.page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory", { timeout: 20_000 });
    await main.page.waitForTimeout(record ? 3000 : 1500);
    await main.page.screenshot({ path: path.join(root, `debrief${suffix}.png`) });
    const handle = main.page.video();
    await main.context.close();
    if (handle && record) renameSync(await handle.path(), path.join(EVIDENCE, "coordination.webm"));
  });
}

// Spanish and a narrow layout are checked on screen (test output only)
test("crisis panel in Spanish at 390 px (inspection)", async ({ browser, request }, testInfo) => {
  test.setTimeout(240_000);
  const playerId = `crisis-es-${Date.now()}`;
  await resetSession(request, { pause: true });
  await startCrisis(request, playerId);
  await replayUntil(request, FIXTURE.decisions, 6, { playerId });
  const { context, page } = await openPage(browser, "es", playerId);
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page);
  await page.getByTestId("support-tab-investigations").click();
  await expect(page.getByTestId("crisis-header")).toContainText("Confianza de la operación");
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(testInfo.outputDir, "crisis-es-390.png") });
  await context.close();
});
