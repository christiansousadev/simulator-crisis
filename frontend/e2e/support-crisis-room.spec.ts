/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { applyDecisions, replayUntil, state, type RecordedDecision } from "./supportHelpers";

// M08 CRISIS ROOM in the browser: catalog and briefing, the second outage at 08:20 given a lead and
// its first public update from the panel, the first restore with confirmations, a save/restore that
// keeps confidence and stages, and the debrief with the server's score. Seed 808 (standard),
// replayed from the reference decisions through the public routes.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = JSON.parse(readFileSync(path.join(HERE, "fixtures/crisis-room-808-standard.json"), "utf-8")) as {
  final_tick: number;
  score: { total: number };
  decisions: RecordedDecision[];
};
// the two decisions of 08:20 the player takes on screen in the first test
const onScreen = (d: RecordedDecision) =>
  d.tick === 4 && ((d.action === "crisis_assign_lead" && d.payload.incident_id === "INV-02")
    || (d.action === "publish_update" && d.payload.incident_id === "INV-02"));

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

async function startCrisis(request: APIRequestContext, playerId: string) {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: "crisis_room", difficulty: "standard", player_id: playerId, seed: 808,
      replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

test("a second outage gets its lead and first update from the panel, the first restore survives a save", async ({ page, request }) => {
  test.setTimeout(240_000);
  const playerId = `crisis-e2e-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-crisis_room").click();
  await expect(page.getByTestId("mode-difficulty-chaos")).toContainText("3 N2 leads");
  await page.getByTestId("mode-difficulty-standard").click();
  await page.getByTestId("catalog-next").click();
  await expect(page.getByTestId("mode-briefing")).toContainText("Investigating → Identified → Mitigating");
  await page.getByTestId("catalog-start").click();
  await expect(page.getByTestId("crisis-briefing")).toContainText("3 outages");
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);

  // the seeded crisis up to 08:20, when the payment outage arrives
  await startCrisis(request, playerId);
  await page.reload();
  await page.getByTestId("title-primary").click();
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  expect((await state(request)).support.tick).toBe(0);
  await replayUntil(request, FIXTURE.decisions, 4, { playerId });
  await applyDecisions(request, FIXTURE.decisions, 4, onScreen);
  await page.getByTestId("support-tab-investigations").click();
  await expect(page.getByTestId("crisis-header")).toBeVisible();
  await expect(page.getByTestId("crisis-lead-INV-02")).toContainText("No lead yet");
  await expect(page.getByTestId("crisis-not-ready-INV-02")).toContainText("Needs a lead");
  // keyboard: pick the free N2 and assign
  await page.getByTestId("crisis-lead-select-INV-02").focus();
  await page.getByTestId("crisis-assign-INV-02").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("crisis-lead-INV-02")).not.toContainText("No lead yet");
  const lead = (await state(request)).support.mode_state.investigations.find((i: any) => i.incident_id === "INV-02").lead;
  expect(lead).toBe("A-04");
  await page.getByTestId("crisis-publish-INV-02").click();
  await expect(page.getByTestId("stage-INV-02-investigating")).toHaveAttribute("data-done", "true");

  // the authentication outage is restored at 08:35 and every requester confirms at 08:40
  await replayUntil(request, FIXTURE.decisions, 8, { playerId, skip: (d) => d.tick === 4 });
  await expect(page.getByTestId("crisis-INV-01")).toHaveAttribute("data-status", "recovered");
  const before = (await state(request)).support;
  expect(before.tickets.filter((t: any) => t.resolved_by === "INV-01" && t.status === "closed")).toHaveLength(3);
  expect(before.mode_state.confidence).toBe(90);
  expect((await request.put(`${BACKEND_URL}/api/saves/2`, { data: { player_id: playerId, name: "Crisis" } })).ok()).toBe(true);
  await request.post(`${BACKEND_URL}/api/session/reset`, { data: { player_id: playerId } });
  await request.post(`${BACKEND_URL}/api/session/pause`);
  expect((await request.post(`${BACKEND_URL}/api/saves/2/load`, { data: { player_id: playerId } })).ok()).toBe(true);
  const after = (await state(request)).support;
  expect(after.mode_state.investigations).toEqual(before.mode_state.investigations);
  expect(after.mode_state.confidence).toBe(90);
});

test("the reference crisis ends early with the server's score and timeline", async ({ page, request }) => {
  test.setTimeout(300_000);
  const playerId = `crisis-score-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await startCrisis(request, playerId);
  await replayUntil(request, FIXTURE.decisions, 50, { playerId });
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
  await replayUntil(request, FIXTURE.decisions, 96, { playerId });
  await expect(page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory", { timeout: 20_000 });
  const debrief = page.getByTestId("crisis-debrief");
  await expect(debrief).toHaveAttribute("data-total", String(FIXTURE.score.total));
  await expect(page.getByTestId("crisis-timeline").locator("li")).toHaveCount(3);
  expect((await state(request)).support.result.finished_tick).toBe(FIXTURE.final_tick);
});
