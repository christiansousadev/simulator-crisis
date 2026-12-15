import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useGameStore } from "../../store/useGameStore";
import { useGraphicsStore } from "../../store/useGraphicsStore";
import { getDayNumber } from "../../utils/officeClock";
import ExteriorGrounds, { EXTERIOR, EXTERIOR_ITEMS, ExteriorForeground, FADE, PLAZA_Z, ROAD_Z, fadeAlpha, overFloor } from "./ExteriorGrounds";
import { ENTRANCE_ZEBRA } from "./exteriorLayout";
import { dayWeather } from "./lighting";
import { SceneOverlays } from "./lightLayers";
import { FLOOR } from "./officeGeometry";
import { CROSSING, LANES, SIGNAL_CYCLE_S, createTraffic, laneAllows, laneLateral, prewarm, rearOf, signalAt, stepTraffic, trafficBudget } from "./streetTraffic";
import { vehicleHeight, vehicleWidth, type VehicleModel } from "./vehicleModels";

function setScene({ tick = 0, reduced = false, tier = "high" as const }: { tick?: number; reduced?: boolean; tier?: "low" | "medium" | "high" | "ultra" }) {
  act(() => {
    const t = useGameStore.getState().telemetry;
    useGameStore.setState({ telemetry: { ...t, tick }, reducedMotionPref: reduced ? "on" : "off" });
    useGraphicsStore.setState({ tier });
  });
}

afterEach(() => setScene({}));

function rainyTick(): number {
  for (let t = 0; t < 3000; t++) if (dayWeather(getDayNumber(t)).rainDay) return t;
  throw new Error("no rain day");
}

describe("ExteriorGrounds", () => {
  it("renders the ground, street furniture and lights with no props", () => {
    setScene({});
    const { container } = render(
      <svg>
        <ExteriorGrounds />
        <ExteriorForeground />
      </svg>
    );
    expect(container.querySelector('[data-testid="exterior-grounds"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="exterior-foreground"]')).not.toBeNull();
    // purely decorative: never steals a click from the office
    expect(container.querySelector('[data-testid="exterior-grounds"]')?.getAttribute("pointer-events")).toBe("none");
    expect(container.querySelector('[data-testid="exterior-foreground"]')?.getAttribute("pointer-events")).toBe("none");
  });

  it("keeps the static ground free of lighting variables and moving parts", () => {
    setScene({});
    const { container } = render(
      <svg>
        <ExteriorGrounds />
        <ExteriorForeground />
      </svg>
    );
    const styled = Array.from(container.querySelectorAll("[style]")).map((el) => el.getAttribute("style") ?? "");
    expect(styled.filter((s) => s.includes("var(--"))).toEqual([]);
    expect(container.querySelector('[data-testid="exterior-vehicle"]')).toBeNull();
  });

  it("drives passing traffic only when the tier allows it and motion is not reduced", () => {
    setScene({ tier: "high" });
    const a = render(<SceneOverlays />);
    const n = a.container.querySelectorAll('[data-testid="exterior-vehicle"]').length;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(trafficBudget(48).vehicles);
    expect(a.container.querySelectorAll('[data-testid="street-walker"]').length).toBeGreaterThan(0);
    a.unmount();

    setScene({ tier: "low" });
    const b = render(<SceneOverlays />);
    expect(b.container.querySelectorAll('[data-testid="exterior-vehicle"]')).toHaveLength(0);
    b.unmount();

    setScene({ tier: "ultra", reduced: true });
    const c = render(<SceneOverlays />);
    expect(c.container.querySelectorAll('[data-testid="exterior-vehicle"]')).toHaveLength(0);
    expect(c.container.querySelectorAll('[data-testid="street-walker"]')).toHaveLength(0);
  });

  it("mounts the wet-street layer only on a rain day with a weather-capable tier", () => {
    const tick = rainyTick();
    setScene({ tick, tier: "high" });
    const a = render(<SceneOverlays />);
    expect(a.container.querySelector('[data-testid="exterior-rain"]')).not.toBeNull();
    expect(a.container.querySelector('[data-testid="exterior-wet-reflections"]')).not.toBeNull();
    a.unmount();
    setScene({ tick, tier: "medium" });
    const b = render(<SceneOverlays />);
    expect(b.container.querySelector('[data-testid="exterior-rain"]')).toBeNull();
    b.unmount();
    setScene({ tick: 0, tier: "ultra" });
    const c = render(<SceneOverlays />);
    expect(c.container.querySelector('[data-testid="exterior-rain"]')).toBeNull();
  });
});

