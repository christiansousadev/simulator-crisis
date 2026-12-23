/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { command, replayUntil, startMode, state } from "./supportHelpers";

// OFFICIAL CAPTURES OF M02 (docs/screenshots/modos/technical_investigation/) and of the B04 event
// card (docs/screenshots/modos/help_desk/event*.png) at 1600x1000; with CAPTURE_EVIDENCE=1 the
// full investigation loop is recorded in audits/reports/implementacoes/M02/evidencias/.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE = process.env.EVIDENCE_OUTPUT_DIR
  ? path.resolve(process.env.EVIDENCE_OUTPUT_DIR, "M02")
  : path.resolve(HERE, "../../audits/reports/implementacoes/M02/evidencias");
const CATEGORY: Record<string, string> = { session_dropped: "access", payments_slow: "sales", search_hangs: "network" };
const SIGNAL_CAUSE: Record<string, string> = {
  auth_config_changed_before_failures: "auth_config_regression", auth_errors_spike: "auth_config_regression",
  auth_rejects_new_config_tokens: "auth_config_regression", payment_queue_grows_with_traffic: "payment_capacity",
  payment_workers_saturated: "payment_capacity", payment_version_stable_no_change: "payment_capacity",
  no_change_on_search: "search_dependency_slow", gateway_waits_concentrated_on_search: "search_dependency_slow",
  search_timeouts_from_gateway: "search_dependency_slow",
};
const CAUSE_RUNBOOK: Record<string, string> = {
  auth_config_regression: "restore_previous_config", payment_capacity: "scale_replicas", search_dependency_slow: "isolate_search",
};
const pause = (request: APIRequestContext) => request.post(`${BACKEND_URL}/api/session/pause`);
const follow = (page: Page, id: string) => page.evaluate((a) => window.dispatchEvent(new CustomEvent("incidentzero:focus-actor", { detail: { id: a } })), id);

async function runUntil(request: APIRequestContext, done: (s: any) => boolean, multiplier = 5) {
  const res = await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier } });
  expect(res.ok()).toBe(true);
  await expect.poll(async () => done((await state(request)).support), { timeout: 90_000, intervals: [200] }).toBe(true);
  await pause(request);
}

async function setLanguage(page: Page, lang: string) {
  await page.addInitScript((l) => {
    localStorage.setItem("incidentzero.language", l);
    localStorage.setItem("incidentzero.onboarding_seen", "true");
  }, lang);
}

// the first wave up to two linked reports with an analyst reading the metrics
async function stageWave(page: Page, request: APIRequestContext) {
  await startMode(request, { modeId: "technical_investigation", difficulty: "standard", seed: 202 });
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("support-begin").click();
  await pause(request);
  const wave = (await state(request)).support.tickets.filter((t: any) => t.wave === 0);
  for (const t of wave) {
    await command(request, "triage_ticket", { ticket_id: t.ticket_id, category_id: CATEGORY[t.report_id], priority: "P2" });
    await command(request, "publish_update", { ticket_id: t.ticket_id, template_id: "acknowledge" });
    await command(request, "ask_user", { ticket_id: t.ticket_id, question_id: "other_device" });
  }
  await runUntil(request, (s) => s.tickets.filter((t: any) => t.wave === 0 && t.answers.length > 0).length === 5, 2);
  const answered = (await state(request)).support;
  const isLocal = (t: any) => t.answers.some((a: any) => a.answer_id === "works_on_other_station");
  const shared = answered.tickets.filter((t: any) => t.wave === 0 && !isLocal(t));
  const local = answered.tickets.find((t: any) => t.wave === 0 && isLocal(t));
  return { shared, local, agents: answered.agents };
}

