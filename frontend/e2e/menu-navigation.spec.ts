import { expect, test, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";
import { getSessionState, resetSession, withCleanLocalStorage } from "./helpers";

test.describe.configure({ timeout: 100_000 });

async function title(page: Page, request: APIRequestContext, active = false, language: "en" | "pt-BR" = "pt-BR") {
  const owner = "menus-" + Date.now();
  if (active) {
    const res = await request.post(BACKEND_URL + "/api/session/reset", { data: { player_id: owner, difficulty: "standard" } });
    expect(res.ok()).toBe(true);
    await expect.poll(async () => (await getSessionState(request)).tick, { timeout: 20_000 }).toBeGreaterThan(1);
    await request.post(BACKEND_URL + "/api/session/pause");
  } else {
    await resetSession(request, { pause: true });
  }
  await withCleanLocalStorage(page, language);
  await page.addInitScript((id) => localStorage.setItem("incidentzero.player_id", id), owner);
  await page.goto("/");
  await expect(page.getByTestId("title-primary")).toBeVisible();
}

async function snapshot(page: Page, info: TestInfo, file: string) {
  if (process.env.MENU_REVIEW_SHOTS !== "1") return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath(file + ".png"), animations: "disabled" });
}

// An element can have a bounding box and still be clipped by the scene or behind the briefing.
// Check the centre and all four quadrants without scrolling the page to rescue a hidden action.
async function answers(page: Page) {
  const dialog = page.getByRole("alertdialog");
  const buttons = dialog.getByRole("button");
  await expect(buttons).toHaveCount(2);
  await expect(buttons.first()).toBeFocused();
  await expect.poll(() => buttons.evaluateAll((els) => els.every((el) => {
    const r = el.getBoundingClientRect();
    return [0.2, 0.5, 0.8].every((x) => [0.2, 0.5, 0.8].every((y) =>
      el.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y))));
  }))).toBe(true);
  return buttons;
}

async function replace(page: Page) {
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-crisis_room").click();
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-start").click();
  await expect(page.getByTestId("replace-confirm")).toBeVisible();
}

for (const language of ["en", "pt-BR"] as const) test(`difficulty choices and selected facts fit a phone (${language})`, async ({ page, request }, info) => {
  await title(page, request, false, language);
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-help_desk").click();
  const standard = page.getByTestId("mode-difficulty-standard");
  await standard.click();
  await expect(standard).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("mode-catalog").locator(".ms-canvas")).toBeVisible();
  await snapshot(page, info, "difficulty-wide-" + language);
  await page.setViewportSize({ width: 390, height: 844 });
  const summary = page.locator(".m-level-summary");
  await expect(summary).toBeVisible();
  await expect(summary.locator("span").first()).toHaveText(/\S/);
  const facts = await summary.innerText();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("mode-difficulty-intern")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => summary.innerText()).not.toBe(facts);
  await page.keyboard.press("ArrowRight");
  await expect(standard).toHaveAttribute("aria-pressed", "true");
  for (const level of ["intern", "standard", "chaos"]) {
    await expect(page.getByTestId("mode-difficulty-" + level)).toBeInViewport({ ratio: 0.99 });
  }
  expect(await summary.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await snapshot(page, info, "difficulty-390-" + language);
  await page.getByTestId("catalog-next").click();
  await expect(page.getByTestId("catalog-start")).toBeVisible();
});

