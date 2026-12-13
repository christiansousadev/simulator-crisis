import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useGameStore } from "../../store/useGameStore";
import { useGraphicsStore } from "../../store/useGraphicsStore";
import { getDayNumber } from "../../utils/officeClock";
import ExteriorGrounds, {
  EXTERIOR_ITEMS,
  ExteriorForeground,
  FADE,
  PLAZA_Z,
  TRAFFIC_CYCLE_S,
  VEHICLES,
  fadeAlpha,
  intersectionWindow,
  overFloor,
} from "./ExteriorGrounds";
import { dayWeather } from "./lighting";
import { FLOOR } from "./officeGeometry";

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

  it("drives passing traffic only when the tier allows it and motion is not reduced", () => {
    setScene({ tier: "high" });
    const a = render(
      <svg>
        <ExteriorGrounds />
      </svg>
    );
    expect(a.container.querySelectorAll('[data-testid="exterior-vehicle"]')).toHaveLength(VEHICLES.length);
    a.unmount();

    setScene({ tier: "low" });
    const b = render(
      <svg>
        <ExteriorGrounds />
      </svg>
    );
    expect(b.container.querySelectorAll('[data-testid="exterior-vehicle"]')).toHaveLength(0);
    b.unmount();

    setScene({ tier: "ultra", reduced: true });
    const c = render(
      <svg>
        <ExteriorGrounds />
      </svg>
    );
    expect(c.container.querySelectorAll('[data-testid="exterior-vehicle"]')).toHaveLength(0);
  });

  it("mounts the wet-street layer only on a rain day with a weather-capable tier", () => {
    const tick = rainyTick();
    setScene({ tick, tier: "high" });
    const a = render(
      <svg>
        <ExteriorGrounds />
      </svg>
    );
    expect(a.container.querySelector('[data-testid="exterior-rain"]')).not.toBeNull();
    a.unmount();
    setScene({ tick, tier: "medium" });
    const b = render(
      <svg>
        <ExteriorGrounds />
      </svg>
    );
    expect(b.container.querySelector('[data-testid="exterior-rain"]')).toBeNull();
    b.unmount();
    setScene({ tick: 0, tier: "ultra" });
    const c = render(
      <svg>
        <ExteriorGrounds />
      </svg>
    );
    expect(c.container.querySelector('[data-testid="exterior-rain"]')).toBeNull();
  });
});

describe("exterior layout rules", () => {
  it("keeps the foreground street furniture low (under half a person)", () => {
    for (const item of EXTERIOR_ITEMS.front) expect(item.top).toBeLessThanOrEqual(0.55);
  });

  it("never lets anything in front of the building rise over the office floor on screen", () => {
    const inFront = [...EXTERIOR_ITEMS.parked, ...EXTERIOR_ITEMS.far, ...EXTERIOR_ITEMS.front].filter(
      (i) => i.x > FLOOR.maxX || i.y > FLOOR.maxY
    );
    expect(inFront.length).toBeGreaterThan(20);
    for (const item of inFront) expect(overFloor(item.x, item.y, PLAZA_Z + item.top)).toBe(false);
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

  it("schedules crossing traffic so two cars never share the intersection", () => {
    const wrap = ([a, b]: [number, number]): Array<[number, number]> => {
      const s = ((a % TRAFFIC_CYCLE_S) + TRAFFIC_CYCLE_S) % TRAFFIC_CYCLE_S;
      const e = s + (b - a);
      return e > TRAFFIC_CYCLE_S ? [[s, TRAFFIC_CYCLE_S], [0, e - TRAFFIC_CYCLE_S]] : [[s, e]];
    };
    const overlaps = (p: Array<[number, number]>, q: Array<[number, number]>) =>
      p.some(([a, b]) => q.some(([c, d]) => a < d && c < b));
    for (const v of VEHICLES) {
      for (const w of VEHICLES) {
        if (v.axis === w.axis) continue;
        expect(overlaps(wrap(intersectionWindow(v)), wrap(intersectionWindow(w))), `${v.id} vs ${w.id}`).toBe(false);
      }
    }
  });
});
