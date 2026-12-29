import { expect, test } from "@playwright/test";
import { sampleActorMotion } from "./animationContract";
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
  // Stable contract (animationContract.ts): world-space travel, articulated knees/ankles and a
  // redrawn figure on this very sprite, even in a paused session — no selector into the figure markup.
  await expect.poll(async () => {
    const m = await sampleActorMotion(page, patrol, "patrol", 1_500);
    return m.states.includes("walk") && m.poses > 3 && m.renders > 3 ? m.travel : 0;
  }, { timeout: 14_000, intervals: [100] }).toBeGreaterThan(0.3);
});
