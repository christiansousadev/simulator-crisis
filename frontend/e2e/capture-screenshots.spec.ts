import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";


// [core_competency, assigned service]: specialists, so both run at full effect
const STAFF: ReadonlyArray<readonly [string, string]> = [
  ["auth", "srv-auth"],
  ["payments", "srv-payment"],
];

async function setupLang(page: Page, lang: "en" | "pt-BR") {
  await page.addInitScript((l: string) => {
    try {
      localStorage.setItem("incidentzero.language", l);
      localStorage.setItem("incidentzero.onboarding_seen", "true");
    } catch {
      // storage unavailable in initial context
    }
  }, lang);
}

test.describe("Capture UI Screenshots", () => {
  for (const lang of ["en", "pt-BR"] as const) {
    const suffix = lang === "pt-BR" ? "-pt" : "";

    test(`capture screenshots for ${lang}`, async ({ page, request }, testInfo) => {
      const SCREENSHOTS_DIR = process.env.UPDATE_SCREENSHOTS === "1"
        ? path.resolve(process.cwd(), "../docs/screenshots") : testInfo.outputDir;
      const shot = (name: string) => page.screenshot({ path: path.join(SCREENSHOTS_DIR, `${name}${suffix}.png`) });
      test.setTimeout(240_000);
      page.setDefaultTimeout(12_000);
      await resetSession(request, { difficulty: "intern", pause: true });
      const playerId = `gallery-${lang}`;
      await page.addInitScript((owner) => localStorage.setItem("incidentzero.player_id", owner), playerId);
      await setupLang(page, lang);
      await page.setViewportSize({ width: 1600, height: 1000 });

      // 0. Title Screen: a company with nobody on the books yet
      await page.goto("/");
      await page.getByTestId("title-primary").waitFor();
      await page.waitForTimeout(1400);
      await shot("title-screen");

      // a living office: two engineers on the books, hired onto their own specialty's service. They
      // walk in through reception and sit down at their desks (the hop timers run while paused).
      for (const [competency, serviceId] of STAFF) {
        const hired = await request.post(`${BACKEND_URL}/api/staff/hire`, {
          data: { core_competency: competency, assigned_service_id: serviceId },
        });
        expect(hired.ok()).toBeTruthy();
      }
      await page.goto("/");
      await page.getByTestId("title-primary").waitFor();

      await page.getByTestId("new-game").click();
      await page.getByTestId("mode-classic").click();
      await expect(page.locator('[data-testid^="chapter-"]')).toHaveCount(7);
      await page.getByTestId("difficulty-intern").click();
      await expect(page.getByTestId("launch-mission")).toBeEnabled();
      await page.waitForTimeout(600);
      await shot("campaign");
      await page.keyboard.press("Escape");
      await page.getByTestId("campaign-list").waitFor({ state: "detached" });
      await page.getByTestId("title-primary").click();
      await page.getByTestId("title-screen").waitFor({ state: "detached" });
      await page.locator('[data-tour="office-canvas"]').waitFor({ state: "visible" });
      await page.waitForTimeout(500);

      // 1. Office HUD, once both engineers are seated and typing at lit monitors
      await page.waitForFunction(
        (n: number) => document.querySelectorAll('[data-testid="worker-typing"]').length >= n,
        STAFF.length,
        { timeout: 60_000 }
      );
      await page.waitForTimeout(800);
      await shot("office-hud");

      // 2. Service Map
      const mapBtn = page.getByRole("button", { name: lang === "pt-BR" ? "Mapa de serviços" : "Service map" });
      {
        await expect(mapBtn).toBeVisible();
        await mapBtn.click();
        await page.waitForTimeout(400);
        await shot("service-map");
        const officeBtn = page.getByRole("button", { name: lang === "pt-BR" ? /Visão do escritório/i : /Office view/i });
        await officeBtn.click();
        await page.waitForTimeout(300);
      }

      // 3. Upgrades Tree (Hotkey 'U')
      await page.keyboard.press("u");
      await expect(page.locator('[data-dock-panel="upgrades"]')).toBeVisible();
      await page.waitForTimeout(400);
      await shot("upgrades-tree");

      // 4. Start the incident and collect live telemetry
      const alert = await request.post(`${BACKEND_URL}/api/tutorial/incident`);
      expect(alert.ok()).toBeTruthy();
      // Let the server produce actual service samples for the oscilloscope.
      await request.post(`${BACKEND_URL}/api/session/start`);
      await expect.poll(async () => (await (await request.get(`${BACKEND_URL}/api/session/state`)).json()).tick).toBeGreaterThanOrEqual(3);
      await request.post(`${BACKEND_URL}/api/session/pause`);

      // 5. Capture a populated War Room, including incoming messages and public responses.
      await page.keyboard.press("w");
      const warRoom = page.locator('[data-dock-panel="warroom"]');
      await expect(warRoom.locator('ul[aria-live="polite"] li').first()).toBeVisible();
      await expect(warRoom.getByRole("button").first()).toBeEnabled();
      await page.waitForTimeout(500);
      await shot("war-room");

      // 6. Show the same incident on the office floor.
      await page.keyboard.press("i");
      // let the floor react: startle wave, the "!" balloons and the run toward the vault
      await page.waitForTimeout(1500);
      await shot("active-incident");

      // 7. Incident Detail
      const incidentCard = page.locator('[data-tour="incident-card"]').first();
      await incidentCard.locator("[data-stretched]").press("Enter");
      await expect(page.locator(".incident-panel")).toBeVisible();
      await page.waitForTimeout(850);
      await shot("incident-detail");
      await page.keyboard.press("Escape");
      await page.locator(".incident-panel").waitFor({ state: "detached" });
      await page.keyboard.press("m");
      await expect(page.locator('[data-dock-panel="directives"]')).toBeVisible();
      const rollback = page.locator('[data-tour="runbook-rollback"]');
      if (!(await rollback.count())) await page.getByTestId("mitigation-target").first().click();
      await expect(rollback).toBeEnabled();
      await page.waitForTimeout(900);
      await shot("mitigations-panel");

      // 8. Forensic log triage CRT terminal for the live incident
      const incidentId = await page.evaluate(() => {
        // @ts-expect-error test hook exposed in dev
        const store = window.__GAME_STORE__;
        const id: string | undefined = store?.getState().telemetry.active_incidents[0]?.id;
        if (id) store.getState().openTriageTerminal(id);
        return id ?? null;
      });
      expect(incidentId).not.toBeNull();
      await page.locator("#log-triage-title").waitFor({ state: "visible" });
      // the stream types its lines in one by one: wait until the list stops growing
      let lineCount = -1;
      for (let i = 0; i < 40; i++) {
        const n = await page.locator("[data-line-id]").count();
        if (n > 1 && n === lineCount) break;
        lineCount = n;
        await page.waitForTimeout(500);
      }
      expect(lineCount).toBeGreaterThan(1);
      await shot("log-triage");
      await page.keyboard.press("Escape");
      await page.locator("#log-triage-title").waitFor({ state: "detached" });

      // 9. Guided tutorial: module 1, advanced past the welcome card to the step that spotlights the failing rack
      // (the rack picked from the incident card is deselected first, so its radial menu is not in the shot)
      await page.evaluate(() => {
        // @ts-expect-error test hook exposed in dev
        const store = window.__GAME_STORE__;
        store.getState().selectService(null);
        store.getState().openOnboarding(1);
        store.getState().patchTutorial({ stepIndex: store.getState().tutorial.stepIndex + 1 });
      });
      await page.locator("[data-tutorial-root]").waitFor({ state: "visible" });
      await page.waitForTimeout(900);
      await shot("tutorial");
      await page.evaluate(() => {
        // @ts-expect-error test hook exposed in dev
        window.__GAME_STORE__.getState().closeOnboarding();
      });
      await page.locator("[data-tutorial-root]").waitFor({ state: "detached" });
      await page.waitForTimeout(300);

      // 10. Flight Academy Modal
      const helpBtn = page.getByRole("button", { name: lang === "pt-BR" ? "Ajuda e tutorial" : "Help & Tutorial" });
      {
        await expect(helpBtn).toBeVisible();
        await helpBtn.click();
        await page.waitForTimeout(500);
        await shot("flight-academy");

        // 11. Operations Glossary
        const glossaryBtn = page.getByRole("button", { name: lang === "pt-BR" ? "Abrir o glossário" : "Open the glossary" });
        {
          await expect(glossaryBtn).toBeVisible();
          await glossaryBtn.click();
          await page.waitForTimeout(400);
          await shot("glossary");
          await page.keyboard.press("Escape");
        }
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await page.waitForTimeout(300);
      }

      // The causal chain lives in the post-mortem of a resolved incident.
      expect((await request.post(`${BACKEND_URL}/api/mitigations/execute`, {
        data: { action_id: "rollback", service_id: "srv-notify", incident_id: incidentId },
      })).ok()).toBeTruthy();
      await page.keyboard.press("c");
      await expect(page.locator('[data-dock-panel="compliance"]')).toBeVisible();
      await page.getByTestId("incident-postmortem").first().click();
      const causal = page.getByRole("button", { name: /Por que falhou|Why it failed/i });
      await causal.click();
      await expect(causal).toHaveAttribute("aria-pressed", "true");
      await page.waitForTimeout(600);
      await shot("incident-causal-chain");
      await page.keyboard.press("Escape");
      await causal.waitFor({ state: "detached" });

      // Finish a real short mission with no random outages. Capture a live save along the way.
      expect((await request.post(`${BACKEND_URL}/api/scenarios/custom/load?player_id=${playerId}`, {
        data: { duration_ticks: 24, starting_tech_debt: 0, hazard_multiplier: 0, budget_floor: 0, chaos_injections: [] },
      })).ok()).toBeTruthy();
      await expect.poll(async () => (await (await request.get(`${BACKEND_URL}/api/session/state`)).json()).tick).toBeGreaterThan(0);
      await page.keyboard.press("Escape");
      await page.getByTestId("open-saves").click();
      const slot = page.getByTestId("save-slot-1");
      await slot.getByRole("button", { name: /^Save$|^Salvar$/ }).click();
      await slot.getByRole("textbox").fill(lang === "en" ? "Morning shift" : "Plantão da manhã");
      await page.getByTestId("confirm-checkpoint").click();
      await expect(slot.getByRole("button", { name: /^Load$|^Carregar$/ })).toBeEnabled();
      await expect(page.locator(".achievement-toast")).toHaveCount(0, { timeout: 15_000 });
      await shot("saved-games");
      await page.keyboard.press("Escape");
      await slot.waitFor({ state: "detached" });
      await page.keyboard.press("Escape");
      await page.getByTestId("open-saves").waitFor({ state: "detached" });
      expect((await request.post(`${BACKEND_URL}/api/session/speed`, { data: { multiplier: 5 } })).ok()).toBeTruthy();
      await expect(page.getByTestId("play-again")).toBeVisible({ timeout: 35_000 });
      await page.waitForTimeout(1000);
      await shot("post-match-debrief");
    });
  }
});
