import { expect, test, type Page } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";
import { enterOffice, resetSession, withCleanLocalStorage } from "./helpers";
import { probeTopbarMeters } from "./layoutProbe";

test.beforeEach(async ({ page, request, locale }) => {
  await resetSession(request, { difficulty: "intern", pause: true });
  await withCleanLocalStorage(page, locale === "pt-BR" ? "pt-BR" : locale?.startsWith("es") ? "es" : "en");
});

async function checkHeader(page: Page) {
  const layout = await page.evaluate(() => {
    const header = document.querySelector("header")!;
    const groups = Array.from(header.children).map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, overflow: el.scrollWidth - el.clientWidth };
    });
    return { groups, headerOverflow: header.scrollWidth - header.clientWidth, pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  expect(layout.headerOverflow).toBeLessThanOrEqual(0);
  expect(layout.pageOverflow).toBeLessThanOrEqual(0);
  for (const group of layout.groups) expect(group.overflow, JSON.stringify(layout.groups)).toBeLessThanOrEqual(0);
  for (let i = 1; i < layout.groups.length; i++) expect(layout.groups[i].left).toBeGreaterThanOrEqual(layout.groups[i - 1].right - 0.5);
  await expect(page.locator('[data-tour="topbar-kpis"]')).toBeVisible();
  // INNER ELEMENTS (audit 4.5): the outer groups used to pass while the error-budget percentage and
  // label spilled 2–12 px into the cash counter. Every icon, label, value, bar and badge of every
  // meter must stay inside its meter, never touch another meter's parts, and never be clipped.
  const meters = await probeTopbarMeters(page);
  expect(meters.meters).toBeGreaterThanOrEqual(3);
  expect(meters.leaks, JSON.stringify(meters.leaks)).toEqual([]);
  expect(meters.overlaps, JSON.stringify(meters.overlaps)).toEqual([]);
  expect(meters.clipped, JSON.stringify(meters.clipped)).toEqual([]);
}

// toggles the feature freeze in the live store (the badge replaces the bar in the same slot)
async function setFreeze(page: Page, frozen: boolean) {
  await page.evaluate((f) => {
    const store = (window as unknown as { __GAME_STORE__: { getState: () => { telemetry: object }; setState: (s: object) => void } }).__GAME_STORE__;
    store.setState({ telemetry: { ...store.getState().telemetry, feature_freeze_active: f, error_budget_remaining_ratio: f ? 0 : 1, sla_percentage: f ? 61.5 : 100 } });
  }, frozen);
  await expect(page.locator('[data-part="freeze-badge"]')).toHaveCount(frozen ? 1 : 0);
  // Measure the settled header after React commits the new badge and starts its feedback.
  await page.locator("header").evaluate(async (header) => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const feedback = header.getAnimations({ subtree: true })
      .filter((animation) => animation.effect?.getTiming().iterations !== Infinity);
    await Promise.all(feedback.map((animation) => animation.finished.catch(() => undefined)));
  });
}

