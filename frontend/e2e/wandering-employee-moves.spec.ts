import { expect, test } from "@playwright/test";
import { enterOffice, resetSession, withCleanLocalStorage } from "./helpers";

// regression coverage for a bug where every WanderingEmployee (the break room's two NPCs, the
// corridor patroller) stood frozen at its first waypoint for the entire session: the patrol
// interval closed over the reactive `user_happiness` value, which drifts on nearly every tick
// broadcast, so the interval was torn down and recreated before its dwellMs could ever elapse.
// WanderingEmployee's cycle uses client-side visit timers, independent of whether the
// backend simulation is ticking -- so this only needs a connected session, not an unpaused one.
test.beforeEach(async ({ page, request }) => {
  await resetSession(request, { difficulty: "intern", pause: true });
  await withCleanLocalStorage(page);
});

test("at least one ambient office employee actually walks between waypoints", async ({ page }) => {
  await enterOffice(page);

  const patrol = page.locator('g[data-actor="patrol"]').first();
  await expect(patrol).toBeAttached();
  // Local coordinates exclude camera drift and zoom. Require measurable travel and
  // an articulated knee during a walk on this very sprite, even in a paused session.
  const sample = () => patrol.evaluate((actor) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(actor).transform);
    return {
      x: matrix.e, y: matrix.f,
      gait: actor.querySelector(".ol-rig")?.getAttribute("data-gait"),
      // the articulated rig: every leg is one tapered path through hip, knee and ankle
      leg: [...actor.querySelectorAll('[data-part="pants"]')].map((p) => p.getAttribute("d")).join("|"),
    };
  });
  const start = await sample();
  await expect.poll(async () => {
    const frame = await sample();
    if (frame.gait !== "walk" || !frame.leg || frame.leg === start.leg) return 0;
    return Math.hypot(frame.x - start.x, frame.y - start.y);
  }, { timeout: 12_000, intervals: [160] }).toBeGreaterThan(8);
});
