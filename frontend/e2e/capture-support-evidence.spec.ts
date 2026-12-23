import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { command, startMode, state } from "./supportHelpers";

// ANIMATION EVIDENCE OF THE SUPPORT DESK (B03 / M01): a ticket worked from the call to the relief at
// 1x and 5x, a coffee break and the reduced-motion alternative, with actor probes as JSON.
//   CAPTURE_EVIDENCE=1 npx playwright test capture-support-evidence
// Writes to audits/reports/implementacoes/B03/evidencias/. Skipped in normal runs.

const ENABLED = process.env.CAPTURE_EVIDENCE === "1";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.EVIDENCE_OUTPUT_DIR
  ? path.resolve(process.env.EVIDENCE_OUTPUT_DIR, "B03")
  : path.resolve(HERE, "../../audits/reports/implementacoes/B03/evidencias");
type Probe = { id: string; state: string; gesture: string | null; x: number; y: number; speed: number; feet: Array<{ x: number; y: number; planted: boolean }> };

const probe = (page: Page, id: string) =>
  page.evaluate((a) => (window as unknown as { __IZ_ACTORS__: () => Probe[] }).__IZ_ACTORS__().find((p) => p.id === a) ?? null, id);
const follow = (page: Page, id: string) => page.evaluate((a) => window.dispatchEvent(new CustomEvent("incidentzero:focus-actor", { detail: { id: a } })), id);

async function openGame(browser: import("@playwright/test").Browser, video: string | null, reduced = false) {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    reducedMotion: reduced ? "reduce" : "no-preference",
    ...(video ? { recordVideo: { dir: path.join(OUT, "video-tmp"), size: { width: 1280, height: 800 } } } : {}),
  });
  await context.addInitScript(() => {
    localStorage.setItem("incidentzero.language", "en");
    localStorage.setItem("incidentzero.onboarding_seen", "true");
  });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("support-begin").click();
  await page.waitForTimeout(1500);
  return page;
}

async function saveVideo(page: Page, name: string) {
  const video = page.video();
  await page.context().close();
  if (video) renameSync(await video.path(), path.join(OUT, `${name}.webm`));
}

async function frames(page: Page, name: string, count: number, everyMs: number) {
  const vp = page.viewportSize()!;
  const clip = { x: vp.width / 2 - 200, y: vp.height / 2 - 200, width: 400, height: 360 };
  for (let i = 0; i < count; i++) {
    await page.screenshot({ path: path.join(OUT, "sequences", `${name}-${String(i).padStart(2, "0")}.png`), clip });
    await page.waitForTimeout(everyMs);
  }
}

// triage, ask, assign and fix T-002 (cannot_sell) through the public command route
async function workTicket(request: import("@playwright/test").APIRequestContext, page: Page, log: Record<string, unknown>[], speedLabel: string) {
  await command(request, "triage_ticket", { ticket_id: "T-002", category_id: "sales", priority: "P2" });
  await command(request, "ask_user", { ticket_id: "T-002", question_id: "scope" });
  await expect.poll(async () => (await state(request)).support.tickets[1].pending_question, { timeout: 15_000 }).toBeNull();
  // the answer is in: assign (the agent calls the requester back), then start
  expect((await command(request, "assign_ticket", { ticket_id: "T-002", agent_id: "A-01" })).ok()).toBeTruthy();
  await page.waitForTimeout(2500);
  log.push({ phase: `${speedLabel}:assigned-call`, probe: await probe(page, "A-01") });
  await frames(page, `phone-${speedLabel}`, 5, 350);
  await command(request, "start_work", { ticket_id: "T-002" });
  await page.waitForTimeout(1500);
  log.push({ phase: `${speedLabel}:listening`, probe: await probe(page, "A-01") });
  await command(request, "apply_solution", { ticket_id: "T-002", solution_id: "recover_terminal_session" });
  await page.waitForTimeout(1500);
  log.push({ phase: `${speedLabel}:typing-fix`, probe: await probe(page, "A-01") });
  await expect.poll(async () => (await state(request)).support.tickets[1].status, { timeout: 90_000 }).toBe("closed");
  await page.waitForTimeout(600);
  log.push({ phase: `${speedLabel}:relief`, probe: await probe(page, "A-01") });
}