// the HUD must keep every critical meter on screen at common laptop sizes: nothing may overflow its
// container and the three header groups must never overlap each other
for (const size of [
  { width: 1280, height: 800 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1600, height: 900 },
]) {
  test(`topbar groups neither overflow nor overlap at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await enterOffice(page);
    await checkHeader(page);
  });
}

test("service map toggle swaps the stage and lists every service", async ({ page }) => {
  await enterOffice(page);
  await page.getByRole("button", { name: "Service map" }).click();
  await expect(page.getByRole("group", { name: "Service dependency map" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Auth/i }).first()).toBeVisible();
  await page.getByRole("button", { name: "Office view" }).click();
  await expect(page.locator('[data-tour="office-canvas"]')).toBeVisible();
});

test("pinning a dock tab shows it beside the next tab", async ({ page }) => {
  await enterOffice(page);
  await page.getByRole("button", { name: "Pin this tab beside the next one" }).click();
  await page.getByRole("button", { name: /Operational Directives/i }).first().click();
  await expect(page.getByRole("button", { name: "Unpin split view" })).toBeVisible();
});

test("the help button opens the flight academy and a module starts its own tutorial", async ({ page }) => {
  await enterOffice(page);
  await page.getByRole("button", { name: "Help & Tutorial" }).click();
  const academy = page.getByRole("dialog", { name: "SRE Flight Academy" });
  await expect(academy).toBeVisible();
  await academy.getByRole("button", { name: /Start: Module 3/ }).click();
  // module 3 opens on its own first step, counted within the module (governance, CAB, war room)
  const coach = page.getByRole("dialog", { name: "Keep the SLA alive" });
  await expect(coach).toBeVisible();
  await expect(coach.getByText("Step 1 of 3")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(coach).toBeHidden();
});

test("the glossary opens from the academy and filters as you type", async ({ page }) => {
  await enterOffice(page);
  await page.getByRole("button", { name: "Help & Tutorial" }).click();
  await page.getByRole("button", { name: "Open the glossary" }).click();
  const glossary = page.getByRole("dialog", { name: "Operations Glossary" });
  await expect(glossary).toBeVisible();
  await glossary.getByRole("searchbox").fill("circuit");
  await expect(glossary.getByText("Circuit Breaker")).toBeVisible();
  await expect(glossary.getByText("MTTA (Mean Time To Acknowledge)")).toHaveCount(0);
  await glossary.getByRole("searchbox").fill("zzzz");
  await expect(glossary.getByText("No term matches that search.")).toBeVisible();
});

test("the war room tab opens on W and the canvas owns touch gestures", async ({ page }) => {
  await enterOffice(page);
  await page.keyboard.press("w");
  await expect(page.getByRole("region", { name: "War Room" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Public status page" })).toBeVisible();
  const touchAction = await page.locator('[data-tour="office-canvas"]').evaluate((el) => getComputedStyle(el).touchAction);
  expect(touchAction).toBe("none");
});

test("the rack radial menu offers a quick acknowledge and an emergency throttle", async ({ page, request }) => {
  const incident = await request.post(`${BACKEND_URL}/api/tutorial/incident`);
  expect(incident.ok()).toBeTruthy();
  await enterOffice(page);
  // the camera glides back from the title framing: a forced click must wait until the rack stands still
  const rack = page.locator('[data-rack-service-id="srv-notify"]').first();
  let last = "";
  await expect.poll(async () => {
    const box = JSON.stringify(await rack.boundingBox());
    const still = box === last;
    last = box;
    return still;
  }, { intervals: [250] }).toBe(true);
  await rack.click({ force: true });
  const ack = page.getByRole("button", { name: "ACK NOW" });
  await expect(ack).toBeVisible();
  await expect(page.getByRole("button", { name: "THROTTLE" })).toBeVisible();
  await ack.dispatchEvent("click");
  await expect
    .poll(async () => {
      const state = await (await request.get(`${BACKEND_URL}/api/session/state`)).json();
      return (state.active_incidents as Array<{ status: string }>)[0]?.status;
    })
    .toBe("acknowledged");
});
// Test live resizing through every change of HUD density, including the expanded meters.
for (const locale of ["pt-BR", "en-US", "es-ES"]) {
  test.describe(locale, () => {
    test.use({ locale });
    test("header stays readable at desktop breakpoints", async ({ page }) => {
      test.setTimeout(150_000);
      await page.goto("/");
      await page.getByTestId("title-primary").click();
      await page.getByTestId("title-screen").waitFor({ state: "detached" });
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("header")).toContainText(locale === "pt-BR" ? "Dia 1" : locale === "es-ES" ? "Día 1" : "Day 1");
      for (const width of [1280, 1366, 1400, 1440, 1536, 1600, 1720, 1800, 1920, 2160, 2560, 1440]) {
        await test.step(String(width) + "px", async () => {
          await page.setViewportSize({ width, height: 900 });
          await expect(page.locator("header [data-kpi]")).toHaveCount(width >= 2160 ? 6 : 3);
          for (const frozen of [false, true]) {
            await setFreeze(page, frozen);
            await checkHeader(page);
          }
          await setFreeze(page, false);
        });
      }
    });
  });
}
