import path from "node:path";
import { expect, test } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";
import { resetSession, withCleanLocalStorage } from "./helpers";

// The menus that belong to no single game: pause, settings, records, credits, companies and the
// confirmation before replacing a game. Records come from a real game finished on the test server.
for (const lang of ["en", "pt-BR"] as const) {
  test(`capture menu screens (${lang})`, async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    page.setDefaultTimeout(12_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/menus") : testInfo.outputDir;
    const suffix = lang === "en" ? "" : "-pt";
    const shot = async (name: string) => {
      await page.waitForTimeout(1200);
      await expect(page.locator(".achievement-toast")).toHaveCount(0, { timeout: 15_000 });
      await page.screenshot({ path: path.join(root, `${name}${suffix}.png`) });
    };
    const owner = `menus-${lang}`;
    await resetSession(request, { pause: true });
    await page.addInitScript((id) => localStorage.setItem("incidentzero.player_id", id), owner);
    await withCleanLocalStorage(page, lang);

    // a one-day custom game, played to its end on the server, leaves a real record on the shelf
    const config = { duration_ticks: 24, hazard_multiplier: 0.5, budget_floor: 0, starting_budget: 400_000, chaos_injections: [] };
    expect((await request.post(`${BACKEND_URL}/api/scenarios/custom/load?difficulty=intern&player_id=${owner}`, { data: config })).ok()).toBe(true);
    await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } });
    await request.post(`${BACKEND_URL}/api/session/start`);
    const read = async () => (await request.get(`${BACKEND_URL}/api/session/state`)).json();
    await expect.poll(async () => (await read()).tick, { timeout: 90_000 }).toBeGreaterThanOrEqual(24);

    await request.post(`${BACKEND_URL}/api/session/reset`, { data: { player_id: owner, difficulty: "standard" } });
    await expect.poll(async () => (await read()).tick, { timeout: 20_000 }).toBeGreaterThan(1);
    await request.post(`${BACKEND_URL}/api/session/pause`);

    await page.goto("/");
    await page.getByTestId("title-primary").waitFor();
    await shot("title-running");
    for (const [entry, name] of [['[data-key="hall"]', "hall-of-fame"], ['[data-key="settings"]', "settings"], ['[data-key="credits"]', "credits"], [".m-skirt .m-plate", "companies"]] as const) {
      await page.getByTestId("title-screen").locator(entry).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      if (name === "settings" || name === "credits") {
        await expect(page.getByRole("dialog").locator(".ms-canvas")).toBeVisible();
      }
      await shot(name);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }

    await page.getByTestId("new-game").click();
    await page.getByTestId("mode-crisis_room").click();
    await page.getByTestId("catalog-next").click();
    await page.getByTestId("catalog-start").click();
    await expect(page.getByTestId("replace-confirm")).toBeVisible();
    await expect(page.getByTestId("mode-catalog").locator(".ms-canvas")).toBeVisible();
    await shot("replace-game");
    await page.keyboard.press("Escape");
    await page.goto("/");
    await page.getByTestId("title-primary").click();
    await page.getByTestId("title-screen").waitFor({ state: "detached" });
    await page.waitForTimeout(1200);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("pause-menu")).toBeVisible();
    await shot("pause");
  });
}
