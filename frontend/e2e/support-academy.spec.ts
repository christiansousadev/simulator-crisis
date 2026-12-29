import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { replayUntil, state, type RecordedDecision } from "./supportHelpers";

// B05 SUPPORT ACADEMY in the browser: each lesson starts from the catalog's Academy group (one level,
// briefing, start), is played by the reference decisions (the plan is fixed, so they win with any
// seed) and ends early with the lesson result. With UPDATE_SCREENSHOTS=1 the scenes go to
// docs/screenshots/modos/academy/ in English and Brazilian Portuguese.

const HERE = path.dirname(fileURLToPath(import.meta.url));
type Fixture = { mode_id: string; final_tick: number; decisions: RecordedDecision[] };
const load = (name: string) => JSON.parse(readFileSync(path.join(HERE, `fixtures/${name}.json`), "utf-8")) as Fixture;
const LESSONS = [
  { fixture: load("academy-triage"), shot: "triage-lesson", midTick: 3, tab: "queue" },
  { fixture: load("academy-diagnosis"), shot: "diagnosis-lesson", midTick: 8, tab: "investigations" },
  { fixture: load("academy-visit"), shot: "visit-lesson", midTick: 4, tab: "field" },
];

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
  test(`the three Academy lessons from the catalog to the lesson result (${lang})`, async ({ page, request }, testInfo) => {
    test.setTimeout(360_000);
    const suffix = lang === "pt-BR" ? "-pt" : "";
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/academy") : testInfo.outputDir;
    const playerId = `academy-${lang}-${Date.now()}`;
    await page.setViewportSize({ width: 1600, height: 1000 });
    await profile(page, playerId, lang);
    for (const [index, lesson] of LESSONS.entries()) {
      await resetSession(request, { pause: true });
      await page.goto("/");
      await page.getByTestId("new-game").click();
      const card = page.getByTestId(`mode-${lesson.fixture.mode_id}`);
      await expect(page.locator("#catalog-group-academy")).toBeVisible();
      if (index === 0) {
        await card.focus();
        await expect(card).toHaveAttribute("data-current", "true");
        await expect(page.getByTestId("mode-catalog").locator(".ms-canvas")).toBeVisible();
        await page.screenshot({ animations: "disabled", path: path.join(root, `academy-catalog${suffix}.png`) });
      }
      await card.click();
      // one level only: the lesson never offers standard or chaos
      await expect(page.getByTestId("mode-difficulty-standard")).toHaveCount(0);
      await page.getByTestId("mode-difficulty-intern").click();
      await page.getByTestId("catalog-next").click();
      await expect(page.getByTestId("mode-briefing")).toBeVisible();
      await page.getByTestId("catalog-start").click();
      await page.getByTestId("support-begin").click();
      await request.post(`${BACKEND_URL}/api/session/pause`);
      expect((await state(request)).support.mode_id).toBe(lesson.fixture.mode_id);
      await replayUntil(request, lesson.fixture.decisions, lesson.midTick, { playerId });
      await page.getByTestId(`support-tab-${lesson.tab}`).click();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(root, `${lesson.shot}${suffix}.png`) });
      await replayUntil(request, lesson.fixture.decisions, lesson.fixture.final_tick + 1, { playerId });
      const result = page.getByTestId("support-result");
      await expect(result).toHaveAttribute("data-outcome", "victory", { timeout: 20_000 });
      const finished = (await state(request)).support;
      expect(finished.result.finished_tick).toBe(lesson.fixture.final_tick);
      if (index === 1) {
        const investigations = finished.result.insights.filter((row: { id: string }) => row.id === "link_quality");
        expect(investigations).toHaveLength(2);
        for (const insight of investigations) {
          await expect(result.getByTestId("result-insights")).toContainText(insight.incident);
        }
        await page.waitForTimeout(1000);
        await page.screenshot({ path: path.join(root, `lesson-result${suffix}.png`) });
      }
    }
  });
}
