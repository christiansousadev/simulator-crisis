/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { replayUntil, state, type RecordedDecision } from "./supportHelpers";

// M09 AGAINST THE CLOCK in the browser: catalog and briefing, the wave strip, the 08:50 wave restored
// from a save, sorting the queue with the keyboard without losing the selection, and the score
// settled once by the server. The morning is replayed from the reference decisions of seed 909.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = JSON.parse(readFileSync(path.join(HERE, "fixtures/time-attack-909-standard.json"), "utf-8")) as {
  final_tick: number;
  score: { total: number; time_bonus: number };
  decisions: RecordedDecision[];
};

async function profile(page: Page, playerId: string, lang = "en") {
  await page.addInitScript(
    ([id, l]) => {
      try {
        localStorage.setItem("incidentzero.language", l);
        localStorage.setItem("incidentzero.onboarding_seen", "true");
        localStorage.setItem("incidentzero.player_id", id);
      } catch {
        // storage unavailable
      }
    },
    [playerId, lang] as const
  );
}

async function startClock(request: APIRequestContext, playerId: string) {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: "time_attack", difficulty: "standard", player_id: playerId, seed: 909,
      replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

test("catalog, briefing, the 08:50 wave restored from a save and the queue sorted by keyboard", async ({ page, request }) => {
  test.setTimeout(240_000);
  const playerId = `clock-e2e-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-time_attack").click();
  await expect(page.getByTestId("mode-difficulty-chaos")).toContainText("4 cases per wave");
  await page.getByTestId("mode-difficulty-standard").click();
  await page.getByTestId("catalog-next").click();
  await expect(page.getByTestId("mode-briefing")).toContainText("No P1");
  await page.getByTestId("catalog-start").click();
  await expect(page.getByTestId("time-briefing")).toContainText("08:50");
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  await expect(page.getByTestId("time-strip")).toBeVisible();

  // the seeded morning (the catalog game is replaced) up to the second wave
  await startClock(request, playerId);
  await page.reload();
  await page.getByTestId("title-primary").click();
  // continuing at 08:00 opens the briefing again; beginning and pausing at once keeps tick 0
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  expect((await state(request)).support.tick).toBe(0);
  await replayUntil(request, FIXTURE.decisions, 10, { playerId });
  await page.getByTestId("support-tab-clock").click();
  await expect(page.getByTestId("time-wave-1")).toHaveAttribute("data-released", "true");
  await expect(page.getByTestId("time-next")).toContainText("09:50");
  const before = (await state(request)).support;
  expect(before.tickets).toHaveLength(6);

  // save at 08:50, leave, come back: the wave is not emitted twice and the next one is still 09:50
  expect((await request.put(`${BACKEND_URL}/api/saves/2`, { data: { player_id: playerId, name: "Clock" } })).ok()).toBe(true);
  await request.post(`${BACKEND_URL}/api/session/reset`, { data: { player_id: playerId } });
  await request.post(`${BACKEND_URL}/api/session/pause`);
  expect((await request.post(`${BACKEND_URL}/api/saves/2/load`, { data: { player_id: playerId } })).ok()).toBe(true);
  await page.reload();
  await page.getByTestId("title-primary").click();
  const after = (await state(request)).support;
  expect(after.tickets.map((t: any) => t.ticket_id)).toEqual(before.tickets.map((t: any) => t.ticket_id));
  expect(after.mode_state.next_wave.tick).toBe(22);

  // sort by priority with the keyboard; the selected ticket stays selected
  await page.getByTestId("support-tab-queue").click();
  const p1 = after.tickets.find((t: any) => t.report_id === "stores_down");
  await page.getByTestId(`ticket-${p1.ticket_id}`).click();
  // the ticket panel takes the focus one frame after it opens: move on only once it has it
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true);
  const sort = page.getByTestId("queue-sort");
  await sort.focus();
  // one step at a time: each key has to reach the list before the next one is sent
  const options = await sort.locator("option").evaluateAll((items) => items.map((o) => (o as HTMLOptionElement).value));
  const from = options.indexOf(await sort.inputValue());
  for (let i = 1; i <= 3; i += 1) {
    await page.keyboard.press("ArrowDown");
    await expect(sort).toHaveValue(options[from + i]);
  }
  await expect(sort).toHaveValue("priority");
  await expect(page.getByTestId(`ticket-${p1.ticket_id}`)).toHaveAttribute("data-selected", "true");
});

test("the reference morning ends early with the server's score", async ({ page, request }) => {
  test.setTimeout(300_000);
  const playerId = `clock-score-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await startClock(request, playerId);
  await replayUntil(request, FIXTURE.decisions, 41, { playerId });
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
  await replayUntil(request, FIXTURE.decisions, 42, { playerId });
  await expect(page.getByTestId("time-final")).toContainText("Final 30 min");
  await replayUntil(request, FIXTURE.decisions, 48, { playerId });
  const result = page.getByTestId("support-result");
  await expect(result).toHaveAttribute("data-outcome", "victory", { timeout: 20_000 });
  const score = page.getByTestId("time-score");
  await expect(score).toHaveAttribute("data-total", String(FIXTURE.score.total));
  await expect(score).toHaveAttribute("data-reason", "all_closed");
  await expect(score).toContainText("11:40");
  const settled = (await state(request)).support;
  expect(settled.result.finished_tick).toBe(FIXTURE.final_tick);
  expect(settled.result.summary.score.time_bonus).toBe(FIXTURE.score.time_bonus);
});
