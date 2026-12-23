import { expect, test, type Page } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";
import { enterOffice, resetSession, withCleanLocalStorage } from "./helpers";
import { probeSceneOverlays } from "./layoutProbe";

// SCENE HUD INTERSECTIONS (audit 4.6). The overlays over the office live in the reserved regions of
// SceneHud (left: camera toolbar → inspector → hint; centre: emergency banner, follow / cinematic
// chips; right: objectives → alerts → minimap). In every state below, at every
// size, no overlay may intersect another one or leave the office canvas.

type Lang = "pt-BR" | "es";

async function setTelemetry(page: Page, patch: Record<string, unknown>) {
  await page.evaluate((p) => {
    const store = (window as unknown as { __GAME_STORE__: { getState: () => { telemetry: object }; setState: (s: object) => void } }).__GAME_STORE__;
    store.setState({ telemetry: { ...store.getState().telemetry, ...p } });
  }, patch);
}

async function expectNoOverlap(page: Page, label: string) {
  // let entrance animations (slide-down, panel-in) finish before measuring; looping ones are ignored
  await page.waitForTimeout(150);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined))
    )
  );
  const report = await probeSceneOverlays(page);
  expect(report.overlaps, `${label}: ${JSON.stringify(report.boxes)}`).toEqual([]);
  expect(report.outside, `${label}: ${JSON.stringify(report.boxes)}`).toEqual([]);
  return report;
}

for (const lang of ["pt-BR", "es"] as Lang[]) {
  test.describe(lang, () => {
    test.beforeEach(async ({ page, request }) => {
      await resetSession(request, { difficulty: "intern", pause: true });
      await withCleanLocalStorage(page, lang);
    });

    test("overlays never intersect: inspector, freeze, alerts, hint, follow, cinematic", async ({ page, request }) => {
      test.setTimeout(120_000);
      const incident = await request.post(`${BACKEND_URL}/api/tutorial/incident`);
      expect(incident.ok()).toBeTruthy();
      await enterOffice(page);
      await expect(page.getByTestId("incident-alert-stack")).toBeVisible();
      await expect(page.locator('[data-tour="build-toggle"]')).toHaveCount(0);
      const racks = page.locator("[data-rack-service-id]");
      const rackOrder = ["srv-auth", "srv-payment", "srv-api-gw", "srv-search", "srv-notify"];
      const roomLayout = () => racks.evaluateAll((items) => items.map((item) => ({
        id: item.getAttribute("data-rack-service-id"),
        chassis: item.querySelector("[data-testid=rack-chassis] polygon")?.getAttribute("points"),
      })));
      const initialLayout = await roomLayout();
      expect(initialLayout.map((rack) => rack.id)).toEqual(rackOrder);
      expect(new Set(initialLayout.map((rack) => rack.chassis)).size).toBe(rackOrder.length);
      await page.keyboard.press("b");
      await expect(page.getByTestId("build-palette")).toHaveCount(0);
      expect(await roomLayout()).toEqual(initialLayout);

      for (const size of [
        { width: 1280, height: 720 },
        { width: 1366, height: 768 },
        { width: 1600, height: 900 },
        { width: 1920, height: 1080 },
        { width: 2560, height: 1440 },
      ]) {
        await test.step(`${size.width}x${size.height}`, async () => {
          await page.setViewportSize(size);
          await expectNoOverlap(page, "default");

          // the worst case from the audit screenshots: freeze banner + inspector + alerts at once
          await setTelemetry(page, { feature_freeze_active: true, error_budget_remaining_ratio: 0 });
          await page.evaluate(() => (window as unknown as { __GAME_STORE__: { getState: () => { selectService: (id: string) => void } } }).__GAME_STORE__.getState().selectService("srv-notify"));
          await expect(page.getByTestId("node-inspector")).toBeVisible();
          await expect(page.getByTestId("feature-freeze-banner")).toBeVisible();
          await expectNoOverlap(page, "freeze+inspector+alerts");

          await page.evaluate(() => (window as unknown as { __GAME_STORE__: { getState: () => { selectService: (id: null) => void } } }).__GAME_STORE__.getState().selectService(null));
          await setTelemetry(page, { feature_freeze_active: false, error_budget_remaining_ratio: 1 });
        });
      }

      // follow chip and cinematic chip share the centre column with the freeze banner
      await page.setViewportSize({ width: 1366, height: 768 });
      await setTelemetry(page, { feature_freeze_active: true });
      const id = await page.evaluate(() => (window as unknown as { __IZ_ACTORS__: () => Array<{ id: string }> }).__IZ_ACTORS__()[0]?.id);
      expect(id).toBeTruthy();
      await page.evaluate((actor) => window.dispatchEvent(new CustomEvent("incidentzero:focus-actor", { detail: { id: actor } })), id);
      await expect(page.getByTestId("camera-follow-chip")).toBeVisible();
      await expectNoOverlap(page, "follow");
      await page.getByTestId("camera-cinematic").click();
      await expect(page.getByTestId("camera-cinematic-chip")).toBeVisible();
      await expectNoOverlap(page, "cinematic");
    });
  });
}

test("the zoom indicator follows every framing, including under reduced motion", async ({ page, request }) => {
  // two full loads of the office and eighteen camera changes: about 24 s on an idle laptop
  test.setTimeout(60_000);
  await resetSession(request, { difficulty: "intern", pause: true });
  await withCleanLocalStorage(page, "en");
  for (const reduced of ["reduce", "no-preference"] as const) {
    await page.emulateMedia({ reducedMotion: reduced });
    await enterOffice(page);
    const pressed = () => page.locator('[data-testid^="camera-level-"][aria-pressed="true"]').getAttribute("data-testid");
    const snapshot = () => page.evaluate(() => (window as unknown as { __IZ_CAMERA__: () => { level: string; indicator: string } }).__IZ_CAMERA__());
    for (const level of ["detailed", "strategic", "operational"]) {
      await page.getByTestId(`camera-level-${level}`).click();
      await expect.poll(pressed).toBe(`camera-level-${level}`);
      await expect.poll(async () => (await snapshot()).indicator).toBe(level);
    }
    // keyboard Z cycles, the wheel zooms: the indicator always matches the real scale
    await page.keyboard.press("z");
    await expect.poll(async () => { const s = await snapshot(); return s.level === s.indicator; }).toBe(true);
    const canvas = page.locator('[data-tour="office-canvas"]');
    const box = (await canvas.boundingBox())!;
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -240);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(async () => { const s = await snapshot(); return s.level === s.indicator; }).toBe(true);
    // a resize keeps the framing class and the indicator
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect.poll(async () => { const s = await snapshot(); return s.level === s.indicator; }).toBe(true);
    await page.setViewportSize({ width: 1600, height: 1000 });
  }
});
