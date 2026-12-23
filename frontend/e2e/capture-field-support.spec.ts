import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { command, startMode, state } from "./supportHelpers";

// OFFICIAL CAPTURES OF M03 (docs/screenshots/modos/field_support/) at 1600x1000, seed 303, and with
// CAPTURE_EVIDENCE=1 the trip / recall / resume video in audits/reports/implementacoes/M03/evidencias/.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE = process.env.EVIDENCE_OUTPUT_DIR
  ? path.resolve(process.env.EVIDENCE_OUTPUT_DIR, "M03")
  : path.resolve(HERE, "../../audits/reports/implementacoes/M03/evidencias");
const follow = (page: Page, id: string) => page.evaluate((a) => window.dispatchEvent(new CustomEvent("incidentzero:focus-actor", { detail: { id: a } })), id);
const pause = (request: Parameters<typeof state>[0]) => request.post(`${BACKEND_URL}/api/session/pause`);
const speed = (request: Parameters<typeof state>[0], m: number) => request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: m } });

async function phase(request: Parameters<typeof state>[0], visitId: string, wanted: string[]) {
  await expect.poll(async () => (await state(request)).support.mode_state.visits.find((v: { visit_id: string }) => v.visit_id === visitId)?.phase,
    { timeout: 60_000, intervals: [200] }).toMatch(new RegExp(`^(${wanted.join("|")})$`));
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`capture field support screens (${lang})`, async ({ page, request }, testInfo) => {
    test.setTimeout(240_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/field_support") : testInfo.outputDir;
    const shot = (name: string) => page.screenshot({ path: path.join(root, `${name}${suffix}.png`) });
    await resetSession(request, { pause: true });
    await page.addInitScript((l) => {
      localStorage.setItem("incidentzero.language", l);
      localStorage.setItem("incidentzero.onboarding_seen", "true");
    }, lang);
    await page.setViewportSize({ width: 1600, height: 1000 });
    await startMode(request, { modeId: "field_support", difficulty: "standard", seed: 303 });
    await page.goto("/");
    await page.getByTestId("title-primary").click();
    await page.getByTestId("support-begin").click();
    await pause(request);
    // wait for the first rack ticket (P2, N2 only), answering the others as a dispatcher would
    await speed(request, 5);
    await expect.poll(async () => (await state(request)).support.tickets.some((t: { report_id: string }) => t.report_id === "rack_link_unstable"),
      { timeout: 60_000 }).toBe(true);
    await pause(request);
    const rack = (await state(request)).support.tickets.find((t: { report_id: string }) => t.report_id === "rack_link_unstable");
    await command(request, "triage_ticket", { ticket_id: rack.ticket_id, category_id: "network", priority: "P2" });
    await command(request, "publish_update", { ticket_id: rack.ticket_id, template_id: "acknowledge" });
    await command(request, "assign_ticket", { ticket_id: rack.ticket_id, agent_id: "A-02" });

    // dispatch: part, technician and expected time on the panel
    await page.getByTestId(`ticket-${rack.ticket_id}`).click();
    await page.getByTestId("ticket-field").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
    await shot("dispatch");
    await page.getByTestId("dispatch-network_cable").click();
    const visit = (await state(request)).support.mode_state.visits.slice(-1)[0];
    await page.getByTestId(`ticket-${rack.ticket_id}`).click();
    await follow(page, "A-02");

    // route: walking the corridor with the toolkit, destination on the panel
    await speed(request, 1);
    await page.waitForTimeout(3200);
    await pause(request);
    await page.waitForTimeout(400);
    await shot("route");

    // repair: in front of the rack, inside the server room
    await speed(request, 2);
    await phase(request, visit.visit_id, ["repair"]);
    await pause(request);
    await page.waitForTimeout(2500);
    await shot("repair");

    // return: requester confirmed, technician heading back to base
    await speed(request, 2);
    await phase(request, visit.visit_id, ["return"]);
    await expect.poll(async () => (await state(request)).support.tickets.find((t: { ticket_id: string }) => t.ticket_id === rack.ticket_id).status,
      { timeout: 30_000 }).toBe("closed");
    await pause(request);
    await page.getByTestId("support-tab-field").click();
    await page.waitForTimeout(1500);
    await shot("return");
  });
}

test.describe("field support evidence", () => {
  test.skip(process.env.CAPTURE_EVIDENCE !== "1", "set CAPTURE_EVIDENCE=1 to record");
  test("trip, recall and resume", async ({ browser, request }) => {
    test.setTimeout(300_000);
    mkdirSync(EVIDENCE, { recursive: true });
    await resetSession(request, { pause: true });
    await startMode(request, { modeId: "field_support", difficulty: "standard", seed: 303 });
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, recordVideo: { dir: path.join(EVIDENCE, "video-tmp"), size: { width: 1280, height: 800 } } });
    await context.addInitScript(() => {
      localStorage.setItem("incidentzero.language", "en");
      localStorage.setItem("incidentzero.onboarding_seen", "true");
    });
    const page = await context.newPage();
    await page.goto("/");
    await page.getByTestId("title-primary").click();
    await page.getByTestId("support-begin").click();
    await pause(request);
    // a complete trip at 1x: reception printer with the cartridge
    await command(request, "triage_ticket", { ticket_id: "T-001", category_id: "printing", priority: "P3" });
    await command(request, "publish_update", { ticket_id: "T-001", template_id: "acknowledge" });
    await command(request, "assign_ticket", { ticket_id: "T-001", agent_id: "A-01" });
    await command(request, "dispatch_visit", { ticket_id: "T-001", agent_id: "A-01", part_id: "cartridge" });
    // a recall: the monitor visit is called back after one tick
    await command(request, "triage_ticket", { ticket_id: "T-002", category_id: "workstation", priority: "P3" });
    await command(request, "assign_ticket", { ticket_id: "T-002", agent_id: "A-02" });
    await command(request, "dispatch_visit", { ticket_id: "T-002", agent_id: "A-02", part_id: "video_cable" });
    const recalled = (await state(request)).support.mode_state.visits[1];
    await follow(page, "A-01");
    await speed(request, 1);
    await expect.poll(async () => (await state(request)).support.tick, { timeout: 20_000 }).toBeGreaterThan(recalled.depart_tick);
    await command(request, "recall_visit", { visit_id: recalled.visit_id });
    // pause mid-trip and resume at 5x: same phase, no duplicate debit
    await page.waitForTimeout(3000);
    await pause(request);
    const before = (await state(request)).support;
    await page.waitForTimeout(2000);
    expect((await state(request)).support.agents[0].energy).toBe(before.agents[0].energy);
    await speed(request, 5);
    await expect.poll(async () => (await state(request)).support.agents[0].at_base, { timeout: 60_000 }).toBe(true);
    await page.waitForTimeout(2000);
    const video = page.video();
    await context.close();
    if (video) renameSync(await video.path(), path.join(EVIDENCE, "trip-recall-resume.webm"));
  });
});