// the local look-alike grouped after the recovery: retest, refusal at confirmation, link dropped
async function refuseLocal(request: APIRequestContext, local: any) {
  await command(request, "link_incident", { ticket_id: local.ticket_id, incident_id: "INV-01" });
  await runUntil(request, (s) => {
    const t = s.tickets.find((x: any) => x.ticket_id === local.ticket_id);
    return t.status !== "resolved" && !t.incident_id;
  }, 1);
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`onboarding requests bring two visitors to the lobby (${lang})`, async ({ page, request }, testInfo) => {
    test.setTimeout(60_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/help_desk") : testInfo.outputDir;
    await resetSession(request, { pause: true });
    await setLanguage(page, lang);
    await startMode(request, { modeId: "help_desk", difficulty: "standard", seed: 9, events: true });
    await replayUntil(request, [], 6);
    await page.goto("/");
    await page.getByTestId("title-primary").click();
    await expect(page.getByTestId("event-banner")).toBeVisible();
    await expect(page.locator('[data-actor="support-visitor"]')).toHaveCount(2);
    await page.waitForTimeout(1100);
    await page.screenshot({ path: path.join(root, `lobby-onboarding${suffix}.png`) });
  });

  test(`capture technical investigation screens (${lang})`, async ({ page, request }, testInfo) => {
    test.setTimeout(300_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/technical_investigation") : testInfo.outputDir;
    const shot = (name: string) => page.screenshot({ path: path.join(root, `${name}${suffix}.png`) });
    await resetSession(request, { pause: true });
    await setLanguage(page, lang);
    await page.setViewportSize({ width: 1600, height: 1000 });
    const { shared, local, agents } = await stageWave(page, request);
    // correlation: five look-alike reports in the queue, the requester's answer and the link
    await page.getByTestId(`ticket-${shared[0].ticket_id}`).click();
    await page.getByTestId("link-incident").click();
    await page.getByTestId("ticket-investigation").scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    await shot("correlation");
    for (const t of shared.slice(1)) await command(request, "link_incident", { ticket_id: t.ticket_id, incident_id: "INV-01" });
    const n2 = agents.find((a: any) => a.tier === "N2");
    await command(request, "assign_ticket", { ticket_id: shared[0].ticket_id, agent_id: n2.agent_id });
    await command(request, "start_work", { ticket_id: shared[0].ticket_id });
    await command(request, "collect_evidence", { ticket_id: shared[0].ticket_id, source_id: "metrics" });
    await page.keyboard.press("Escape");
    await follow(page, n2.agent_id);
    await runUntil(request, (s) => s.mode_state.observations.length > 0, 1);
    // evidence: the observation with its signal among routine lines
    await page.getByTestId("support-tab-investigations").click();
    const obs = (await state(request)).support.mode_state.observations[0];
    const card = page.getByTestId("investigation-INV-01");
    await card.getByTestId(`pick-CLUE-${shared[0].ticket_id}-other_device`).check();
    await card.getByTestId(`pick-${obs.obs_id}`).check();
    await card.getByTestId("hypothesis-cause").selectOption(SIGNAL_CAUSE[obs.signal]);
    await page.waitForTimeout(900);
    await shot("evidence");
    // hypothesis: backed, the N3 running the procedure at the desk and the rack shown degraded
    await card.getByTestId("hypothesis-submit").click();
    await expect(card.getByTestId("hypothesis-status")).toBeVisible();
    await card.getByTestId("runbook-select").selectOption(CAUSE_RUNBOOK[SIGNAL_CAUSE[obs.signal]]);
    await card.getByTestId("runbook-apply").click();
    const n3 = agents.find((a: any) => a.tier === "N3");
    await follow(page, n3.agent_id);
    await runUntil(request, (s) => s.tick > 0 && s.agents.some((a: any) => a.task?.kind === "runbook"), 1);
    await page.waitForTimeout(2500);
    await shot("diagnosis");
    // verification: service recovered, the local look-alike refuses the shared fix in the log
    await runUntil(request, (s) => s.mode_state.investigations[0].status === "recovered", 2);
    await refuseLocal(request, local);
    await page.getByTestId("support-tab-log").click();
    await page.waitForTimeout(1500);
    await shot("verification");
  });

  test(`capture an unexpected event (${lang})`, async ({ page, request }, testInfo) => {
    test.setTimeout(120_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/help_desk") : testInfo.outputDir;
    await resetSession(request, { pause: true });
    await setLanguage(page, lang);
    await page.setViewportSize({ width: 1600, height: 1000 });
    await startMode(request, { modeId: "help_desk", difficulty: "standard", seed: 101, events: true });
    await page.goto("/");
    await page.getByTestId("title-primary").click();
    await page.getByTestId("support-begin").click();
    await runUntil(request, (s) => s.mode_state.events.some((e: any) => e.status === "open"));
    await expect(page.getByTestId("event-banner")).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(root, `event${lang === "pt-BR" ? "-pt" : ""}.png`) });
  });
}

test.describe("technical investigation evidence", () => {
  test.skip(process.env.CAPTURE_EVIDENCE !== "1", "set CAPTURE_EVIDENCE=1 to record");
  test("link, evidence, hypothesis, procedure and recovery", async ({ browser, request }) => {
    test.setTimeout(300_000);
    mkdirSync(EVIDENCE, { recursive: true });
    await resetSession(request, { pause: true });
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, recordVideo: { dir: path.join(EVIDENCE, "video-tmp"), size: { width: 1280, height: 800 } } });
    const page = await context.newPage();
    await setLanguage(page, "en");
    const { shared, local, agents } = await stageWave(page, request);
    await page.getByTestId(`ticket-${shared[0].ticket_id}`).click();
    await page.getByTestId("link-incident").click();
    for (const t of shared.slice(1)) await command(request, "link_incident", { ticket_id: t.ticket_id, incident_id: "INV-01" });
    const n2 = agents.find((a: any) => a.tier === "N2");
    await command(request, "assign_ticket", { ticket_id: shared[0].ticket_id, agent_id: n2.agent_id });
    await command(request, "start_work", { ticket_id: shared[0].ticket_id });
    await page.getByTestId("collect-metrics").click();
    await page.keyboard.press("Escape");
    await follow(page, n2.agent_id);
    await runUntil(request, (s) => s.mode_state.observations.length > 0, 1);
    await page.getByTestId("support-tab-investigations").click();
    const obs = (await state(request)).support.mode_state.observations[0];
    const card = page.getByTestId("investigation-INV-01");
    await card.getByTestId(`pick-CLUE-${shared[0].ticket_id}-other_device`).check();
    await card.getByTestId(`pick-${obs.obs_id}`).check();
    await card.getByTestId("hypothesis-cause").selectOption(SIGNAL_CAUSE[obs.signal]);
    await card.getByTestId("hypothesis-submit").click();
    await card.getByTestId("runbook-select").selectOption(CAUSE_RUNBOOK[SIGNAL_CAUSE[obs.signal]]);
    await card.getByTestId("runbook-apply").click();
    await follow(page, agents.find((a: any) => a.tier === "N3").agent_id);
    await runUntil(request, (s) => s.mode_state.investigations[0].status === "recovered", 1);
    await page.waitForTimeout(1500);
    await refuseLocal(request, local);
    await page.getByTestId("support-tab-log").click();
    await page.waitForTimeout(2500);
    const video = page.video();
    await context.close();
    if (video) renameSync(await video.path(), path.join(EVIDENCE, "investigation-loop.webm"));
  });
});