test.describe("support animation evidence", () => {
  test.skip(!ENABLED, "set CAPTURE_EVIDENCE=1 to record");
  test.beforeAll(() => {
    mkdirSync(path.join(OUT, "sequences"), { recursive: true });
  });

  test("call, fix and relief at 1x and 5x, break and reduced motion", async ({ browser, request }) => {
    test.setTimeout(420_000);
    const log: Record<string, unknown>[] = [];

    // 1x: the whole service sequence on one person
    await resetSession(request, { pause: true });
    await startMode(request, { difficulty: "standard", seed: 101 });
    let page = await openGame(browser, "help-desk-1x");
    await follow(page, "A-01");
    await page.waitForTimeout(1500);
    await frames(page, "call-1x", 6, 450);
    await workTicket(request, page, log, "1x");
    await frames(page, "relief-1x", 6, 400);
    await saveVideo(page, "help-desk-1x");

    // 5x: same sequence, the gestures shorten but the phases stay in order
    await resetSession(request, { pause: true });
    await startMode(request, { difficulty: "standard", seed: 101 });
    page = await openGame(browser, "help-desk-5x");
    await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
    await follow(page, "A-01");
    await page.waitForTimeout(1200);
    await workTicket(request, page, log, "5x");
    await saveVideo(page, "help-desk-5x");

    // coffee break: stands up, walks to the machine, drinks and comes back to the same seat
    await resetSession(request, { pause: true });
    await startMode(request, { difficulty: "standard", seed: 101 });
    page = await openGame(browser, "coffee-break");
    const seat = await probe(page, "A-02");
    await command(request, "schedule_break", { agent_id: "A-02" }).then(async (r) => {
      // a full-energy agent cannot rest: spend a little energy on a quick task first
      if (r.ok()) return;
      await command(request, "triage_ticket", { ticket_id: "T-001", category_id: "printing", priority: "P4" });
      await command(request, "assign_ticket", { ticket_id: "T-001", agent_id: "A-02" });
      await command(request, "start_work", { ticket_id: "T-001" });
      await command(request, "apply_solution", { ticket_id: "T-001", solution_id: "redirect_print_queue" });
      await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
      await expect.poll(async () => (await state(request)).support.agents[1].busy_reason, { timeout: 20_000 }).toBeNull();
      await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 1 } });
      expect((await command(request, "schedule_break", { agent_id: "A-02" })).ok()).toBeTruthy();
    });
    await follow(page, "A-02");
    await frames(page, "break-walk", 10, 700);
    log.push({ phase: "break:at-coffee", seat, probe: await probe(page, "A-02") });
    await expect.poll(async () => (await state(request)).support.agents[1].busy_reason, { timeout: 90_000 }).toBeNull();
    await page.waitForTimeout(6000);
    log.push({ phase: "break:back-at-seat", probe: await probe(page, "A-02") });
    await frames(page, "break-return", 4, 600);
    await saveVideo(page, "coffee-break");

    // reduced motion: static postures at the posts, labels in the team panel, no camera drift
    await resetSession(request, { pause: true });
    await startMode(request, { difficulty: "standard", seed: 101 });
    page = await openGame(browser, null, true);
    await command(request, "triage_ticket", { ticket_id: "T-002", category_id: "sales", priority: "P2" });
    await command(request, "assign_ticket", { ticket_id: "T-002", agent_id: "A-01" });
    await page.getByTestId("support-tab-team").click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, "reduced-motion-team.png") });
    log.push({ phase: "reduced:assigned", probe: await probe(page, "A-01") });
    await page.context().close();

    writeFileSync(path.join(OUT, "actor-probes.json"), JSON.stringify(log, null, 2));
  });
});