test("the catalog contains Tab and a replacement never follows the player to another game", async ({ page, request }, info) => {
  await title(page, request, true);
  const runId = (await getSessionState(request)).run_id;
  await page.getByTestId("new-game").click();
  await expect(page.getByTestId("mode-help_desk")).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByTestId("mode-classic")).toBeFocused();
  for (const key of ["Tab", "Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect(page.getByTestId("mode-catalog").locator(":focus")).toHaveCount(1);
  }
  await page.getByTestId("mode-crisis_room").click();
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-start").click();
  const buttons = await answers(page);
  await page.keyboard.press("Shift+Tab");
  await expect(buttons.last()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(buttons.first()).toBeFocused();
  await snapshot(page, info, "catalog-confirm");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("replace-confirm")).toHaveCount(0);
  await expect(page.getByTestId("catalog-start")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("mode-difficulty-standard")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByTestId("mode-field_support").click();
  await expect(page.getByTestId("replace-confirm-btn")).toHaveCount(0);
  await expect(page.getByTestId("catalog-next")).toBeVisible();
  expect((await getSessionState(request)).run_id).toBe(runId);
  await page.getByTestId("catalog-next").click();
  await page.getByTestId("catalog-start").click();
  await page.getByTestId("replace-confirm-btn").click();
  await expect(page.getByTestId("support-begin")).toBeVisible();
  await expect.poll(() => getSessionState(request)).toMatchObject({ support: { mode_id: "field_support" } });
});

test("both restart answers are reachable on either side of the 820px breakpoint", async ({ page, request }, info) => {
  await title(page, request, true);
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  const restart = page.getByTestId("pause-menu").locator('[data-key="restart"]');
  await expect(restart).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await restart.click();
  for (const [width, height] of [[390, 844], [768, 432], [820, 720], [821, 720], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await answers(page);
    await snapshot(page, info, "restart-" + width);
  }
  await page.keyboard.press("Escape");
  await expect(restart).toBeFocused();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("narrow catalog keeps the official daily warning and both answers accessible", async ({ page, request }, info) => {
  await title(page, request);
  await page.getByTestId("daily").click();
  await page.getByTestId("daily-start").click();
  await page.getByTestId("support-begin").click();
  await request.post(BACKEND_URL + "/api/session/pause");
  const initial = await getSessionState(request);
  expect(initial.support).toMatchObject({ daily_kind: "official" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await replace(page);
  await expect(page.getByTestId("replace-confirm").getByRole("alert")).toBeVisible();
  for (const [width, height] of [[390, 844], [390, 667], [667, 320]]) {
    await page.setViewportSize({ width, height });
    await answers(page);
    await snapshot(page, info, "official-" + height);
  }
  await page.getByRole("alertdialog").getByRole("button").first().click();
  await expect(page.getByTestId("catalog-start")).toBeFocused();
  expect((await getSessionState(request)).run_id).toBe(initial.run_id);
});

test("Tab from Black Friday reaches the launch key with the selected chapter intact", async ({ page, request }, info) => {
  await title(page, request);
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-classic").click();
  const chapter = page.getByTestId("chapter-black_friday_rush");
  await chapter.focus();
  await page.keyboard.press("Enter");
  const launch = page.getByTestId("launch-mission");
  for (let i = 0; i < 6 && !(await launch.evaluate((el) => document.activeElement === el)); i++) {
    await page.keyboard.press("Tab");
    await expect(chapter).toHaveAttribute("aria-pressed", "true");
  }
  await expect(launch).toBeFocused();
  await expect(launch).toHaveAccessibleName(/Black Friday/);
  await snapshot(page, info, "campaign-tab");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("begin-shift")).toBeVisible();
  expect((await getSessionState(request)).active_scenario).toMatchObject({ scenario_id: "black_friday_rush" });
});

test("Escape dismisses a checkpoint question before closing saved games", async ({ page, request }, info) => {
  await title(page, request, true, "en");
  await page.getByTestId("open-saves").click();
  const slot = page.getByTestId("save-slot-2");
  await slot.getByRole("button", { name: "Save", exact: true }).click();
  await slot.getByRole("textbox").fill("Shift 02");
  await page.getByTestId("confirm-checkpoint").click();
  const load = slot.getByRole("button", { name: "Load", exact: true });
  await load.click();
  await expect(slot.getByRole("button", { name: "Cancel" })).toBeFocused();
  await snapshot(page, info, "load");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("confirm-checkpoint")).toHaveCount(0);
  await expect(load).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(slot).toHaveCount(0);
  await expect(page.getByTestId("open-saves")).toBeFocused();
});
