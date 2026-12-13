import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ImpactFlash from "../common/ImpactFlash";
import { shouldShake, SHAKE_COOLDOWN_MS, useSceneShake } from "../../hooks/useSceneShake";
import { useGameStore } from "../../store/useGameStore";
import type { Service } from "../../types/game";
import { useRef } from "react";
import OfficeWorker from "./OfficeWorker";
import PixelBurst from "./PixelBurst";
import { hopEasing, RosterChoreographer, WalkerView } from "./rosterStage";
import ServerRack from "./ServerRack";
import { __clockClientCount, __stepClockForTests } from "./characters/animationClock";
import { FAKE_TIMERS_WITH_CLOCK } from "../../test/advanceWorld";
import { buildGraph, frontHeading, headingForMove, isBackHeading } from "./waypointGraph";
import { footAt, strideLength, travelProgress, gaitFor, headingFromDelta, panicVariantFor, seedOf, startleWaveMs } from "./workerRig";

const Worker = (props: Parameters<typeof OfficeWorker>[0]) => (
  <svg>
    <OfficeWorker {...props} />
  </svg>
);

beforeEach(() => {
  useGameStore.setState({ reducedMotionPref: "off", runAnimations: [] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("gait timing: one --step clock derived from speed", () => {
  it("walks at 1.5 tiles/s and lengthens the stride at 3.2 tiles/s", () => {
    expect(gaitFor(1.5, 1000)).toEqual({ gait: "walk", stepS: 0.467 });
    expect(gaitFor(3.2, 1000)).toEqual({ gait: "run", stepS: 0.288 });
  });

  it("covers one stride per cycle, so a slower walk takes longer steps in time, clamped to sane bounds", () => {
    expect(gaitFor(1, 1000).stepS).toBe(0.7);
    expect(gaitFor(0.1, 1000).stepS).toBe(0.85);
    expect(gaitFor(20, 1000).stepS).toBe(0.16);
    expect(gaitFor(0, 1000)).toEqual({ gait: "walk", stepS: 0.33 });
  });
});

describe("ground contact", () => {
  it.each(["walk", "run"] as const)("keeps each planted shoe still in world coordinates at %s speed", (gait) => {
    const world = footAt(0, gait).along;
    for (let i = 0; i <= 34; ++i) {
      const phase = i / 100;
      const foot = footAt(phase, gait);
      expect(foot.support).toBe(true);
      expect(foot.height).toBe(0);
      expect(phase * strideLength(gait) + foot.along).toBeCloseTo(world);
    }
    expect(footAt(1, gait)).toEqual(footAt(0, gait));
  });

  it("distinguishes double support in a walk from flight in a run", () => {
    expect([0.02, 0.52].every((u) => footAt(u, "walk").support)).toBe(true);
    expect([0.45, 0.95].every((u) => footAt(u, "run").height > 0)).toBe(true);
  });

  it.each(["ease-in", "linear", "ease-out", "ease-in-out"] as const)("travels monotonically from rest to the endpoint for %s", (easing) => {
    const positions = Array.from({ length: 101 }, (_, i) => travelProgress(i / 100, easing));
    expect(positions[0]).toBe(0);
    expect(positions[100]).toBe(1);
    expect(positions.slice(1).every((p, i) => p > positions[i])).toBe(true);
  });
});

describe("four isometric headings", () => {
  it("n* walks away from the camera, s* toward it, and e/w always matches the facing", () => {
    expect(headingForMove({ x: 5, y: 5 }, { x: 4, y: 4 }, "right")).toBe("ne");
    expect(headingForMove({ x: 5, y: 5 }, { x: 4, y: 4 }, "left")).toBe("nw");
    expect(headingForMove({ x: 4, y: 4 }, { x: 5, y: 5 }, "right")).toBe("se");
    expect(headingForMove({ x: 4, y: 4 }, { x: 5, y: 5 }, "left")).toBe("sw");
    // no depth change keeps the north/south half of the previous heading
    expect(headingForMove({ x: 4, y: 5 }, { x: 5, y: 4 }, "right", "nw")).toBe("ne");
  });

  it("free sprites derive the heading from their grid delta", () => {
    expect(headingFromDelta(-1, 0, "se")).toBe("nw");
    expect(headingFromDelta(0, -1, "se")).toBe("ne");
    expect(headingFromDelta(1, 0, "nw")).toBe("se");
    expect(headingFromDelta(0, 0, "nw")).toBe("nw");
  });

  it("front headings for a sprite standing still", () => {
    expect(frontHeading("left")).toBe("sw");
    expect(frontHeading("right")).toBe("se");
    expect(isBackHeading("ne") && isBackHeading("nw")).toBe(true);
    expect(isBackHeading("se") || isBackHeading("sw")).toBe(false);
  });
});

describe("RosterChoreographer heading + easing contract", () => {
  beforeEach(() => vi.useFakeTimers());

  // a → b → c walks away from the camera, c → d turns back toward it and sits down facing left
  const graph = buildGraph(
    [
      { id: "a", x: 5, y: 5, face: "right" },
      { id: "b", x: 4, y: 4 },
      { id: "c", x: 3, y: 3 },
      { id: "d", x: 3, y: 4, face: "left", seat: true },
    ],
    [
      ["a", "b"],
      ["b", "c"],
      ["c", "d"],
    ]
  );

  it("publishes n* headings walking away, s* coming back, eases in and out of the route, and faces front once seated", () => {
    let views: WalkerView[] = [];
    const stage = new RosterChoreographer(graph, { publish: (v) => (views = v), checkIn: () => undefined });
    const tgt = (nodeId: string) => ({ id: "e1", nodeId, place: "desk" as const, mug: false, fresh: false });
    stage.sync([tgt("a")], { instant: false });
    expect(views[0]).toMatchObject({ heading: "se", easing: "linear" });

    stage.sync([tgt("d")], { instant: false });
    const seen: Array<Pick<WalkerView, "nodeId" | "heading" | "easing" | "seated">> = [];
    const record = () => {
      const v = views[0];
      const last = seen[seen.length - 1];
      if (!last || last.nodeId !== v.nodeId || last.seated !== v.seated) seen.push({ nodeId: v.nodeId, heading: v.heading, easing: v.easing, seated: v.seated });
    };
    for (let i = 0; i < 80; i++) {
      act(() => {
        vi.advanceTimersByTime(100);
      });
      record();
    }
    expect(seen).toEqual([
      { nodeId: "b", heading: "ne", easing: "ease-in", seated: false },
      { nodeId: "c", heading: "ne", easing: "linear", seated: false },
      { nodeId: "d", heading: "sw", easing: "ease-out", seated: false },
      { nodeId: "d", heading: "sw", easing: "ease-out", seated: true },
    ]);
    stage.dispose();
  });

  it("names the easing of every hop position in a route", () => {
    expect(hopEasing(true, false)).toBe("ease-in");
    expect(hopEasing(false, false)).toBe("linear");
    expect(hopEasing(false, true)).toBe("ease-out");
    expect(hopEasing(true, true)).toBe("ease-in-out");
  });
});

// drive the shared animation clock frame by frame alongside fake timers
function advance(ms: number, frameMs = 16) {
  act(() => {
    for (let t = 0; t < ms; t += frameMs) {
      vi.advanceTimersByTime(frameMs);
      __stepClockForTests(frameMs);
    }
  });
}

const FAKE = FAKE_TIMERS_WITH_CLOCK;
const shown = (els: NodeListOf<Element>) => [...els].some((el) => el.getAttribute("display") === "inline");

describe("OfficeWorker character", () => {
  it("draws a person made of rounded parts, not pixel rectangles", () => {
    const { container } = render(<Worker x={1} y={1} role="engineer" seedKey="eng-shape" />);
    const figure = container.querySelector('[data-part="figure"]')!;
    expect(figure).not.toBeNull();
    expect(figure.querySelector('[data-part="skull"]')).not.toBeNull();
    expect(figure.querySelector('[data-part="torso"]')!.getAttribute("d")).toMatch(/C/);
    expect(figure.querySelectorAll('[data-part="pants"]').length).toBe(4);
    expect(figure.querySelectorAll('[data-part="hand"]').length).toBe(4);
    expect(container.querySelector('[shape-rendering="crispEdges"]')).toBeNull();
    expect(container.querySelector(".pixel-art")).toBeNull();
  });

  it("keeps the contact shadow on the floor: at the feet standing, under the seat when seated", () => {
    vi.useFakeTimers(FAKE);
    const { container, rerender } = render(<Worker x={1} y={1} seedKey="eng-shadow" />);
    const shadow = () => container.querySelector('[data-part="shadow"]')!;
    expect(Number(shadow().getAttribute("cy"))).toBe(0);
    rerender(<Worker x={1} y={1} z={0.25} seated seedKey="eng-shadow" />);
    advance(900);
    // the root rose onto the seat (0.25 z = 14 units); the shadow stays down on the floor
    expect(Number(shadow().getAttribute("cy"))).toBeCloseTo(14, 0);
  });

  it("actually walks to a new spot, articulating the legs, and stops exactly there", () => {
    vi.useFakeTimers(FAKE);
    const { container, rerender, unmount } = render(<Worker x={1} y={1} transitionMs={1000} seedKey="eng-walk" />);
    const sprite = container.querySelector("svg > g") as SVGGElement;
    const legs = () => [...sprite.querySelectorAll('[data-part="pants"]')].map((p) => p.getAttribute("d")).join("|");
    const start = sprite.style.transform;
    rerender(<Worker x={2.5} y={1} transitionMs={1000} seedKey="eng-walk" />);
    const initialLegs = legs();
    advance(400);
    expect(sprite.style.transform).not.toBe(start);
    expect(legs()).not.toBe(initialLegs);
    expect(container.querySelector(".ol-rig")).toHaveAttribute("data-gait", "walk");
    advance(1400);
    expect(sprite.style.transform).toBe("translate(48px, 56px)");
    expect(container.querySelector(".ol-rig")).toHaveAttribute("data-gait", "still");
    unmount();
    expect(__clockClientCount()).toBe(0);
  });

  it("runs above the run threshold", () => {
    vi.useFakeTimers(FAKE);
    const { container, rerender } = render(<Worker x={1} y={1} transitionMs={500} seedKey="eng-run" />);
    rerender(<Worker x={3} y={1} transitionMs={500} seedKey="eng-run" />);
    advance(380);
    expect(container.querySelector(".ol-rig")).toHaveAttribute("data-gait", "run");
    expect(container.querySelector('[data-testid="worker-dust"]')).not.toBeNull();
  });

  it("shows the back view when facing away: no face, no glasses, no lanyard", () => {
    vi.useFakeTimers(FAKE);
    const { container, rerender, queryByTestId } = render(<Worker x={1} y={1} heading="ne" glasses role="engineer" seedKey="eng-view" />);
    const rig = () => container.querySelector(".ol-rig")!;
    expect(queryByTestId("worker-back-head")).not.toBeNull();
    expect(queryByTestId("worker-face")).toBeNull();
    expect(rig()).toHaveAttribute("data-view", "back");
    expect(container.querySelector('[data-part="face"]')).toHaveAttribute("display", "none");
    expect(container.querySelector('[data-part="torso-front"]')).toHaveAttribute("display", "none");
    rerender(<Worker x={1} y={1} heading="sw" glasses role="engineer" seedKey="eng-view" />);
    // the turn is a spring, not a snap
    advance(900);
    expect(queryByTestId("worker-face")).not.toBeNull();
    expect(rig()).toHaveAttribute("data-view", "front");
    expect(container.querySelector('[data-part="face"]')).toHaveAttribute("display", "inline");
  });

  it("holds props in the hand: a laptop for responders, a mug for coffee", () => {
    const { container, queryByTestId, rerender } = render(<Worker x={1} y={1} carriesLaptop seedKey="eng-props" />);
    expect(queryByTestId("worker-laptop")).not.toBeNull();
    expect(shown(container.querySelectorAll('[data-part="laptop"]'))).toBe(true);
    rerender(<Worker x={1} y={1} holdsMug seedKey="eng-props" />);
    act(() => {
      __stepClockForTests(16);
    });
    expect(shown(container.querySelectorAll('[data-part="mug"]'))).toBe(true);
  });

  it("gives each engineer a stable panic style, so a panicking floor is not a choir", () => {
    const variants = new Set(["e1", "e2", "e3", "e4", "e5", "e6", "e7"].map((id) => panicVariantFor(seedOf(id))));
    expect(variants.size).toBeGreaterThan(1);
    const { container } = render(<Worker x={1} y={1} seedKey="e1" mood="panic" />);
    expect(container.querySelector(".ol-rig")).toHaveAttribute("data-panic", panicVariantFor(seedOf("e1")));
  });

  it("marks the lounge pose and types at a desk", () => {
    vi.useFakeTimers(FAKE);
    const { container, rerender, queryByTestId } = render(<Worker x={1} y={1} z={0.2} seated lounging seedKey="eng-sit" />);
    expect(container.querySelector(".ol-rig")).toHaveAttribute("data-pose", "lounge");
    rerender(<Worker x={1} y={1} z={0.25} seated typing role="engineer" seedKey="eng-sit" />);
    advance(50);
    expect(queryByTestId("worker-typing")).not.toBeNull();
    expect(container.querySelector(".ol-rig")).toHaveAttribute("data-anim-state", "type");
  });

  it("startles on a fresh alarm: a flinch and a '!' balloon in the floor wave", () => {
    vi.useFakeTimers(FAKE);
    const { container, rerender, queryByTestId } = render(<Worker x={1} y={1} alarmed={false} seedKey="eng-startle" />);
    rerender(<Worker x={1} y={1} alarmed seedKey="eng-startle" />);
    advance(32);
    expect(container.querySelector(".ol-rig")).toHaveAttribute("data-reaction", "startle");
    const balloon = queryByTestId("worker-exclaim");
    expect(balloon).not.toBeNull();
    expect((balloon as unknown as HTMLElement).style.getPropertyValue("--wave")).toBe(`${startleWaveMs(1, 1)}ms`);
    advance(1300);
    expect(queryByTestId("worker-exclaim")).toBeNull();
    expect(container.querySelector(".ol-rig")).not.toHaveAttribute("data-reaction");
  });

  it("cheers with both arms up while its service is being restored", () => {
    const { container } = render(<Worker x={1} y={1} cheering seedKey="eng-cheer" />);
    expect(container.querySelector(".ol-rig")).toHaveAttribute("data-gesture", "cheer");
  });

  it("plays its own idle gestures from time to time and returns to rest", () => {
    vi.useFakeTimers(FAKE);
    const onGesture = vi.fn();
    const { container } = render(<Worker x={1} y={1} gestures={["look"]} onGestureChange={onGesture} seedKey="eng-idle" />);
    expect(container.querySelector(".ol-rig")).not.toHaveAttribute("data-gesture");
    advance(9000, 50);
    expect(onGesture).toHaveBeenCalledWith("look");
    advance(5000, 50);
    expect(onGesture).toHaveBeenCalledWith(null);
  });

  it("sips from the mug: the mug travels in the hand and the callback lets the desk hide its own", () => {
    vi.useFakeTimers(FAKE);
    const onGesture = vi.fn();
    const { queryByTestId, container } = render(<Worker x={1} y={1} z={0.25} seated typing gestures={["sip"]} onGestureChange={onGesture} seedKey="eng-sip" />);
    let sipping = false;
    for (let i = 0; i < 200 && !sipping; i++) {
      advance(50, 50);
      sipping = queryByTestId("worker-sip-mug") !== null;
    }
    expect(sipping).toBe(true);
    // typing pauses while drinking, and the mug is in the hand
    expect(queryByTestId("worker-typing")).toBeNull();
    advance(32);
    expect(shown(container.querySelectorAll('[data-part="mug"]'))).toBe(true);
    expect(onGesture).toHaveBeenLastCalledWith("sip");
  });

  it("squashes on click from its feet", () => {
    const { container } = render(<Worker x={1} y={1} seedKey="eng-click" />);
    act(() => {
      (container.querySelector("g.cursor-pointer") as SVGGElement).dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector(".ol-cue")).toHaveClass("ol-press");
  });

  it("looks the same every time for the same id", () => {
    const a = render(<Worker x={1} y={1} seedKey="eng-stable" role="engineer" />);
    const markupA = a.container.querySelector('[data-part="figure"]')!.innerHTML.replace(/id="[^"]*"|url\(#[^)]*\)/g, "");
    a.unmount();
    const b = render(<Worker x={1} y={1} seedKey="eng-stable" role="engineer" />);
    expect(b.container.querySelector('[data-part="figure"]')!.innerHTML.replace(/id="[^"]*"|url\(#[^)]*\)/g, "")).toBe(markupA);
  });
});

describe("reduced motion", () => {
  beforeEach(() => {
    useGameStore.setState({ reducedMotionPref: "on" });
  });

  it("no startle and no balloon; the static panic emote still tells the story", () => {
    vi.useFakeTimers(FAKE);
    const { container, rerender, queryByTestId } = render(<Worker x={1} y={1} alarmed={false} mood="panic" seedKey="rm-panic" />);
    rerender(<Worker x={1} y={1} alarmed mood="panic" seedKey="rm-panic" />);
    advance(32);
    expect(container.querySelector(".ol-rig")).not.toHaveAttribute("data-reaction");
    expect(queryByTestId("worker-exclaim")).toBeNull();
    expect(container.textContent).toContain("!");
  });

  it("moves without walking cycles, plays no idle gestures and no click squash", () => {
    vi.useFakeTimers(FAKE);
    const onGesture = vi.fn();
    const { container, rerender } = render(<Worker x={1} y={1} gestures={["look", "watch"]} onGestureChange={onGesture} seedKey="rm-idle" />);
    rerender(<Worker x={2.5} y={1} transitionMs={1000} gestures={["look", "watch"]} onGestureChange={onGesture} seedKey="rm-idle" />);
    advance(32);
    expect((container.querySelector("svg > g") as SVGGElement).style.transform).toBe("translate(48px, 56px)");
    expect(container.querySelector(".ol-rig")).toHaveAttribute("data-gait", "still");
    advance(20000, 100);
    expect(onGesture).not.toHaveBeenCalled();
    act(() => {
      (container.querySelector("g.cursor-pointer") as SVGGElement).dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector(".ol-cue")).not.toHaveClass("ol-press");
  });

  it("replaces the shake with a static border flash", () => {
    vi.useFakeTimers();
    const { queryByTestId } = render(<ImpactFlash />);
    act(() => useGameStore.setState((s) => ({ impactFlashSeq: s.impactFlashSeq + 1 })));
    expect(queryByTestId("impact-border")).not.toBeNull();
    expect(queryByTestId("impact-border")).not.toHaveClass("animate-impact-flash-fx");
    expect(queryByTestId("impact-flash")).toBeNull();
  });

  it("never shakes the scene", () => {
    function Scene() {
      const ref = useRef<SVGSVGElement>(null);
      useSceneShake(ref);
      return <svg ref={ref} data-testid="scene" />;
    }
    const { getByTestId } = render(<Scene />);
    act(() => useGameStore.getState().triggerScreenShake("heavy"));
    expect(getByTestId("scene").getAttribute("class") ?? "").not.toMatch(/screen-shake/);
  });
});

describe("scene shake", () => {
  it("shakes the scene element with the magnitude's class", () => {
    function Scene() {
      const ref = useRef<SVGSVGElement>(null);
      useSceneShake(ref);
      return <svg ref={ref} data-testid="scene" />;
    }
    const { getByTestId } = render(<Scene />);
    act(() => useGameStore.getState().triggerScreenShake("quake"));
    expect(getByTestId("scene")).toHaveClass("screen-shake-quake");
  });

  it("holds a cooldown so a cascade is not one continuous earthquake, unless the hit is harder", () => {
    const last = { at: 1000, magnitude: "heavy" as const };
    expect(shouldShake(null, "light", 0)).toBe(true);
    expect(shouldShake(last, "light", 1000 + SHAKE_COOLDOWN_MS - 1)).toBe(false);
    expect(shouldShake(last, "heavy", 1500)).toBe(false);
    expect(shouldShake(last, "quake", 1500)).toBe(true);
    expect(shouldShake(last, "light", 1000 + SHAKE_COOLDOWN_MS)).toBe(true);
  });
});

describe("rack juice", () => {
  const svc = (status: Service["status"]): Service => ({
    id: "srv-auth",
    session_id: "s",
    name: "auth",
    tier: "critical",
    status,
    latency_ms: 40,
    error_rate: 0,
    dependencies: [],
  });
  const Rack = ({ status }: { status: Service["status"] }) => (
    <svg>
      <ServerRack service={svc(status)} x={1} y={1} selected={false} onSelect={() => undefined} onHover={() => undefined} onLeave={() => undefined} />
    </svg>
  );

  it("fans strain when degraded and spin down when down; only a down chassis rattles", () => {
    const { getByTestId, rerender } = render(<Rack status="healthy" />);
    expect(getByTestId("rack-fan")).toHaveClass("ol-fan");
    expect(getByTestId("rack-chassis")).not.toHaveClass("ol-rack-rattle");
    rerender(<Rack status="degraded" />);
    expect(getByTestId("rack-fan")).toHaveClass("ol-fan-strain");
    rerender(<Rack status="down" />);
    expect(getByTestId("rack-fan")).toHaveClass("ol-fan-spindown");
    expect(getByTestId("rack-chassis")).toHaveClass("ol-rack-rattle");
  });

  it("throws a pixel burst while the rack is restored", () => {
    useGameStore.setState({ runAnimations: [{ id: "r1", serviceId: "srv-auth", kind: "recover" } as never] });
    const { getByTestId } = render(<Rack status="healthy" />);
    expect(getByTestId("rack-burst").querySelectorAll(".ol-burst-px")).toHaveLength(14);
  });

  it("presses into the floor on click", () => {
    const { container } = render(<Rack status="healthy" />);
    const root = container.querySelector("[data-rack-service-id]")!;
    act(() => {
      root.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(root).toHaveClass("ol-press");
  });

  it("pixel bursts are drawn from a fixed pool on whole pixels", () => {
    const { getByTestId } = render(
      <svg>
        <PixelBurst x={10.4} y={20.6} count={20} />
      </svg>
    );
    const burst = getByTestId("pixel-burst");
    expect(burst.getAttribute("transform")).toBe("translate(10 21)");
    expect(burst.querySelectorAll("rect")).toHaveLength(16);
  });
});
