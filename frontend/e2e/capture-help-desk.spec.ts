import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { command, playRound, startMode, state } from "./supportHelpers";

// OFFICIAL CAPTURES of the game catalog (docs/screenshots/modos/catalog/) and of M01 Help desk
// (docs/screenshots/modos/help_desk/), EN and PT-BR at 1600x1000, seed 101. Without
// UPDATE_SCREENSHOTS=1 the images go to the test output folder for inspection only.

async function setupLang(page: Page, lang: "en" | "pt-BR") {
  await page.addInitScript((l: string) => {
    try {
      localStorage.setItem("incidentzero.language", l);
      localStorage.setItem("incidentzero.onboarding_seen", "true");
      localStorage.setItem("incidentzero.player_id", `gallery-${l}`);
    } catch {
      // storage unavailable
    }
  }, lang);
}

async function untilTick(request: Parameters<typeof state>[0], tick: number) {
  await expect.poll(async () => (await state(request)).support.tick, { timeout: 60_000, intervals: [250] }).toBeGreaterThanOrEqual(tick);
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`choose who receives a group notice (${lang})`, async ({ page, request }, testInfo) => {
    test.setTimeout(60_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/help_desk") : testInfo.outputDir;
    await resetSession(request, { pause: true });
    await setupLang(page, lang);
    await startMode(request, { difficulty: "standard", seed: 101, playerId: `gallery-${lang}` });
    await page.goto("/");
    await page.getByTestId("title-primary").click();
    await page.getByTestId("support-begin").click();
    await request.post(`${BACKEND_URL}/api/session/pause`);
    await page.getByTestId("support-tab-investigations").click();
    await page.getByTestId("open-group-T-001").click();
    await page.getByTestId("group-T-002-INV-01").click();
    await page.getByTestId("recipient-T-002").check();
    await expect(page.getByTestId("recipient-T-001")).not.toBeChecked();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(root, `group-notice${suffix}.png`) });
    await page.getByTestId("publish-INV-01").click();
    await expect.poll(async () => (await state(request)).support.tickets[1].first_response_tick).not.toBeNull();
    expect((await state(request)).support.tickets[0].first_response_tick).toBeNull();
  });

  test(`capture help desk screens (${lang})`, async ({ page, request }, testInfo) => {
    test.setTimeout(360_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos") : testInfo.outputDir;
    const shot = (folder: string, name: string) => page.screenshot({ path: path.join(root, folder, `${name}${suffix}.png`) });
    await resetSession(request, { pause: true });
    await setupLang(page, lang);
    await page.setViewportSize({ width: 1600, height: 1000 });

    // catalog: modes, difficulty and briefing
    await page.goto("/");
    await page.getByTestId("new-game").click();
    await expect(page.getByTestId("mode-help_desk")).toBeVisible();
    await expect(page.getByTestId("mode-catalog").locator(".ms-canvas")).toBeVisible();
    await page.waitForTimeout(700);
    await shot("catalog", "catalog");
    await page.getByTestId("mode-help_desk").click();
    await page.getByTestId("mode-difficulty-standard").click();
    await page.waitForTimeout(500);
    await shot("catalog", "difficulty");
    await page.getByTestId("catalog-next").click();
    await page.waitForTimeout(500);
    await shot("catalog", "briefing");
    await page.keyboard.press("Escape");

    // queue: the first two tickets, different impacts, the game paused at 08:00
    const playerId = `gallery-${lang}`;
    await startMode(request, { difficulty: "standard", seed: 101, playerId });
    await page.reload();
    await page.getByTestId("title-primary").click();
    await page.getByTestId("support-begin").click();
    await request.post(`${BACKEND_URL}/api/session/pause`);
    await page.getByTestId("ticket-T-002").click();
    await page.waitForTimeout(1200);
    await shot("help_desk", "queue");
    await page.getByTestId("ticket-T-002").click();

    // escalation: an ERP ticket held by N1 goes to N2, keeping the conversation and the deadline
    await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
    await untilTick(request, 18);
    await request.post(`${BACKEND_URL}/api/session/pause`);
    const erp = (await state(request)).support.tickets.find((t: { report_id: string }) => t.report_id === "erp_denied");
    expect(erp).toBeTruthy();
    await command(request, "triage_ticket", { ticket_id: erp.ticket_id, category_id: "erp", priority: "P3" });
    await command(request, "ask_user", { ticket_id: erp.ticket_id, question_id: "recent_change" });
    await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
    await untilTick(request, erp.created_tick + 1);
    await request.post(`${BACKEND_URL}/api/session/pause`);
    await command(request, "assign_ticket", { ticket_id: erp.ticket_id, agent_id: "A-02" });
    await command(request, "start_work", { ticket_id: erp.ticket_id });
    await command(request, "escalate_ticket", { ticket_id: erp.ticket_id, target_tier: "N2", reason_id: "needs_tier" });
    await command(request, "assign_ticket", { ticket_id: erp.ticket_id, agent_id: "A-03" });
    await command(request, "start_work", { ticket_id: erp.ticket_id });
    await page.getByTestId(`ticket-${erp.ticket_id}`).click();
    await page.getByTestId("ticket-history").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    await shot("help_desk", "escalation");
    await page.getByTestId(`ticket-${erp.ticket_id}`).click();
    await command(request, "apply_solution", { ticket_id: erp.ticket_id, solution_id: "sync_erp_profile" });

    // reopened: a plausible but wrong fix is refused, the original deadline stays
    const printer = (await state(request)).support.tickets.find((t: { ticket_id: string }) => t.ticket_id === "T-001");
    await command(request, "triage_ticket", { ticket_id: "T-001", category_id: "printing", priority: "P4" });
    if (!printer.first_response_tick) await command(request, "publish_update", { ticket_id: "T-001", template_id: "acknowledge" });
    await command(request, "assign_ticket", { ticket_id: "T-001", agent_id: "A-01" });
    await command(request, "start_work", { ticket_id: "T-001" });
    await command(request, "apply_solution", { ticket_id: "T-001", solution_id: "replace_toner" });
    const refusedAt = (await state(request)).support.tick + 3;
    await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
    await untilTick(request, refusedAt);
    await request.post(`${BACKEND_URL}/api/session/pause`);
    await page.getByTestId("ticket-T-001").click();
    await page.waitForTimeout(1500);
    await shot("help_desk", "reopened");
    await page.getByTestId("ticket-T-001").click();

    // shift-result: keep coordinating until 16:00 (same decisions a careful player takes)
    await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
    for (let guard = 0; guard < 400; guard++) {
      const s = (await state(request)).support;
      if (s.phase === "finished") break;
      await playRound(request);
      await page.waitForTimeout(600);
    }
    await expect(page.getByTestId("support-result")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("support-result").locator(".ms-canvas")).toBeVisible();
    await page.waitForTimeout(1500);
    await shot("help_desk", "shift-result");
  });
}