describe("exterior layout rules", () => {
  it("keeps the foreground street furniture low (under half a person)", () => {
    for (const item of EXTERIOR_ITEMS.front) expect(item.top).toBeLessThanOrEqual(0.55);
  });

  it("never lets anything in front of the building rise over the office floor on screen", () => {
    const inFront = [...EXTERIOR_ITEMS.parked, ...EXTERIOR_ITEMS.far, ...EXTERIOR_ITEMS.front].filter((i) => i.x > FLOOR.maxX || i.y > FLOOR.maxY);
    expect(inFront.length).toBeGreaterThan(20);
    for (const item of inFront) expect(overFloor(item.x, item.y, PLAZA_Z + item.top)).toBe(false);
  });

  it("only lets a model drive in a lane where its roof can never cover the office floor", () => {
    const models: VehicleModel[] = ["hatchback", "sedan", "suv", "van", "utility", "bus", "motorcycle"];
    for (const lane of LANES) {
      for (const m of models) {
        if (!laneAllows(lane, m)) continue;
        const near = laneLateral(lane, m) + vehicleWidth(m);
        for (let s = -14; s <= 64; s += 1) {
          const [x, y] = lane.axis === "x" ? [s, near] : [near, s];
          expect(overFloor(x, y, ROAD_Z + vehicleHeight(m)), `${m} in ${lane.id}`).toBe(false);
        }
      }
    }
    // every lane takes ordinary cars; the bus only fits the far lanes
    for (const lane of LANES) expect(laneAllows(lane, "sedan")).toBe(true);
    expect(LANES.some((l) => laneAllows(l, "bus"))).toBe(true);
  });

  it("fades the ground out behind the building and keeps it solid around and in front of it", () => {
    expect(fadeAlpha(FLOOR.maxX, FLOOR.maxY + 6)).toBe(1);
    expect(fadeAlpha(FLOOR.minX - 1, 7)).toBe(1);
    expect(fadeAlpha(FLOOR.minX - FADE.end - 1, 7)).toBe(0);
    expect(fadeAlpha(14, FLOOR.minY - FADE.end - 1)).toBe(0);
    const mid = fadeAlpha(14, FLOOR.minY - (FADE.start + FADE.end) / 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});

describe("street traffic simulation", () => {
  it("never shows green or amber to both streets at once", () => {
    for (let t = 0; t < SIGNAL_CYCLE_S * 2; t += 0.1) {
      const x = signalAt("x", t);
      const y = signalAt("y", t);
      expect(x === "red" || y === "red", `t=${t.toFixed(1)}`).toBe(true);
    }
  });

  it("is deterministic for a seed", () => {
    const a = createTraffic({ vehicles: 8, walkers: 4 });
    const b = createTraffic({ vehicles: 8, walkers: 4 });
    prewarm(a, 90);
    prewarm(b, 90);
    expect(a.vehicles.map((v) => [v.active, v.model, v.p.toFixed(3)])).toEqual(b.vehicles.map((v) => [v.active, v.model, v.p.toFixed(3)]));
  });

  it("keeps natural spacing, never puts two streets in the intersection and uses varied speeds and models", () => {
    const sim = createTraffic({ vehicles: 10, walkers: 6 });
    const models = new Set<string>();
    const cruise = new Set<string>();
    let stoppedAtSignal = 0;
    const [ix0, ix1] = [EXTERIOR.eastCurb, EXTERIOR.eastFarCurb];
    const [iy0, iy1] = [EXTERIOR.southCurb, EXTERIOR.southFarCurb];
    for (let i = 0; i < 6000; i++) {
      stepTraffic(sim, 0.1);
      const active = sim.vehicles.filter((v) => v.active);
      for (const v of active) {
        models.add(v.model);
        cruise.add(v.v0.toFixed(2));
      }
      // same lane: never overlapping, followers keep a gap
      for (const v of active) {
        for (const w of active) {
          if (v === w || v.lane !== w.lane) continue;
          const dir = LANES[v.lane].dir;
          if ((w.p - v.p) * dir > 0) expect((rearOf(w) - v.p) * dir).toBeGreaterThan(0.2);
        }
      }
      // the intersection box holds one street at a time
      const inBox = (axis: "x" | "y") =>
        active.some((v) => {
          const lane = LANES[v.lane];
          if (lane.axis !== axis) return false;
          const lo = Math.min(v.p, rearOf(v));
          const hi = Math.max(v.p, rearOf(v));
          return axis === "x" ? hi > ix0 && lo < ix1 : hi > iy0 && lo < iy1;
        });
      expect(inBox("x") && inBox("y"), `t=${sim.t.toFixed(1)}`).toBe(false);
      stoppedAtSignal += active.filter((v) => v.v < 0.05 && signalAt(LANES[v.lane].axis, sim.t) !== "green").length;
    }
    expect(models.size).toBeGreaterThanOrEqual(5);
    expect(cruise.size).toBeGreaterThan(10);
    expect(stoppedAtSignal).toBeGreaterThan(0);
  });

  it("stops the traffic for a pedestrian crossing at the entrance zebra", () => {
    const sim = createTraffic({ vehicles: 10, walkers: 6 });
    let crossed = false;
    let carsWaited = false;
    for (let i = 0; i < 8000 && !(crossed && carsWaited); i++) {
      stepTraffic(sim, 0.1);
      for (const w of sim.walkers) {
        if (!w.active || w.path >= 0 || w.state !== "cross") continue;
        crossed = true;
        // nobody drives over the zebra while someone is on it
        for (const v of sim.vehicles) {
          if (!v.active || LANES[v.lane].axis !== "x") continue;
          const lo = Math.min(v.p, rearOf(v));
          const hi = Math.max(v.p, rearOf(v));
          const onZebra = hi > ENTRANCE_ZEBRA[0] && lo < ENTRANCE_ZEBRA[1];
          const walkerOnRoad = w.s > EXTERIOR.southCurb && w.s < EXTERIOR.southFarCurb;
          if (walkerOnRoad) expect(onZebra && v.v > 0.5).toBe(false);
          if (v.v < 0.05 && Math.abs((ENTRANCE_ZEBRA[0] + ENTRANCE_ZEBRA[1]) / 2 - v.p) < 4) carsWaited = true;
        }
      }
    }
    expect(crossed).toBe(true);
    expect(CROSSING.x).toBeGreaterThan(ENTRANCE_ZEBRA[0]);
    expect(CROSSING.x).toBeLessThan(ENTRANCE_ZEBRA[1]);
  });
});
