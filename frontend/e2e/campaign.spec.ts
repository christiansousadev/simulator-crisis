import { expect, test } from "@playwright/test";
import { resetSession, getSessionState, withCleanLocalStorage } from "./helpers";
import { BACKEND_URL } from "../playwright.config";

test("campaign launches at the selected level and resumes a named checkpoint paused", async ({ page, request }) => {
  test.setTimeout(90_000);
  await resetSession(request, { pause: true });
  await withCleanLocalStorage(page);
  await page.goto("/");
  await page.getByTestId("new-game").click();
  await page.getByTestId("mode-classic").click();
  await expect(page.locator('[data-testid^="chapter-"]')).toHaveCount(7);
  await page.getByTestId("chapter-third_party_outage").click();
  await expect(page.getByTestId("launch-mission")).toBeDisabled();
  await page.getByTestId("chapter-black_friday_rush").click();
  await page.getByTestId("difficulty-intern").click();
  await page.getByTestId("launch-mission").click();
  await expect(page.getByTestId("begin-shift")).toBeVisible();
  await expect.poll(async () => (await getSessionState(request)).is_running).toBe(false);
  await page.getByTestId("begin-shift").click();
  await expect.poll(async () => (await getSessionState(request)).tick).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await page.getByTestId("open-saves").click();
  const slot = page.getByTestId("save-slot-2");
  await slot.getByRole("button", { name: "Save", exact: true }).click();
  const state = await getSessionState(request);
  expect(state.difficulty).toBe("intern");
  await slot.getByRole("textbox").fill("Shift 02");
  await page.getByTestId("confirm-checkpoint").click();
  await expect(slot.getByText("Shift 02")).toBeVisible();
  await request.post(`${BACKEND_URL}/api/session/reset`, { data: { difficulty: "chaos" } });
  await request.post(`${BACKEND_URL}/api/session/pause`);
  await slot.getByRole("button", { name: "Load", exact: true }).click();
  await page.getByTestId("confirm-checkpoint").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => getSessionState(request)).toMatchObject({
    difficulty: "intern", tick: state.tick, run_id: state.run_id, is_running: false,
    active_scenario: { scenario_id: "black_friday_rush" },
  });
});

test("graphics preferences persist and reach portaled dialogs", async ({ page, request }) => {
  await resetSession(request, { pause: true });
  await withCleanLocalStorage(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByTestId("quality-eco").click();
  await page.getByRole("checkbox", { name: /high contrast/i }).check();
  await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "true");
  await page.reload();
  await expect(page.getByTestId("title-primary")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-quality", "eco");
});

test("changing a local company preserves the other profile and the live owner", async ({ page, request }) => {
  await resetSession(request, { pause: true });
  await withCleanLocalStorage(page);
  await page.goto("/");
  const initial = await getSessionState(request);
  await page.getByTestId("local-companies").click();
  const first = await page.evaluate(() => localStorage.getItem("incidentzero.player_id"));
  await page.getByRole("textbox", { name: "Company name" }).fill("Coastal Operations");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByTestId("local-companies")).toHaveText("Coastal Operations");
  expect(await page.evaluate(() => localStorage.getItem("incidentzero.player_id"))).not.toEqual(first);
  expect((await getSessionState(request)).player_id).toBe(initial.player_id);
  await page.reload();
  await page.getByTestId("local-companies").click();
  await page.getByRole("button", { name: "IncidentZero Corp." }).click();
  await expect(page.getByTestId("local-companies")).toHaveText("IncidentZero Corp.");
  expect(await page.evaluate(() => localStorage.getItem("incidentzero.player_id"))).toEqual(first);
});
