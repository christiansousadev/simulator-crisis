import { act, cleanup, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGameStore } from "../../store/useGameStore";
import type { Engineer, Incident, Service } from "../../types/game";
import { advanceWorld, FAKE_TIMERS_WITH_CLOCK } from "../../test/advanceWorld";
import { NOTICE_MS, useAlarmNotice } from "./alarmNotice";
import PathfindingEmployee from "./PathfindingEmployee";
import type { WalkerView } from "./rosterStage";

// REGRESSION: an incident resolved before the 2.6 s "notice" beat used to cancel the timer in the
// effect cleanup without restoring the state, so the engineer stared at the rack and never typed again.

describe("useAlarmNotice (the alarm beat always ends)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const hook = (active = false) => renderHook(({ on }) => useAlarmNotice(on), { initialProps: { on: active } });

  it("does not notice an alarm that was already on at mount (loaded save)", () => {
    const { result } = hook(true);
    expect(result.current).toBe(false);
  });

  it("ends when the incident is resolved immediately", () => {
    const { result, rerender } = hook();
    rerender({ on: true });
    expect(result.current).toBe(true);
    rerender({ on: false });
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(NOTICE_MS * 2));
    expect(result.current).toBe(false);
  });

  it("ends when the incident is resolved before the beat finishes", () => {
    const { result, rerender } = hook();
    rerender({ on: true });
    act(() => vi.advanceTimersByTime(1200));
    expect(result.current).toBe(true);
    rerender({ on: false });
    expect(result.current).toBe(false);
  });

  it("ends by itself when the incident outlives the beat", () => {
    const { result, rerender } = hook();
    rerender({ on: true });
    act(() => vi.advanceTimersByTime(NOTICE_MS - 1));
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(2));
    expect(result.current).toBe(false);
    rerender({ on: false });
    expect(result.current).toBe(false);
  });

  it("starts a fresh beat for consecutive incidents", () => {
    const { result, rerender } = hook();
    rerender({ on: true });
    act(() => vi.advanceTimersByTime(500));
    rerender({ on: false });
    rerender({ on: true });
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(NOTICE_MS + 1));
    expect(result.current).toBe(false);
  });

  it("a second simultaneous alarm neither restarts nor extends the beat", () => {
    const { result, rerender } = hook();
    rerender({ on: true });
    act(() => vi.advanceTimersByTime(2000));
    rerender({ on: true });
    act(() => vi.advanceTimersByTime(700));
    expect(result.current).toBe(false);
  });

  it("clears the pending timer on unmount (fired mid-reaction)", () => {
    const { rerender, unmount } = hook();
    rerender({ on: true });
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

// ---- the same contract through the real sprite and store ----------------------------------------

const services: Service[] = ["srv-auth", "srv-payment"].map((id) => ({
  id, session_id: "s", name: id, tier: "critical", status: "healthy", latency_ms: 40, error_rate: 0, dependencies: [],
}));
const engineer = (service: string | null): Engineer => ({
  id: "eng-1", session_id: "s", name: "Ada", assigned_service_id: service, core_competency: "auth",
  stress_index: 10, stamina: 90, on_call_status: "on_duty", hired_at_tick: 0,
} as Engineer);
const incident = (service: string, id = "inc-1"): Incident => ({
  id, session_id: "s", service_id: service, severity: "P2_HIGH", title: "x", status: "active",
  triage_solved: false, mtta_seconds: 0, mttr_seconds: 0, created_tick: 1, acknowledged_tick: null,
  resolved_tick: null, root_cause: null, ticks_to_breach: 9, surcharge_per_tick: 0,
} as Incident);
const seated: WalkerView = {
  id: "eng-1", nodeId: "seat-srv-auth", x: 10, y: 10, z: 0, hopMs: 0, facing: "right", heading: "ne",
  easing: "linear", seated: true, band: "w1", place: "desk", mug: false,
};

const initial = useGameStore.getState();
function world(incidents: Incident[], eng: Engineer | null = engineer("srv-auth"), extra: Partial<ReturnType<typeof useGameStore.getState>> = {}) {
  act(() =>
    useGameStore.setState({
      ...extra,
      telemetry: { ...initial.telemetry, services, active_incidents: incidents, engineers: eng ? [eng] : [] },
    })
  );
}
const typing = (c: HTMLElement) => c.querySelector('[data-testid="worker-typing"]') !== null;

describe("PathfindingEmployee never stays frozen after an alarm", () => {
  beforeEach(() => {
    vi.useFakeTimers(FAKE_TIMERS_WITH_CLOCK);
    world([]);
  });
  afterEach(() => {
    cleanup();
    useGameStore.setState(initial, true);
    vi.useRealTimers();
  });

  const mount = () => render(<svg><PathfindingEmployee view={seated} /></svg>).container;

  it("types again right after a short incident is resolved", () => {
    const c = mount();
    expect(typing(c)).toBe(true);
    world([incident("srv-auth")]);
    expect(typing(c)).toBe(false);
    act(() => advanceWorld(400));
    world([]);
    expect(typing(c)).toBe(true);
    act(() => advanceWorld(NOTICE_MS * 2));
    expect(typing(c)).toBe(true);
  });

  it("types again after the beat even while a long incident stays open", () => {
    const c = mount();
    world([incident("srv-auth")]);
    act(() => advanceWorld(NOTICE_MS + 100));
    expect(typing(c)).toBe(true);
  });

  it("handles consecutive and simultaneous incidents", () => {
    const c = mount();
    world([incident("srv-auth")]);
    world([]);
    world([incident("srv-auth", "inc-2")]);
    expect(typing(c)).toBe(false);
    world([incident("srv-auth", "inc-2"), incident("srv-auth", "inc-3")]);
    act(() => advanceWorld(NOTICE_MS + 100));
    expect(typing(c)).toBe(true);
  });

  it("a transfer to a healthy service mid-beat restores typing", () => {
    const c = mount();
    world([incident("srv-auth")]);
    expect(typing(c)).toBe(false);
    world([incident("srv-auth")], engineer("srv-payment"));
    expect(typing(c)).toBe(true);
  });

  it("firing the engineer mid-beat unmounts cleanly", () => {
    const c = mount();
    world([incident("srv-auth")]);
    world([incident("srv-auth")], null);
    expect(c.querySelector(".cf-person")).toBeNull();
    act(() => advanceWorld(NOTICE_MS + 100));
  });

  it("pausing does not freeze the beat; a reset or a loaded save clears it", () => {
    const c = mount();
    world([incident("srv-auth")], engineer("srv-auth"), { telemetry: { ...initial.telemetry, is_running: false } } as never);
    world([incident("srv-auth")]);
    act(() => advanceWorld(NOTICE_MS + 100));
    expect(typing(c)).toBe(true);
    // new game / loaded save: the telemetry is replaced wholesale
    world([incident("srv-auth")]);
    world([]);
    expect(typing(c)).toBe(true);
  });
});
