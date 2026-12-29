import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useGameStore } from "../../store/useGameStore";
import type { Service } from "../../types/game";
import CafeLounge from "./CafeLounge";
import ExecutiveSuite from "./ExecutiveSuite";
import { EAST_WING_DOOR, EastWingPartition } from "./GlassWall";
import HuddleSpace from "./HuddleSpace";
import NocRoom, { nocStage } from "./NocRoom";
import { EAST_WING_X, walkBlockers } from "./officeGeometry";

const svc = (id: string, status: Service["status"] = "healthy"): Service => ({
  id,
  session_id: "s",
  name: id,
  tier: "critical",
  status,
  latency_ms: 40,
  error_rate: 0,
  dependencies: [],
});

const initial = useGameStore.getState();

function setWorld({ upgrades = [] as string[], engineers = 0, services = [svc("srv-auth")] } = {}) {
  const telemetry = useGameStore.getState().telemetry;
  useGameStore.setState({
    telemetry: {
      ...telemetry,
      services,
      purchased_upgrades: upgrades,
      engineers: Array.from({ length: engineers }, (_, i) => ({ id: `e${i}`, assigned_service_id: null })) as unknown as typeof telemetry.engineers,
    },
  });
}

beforeEach(() => setWorld());
afterEach(() => {
  cleanup();
  useGameStore.setState(initial, true);
});

const inSvg = (node: JSX.Element) => render(<svg>{node}</svg>);

describe("network operations centre fit-out", () => {
  it("derives its stage from the monitoring upgrades", () => {
    expect(nocStage([])).toBe("construction");
    expect(nocStage(["apm_tracing"])).toBe("operational");
    expect(nocStage(["apm_tracing", "predictive_anomaly_detection"])).toBe("full");
  });

  it("is a taped-out construction site until APM is bought, then gets the live wall and the console", () => {
    const { getByTestId, queryByTestId } = inSvg(<NocRoom />);
    expect(getByTestId("noc-room")).toHaveAttribute("data-stage", "construction");
    expect(queryByTestId("noc-construction")).not.toBeNull();
    expect(queryByTestId("noc-wall-live")).toBeNull();

    act(() => setWorld({ upgrades: ["apm_tracing"] }));
    expect(queryByTestId("noc-construction")).toBeNull();
    expect(queryByTestId("noc-wall-live")).not.toBeNull();
    expect(queryByTestId("noc-crisis-table")).toBeNull();

    act(() => setWorld({ upgrades: ["apm_tracing", "predictive_anomaly_detection"] }));
    expect(queryByTestId("noc-wall-full")).not.toBeNull();
    expect(queryByTestId("noc-crisis-table")).not.toBeNull();
  });

  it("shows each service's live status on the video wall tiles", () => {
    setWorld({ upgrades: ["apm_tracing"], services: [svc("srv-auth", "down"), svc("srv-payment")] });
    const { getByTestId } = inSvg(<NocRoom />);
    const wall = getByTestId("noc-wall-live");
    expect(wall.querySelector('rect[fill="#ef4444"]')).not.toBeNull();
    expect(wall.textContent).toContain("SRV-AUTH");
  });
});

describe("company growth in the east wing", () => {
  it("fills the trophy cabinet as upgrades are bought and people are hired", () => {
    const { getByTestId } = inSvg(<ExecutiveSuite />);
    const before = Number(getByTestId("executive-suite").getAttribute("data-awards"));
    act(() => setWorld({ upgrades: ["apm_tracing", "espresso_machine"], engineers: 4 }));
    expect(Number(getByTestId("executive-suite").getAttribute("data-awards"))).toBeGreaterThan(before);
  });

  it("adds bean bags and then the arcade to the cafe as the team grows", () => {
    const { queryByTestId } = inSvg(<CafeLounge />);
    expect(queryByTestId("cafe-beanbags")).toBeNull();
    expect(queryByTestId("cafe-arcade")).toBeNull();
    act(() => setWorld({ engineers: 3 }));
    expect(queryByTestId("cafe-beanbags")).not.toBeNull();
    expect(queryByTestId("cafe-arcade")).toBeNull();
    act(() => setWorld({ engineers: 6 }));
    expect(queryByTestId("cafe-arcade")).not.toBeNull();
  });

  it("upgrades the cafe espresso machine with the espresso upgrade", () => {
    const { container, rerender } = inSvg(<CafeLounge />);
    const drip = container.innerHTML;
    act(() => setWorld({ upgrades: ["espresso_machine"] }));
    rerender(<svg><CafeLounge /></svg>);
    expect(container.innerHTML).not.toEqual(drip);
  });

  it("puts more tickets on the huddle planning wall as the team grows", () => {
    const { getByTestId } = inSvg(<HuddleSpace />);
    const notes = Number(getByTestId("huddle-space").getAttribute("data-notes"));
    act(() => setWorld({ engineers: 5 }));
    expect(Number(getByTestId("huddle-space").getAttribute("data-notes"))).toBeGreaterThan(notes);
  });
});

describe("east wing partition", () => {
  it("renders the glass partition and keeps the main hallway doorway walkable", () => {
    const { getByTestId } = inSvg(<EastWingPartition />);
    expect(getByTestId("east-wing-partition")).not.toBeNull();
    const partition = walkBlockers().filter((r) => r.label.startsWith("east-partition"));
    expect(partition.length).toBe(2);
    // a point on the main hallway (y 8.4) right at the partition line is free; just north of the door it is blocked
    const blocked = (x: number, y: number) => partition.some((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
    expect(blocked(EAST_WING_X, 8.4)).toBe(false);
    expect(blocked(EAST_WING_X, EAST_WING_DOOR.from - 0.5)).toBe(true);
    expect(blocked(EAST_WING_X, EAST_WING_DOOR.to + 0.5)).toBe(true);
  });
});

describe("interior finishing (phase 11)", () => {
  it("translates every interior label in all three languages", async () => {
    const { interiorStrings } = await import("../../i18n/interiorStrings");
    const en = interiorStrings("en");
    for (const lang of ["pt-BR", "es"] as const) {
      const other = interiorStrings(lang);
      expect(Object.keys(other).sort()).toEqual(Object.keys(en).sort());
      for (const value of Object.values(other)) expect(value.length).toBeGreaterThan(0);
    }
  });

  it("signs the café door and keeps slice-of-life props off the economy tier", async () => {
    const { useGraphicsStore } = await import("../../store/useGraphicsStore");
    const prev = useGraphicsStore.getState().tier;
    act(() => useGraphicsStore.setState({ tier: "high" }));
    const { container, queryByTestId, unmount } = inSvg(<CafeLounge />);
    expect(container.querySelector(".iz-plaque")?.textContent).toContain("CAFÉ");
    expect(queryByTestId("cafe-dog")).not.toBeNull();
    unmount();
    act(() => useGraphicsStore.setState({ tier: "low" }));
    expect(inSvg(<CafeLounge />).queryByTestId("cafe-dog")).toBeNull();
    act(() => useGraphicsStore.setState({ tier: prev }));
  });
});
