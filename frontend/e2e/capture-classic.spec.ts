import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";

// OFFICIAL CAPTURES OF M13 (docs/screenshots/modos/classic/): the classic game reached through the
// new catalog, EN and PT-BR at 1600x1000. Without UPDATE_SCREENSHOTS=1 they go to the test output.

async function setup(page: Page, lang: "en" | "pt-BR", owner: string) {
  await page.addInitScript(([l, o]: string[]) => {
    try {
      localStorage.setItem("incidentzero.language", l);
      localStorage.setItem("incidentzero.onboarding_seen", "true");
      localStorage.setItem("incidentzero.player_id", o);
    } catch {
      // storage unavailable
    }
  }, [lang, owner]);
}

async function setRange(page: Page, selector: string, value: number, index = 0) {
  await page.locator(selector).nth(index).evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(el, String(v));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

for (const lang of ["en", "pt-BR"] as const) {
  const suffix = lang === "pt-BR" ? "-pt" : "";
  test(`capture classic screens (${lang})`, async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    const root = process.env.UPDATE_SCREENSHOTS === "1" ? path.resolve(process.cwd(), "../docs/screenshots/modos/classic") : testInfo.outputDir;
    const shot = (name: string) => page.screenshot({ animations: "disabled", path: path.join(root, `${name}${suffix}.png`) });
    const owner = `classic-gallery-${lang}-${Date.now()}`;
    await resetSession(request, { pause: true });
    await setup(page, lang, owner);
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto("/");

    // chapter-select: new profile, six missions, sandbox, locks and the separate builder
    await page.getByTestId("new-game").click();
    await page.getByTestId("mode-classic").click();
    await expect(page.locator('[data-testid^="chapter-"]')).toHaveCount(7);
    await expect(page.locator(".m-campaign .ms-canvas")).toBeVisible();
    await shot("chapter-select");

    // custom-config: 60 ticks and an event on srv-auth at tick 10
    await page.getByTestId("open-builder").click();
    await setRange(page, 'input[type="range"]', 60, 0);
    await page.getByRole("button", { name: /Add|Adicionar/ }).first().click();
    const injection = page.locator("li").filter({ has: page.locator("select") }).last();
    await setRange(page, 'li input[type="range"]', 10, 0);
    await injection.locator("select").selectOption("srv-auth");
    await expect(page.locator(".m-builder .ms-canvas")).toBeVisible();
    await shot("custom-config");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    // classic-briefing: Black Friday on intern, tick 0, clock held
    await page.getByTestId("chapter-black_friday_rush").click();
    await page.getByTestId("difficulty-intern").click();
    await page.getByTestId("launch-mission").click();
    await expect(page.getByTestId("begin-shift")).toBeVisible();
    await page.waitForTimeout(2200);
    const held = await (await request.get(`${BACKEND_URL}/api/session/state`)).json();
    expect(held.tick).toBe(0);
    await shot("classic-briefing");
    await page.getByTestId("begin-shift").click();
    await expect.poll(async () => (await (await request.get(`${BACKEND_URL}/api/session/state`)).json()).tick, { timeout: 15_000 }).toBeGreaterThan(1);
    await request.post(`${BACKEND_URL}/api/session/pause`);
    await request.put(`${BACKEND_URL}/api/saves/2`, { data: { player_id: owner, name: "Black Friday" } });
    const saved = await (await request.get(`${BACKEND_URL}/api/session/state`)).json();

    // sandbox-office: free play on standard after the first tick, five racks, SLA and US$
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Play something else|Jogar outra coisa/ }).click();
    await page.getByTestId("mode-classic").click();
    await page.getByTestId("chapter-sandbox").click();
    await page.getByTestId("difficulty-standard").click();
    await page.getByTestId("launch-mission").click();
    await page.getByTestId("classic-replace-confirm").click();
    await page.getByTestId("begin-shift").click();
    await expect.poll(async () => (await (await request.get(`${BACKEND_URL}/api/session/state`)).json()).tick, { timeout: 15_000 }).toBeGreaterThan(0);
    await request.post(`${BACKEND_URL}/api/session/pause`);
    await page.waitForTimeout(1500);
    await shot("sandbox-office");

    // restored-checkpoint: slot 2 back to Black Friday intern, paused on the saved tick
    await page.keyboard.press("Escape");
    await page.getByTestId("open-saves").click();
    const slot = page.getByTestId("save-slot-2");
    await slot.getByRole("button", { name: /^(Load|Carregar)$/ }).click();
    await page.getByTestId("confirm-checkpoint").click();
    await expect.poll(async () => (await (await request.get(`${BACKEND_URL}/api/session/state`)).json()).tick).toBe(saved.tick);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.waitForTimeout(1500);
    await shot("restored-checkpoint");
  });
}
