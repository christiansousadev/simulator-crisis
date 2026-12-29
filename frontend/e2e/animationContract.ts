import type { Locator, Page } from "@playwright/test";

// STABLE ANIMATION CONTRACT shared by the dev (e2e/) and production (production/) suites.
// It measures a character's motion through `window.__IZ_ACTORS__` (actorRegistry.probeActors): root
// position, leg joints, foot planting and update count, in world terms. It never depends on how the
// figure's SVG is structured (the previous production spec read `.ol-leg-l path`, which vanished when
// the figure was rebuilt and silently produced "0 poses"). As an independent rendering check it also
// fingerprints every path geometry inside the person's group, whatever those paths are called.

export interface MotionSample {
  frames: number;
  // distinct on-screen root transforms (what the player sees moving)
  positions: number;
  // distinct leg articulations (knee/ankle joints) reported by the rig
  poses: number;
  // distinct rendered geometries of the whole figure
  renders: number;
  // grid distance travelled by the root
  travel: number;
  // animation updates the rig received during the sample
  updates: number;
  states: string[];
  median: number;
  p95: number;
}

export async function sampleActorMotion(page: Page, actor: Locator, kind: string, durationMs: number): Promise<MotionSample> {
  return actor.evaluate(
    (element, { ms, kind }) =>
      new Promise<MotionSample>((resolve) => {
        type Probe = { x: number; y: number; legs: number[]; state: string; updates: number };
        const probeAll = (window as unknown as { __IZ_ACTORS__?: (k?: string) => Probe[] }).__IZ_ACTORS__;
        const probe = () => probeAll?.(kind)?.[0] ?? null;
        const positions = new Set<string>();
        const poses = new Set<string>();
        const renders = new Set<string>();
        const states = new Set<string>();
        const times: number[] = [];
        const first = probe();
        let last = first;
        let travel = 0;
        const start = performance.now();
        let previous = start;
        const step = () => {
          const now = performance.now();
          positions.add(getComputedStyle(element).transform);
          let fingerprint = 0;
          element.querySelectorAll("path").forEach((p) => {
            const d = p.getAttribute("d") ?? "";
            for (let i = 0; i < d.length; i += 7) fingerprint = (fingerprint * 31 + d.charCodeAt(i)) | 0;
          });
          renders.add(String(fingerprint));
          const p = probe();
          if (p) {
            poses.add(p.legs.join(","));
            states.add(p.state);
            if (last) travel += Math.hypot(p.x - last.x, p.y - last.y);
            last = p;
          }
          times.push(now - previous);
          previous = now;
          if (now - start < ms) requestAnimationFrame(step);
          else {
            times.sort((a, b) => a - b);
            resolve({
              frames: times.length,
              positions: positions.size,
              poses: poses.size,
              renders: renders.size,
              travel: Math.round(travel * 100) / 100,
              updates: first && last ? last.updates - first.updates : 0,
              states: [...states],
              median: Math.round(times[Math.floor(times.length / 2)]),
              p95: Math.round(times[Math.floor(times.length * 0.95)]),
            });
          }
        };
        requestAnimationFrame(step);
      }),
    { ms: durationMs, kind }
  );
}
