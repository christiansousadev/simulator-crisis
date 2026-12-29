import { expect, test } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";
import { sampleActorMotion } from "../e2e/animationContract";

test("the compiled spectator route opens independently of the game", async ({ page }) => {
  await page.goto("/live-ops");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("IncidentZero");
  await expect(page.getByTestId("title-screen")).toHaveCount(0);
  await expect(page.getByTestId("office-scene-svg")).toHaveCount(0);
});

test("compiled PWA connects, updates its worker and reopens the shell offline", async ({ page, context, request }) => {
  await page.addInitScript(() => {
    localStorage.setItem("incidentzero.language", "en");
    localStorage.setItem("incidentzero.onboarding_seen", "true");
  });
  await page.goto("/");
  await expect(page.getByTestId("title-server-status")).toContainText(/online/i);
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  const brand = "IncidentZero — IT Support & Operations Simulator";
  await expect(page).toHaveTitle(brand);
  await expect(page.getByTestId("title-screen")).toContainText("IT Support & Operations Simulator");
  expect(manifest.name).toBe(brand);
  expect(manifest.short_name).toBe("IncidentZero");
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.headers()["content-type"]).toMatch(/^image\//);
  }
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    await registration.update();
  });
  await page.getByTestId("title-primary").click();
  await expect(page.getByTestId("office-scene-svg")).toBeVisible();
  await expect.poll(async () => (await (await request.get(`${BACKEND_URL}/api/session/state`)).json()).tick).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByTestId("title-primary")).toBeVisible();
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBeTruthy();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId("title-primary")).toBeVisible();
  await expect(page.getByTestId("title-server-status")).toContainText(/offline/i);
  await context.setOffline(false);
});

test("the production patrol articulates continuously and parks under reduced motion", async ({ page, request }) => {
  test.setTimeout(60_000);
  await request.post(`${BACKEND_URL}/api/session/reset`, { data: { difficulty: "intern" } });
  await request.post(`${BACKEND_URL}/api/session/pause`);
  await page.addInitScript(() => localStorage.setItem("incidentzero.onboarding_seen", "true"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByTestId("title-primary").click();
  await page.getByTestId("title-screen").waitFor({ state: "detached" });
  const actor = page.locator('g[data-actor="patrol"]').first();
  await expect(actor).toBeAttached();
  // the stable contract (e2e/animationContract.ts): world-space probe of the rig + a structure-agnostic
  // fingerprint of everything the figure draws. No selector into the figure's internal markup.
  await expect.poll(() => page.evaluate(() => typeof (window as unknown as { __IZ_ACTORS__?: unknown }).__IZ_ACTORS__)).toBe("function");
  const motion = await sampleActorMotion(page, actor, "patrol", 8_000);
  console.log("Patrol motion", JSON.stringify(motion));
  // it really travels across the floor...
  expect(motion.positions).toBeGreaterThan(4);
  expect(motion.travel).toBeGreaterThan(0.5);
  // ...with articulated legs (knees/ankles change), a figure that is redrawn, and a walking state
  expect(motion.poses).toBeGreaterThan(4);
  expect(motion.renders).toBeGreaterThan(4);
  expect(motion.states).toContain("walk");
  // the shared clock keeps updating the rig (not a frozen sprite sliding on a transform)
  expect(motion.updates).toBeGreaterThan(20);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(650);
  const reduced = await sampleActorMotion(page, actor, "patrol", 4_000);
  console.log("Patrol reduced", JSON.stringify(reduced));
  // reduced motion: parked, no gait cycle, no redraw churn
  expect(reduced.positions).toBe(1);
  expect(reduced.travel).toBe(0);
  expect(reduced.poses).toBeLessThanOrEqual(1);
  expect(reduced.states).not.toContain("walk");
});
