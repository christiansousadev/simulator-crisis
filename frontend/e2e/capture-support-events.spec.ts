import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { replayUntil, startMode, state, type RecordedDecision } from "./supportHelpers";

const cases = [
  ["field_support", 306, 6, "office_move", "single_route"],
  ["field_support", 303, 6, "equipment_end_of_life", "reserve_part"],
  ["isp_support", 606, 12, "internet_down", "regional_check"],
  ["managed_services", 707, 384, "client_threatens_cancel", "offer_credit"],
] as const;

for (const lang of ["en", "pt-BR"] as const) {
  for (const [modeId, seed, tick, event, option] of cases) {
    test(`training decisions in ${modeId} · ${event} (${lang})`, async ({ page, request }, testInfo) => {
      test.setTimeout(tick > 96 ? 1_800_000 : 150_000);
      const root = process.env.UPDATE_SCREENSHOTS === "1"
        ? path.resolve(process.cwd(), "../docs/screenshots/modos", modeId) : testInfo.outputDir;
      const playerId = `alert-ms-${lang}`;
      await resetSession(request, { pause: true });
      await page.addInitScript(([language, player]) => {
        localStorage.setItem("incidentzero.language", language);
        localStorage.setItem("incidentzero.onboarding_seen", "true");
        localStorage.setItem("incidentzero.player_id", player);
      }, [lang, playerId] as const);
      const company = modeId === "managed_services";
      if (company && process.env.E2E_OPERATION_SAVES !== "0") {
        const response = await request.post(`${BACKEND_URL}/api/saves/1/load`, { data: { player_id: playerId } });
        expect(response.ok(), await response.text()).toBe(true);
        expect((await state(request)).support.tick).toBe(383);
      } else {
        await startMode(request, { modeId, seed, playerId, events: true });
      }
      const decisions: RecordedDecision[] = company
        ? JSON.parse(readFileSync(new URL("./fixtures/managed-services-707-standard.json", import.meta.url), "utf8")).decisions
        : [];
      await replayUntil(request, decisions, tick, { playerId });
      expect((await state(request)).support.events_enabled).toBe(true);
      await page.goto("/");
      await page.getByTestId("title-primary").click();
      const area = company ? page.getByTestId("management-summary") : page.getByTestId("event-banner");
      const card = area.locator(`[data-event="${event}"]`);
      await expect(card).toHaveAttribute("data-status", "open");
      const choice = company && lang === "pt-BR" ? "prioritize" : option;
      const button = card.getByTestId(`event-option-${choice}`);
      await expect(button).toBeEnabled();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1100);
      const name = event.replaceAll("_", "-") + (lang === "en" ? "" : "-pt");
      await page.screenshot({ path: path.join(root, `${name}.png`) });
      await button.click();
      await expect(card).toHaveAttribute("data-status", "resolved");
      const deck = (await state(request)).support.mode_state.events;
      expect(deck[0]).toMatchObject({ code: event, choice, auto: false });
      if (company) await expect(area.getByTestId("credit-market")).toHaveCount(0);
      if (choice === "single_route") {
        expect(deck[0].effect.route).toEqual(["T-003", "T-004"]);
        await replayUntil(request, [], 18, { playerId });
        await page.getByTestId("support-tab-team").click();
        const agent = deck[0].effect.agent_id;
        await expect(page.getByTestId(`performance-${agent}`)).toContainText("/2)");
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(root, lang === "en" ? "route-team.png" : "route-team-pt.png") });
      }
      if (choice === "reserve_part") expect(deck[0].effect.reserved).toBeTruthy();
    });
  }
}
