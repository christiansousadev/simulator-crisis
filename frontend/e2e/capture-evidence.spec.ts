import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";

// VISUAL EVIDENCE OF THE LIVING-OFFICE EVOLUTION (images, frame sequences and videos).
//   CAPTURE_EVIDENCE=1 npx playwright test capture-evidence
// Writes to audits/reports/visual-polish-and-living-office/evidence/. Skipped in normal runs.

const ENABLED = process.env.CAPTURE_EVIDENCE === "1";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.EVIDENCE_OUTPUT_DIR
  ? path.resolve(process.env.EVIDENCE_OUTPUT_DIR, "classic")
  : path.resolve(HERE, "../../audits/reports/visual-polish-and-living-office/evidence");

type Probe = { id: string; kind?: string; state: string; x: number; y: number; speed: number };

async function stageCompany(request: APIRequestContext, hires: number, chaos: string[] = []) {
  await request.post(`${BACKEND_URL}/api/scenarios/custom/load?difficulty=intern`, {
    data: {
      duration_ticks: 100000,
      hazard_multiplier: 0,
      budget_floor: 0,
      starting_budget: 2_000_000,
      chaos_injections: chaos.map((service_id, i) => ({ at_tick: 6 + i * 2, service_id })),
    },
  });
  const comps = ["auth", "payments", "gateway", "db"];
  for (let i = 0; i < hires; i++) await request.post(`${BACKEND_URL}/api/staff/hire`, { data: { core_competency: comps[i % 4] } });
  // The first CAB decision is possible at tick 40. Keep the actual scene
  // animation running in real time while the simulated business clock advances
  // slowly enough to record unobstructed movements, even on a slow machine.
  if (chaos.length) {
    await expect(await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 2 } })).toBeOK();
    const lastInjection = 6 + (chaos.length - 1) * 2;
    await expect.poll(async () => (await (await request.get(`${BACKEND_URL}/api/session/state`)).json()).tick,
      { timeout: 20_000 }).toBeGreaterThanOrEqual(lastInjection);
  }
  await expect(await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 0.1 } })).toBeOK();
}

async function open(browser: Browser, lang: "pt-BR" | "en", opts: { video?: string; width?: number; height?: number } = {}) {
  const size = { width: opts.width ?? 1600, height: opts.height ?? 1000 };
  const context = await browser.newContext({
    viewport: size,
    ...(opts.video ? { recordVideo: { dir: path.join(OUT, "video-tmp"), size: { width: 1280, height: 800 } } } : {}),
  });
  await context.addInitScript((l) => {
    localStorage.setItem("incidentzero.language", l);
    localStorage.setItem("incidentzero.onboarding_seen", "true");
  }, lang);
  const page = await context.newPage();
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
  await page.waitForTimeout(2500);
  return { context, page };
}

async function saveVideo(page: Page, name: string) {
  const video = page.video();
  await page.context().close();
  if (!video) return;
  const tmp = await video.path();
  renameSync(tmp, path.join(OUT, `${name}.webm`));
}

const actors = (page: Page) => page.evaluate(() => (window as unknown as { __IZ_ACTORS__: () => Probe[] }).__IZ_ACTORS__());
async function shot(page: Page, name: string) {
  await expect(page.locator("#cab-dilemma-title")).toHaveCount(0);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
}
const level = (page: Page, l: string) => page.getByTestId(`camera-level-${l}`).click();
const light = (page: Page, v: object | null) => page.evaluate((x) => (window as unknown as { __IZ_LIGHTING__?: { set: (o: object | null) => void } }).__IZ_LIGHTING__?.set(x), v);
const follow = (page: Page, id: string) => page.evaluate((a) => window.dispatchEvent(new CustomEvent("incidentzero:focus-actor", { detail: { id: a } })), id);

async function waitForActor(page: Page, pick: (a: Probe) => boolean, timeoutMs = 45_000): Promise<Probe | null> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const found = (await actors(page)).find(pick);
    if (found) return found;
    await page.waitForTimeout(400);
  }
  return null;
}

// a sequence of N frames around a followed person (continuity of motion, side by side)
async function sequence(page: Page, name: string, frames: number, everyMs: number) {
  const vp = page.viewportSize()!;
  const clip = { x: vp.width / 2 - 170, y: vp.height / 2 - 190, width: 340, height: 320 };
  for (let i = 0; i < frames; i++) {
    await page.screenshot({ path: path.join(OUT, "sequences", `${name}-${String(i).padStart(2, "0")}.png`), clip });
    await page.waitForTimeout(everyMs);
  }
}

