/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { replayUntil, state, type RecordedDecision } from "./supportHelpers";

// M12 DAILY CHALLENGE in the browser. The test server fixes the UTC date at 2026-01-04 (service
// sprint, seed 20260104). The official attempt from the title menu, a reload in the middle (the run
// resumes from the server), the result with the base game and the extra goal shown apart, then a
// practice run and "my results". With UPDATE_SCREENSHOTS=1 the official captures are written to
// docs/screenshots/modos/daily_challenge/ (EN and PT-BR); CAPTURE_EVIDENCE=1 records the resume.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = JSON.parse(readFileSync(path.join(HERE, "fixtures/daily-2026-01-04.json"), "utf-8")) as {
  challenge_id: string;
  points: number;
  decisions: RecordedDecision[];
};
const EVIDENCE = path.resolve(HERE, "../../audits/reports/implementacoes/M12/evidencias");

async function profile(page: Page, playerId: string, lang: string) {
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

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`official attempt, resume after a reload, result and practice (${lang})`, async ({ browser, request }, testInfo) => {
    test.setTimeout(420_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/daily_challenge") : testInfo.outputDir;
    const record = lang === "en" && process.env.CAPTURE_EVIDENCE === "1";
    if (record) mkdirSync(EVIDENCE, { recursive: true });
    const context = await browser.newContext({
      viewport: { width: 1600, height: 1000 },
      ...(record ? { recordVideo: { dir: path.join(EVIDENCE, "video-tmp"), size: { width: 1280, height: 800 } } } : {}),
    });
    const page = await context.newPage();
    const playerId = `daily-${lang}-${Date.now()}`;
    await resetSession(request, { pause: true });
    await profile(page, playerId, lang);
    await page.goto("/");
    await page.getByTestId("daily").click();
    const panel = page.getByTestId("daily-panel");
    await expect(page.getByTestId("daily-edition")).toHaveAttribute("data-challenge", FIXTURE.challenge_id);
    await expect(page.getByTestId("daily-availability")).toHaveAttribute("data-official", "true");
    await expect(panel).toContainText("20260104");
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(root, `daily-briefing${suffix}.png`) });
    await page.getByTestId("daily-start").click();
    await page.getByTestId("support-begin").click();
    await request.post(`${BACKEND_URL}/api/session/pause`);
    const run = (await state(request)).support;
    expect(run.variant).toBe("daily_challenge");
    expect(run.seed).toBeNull();
    // manual slots are off during the attempt
    const save = await request.put(`${BACKEND_URL}/api/saves/1`, { data: { player_id: playerId, name: "Daily" } });
    expect(save.status()).toBe(409);
    await replayUntil(request, FIXTURE.decisions, 10, { playerId });
    await expect(page.getByTestId("daily-chip")).toBeVisible();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(root, `official-run${suffix}.png`) });
    // a reload in the middle: the same official run continues from the server
    await page.reload();
    await page.getByTestId("title-primary").click();
    await expect(page.getByTestId("daily-chip")).toBeVisible();
    expect((await state(request)).support.run_id).toBe(run.run_id);
    await replayUntil(request, FIXTURE.decisions, 48, { playerId });
    const result = page.getByTestId("daily-result");
    await expect(result).toHaveAttribute("data-kind", "official", { timeout: 20_000 });
    await expect(result).toHaveAttribute("data-points", String(FIXTURE.points));
    await expect(result).toHaveAttribute("data-won", "true");
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(root, `daily-result${suffix}.png`) });
    if (record) {
      const handle = page.video();
      await context.close();
      if (handle) renameSync(await handle.path(), path.join(EVIDENCE, "official-resume.webm"));
    } else {
      await context.close();
    }
    // a practice run afterwards never touches the official result
    const second = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    const again = await second.newPage();
    await profile(again, playerId, lang);
    await again.goto("/");
    await again.getByTestId("title-primary").click();
    await again.keyboard.press("Escape").catch(() => undefined);
    await again.goto("/");
    await again.getByTestId("daily").click();
    await expect(again.getByTestId("daily-availability")).toHaveAttribute("data-official", "false");
    await again.getByTestId("daily-start").click();
    await again.getByTestId("support-begin").click();
    await request.post(`${BACKEND_URL}/api/session/pause`);
    await replayUntil(request, FIXTURE.decisions, 48, { playerId });
    await expect(again.getByTestId("daily-result")).toHaveAttribute("data-kind", "practice", { timeout: 20_000 });
    await again.goto("/");
    await again.getByTestId("daily").click();
    await expect(again.getByTestId("daily-attempt-practice").first()).toBeVisible();
    await expect(again.getByTestId("daily-attempt-official")).toHaveCount(1);
    await again.waitForTimeout(800);
    await again.screenshot({ path: path.join(root, `practice-history${suffix}.png`) });
    await second.close();
    const daily = await request.get(`${BACKEND_URL}/api/support/daily?player_id=${playerId}`);
    const body = await daily.json();
    expect(body.official_attempt.points).toBe(FIXTURE.points);
    expect(body.history.filter((h: any) => h.kind === "practice")).toHaveLength(1);
  });
}

test("daily panel in Spanish at 390 px (inspection)", async ({ page, request }, testInfo) => {
  const playerId = `daily-es-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId, "es");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByTestId("daily").click();
  await expect(page.getByTestId("daily-extra")).toContainText("Cerrar todos los P1");
  await page.screenshot({ path: path.join(testInfo.outputDir, "daily-es-390.png") });
});
