import { expect, test } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";

test("compiled PWA connects, updates its worker and reopens the shell offline", async ({ page, context, request }) => {
  await page.addInitScript(() => {
    localStorage.setItem("incidentzero.language", "en");
    localStorage.setItem("incidentzero.onboarding_seen", "true");
  });
  await page.goto("/");
  await expect(page.getByTestId("title-server-status")).toContainText(/online/i);
  const manifest = await (await request.get("/manifest.webmanifest")).json();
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
  const sample = async (duration: number) => actor.evaluate((element, ms) => new Promise<{
    frames: number; positions: number; poses: number; median: number; p95: number;
  }>((resolve) => {
    const positions = new Set<string>();
    const poses = new Set<string>();
    const times: number[] = [];
    const start = performance.now();
    let previous = start;
    const step = () => {
      const now = performance.now();
      positions.add(getComputedStyle(element).transform);
      const leg = element.querySelector(".ol-leg-l path")?.getAttribute("d");
      if (leg) poses.add(leg);
      times.push(now - previous);
      previous = now;
      if (now - start < ms) requestAnimationFrame(step);
      else {
        times.sort((a, b) => a - b);
        resolve({ frames: times.length, positions: positions.size, poses: poses.size,
          median: Math.round(times[Math.floor(times.length / 2)]), p95: Math.round(times[Math.floor(times.length * .95)]) });
      }
    };
    requestAnimationFrame(step);
  }), duration);
  const motion = await sample(8_000);
  expect(motion.positions).toBeGreaterThan(4);
  expect(motion.poses).toBeGreaterThan(4);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(650);
  const reduced = await sample(4_000);
  console.log("Patrol samples", JSON.stringify({ motion, reduced }));
  expect(reduced.positions).toBe(1);
});
