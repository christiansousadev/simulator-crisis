import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useGameStore } from "../../../store/useGameStore";
import type { Engineer } from "../../../types/game";
import RosterWalkers from "../RosterWalkers";
import { useRosterStage, type WalkerView } from "../rosterStage";
import { mountedBands, useBehaviourStage } from "./officeLife";

const view = (over: Partial<WalkerView>): WalkerView => ({
  id: "x",
  nodeId: "live-execTalkB",
  x: 25.2,
  y: 2.6,
  z: 0,
  hopMs: 0,
  facing: "right",
  heading: "ne",
  easing: "linear",
  seated: false,
  band: "east",
  place: "ambient",
  mug: false,
  ...over,
});

const engineer: Engineer = {
  id: "eng-1",
  session_id: "s",
  name: "Ada",
  assigned_service_id: "srv-auth",
  core_competency: "auth",
  stress_index: 10,
  stamina: 90,
  on_call_status: "on_duty",
  hired_at_tick: 0,
};

describe("living office view layer", () => {
  afterEach(() => {
    cleanup();
    act(() => {
      useRosterStage.setState({ walkers: [] });
      useBehaviourStage.setState({ entries: {} });
    });
  });

  it("draws the ambient cast as a separate actor kind and registers the painted band", () => {
    act(() => {
      useRosterStage.setState({ walkers: [view({ id: "ambient-exec-ceo", kind: "ambient", role: "executive" })] });
      useBehaviourStage.setState({
        entries: { "ambient-exec-ceo": { task: "ix:exec-metrics", pose: { task: "ix:exec-metrics", activity: "talk", heading: "sw" }, carry: {} } },
      });
    });
    const { container } = render(
      <svg>
        <RosterWalkers band="east" />
      </svg>
    );
    const person = container.querySelector('[data-actor="ambient-executive"]');
    expect(person).not.toBeNull();
    expect(person!.getAttribute("data-task")).toBe("ix:exec-metrics");
    expect(container.querySelector('[data-actor="engineer"]')).toBeNull();
    expect(mountedBands().has("east")).toBe(true);
  });

  it("applies the behaviour pose to a hired engineer only once they stand still", () => {
    act(() => {
      const t = useGameStore.getState().telemetry;
      useGameStore.setState({ telemetry: { ...t, engineers: [engineer], services: [], active_incidents: [] } });
      useRosterStage.setState({ walkers: [view({ id: "eng-1", kind: "engineer", nodeId: "live-huddleA", x: 10.95, y: 3.95, band: "w1", place: "desk", hopMs: 900 })] });
      useBehaviourStage.setState({ entries: { "eng-1": { task: "standup", pose: { task: "standup", activity: "listen", heading: "nw" }, carry: { mug: true } } } });
    });
    const { container, rerender } = render(
      <svg>
        <RosterWalkers band="w1" />
      </svg>
    );
    const rig = () => container.querySelector('[data-actor="engineer"] .ol-rig');
    expect(container.querySelector('[data-actor="engineer"]')!.getAttribute("data-task")).toBe("standup");
    // still walking: the heading of the walk, not the pose
    expect(rig()!.getAttribute("data-heading")).not.toBe("nw");
    act(() => useRosterStage.setState({ walkers: [view({ id: "eng-1", kind: "engineer", nodeId: "live-huddleA", x: 10.95, y: 3.95, band: "w1", place: "desk", hopMs: 0 })] }));
    rerender(
      <svg>
        <RosterWalkers band="w1" />
      </svg>
    );
    expect(rig()!.getAttribute("data-heading")).toBe("nw");
  });
});
