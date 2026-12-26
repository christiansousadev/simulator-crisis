/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { applyDecisions, replayUntil, state, type RecordedDecision } from "./supportHelpers";

// M05 IT MANAGEMENT, M07 SUPPORT COMPANY and M06 INTERNET PROVIDER in the browser: the first working
// day of each with the decisions taken on screen (hire, sign a client, read/declare/repair), the
// summary that holds the clock and the next day, and the provider's whole shift with its score.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const load = (name: string) => JSON.parse(readFileSync(path.join(HERE, "fixtures", name), "utf-8")) as {
  final_tick: number;
  impact?: number;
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

async function start(request: APIRequestContext, playerId: string, mode: string, seed: number, difficulty = "standard") {
  const current = await state(request);
  const res = await request.post(`${BACKEND_URL}/api/modes/start`, {
    data: { request_id: randomUUID(), mode_id: mode, difficulty, player_id: playerId, seed, replace_run_id: current.run_id },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

async function enter(page: Page, request: APIRequestContext) {
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  // continuing at tick 0 opens the briefing: begin and pause at once
  if (await page.getByTestId("support-begin").isVisible().catch(() => false)) {
    await page.getByTestId("support-begin").click();
    await request.post(`${BACKEND_URL}/api/session/pause`);
  }
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
}

test("IT management: hire on day 1, the closing summary and day 2 with the new person", async ({ page, request }) => {
  test.setTimeout(300_000);
  const playerId = `itm-e2e-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-it_management").click();
  await expect(page.getByTestId("mode-difficulty-standard")).toContainText("Budget R$ 24,000");
  await page.getByTestId("mode-difficulty-standard").click();
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-start").click();
  await expect(page.getByTestId("management-briefing")).toContainText("20 working days");
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);

  const fixture = load("it-management-505-standard.json");
  await start(request, playerId, "it_management", 505);
  await enter(page, request);
  await page.getByTestId("support-tab-management").click();
  await expect(page.getByTestId("management-projection")).toContainText("R$ 10,000.00");
  await page.getByTestId("management-hire-N1").click();
  await expect.poll(async () => (await state(request)).support.mode_state.hires.length).toBe(1);
  await replayUntil(request, fixture.decisions, 96, { playerId, skip: (d) => d.action === "it_continue" });
  await expect(page.getByTestId("management-summary")).toBeVisible({ timeout: 20_000 });
  const closed = (await state(request)).support.mode_state;
  expect(closed.ledger.map((e: any) => e.key)).toEqual(expect.arrayContaining(["payroll/1", "hire/5"]));
  await page.getByTestId("management-continue").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  await expect(page.getByTestId("management-day")).toContainText("Day 2/20");
  const day2 = (await state(request)).support;
  expect(day2.agents.filter((a: any) => a.role === "staff")).toHaveLength(5);
  expect(day2.clock_minute).toBe(8 * 60);
});

test("Support company: sign the clinic on day 1, bill it from day 2", async ({ page, request }) => {
  test.setTimeout(300_000);
  const playerId = `ms-e2e-${Date.now()}`;
  const fixture = load("managed-services-707-standard.json");
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await start(request, playerId, "managed_services", 707);
  await enter(page, request);
  await page.getByTestId("support-tab-management").click();
  await expect(page.getByTestId("contract-accounting")).toHaveAttribute("data-status", "active");
  await expect(page.getByTestId("offer-college")).toContainText("reputation too low");
  const signs = fixture.decisions.filter((d) => d.action === "sign_contract");
  expect(signs[0].payload.client_id).toBe("clinic");
  await page.getByTestId("sign-clinic").click();
  await expect(page.getByTestId("offer-terms")).toContainText("80 users");
  await page.getByTestId("cancel-offer").click();
  await expect(page.getByTestId("contract-clinic")).toHaveCount(0);
  await page.getByTestId("sign-clinic").click();
  await page.getByTestId("confirm-offer").click();
  await expect(page.getByTestId("contract-clinic")).toHaveAttribute("data-status", "pending");
  await replayUntil(request, fixture.decisions, 96, { playerId, skip: (d) => d.action === "sign_contract" || d.action === "it_continue" });
  await expect(page.getByTestId("management-summary")).toContainText("Revenue today R$ 275.00");
  await page.getByTestId("management-continue").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  const opened = (await state(request)).support.mode_state;
  expect(opened.contracts.find((c: any) => c.client_id === "clinic").status).toBe("active");
  expect(opened.ledger.find((e: any) => e.key.startsWith("acquisition/")).cents).toBe(-80_000);
});

test("Internet provider: read, declare and repair the north from the panel, then the whole shift", async ({ page, request }) => {
  test.setTimeout(420_000);
  const playerId = `isp-e2e-${Date.now()}`;
  const fixture = load("isp-support-606-standard.json");
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await start(request, playerId, "isp_support", 606);
  await enter(page, request);
  await replayUntil(request, fixture.decisions, 12, { playerId });
  await page.getByTestId("support-tab-network").click();
  await expect(page.getByTestId("isp-offline")).toContainText("200 subscribers offline");
  // what the reference did at 12 and 13 is done on screen here
  const onScreen = (d: RecordedDecision) => (d.tick === 12 || d.tick === 13)
    && ["inspect_segment", "declare_outage", "dispatch_repair"].includes(d.action);
  await applyDecisions(request, fixture.decisions, 12, onScreen);
  await page.getByTestId("inspect-north_pop").click();
  await replayUntil(request, fixture.decisions, 13, { playerId, skip: (d) => d.tick === 12 || onScreen(d) });
  await expect(page.getByTestId("segment-north_pop")).toHaveAttribute("data-signal", "optical_loss");
  await page.getByTestId("declare-north_pop").click();
  await expect(page.getByTestId("outage-OUT-01")).toBeVisible();
  await applyDecisions(request, fixture.decisions, 13, onScreen);
  await page.getByTestId("repair-OUT-01").click();
  await expect(page.getByTestId("isp-crew")).toHaveAttribute("data-status", "mission");
  expect((await state(request)).support.mode_state.balance).toBe(120_000);
  await replayUntil(request, fixture.decisions, 96, { playerId, skip: (d) => d.tick <= 13 });
  await expect(page.getByTestId("support-result")).toHaveAttribute("data-outcome", "victory", { timeout: 20_000 });
  await expect(page.getByTestId("isp-result")).toBeVisible();
});
