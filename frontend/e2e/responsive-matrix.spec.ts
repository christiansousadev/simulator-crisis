import { expect, test, type Page } from "@playwright/test";
import { enterOffice, resetSession, withCleanLocalStorage } from "./helpers";
import { probeSceneOverlays, probeTopbarMeters } from "./layoutProbe";

// RESOLUTIONS × BROWSER ZOOM. Browser zoom Z on a W×H window gives a CSS viewport of (W/Z)×(H/Z) at a
// device pixel ratio of Z, which is exactly what this emulates. For every combination: the page never
// scrolls sideways, the top bar neither overflows nor overlaps (inner parts included), the scene
// overlays do not intersect, and the essential controls are on screen.
//
// Run all of it with RESPONSIVE_MATRIX=full (12 × 6 = 72 combinations); by default a representative
// subset runs so the regular suite stays fast.

const RESOLUTIONS = [
  [1280, 720], [1280, 800], [1366, 768], [1440, 900], [1536, 864], [1600, 900],
  [1600, 1000], [1920, 1080], [1920, 1200], [2560, 1440], [3440, 1440], [3840, 2160],
] as const;
const ZOOMS = [0.8, 0.9, 1, 1.1, 1.25, 1.5];
const FULL = process.env.RESPONSIVE_MATRIX === "full";

// below this CSS width the game is outside its desktop target (documented in the audit); the page must
// still not scroll sideways and the controls must stay reachable, but the full HUD density is not required
const DESKTOP_MIN_CSS_WIDTH = 1180;

const combos = RESOLUTIONS.flatMap(([w, h]) => ZOOMS.map((z) => ({ w, h, z })));
const subset = combos.filter(({ w, h, z }) =>
  (w === 1280 && h === 720 && (z === 1 || z === 0.9)) ||
  (w === 1366 && z === 1) ||
  (w === 1920 && h === 1080 && (z === 1 || z === 1.25 || z === 1.5)) ||
  (w === 2560 && z === 1.25) ||
  (w === 3840 && (z === 1.5 || z === 1))
);

async function check(page: Page, label: string, cssWidth: number) {
  const layout = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    header: document.querySelector("header")!.scrollWidth - document.querySelector("header")!.clientWidth,
  }));
  expect(layout.page, `${label} page scrolls sideways`).toBeLessThanOrEqual(0);
  for (const id of ["camera-levels", "tactical-minimap"]) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box, `${label} ${id} missing`).not.toBeNull();
    const vp = page.viewportSize()!;
    expect(box!.x + box!.width, `${label} ${id} off screen`).toBeLessThanOrEqual(vp.width + 0.5);
    expect(box!.y + box!.height, `${label} ${id} off screen`).toBeLessThanOrEqual(vp.height + 0.5);
  }
  await expect(page.getByRole("button", { name: /men[uú]/i }).first()).toBeInViewport();
  const overlays = await probeSceneOverlays(page);
  expect(overlays.overlaps, `${label} overlays ${JSON.stringify(overlays.boxes)}`).toEqual([]);
  if (cssWidth >= DESKTOP_MIN_CSS_WIDTH) {
    expect(layout.header, `${label} header overflow`).toBeLessThanOrEqual(0);
    const meters = await probeTopbarMeters(page);
    expect(meters.leaks, `${label} ${JSON.stringify(meters.leaks)}`).toEqual([]);
    expect(meters.overlaps, `${label} ${JSON.stringify(meters.overlaps)}`).toEqual([]);
  }
}

for (const lang of ["pt-BR", "es", "en"] as const) {
  test.describe(lang, () => {
    test.beforeEach(async ({ request, page }) => {
      await resetSession(request, { difficulty: "intern", pause: true });
      await withCleanLocalStorage(page, lang);
    });

    test(`resolutions × browser zoom (${FULL ? "full matrix" : "subset"})`, async ({ browser }) => {
      test.setTimeout(FULL ? 900_000 : 240_000);
      const list = FULL ? combos : subset;
      for (const { w, h, z } of list) {
        const width = Math.round(w / z);
        const height = Math.round(h / z);
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: z });
        await context.addInitScript((l) => {
          localStorage.setItem("incidentzero.language", l);
          localStorage.setItem("incidentzero.onboarding_seen", "true");
        }, lang);
        const page = await context.newPage();
        await enterOffice(page);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        await test.step(`${w}x${h} @ ${Math.round(z * 100)}% (css ${width}x${height})`, () => check(page, `${lang} ${w}x${h}@${z}`, width));
        await context.close();
      }
    });
  });
}
