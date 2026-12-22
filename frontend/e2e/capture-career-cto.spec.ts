import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resetSession } from "./helpers";

// M11 COMPLETE: the CTO retrospective. Reaching CTO takes eleven full games, so this capture shows the
// career view the server returned at the end of the real track (recorded by
// backend/tests/test_support_career.py::test_complete_track_reaches_cto_with_the_real_games with
// CAREER_CTO_FIXTURE set). With UPDATE_SCREENSHOTS=1 the images go to docs/screenshots/modos/career/.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VIEW = JSON.parse(readFileSync(path.join(HERE, "fixtures/career-cto-view.json"), "utf-8")) as Record<string, unknown>;

for (const lang of ["en", "pt-BR"] as const) {
  test(`CTO retrospective (${lang})`, async ({ page, request }, testInfo) => {
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/career") : testInfo.outputDir;
    await resetSession(request, { pause: true });
    await page.addInitScript((l) => {
      try {
        localStorage.setItem("incidentzero.language", l);
        localStorage.setItem("incidentzero.onboarding_seen", "true");
      } catch {
        // storage unavailable
      }
    }, lang);
    // the recorded view, already introduced and acknowledged
    await page.route("**/api/support/career?*", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ json: { ...VIEW, intro_pending: false, pending_receipt: null } })
        : route.continue()
    );
    await page.route("**/api/support/career", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ json: { ...VIEW, intro_pending: false, pending_receipt: null } })
        : route.continue()
    );
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto("/");
    await page.getByTestId("career").click();
    await expect(page.getByTestId("career-panel")).toHaveAttribute("data-rank", "cto");
    const retro = page.getByTestId("career-retrospective");
    await expect(retro).toBeVisible();
    await expect(page.getByTestId("career-retro-totals")).toContainText("1150");
    await retro.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(root, `cto-retrospective${lang === "pt-BR" ? "-pt" : ""}.png`) });
  });
}
