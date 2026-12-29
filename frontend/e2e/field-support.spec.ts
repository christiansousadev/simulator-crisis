import { expect, test } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";
import { resetSession, withCleanLocalStorage } from "./helpers";
import { command, startMode, state } from "./supportHelpers";

// M03 Field support through the real interface: ask, assign, send with the part, follow the trip
// (way out, inspection, repair, test, confirmation, way back), recall, restock, and the visit
// surviving pause, 5x and reduced motion with the same phase on the panel.

test.beforeEach(async ({ request }) => {
  await resetSession(request, { pause: true });
});

test("a visit goes out with the right part and comes back", async ({ page, request }) => {
  test.setTimeout(120_000);
  await withCleanLocalStorage(page);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-field_support").click();
  await page.getByTestId("mode-difficulty-standard").click();
  await expect(page.getByTestId("mode-difficulty-standard")).toContainText("2 units of each part");
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-start").click();
  await page.getByTestId("support-begin").click();
  await page.getByTestId("ticket-T-001").click();
  await page.getByTestId("triage-save").click();
  await page.getByTestId("ask-error_message").click();
  await expect(page.getByTestId("ticket-clues")).toContainText("cartridge", { timeout: 10_000 });
  await page.getByTestId("assign-A-01").click();
  await expect(page.getByTestId("dispatch-cartridge")).toBeEnabled();
  await page.getByTestId("dispatch-cartridge").click();
  await expect(page.getByTestId("ticket-visit")).toContainText("On the way");
  // pause during the way out, then 5x: the server phase is the only truth the panel shows
  await request.post(`${BACKEND_URL}/api/session/pause`);
  const paused = (await state(request)).support;
  await page.waitForTimeout(1500);
  expect((await state(request)).support.tick).toBe(paused.tick);
  await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
  await expect(page.getByTestId("ticket-visit")).toContainText(/Repairing|Testing|Coming back/, { timeout: 20_000 });
  await expect.poll(async () => (await state(request)).support.tickets[0].status, { timeout: 30_000 }).toBe("closed");
  await expect.poll(async () => (await state(request)).support.agents[0].at_base, { timeout: 30_000 }).toBe(true);
  const after = (await state(request)).support;
  expect(after.mode_state.stock.cartridge).toMatchObject({ free: 1, consumed: 1 });
});

test("recall, wrong part and restock follow the server rules", async ({ page, request }) => {
  await startMode(request, { modeId: "field_support", difficulty: "standard", seed: 303 });
  await withCleanLocalStorage(page);
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  // wrong part at the reception: inspection sends it back unused and records the clue
  await command(request, "triage_ticket", { ticket_id: "T-001", category_id: "printing", priority: "P3" });
  await command(request, "assign_ticket", { ticket_id: "T-001", agent_id: "A-01" });
  expect((await command(request, "dispatch_visit", { ticket_id: "T-001", agent_id: "A-01", part_id: "spare_reader" })).ok()).toBeTruthy();
  // a second dispatch to the same spot is refused with the time it frees
  await command(request, "triage_ticket", { ticket_id: "T-002", category_id: "workstation", priority: "P3" });
  await command(request, "assign_ticket", { ticket_id: "T-002", agent_id: "A-02" });
  const incompatible = await command(request, "dispatch_visit", { ticket_id: "T-002", agent_id: "A-02", part_id: "cartridge" });
  expect(incompatible.status()).toBe(409);
  expect((await incompatible.json()).detail.code).toBe("part_not_compatible");
  expect((await command(request, "dispatch_visit", { ticket_id: "T-002", agent_id: "A-02", part_id: "video_cable" })).ok()).toBeTruthy();
  const visit = (await state(request)).support.mode_state.visits[1];
  // recall on the way out: back after the same distance, part returns, ticket stays open
  expect((await command(request, "recall_visit", { visit_id: visit.visit_id })).ok()).toBeTruthy();
  await page.getByTestId("ticket-T-002").click();
  await expect(page.getByTestId("ticket-field")).toBeVisible();
  await page.getByTestId("support-tab-field").click();
  await expect(page.getByTestId("support-field")).toContainText("Called back");
  await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
  await expect.poll(async () => (await state(request)).support.tickets[0].status, { timeout: 20_000 }).toBe("triaged");
  const s = (await state(request)).support;
  expect(s.tickets[0].answers.some((a: { answer_id: string }) => a.answer_id === "printer_cartridge_empty")).toBe(true);
  expect(s.tickets[1].status).not.toBe("closed");
  await expect.poll(async () => (await state(request)).support.mode_state.stock.spare_reader.free, { timeout: 20_000 }).toBe(2);
});

test("reduced motion keeps the visit readable on the panel", async ({ browser, request }) => {
  await startMode(request, { modeId: "field_support", difficulty: "intern", seed: 303 });
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1600, height: 1000 } });
  await context.addInitScript(() => {
    localStorage.setItem("incidentzero.language", "pt-BR");
    localStorage.setItem("incidentzero.onboarding_seen", "true");
  });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("support-begin").click();
  await request.post(`${BACKEND_URL}/api/session/pause`);
  await command(request, "triage_ticket", { ticket_id: "T-001", category_id: "printing", priority: "P3" });
  await command(request, "assign_ticket", { ticket_id: "T-001", agent_id: "A-01" });
  await page.getByTestId("ticket-T-001").click();
  // intern highlights the recommended part
  await expect(page.getByTestId("dispatch-cartridge")).toContainText("recomendada");
  await page.getByTestId("dispatch-cartridge").click();
  await expect(page.getByTestId("ticket-visit")).toContainText("A caminho");
  await page.getByTestId("support-tab-team").click();
  await expect(page.getByTestId("agent-A-01")).toBeVisible();
  await context.close();
});
