import { expect, test, type Page } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";
import { resetSession } from "./helpers";
import { playRound, state } from "./supportHelpers";

// M11 IT CAREER (initial delivery) in the browser: first day, a real career mission played to its
// end, the promotion with its badge handover, a reconnect in the middle of the animation (another
// language, reduced motion) that shows the same receipt without paying again, and the panel after.
// The backend runs career attempts on the fixture seed 1111 (SUPPORT_FIXTURE_SEED in the config).

async function profile(page: Page, playerId: string, language: "en" | "pt-BR" = "en") {
  await page.addInitScript(
    ([id, lang]) => {
      try {
        localStorage.setItem("incidentzero.language", lang);
        localStorage.setItem("incidentzero.onboarding_seen", "true");
        localStorage.setItem("incidentzero.player_id", id);
      } catch {
        // storage unavailable
      }
    },
    [playerId, language] as const
  );
}

async function career(request: Parameters<typeof state>[0], playerId: string) {
  return (await (await request.get(`${BACKEND_URL}/api/support/career?player_id=${playerId}`)).json()) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

test("first day, career mission, promotion shown once and kept after a reconnect", async ({ page, request }) => {
  test.setTimeout(330_000);
  const playerId = `career-e2e-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await page.goto("/");

  // first day: the desk presentation turns the profile into an intern
  await page.getByTestId("career").click();
  await expect(page.getByTestId("career-first-day")).toBeVisible();
  expect((await career(request, playerId)).started).toBe(false);
  await page.getByTestId("career-begin").click();
  await expect(page.getByTestId("career-rank")).toHaveText("IT Intern");
  await expect(page.getByTestId("career-xp")).toHaveText("0 XP");
  await expect(page.getByTestId("career-task")).toContainText("Help Desk");
  await expect(page.getByTestId("career-step-intern")).toHaveAttribute("data-state", "now");
  await expect(page.getByTestId("career-step-support_technician")).toHaveAttribute("data-state", "next");
  // the colleague presents the role once, and can be skipped
  await expect(page.getByTestId("career-intro")).toBeVisible();
  await page.getByTestId("career-intro-skip").click();
  await expect(page.getByTestId("career-intro")).toHaveCount(0);

  // the mission: chosen level, server-validated mission, server seed (never shown)
  await page.getByTestId("career-difficulty-intern").click();
  await page.getByTestId("career-start").click();
  await expect(page.getByTestId("support-briefing")).toBeVisible();
  const started = (await state(request)).support;
  expect(started.variant).toBe("career");
  expect(started.mission_id).toBe("career_technician");
  expect(started.seed).toBeNull();
  await page.getByTestId("support-begin").click();
  await expect.poll(async () => (await state(request)).is_running, { timeout: 15_000 }).toBe(true);
  // the player's own 5x button (the shift start itself settles at 1x)
  await page.getByRole("button", { name: "5x", exact: true }).click();
  await expect.poll(async () => (await state(request)).tick_rate_seconds, { timeout: 10_000 }).toBeCloseTo(0.2);
  await expect
    .poll(
      async () => {
        await playRound(request);
        return (await state(request)).support.phase;
      },
      { timeout: 240_000, intervals: [400] }
    )
    .toBe("finished");
  expect((await state(request)).support.result.outcome).toBe("victory");

  // promotion: badge handover over the result, which explains the XP and the condition
  await expect(page.getByTestId("career-promotion")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("career-promotion-rank")).toHaveText("Support Technician");
  await expect(page.getByTestId("support-result").getByTestId("career-receipt-xp")).toHaveText("+100 XP");
  const settled = await career(request, playerId);
  expect(settled.xp).toBe(100);
  expect(settled.rank_id).toBe("support_technician");

  // the screen drops during the animation: reconnect in Portuguese with reduced motion
  await page.addInitScript(() => localStorage.setItem("incidentzero.language", "pt-BR"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.getByTestId("career-promotion")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("career-promotion")).toHaveAttribute("data-reduced", "true");
  await expect(page.getByTestId("career-promotion-rank")).toHaveText("Técnico de Suporte");
  const again = await career(request, playerId);
  expect(again.xp).toBe(100);
  expect(again.history.total).toBe(1);
  await page.getByTestId("career-promotion-continue").click();
  await expect(page.getByTestId("career-promotion")).toHaveCount(0);

  // acknowledged: a new reconnect no longer shows it
  await page.reload();
  await page.getByTestId("career").waitFor();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("career-promotion")).toHaveCount(0);

  // the panel: new role, next mission with its concrete condition, one attempt in the history
  await page.getByTestId("career").click();
  await expect(page.getByTestId("career-rank")).toHaveText("Técnico de Suporte");
  await expect(page.getByTestId("career-xp")).toHaveText("100 XP");
  await expect(page.getByTestId("career-req-help_desk_fcr5")).toContainText("5");
  await expect(page.getByTestId("career-history").locator("li")).toHaveCount(1);
  await expect(page.getByTestId("career-rewards")).toContainText("Crachá de técnico");
  expect((await career(request, playerId)).xp).toBe(100);
});

test("the catalog opens the same career and practice never changes it", async ({ page, request }) => {
  const playerId = `career-practice-${Date.now()}`;
  await resetSession(request, { pause: true });
  await profile(page, playerId);
  await request.post(`${BACKEND_URL}/api/support/career/begin`, { data: { player_id: playerId } });
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("catalog-career").click();
  await expect(page.getByTestId("career-panel")).toHaveAttribute("data-rank", "intern");
  await page.getByTestId("career-practice").click();
  await expect(page.getByTestId("mode-help_desk")).toBeVisible();
  // a standalone game abandoned right away leaves the career untouched
  await page.getByTestId("mode-help_desk").click();
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-start").click();
  await expect(page.getByTestId("support-briefing")).toBeVisible();
  expect((await state(request)).support.variant).toBe("standalone");
  const view = await career(request, playerId);
  expect(view.xp).toBe(0);
  expect(view.history.total).toBe(0);
});
