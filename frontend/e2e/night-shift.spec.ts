/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { replayUntil, state, type RecordedDecision } from "./supportHelpers";

// M04 NIGHT SHIFT in the browser: catalog and 22:00 briefing, paging the on-call N3 from the panel,
// a restore in the middle of the night, and the hand-off edited with the keyboard. The night is
// driven by the reference decisions of seed 404 (standard), replayed tick by tick through HTTP.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = JSON.parse(readFileSync(path.join(HERE, "fixtures/night-shift-404-standard.json"), "utf-8")) as {
  decisions: RecordedDecision[];
};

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

async function startNight(request: Parameters<typeof state>[0], playerId: string) {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: "night_shift", difficulty: "standard", player_id: playerId, seed: 404,
      replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

test("catalog, 22:00 briefing, paging from the panel and a restore after midnight", async ({ page, request }) => {
  test.setTimeout(240_000);
  const playerId = `night-e2e-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-night_shift").click();
  await expect(page.getByTestId("mode-difficulty-chaos")).toContainText("N3 answers in 15 min");
  await page.getByTestId("mode-difficulty-standard").click();
  await page.getByTestId("catalog-next").click();
  await expect(page.getByTestId("mode-briefing")).toContainText("Valid hand-off for every pending item");
  await page.getByTestId("catalog-start").click();
  const briefing = page.getByTestId("support-briefing");
  await expect(briefing).toContainText("22:00");
  await expect(page.getByTestId("night-briefing")).toContainText("Inherited from the evening shift");
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  const opened = (await state(request)).support;
  expect(opened.mode_id).toBe("night_shift");
  expect(opened.agents.find((a: any) => a.tier === "N3").remote).toBe(true);

  // the night up to 00:25 with the reference decisions (the wave is linked and the N3 paged at 00:10)
  await replayUntil(request, FIXTURE.decisions, 25, { playerId, skip: (d) => d.action === "page_specialist" });
  await expect(page.getByTestId("night-day")).toContainText("Day 2");
  await page.getByTestId("support-tab-night").click();
  const card = page.getByTestId("night-specialist");
  await expect(card).toHaveAttribute("data-status", "on_call");
  await page.getByTestId("page-reason").selectOption("investigation");
  await page.getByTestId("page-specialist").click();
  await expect(card).toHaveAttribute("data-status", "paged");
  const paged = (await state(request)).support.mode_state.specialist;
  expect(paged.pages_left).toBe(2);
  expect(paged.arrival_tick).toBe(27);

  // save after midnight, leave, come back: clock, day, page and wave are the same
  await request.post(`${BACKEND_URL}/api/session/start?player_id=${playerId}`);
  await expect.poll(async () => (await state(request)).support.tick, { timeout: 10_000 }).toBeGreaterThanOrEqual(26);
  await request.post(`${BACKEND_URL}/api/session/pause`);
  const before = (await state(request)).support;
  expect((await request.put(`${BACKEND_URL}/api/saves/2`, { data: { player_id: playerId, name: "Night" } })).ok()).toBe(true);
  await request.post(`${BACKEND_URL}/api/session/reset`, { data: { player_id: playerId } });
  await request.post(`${BACKEND_URL}/api/session/pause`);
  expect((await request.post(`${BACKEND_URL}/api/saves/2/load`, { data: { player_id: playerId } })).ok()).toBe(true);
  await page.reload();
  await page.getByTestId("title-primary").click();
  await expect(page.getByTestId("support-clock")).toContainText(before.clock_minute === 0 ? "00:00" : "00:");
  await expect(page.getByTestId("night-day")).toContainText("Day 2");
  const after = (await state(request)).support;
  expect(after.tick).toBe(before.tick);
  expect(after.mode_state.specialist).toEqual(before.mode_state.specialist);
  expect(after.mode_state.investigations).toEqual(before.mode_state.investigations);
});

test("the hand-off is written with the keyboard and the night is won", async ({ page, request }) => {
  test.setTimeout(300_000);
  const playerId = `night-handoff-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await startNight(request, playerId);
  // the reference night up to 05:30, without its hand-off: the player writes it
  await replayUntil(request, FIXTURE.decisions, 90, { playerId, skip: (d) => d.action === "handoff_shift" });
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
  await page.getByTestId("support-tab-night").click();
  const handoff = page.getByTestId("night-handoff");
  await expect(handoff).toHaveAttribute("data-open", "true");
  await expect(handoff).toHaveAttribute("data-complete", "false");
  const vendor = (await state(request)).support.tickets.find((t: any) => t.night_kind === "vendor");
  // keyboard only: pick the N2 of the morning for the vendor item and keep the 06:30 follow-up
  const owner = page.getByTestId(`handoff-owner-${vendor.ticket_id}`);
  await owner.focus();
  await page.keyboard.press("ArrowDown");
  await expect(owner).toHaveValue("D-02");
  await expect(page.getByTestId(`handoff-follow-${vendor.ticket_id}`)).toHaveValue("102");
  await page.getByTestId("handoff-save").focus();
  await page.keyboard.press("Enter");
  await expect(handoff).toHaveAttribute("data-complete", "true");
  const saved = (await state(request)).support.mode_state.handoff;
  expect(saved.entries[vendor.ticket_id].next_owner_id).toBe("D-02");
  expect(saved.versions).toHaveLength(1);
  // the morning team walks in while the night ends
  await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
  await request.post(`${BACKEND_URL}/api/session/start?player_id=${playerId}`);
  await expect(page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory", { timeout: 30_000 });
  await expect(page.getByTestId("handoff-report")).toContainText(vendor.ticket_id);
  const result = (await state(request)).support.result;
  expect(result.summary.handoff.complete).toBe(true);
});
