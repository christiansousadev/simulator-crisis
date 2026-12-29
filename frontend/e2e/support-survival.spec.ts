import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { replayUntil, state, type RecordedDecision } from "./supportHelpers";

// M10 SURVIVAL in the browser: catalog and briefing, the reserve called from the Operation tab, the
// summary that holds the clock (saved and restored), continuing into the next shift, retiring with
// the server's score and a collapse by the queue limit. Seed 1010, replayed from reference decisions.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const load = (name: string) => JSON.parse(readFileSync(path.join(HERE, "fixtures", name), "utf-8")) as {
  final_tick: number;
  score?: { total: number };
  decisions: RecordedDecision[];
};
const REFERENCE = load("survival-1010-standard.json");
const COLLAPSE = load("survival-1010-chaos-collapse.json");
const isCall = (d: RecordedDecision) => d.action === "survival_call_reserve";
const isContinue = (d: RecordedDecision) => d.action === "survival_continue";
const isRetire = (d: RecordedDecision) => d.action === "survival_retire";

async function profile(page: Page, playerId: string) {
  await page.addInitScript((id) => {
    try {
      localStorage.setItem("incidentzero.language", "en");
      localStorage.setItem("incidentzero.onboarding_seen", "true");
      localStorage.setItem("incidentzero.player_id", id);
    } catch {
      // storage unavailable
    }
  }, playerId);
}

async function startSurvival(request: APIRequestContext, playerId: string, difficulty = "standard") {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: "survival", difficulty, player_id: playerId, seed: 1010, replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

async function enter(page: Page) {
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
}

test("the reserve from the panel, a summary that survives a save and the next shift", async ({ page, request }) => {
  test.setTimeout(420_000);
  const playerId = `survival-e2e-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-survival").click();
  await expect(page.getByTestId("mode-difficulty-chaos")).toContainText("Collapse above 16 open");
  await page.getByTestId("mode-difficulty-standard").click();
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-start").click();
  await expect(page.getByTestId("survival-briefing")).toContainText("More than 20 open tickets");
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);

  await startSurvival(request, playerId);
  await page.reload();
  await page.getByTestId("title-primary").click();
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  await replayUntil(request, REFERENCE.decisions, 20, { playerId });
  await page.getByTestId("support-tab-operation").click();
  await expect(page.getByTestId("survival-status")).toHaveAttribute("data-tokens", "2");
  await page.getByTestId("survival-call-reserve").click();
  await expect(page.getByTestId("survival-reserve")).toHaveAttribute("data-status", "en_route");
  await expect(page.getByTestId("survival-status")).toHaveAttribute("data-tokens", "1");

  // the summary at 16:00 holds the clock; it survives a save and a reload
  await replayUntil(request, REFERENCE.decisions, 96, { playerId, skip: (d) => isCall(d) || isContinue(d) });
  const summary = page.getByTestId("survival-summary");
  await expect(summary).toBeVisible({ timeout: 20_000 });
  const held = (await state(request)).support;
  expect(held.tick).toBe(96);
  expect(held.mode_state.phase).toBe("summary");
  expect((await request.put(`${BACKEND_URL}/api/saves/2`, { data: { player_id: playerId, name: "Survival" } })).ok()).toBe(true);
  await request.post(`${BACKEND_URL}/api/session/reset`, { data: { player_id: playerId } });
  await request.post(`${BACKEND_URL}/api/session/pause`);
  expect((await request.post(`${BACKEND_URL}/api/saves/2/load`, { data: { player_id: playerId } })).ok()).toBe(true);
  await page.reload();
  await page.getByTestId("title-primary").click();
  await expect(page.getByTestId("survival-summary")).toBeVisible();
  const restored = (await state(request)).support.mode_state;
  expect(restored.counters.shifts_complete).toBe(1);
  expect(restored.tokens).toBe(held.mode_state.tokens);
  await expect(page.getByTestId("survival-retire")).toBeEnabled();
  await page.getByTestId("survival-continue").click();
  await expect(page.getByTestId("survival-summary")).toHaveCount(0);
  await request.post(`${BACKEND_URL}/api/session/pause`);
  await expect(page.getByTestId("survival-shift")).toContainText("Shift 2");
  expect((await state(request)).support.mode_state.phase).toBe("active");
});

test("retiring at the second summary settles the record once", async ({ page, request }) => {
  test.setTimeout(480_000);
  const playerId = `survival-retire-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await startSurvival(request, playerId);
  await replayUntil(request, REFERENCE.decisions, 186, { playerId });
  await enter(page);
  await replayUntil(request, REFERENCE.decisions, 192, { playerId, skip: isRetire });
  await expect(page.getByTestId("survival-summary")).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("survival-retire").click();
  await expect(page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory", { timeout: 20_000 });
  await expect(page.getByTestId("survival-result")).toHaveAttribute("data-total", String(REFERENCE.score!.total));
  await expect(page.getByTestId("survival-result")).toHaveAttribute("data-reason", "retired");
});

test("the queue above the limit ends the operation with the cause", async ({ page, request }) => {
  test.setTimeout(300_000);
  const playerId = `survival-collapse-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await startSurvival(request, playerId, "chaos");
  await replayUntil(request, COLLAPSE.decisions, 90, { playerId });
  await enter(page);
  await replayUntil(request, COLLAPSE.decisions, 200, { playerId });
  await expect(page.getByTestId("support-result")).toHaveAttribute("data-outcome", "defeat", { timeout: 20_000 });
  await expect(page.getByTestId("survival-collapse")).toContainText("above the limit of 16");
  expect((await state(request)).support.result.finished_tick).toBe(COLLAPSE.final_tick);
});