test.describe("evidence", () => {
  test.skip(!ENABLED, "set CAPTURE_EVIDENCE=1 to capture the evidence gallery");
  test.beforeAll(() => {
    mkdirSync(path.join(OUT, "sequences"), { recursive: true });
  });

  test("calm office, camera levels, lighting and the city", async ({ browser, request }) => {
    test.setTimeout(600_000);
    await stageCompany(request, 8);
    const { page } = await open(browser, "pt-BR", { video: "office-calm" });
    await page.waitForTimeout(8000);
    await shot(page, "01-office-operational");
    await level(page, "strategic");
    await page.waitForTimeout(2500);
    await shot(page, "02-office-strategic");
    await level(page, "detailed");
    await page.waitForTimeout(2500);
    await shot(page, "03-office-detailed");
    await level(page, "operational");
    for (const [name, hour] of [["dawn", 6], ["noon", 12.5], ["sunset", 18.6], ["night", 22.5], ["late-night", 3]] as const) {
      await light(page, { hour, rain: 0 });
      await page.waitForTimeout(1200);
      await shot(page, `04-light-${name}`);
    }
    await light(page, { hour: 16, rain: 1 });
    await page.waitForTimeout(1500);
    await shot(page, "05-rain");
    await light(page, null);
    await page.keyboard.press("Shift+Digit6");
    await page.waitForTimeout(3000);
    await shot(page, "06-east-wing-executive");
    await page.keyboard.press("Shift+Digit8");
    await page.waitForTimeout(3000);
    await shot(page, "07-east-wing-cafe");
    await page.keyboard.press("Shift+Digit5");
    await page.waitForTimeout(3000);
    await shot(page, "08-reception-and-street");
    // cinematic tour for the video
    await page.keyboard.press("v");
    await page.waitForTimeout(26_000);
    await page.mouse.wheel(0, -100);
    await saveVideo(page, "video-office-calm-and-cinematic");
  });

  test("people: walk, turn, sit, type, coffee, conversation (close-up sequences)", async ({ browser, request }) => {
    test.setTimeout(600_000);
    await stageCompany(request, 8);
    const { page } = await open(browser, "en", { video: "people" });
    const cases: Array<[string, (a: Probe) => boolean, number, number]> = [
      ["walk", (a) => a.state === "walk", 10, 160],
      ["run", (a) => a.state === "run", 8, 120],
      ["typing", (a) => a.state === "type", 8, 250],
      ["talk", (a) => a.state === "talk", 8, 300],
      ["listen", (a) => a.state === "listen", 6, 300],
      ["coffee", (a) => a.state === "brew" || a.state === "drink", 8, 300],
      ["sit-or-lounge", (a) => a.state === "sit" || a.state === "lounge", 6, 300],
    ];
    for (const [name, pick, frames, every] of cases) {
      const who = await waitForActor(page, pick, 40_000);
      if (!who) continue;
      await follow(page, who.id);
      await page.waitForTimeout(1500);
      await shot(page, `10-person-${name}`);
      await sequence(page, name, frames, every);
      await page.keyboard.press("f");
    }
    await saveVideo(page, "video-people-close-up");
  });

  test("crisis: alarm, responders, diagnosis, war room, relief", async ({ browser, request }) => {
    test.setTimeout(600_000);
    await stageCompany(request, 8, ["srv-payment", "srv-auth"]);
    const { page } = await open(browser, "pt-BR", { video: "crisis" });
    await page.waitForTimeout(9000);
    await shot(page, "20-crisis-alarm");
    const responder = await waitForActor(page, (a) => a.state === "run" || a.state === "inspect" || a.state === "diagnose", 30_000);
    if (responder) {
      await follow(page, responder.id);
      await page.waitForTimeout(3000);
      await shot(page, "21-crisis-responder");
      await sequence(page, "responder", 8, 300);
      await page.keyboard.press("f");
    }
    await page.keyboard.press("Shift+Digit1");
    await page.waitForTimeout(2500);
    await shot(page, "22-crisis-data-center");
    await page.keyboard.press("Shift+Digit3");
    await page.waitForTimeout(2500);
    await shot(page, "23-crisis-war-room");
    // resolve: acknowledge + mitigate through the UI is gameplay; here we let the clock run on
    await page.keyboard.press("o");
    await page.waitForTimeout(20_000);
    await shot(page, "24-crisis-later");
    await saveVideo(page, "video-crisis");
  });

  test("UI at resolutions and the character sheet", async ({ browser, request }) => {
    test.setTimeout(300_000);
    await stageCompany(request, 6);
    // Keep timed decisions from opening over the sheet while we change resolutions.
    await expect(await request.post(`${BACKEND_URL}/api/session/pause`)).toBeOK();
    for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440]] as const) {
      const { context, page } = await open(browser, "pt-BR", { width: w, height: h });
      await page.waitForTimeout(3000);
      await shot(page, `30-ui-${w}x${h}`);
      await context.close();
    }
    const { context, page } = await open(browser, "pt-BR");
    await page.keyboard.press("r");
    await page.waitForTimeout(800);
    const portrait = page.getByRole("button", { name: /ficha|character sheet/i }).first();
    await portrait.click({ timeout: 12_000 });
    const sheet = page.getByTestId("engineer-sheet");
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(900);
    await shot(page, "31-character-sheet");
    await page.getByRole("button", { name: "Fechar a ficha", exact: true }).click({ timeout: 12_000 });
    await expect(sheet).toBeHidden();

    await page.locator("header.hud-topbar").getByTitle("Configurações", { exact: true }).click({ timeout: 12_000 });
    await expect(page.getByRole("dialog", { name: "Configurações" })).toBeVisible();
    await page.waitForTimeout(700);
    await shot(page, "32-settings-audio-camera");
    await context.close();
  });
});
