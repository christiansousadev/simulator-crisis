import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { BACKEND_URL } from "../playwright.config";
import { resetSession, withCleanLocalStorage } from "./helpers";
import { command, replayUntil, state } from "./supportHelpers";

// M01 Help desk through the real interface (B01/B02/B03/B05): catalog by keyboard, start paused,
// a full ticket from triage to the requester's confirmation, a stale decision, two tabs, abandon,
// result, history and the way back to the classic game.

test.beforeEach(async ({ request }) => {
  await resetSession(request, { pause: true });
});

test("catalog by keyboard opens the help desk paused on its briefing", async ({ page, request }) => {
  await withCleanLocalStorage(page);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  const catalog = page.getByTestId("mode-catalog");
  // Ten support games, three lessons and the classic selector. Career and the
  // daily challenge are independent actions, outside the card navigation list.
  const modes = [
    "help_desk", "field_support", "technical_investigation", "night_shift", "time_attack",
    "crisis_room", "survival", "it_management", "managed_services", "isp_support",
    "academy_triage", "academy_diagnosis", "academy_visit", "classic",
  ];
  const cards = catalog.locator("[data-catalog-item]");
  await expect(cards).toHaveCount(modes.length);
  expect(await cards.evaluateAll((items) => items.map((node) => node.getAttribute("data-testid")).sort()))
    .toEqual(modes.map((id) => `mode-${id}`).sort());
  await expect(catalog.getByTestId("catalog-career")).toBeVisible();
  await expect(catalog.getByTestId("catalog-daily")).toBeVisible();
  await expect(page.getByTestId("mode-help_desk")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByTestId("mode-field_support")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("mode-help_desk")).toBeFocused();
  await page.keyboard.press("Enter");
  // the level in force has the focus and the arrows change it, like any single choice
  await expect(page.getByTestId("mode-difficulty-standard")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("mode-difficulty-intern")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("mode-difficulty-standard")).toHaveAttribute("aria-pressed", "true");
  // Escape walks back one step at a time instead of closing the whole catalog
  await page.getByTestId("catalog-next").click();
  await expect(page.getByTestId("mode-briefing")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("mode-difficulty-standard")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("mode-help_desk")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByTestId("catalog-next").click();
  await expect(page.getByTestId("mode-briefing")).toContainText("≥ 11");
  await page.getByTestId("catalog-start").click();
  await expect(page.getByTestId("support-briefing")).toBeVisible();
  const opened = await state(request);
  expect(opened.support.tick).toBe(0);
  expect(opened.is_running).toBe(false);
  expect(opened.support.tickets).toHaveLength(2);
  await page.waitForTimeout(1500);
  expect((await state(request)).support.tick).toBe(0);
  await page.getByTestId("support-begin").click();
  await expect.poll(async () => (await state(request)).is_running).toBe(true);
  await expect(page.getByTestId("support-topbar")).toBeVisible();
  await expect(page.getByTestId("support-queue").locator("li")).toHaveCount(2);
});

test("desk investigation lets the operator choose exactly who receives an update", async ({ page, request }) => {
  await withCleanLocalStorage(page);
  await page.goto("/");
  for (const id of ["new-game", "mode-help_desk", "catalog-next", "catalog-start", "support-begin"]) {
    await page.getByTestId(id).click();
  }
  await page.getByTestId("support-tab-investigations").click();
  await page.getByTestId("open-group-T-001").click();
  await page.getByTestId("group-T-002-INV-01").click();
  await page.getByTestId("recipient-T-002").check();
  await page.getByTestId("publish-INV-01").click();
  await expect.poll(async () => (await state(request)).support.tickets[1].first_response_tick).not.toBeNull();
  const tickets = (await state(request)).support.tickets;
  expect(tickets[0].first_response_tick).toBeNull();
  expect(tickets[1].status).toBe("new");
});

test("a ticket goes from triage to confirmation and stale decisions are refused", async ({ page, request, browser }) => {
  test.setTimeout(120_000);
  await withCleanLocalStorage(page);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-help_desk").click();
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-start").click();
  await page.getByTestId("support-begin").click();
  // Reading and submitting a ticket must not consume its SLA on a slow browser.
  // Run the clock for the user reply and the actual solution, not for browser rendering.
  await request.post(`${BACKEND_URL}/api/session/pause`);

  await page.getByTestId("ticket-T-002").click();
  await page.getByTestId("triage-category").selectOption("sales");
  await page.getByTestId("triage-P2").click();
  await page.getByTestId("triage-save").click();
  await page.getByTestId("ask-scope").click();
  await expect.poll(async () => (await state(request)).support.tickets[1].pending_question?.question_id).toBe("scope");
  const reply = (await state(request)).support.tickets[1].pending_question;
  await replayUntil(request, [], reply.answer_tick);
  await expect(page.getByTestId("ticket-clues")).toContainText("Only this register", { timeout: 8000 });
  await page.getByTestId("assign-A-01").click();
  await page.getByTestId("solve-recover_terminal_session").click();
  await page.getByRole("button", { name: "5x" }).click();
  await expect.poll(async () => (await state(request)).support.tickets.find((t: { ticket_id: string }) => t.ticket_id === "T-002").status, {
    timeout: 20_000,
  }).toBe("closed");
  await expect(page.getByTestId("ticket-T-002")).toContainText("satisfaction 100");
  // a second tab sees the same game (it pauses it while its title screen is open, as in the classic)
  const other = await browser.newPage();
  await withCleanLocalStorage(other);
  await other.goto("/");
  await other.getByTestId("title-primary").click();
  await expect(other.getByTestId("ticket-T-002")).toContainText("satisfaction 100");

  // a decision built on an old revision is refused without touching the game
  await page.getByRole("button", { name: "5x" }).click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  const before = (await state(request)).support;
  const stale = await request.post(`${BACKEND_URL}/api/support/commands`, {
    data: { command_id: randomUUID(), run_id: before.run_id, expected_revision: before.revision - 1, action: "publish_update",
      payload: { ticket_id: "T-001", template_id: "acknowledge" } },
  });
  expect(stale.status()).toBe(409);
  expect((await stale.json()).detail.code).toBe("stale_revision");
  const after = (await state(request)).support;
  expect(after.revision).toBe(before.revision);
  // a decision taken while paused reaches both tabs at once (pushed after the command)
  expect((await command(request, "publish_update", { ticket_id: "T-001", template_id: "acknowledge" })).ok()).toBeTruthy();
  await other.getByTestId("ticket-T-001").click();
  await expect(other.getByTestId("ticket-history")).toContainText("first response");
  await other.close();
});

test("abandon, result, history and back to the classic game", async ({ page, request }) => {
  // Two complete launches plus the result and history dialogs took 45s on a busy laptop.
  // Keep the individual UI expectations on their normal, shorter deadline.
  test.setTimeout(90_000);
  await withCleanLocalStorage(page);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-help_desk").click();
  await page.getByTestId("mode-difficulty-intern").click();
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-start").click();
  await page.getByTestId("support-begin").click();
  await expect(page.getByTestId("support-briefing")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Abandon the shift/ }).click();
  await page.getByTestId("abandon-confirm").click();
  await expect(page.getByTestId("support-result")).toHaveAttribute("data-outcome", "abandoned");
  await expect(page.getByTestId("result-insights")).toBeVisible();
  await page.getByTestId("result-history").click();
  await expect(page.getByTestId("support-history")).toContainText("Help Desk");
  await page.keyboard.press("Escape");
  await page.getByTestId("result-menu").click();
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-classic").click();
  await expect(page.locator('[data-testid^="chapter-"]')).toHaveCount(7);
  await page.getByTestId("chapter-sandbox").click();
  await page.getByTestId("launch-mission").click();
  await expect.poll(async () => (await state(request)).support).toBeNull();
  expect((await state(request)).services).toHaveLength(5);
});
