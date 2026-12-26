import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../services/api";
import { useFlowStore } from "../store/useFlowStore";
import { useGameStore } from "../store/useGameStore";
import { launchSupportMode } from "./supportLaunch";

const initial = useGameStore.getState().telemetry;
const door = vi.fn();
let stop = () => {};

beforeEach(() => {
  door.mockClear();
  stop = useFlowStore.subscribe((s) => { if (s.deploying) door(s.deploying.label); });
  vi.spyOn(api, "startMode").mockRejectedValue(Object.assign(new ApiError("busy", 409), { code: "active_session", params: { run_id: "r1", tick: 4 } }));
});
afterEach(() => {
  stop();
  vi.restoreAllMocks();
  useGameStore.setState({ telemetry: initial });
});

const go = (replaceRunId?: string) => launchSupportMode({ modeId: "help_desk", difficulty: "standard", label: "Help Desk", replaceRunId });

describe("the door of a new shift", () => {
  it("stays open while the player still has to agree to replace a game", async () => {
    useGameStore.setState({ telemetry: { ...initial, support: null, tick: 4, status: "active" as typeof initial.status } });
    expect(await go()).toMatchObject({ kind: "conflict", runId: "r1", tick: 4 });
    expect(door).not.toHaveBeenCalled();
  });

  it("closes once the player agreed, or when nothing is in progress", async () => {
    useGameStore.setState({ telemetry: { ...initial, support: null, tick: 4, status: "active" as typeof initial.status } });
    await go("r1");
    expect(door).toHaveBeenCalledWith("Help Desk");
    door.mockClear();
    useGameStore.setState({ telemetry: { ...initial, support: null, tick: 0 } });
    await go();
    expect(door).toHaveBeenCalledWith("Help Desk");
    expect(useFlowStore.getState().deploying).toBeNull();
  });
});
