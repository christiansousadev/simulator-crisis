import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CameraController, type CameraState, type ManualReason } from "./cameraController";
import { project } from "./isoMath";

// REGRESSIONS (camera audit):
//  * the zoom indicator stayed on "operational" after snapped / reduced-motion / resize changes,
//    because onStateChange was only fired when an animated glide settled;
//  * several manual inputs (keys, HUD buttons, minimap, selection, touch pinch) did not reset the
//    idle time used by the contextual P1 glide, so the game could yank the camera from the player.

function setup(reduced: boolean) {
  const container = document.createElement("div");
  const host = document.createElement("div");
  container.appendChild(host);
  document.body.appendChild(container);
  const rig = document.createElementNS("http://www.w3.org/2000/svg", "g");
  let size = { width: 1280, height: 640 };
  container.getBoundingClientRect = () =>
    ({ width: size.width, height: size.height, left: 0, top: 0, right: size.width, bottom: size.height, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  const states: CameraState[] = [];
  const controller = new CameraController({ container, sceneHost: host, rig, isReducedMotion: () => reduced, onStateChange: (s) => states.push(s) });
  controller.attach();
  return {
    container,
    host,
    controller,
    states,
    last: () => states[states.length - 1],
    resize: (w: number, h: number) => {
      size = { width: w, height: h };
      // jsdom has no ResizeObserver: drive the same path the observer uses
      (controller as unknown as { measure: () => void; publish: () => void }).measure();
      (controller as unknown as { publish: () => void }).publish();
    },
    dispose: () => {
      controller.dispose();
      container.remove();
    },
  };
}

function key(k: string, extra: Partial<KeyboardEventInit> = {}) {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...extra }));
  window.dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true }));
}

describe("camera level indicator stays in sync", () => {
  for (const reduced of [true, false]) {
    describe(reduced ? "reduced motion" : "animated", () => {
      let h: ReturnType<typeof setup>;
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] });
        h = setup(reduced);
      });
      afterEach(() => {
        h.dispose();
        vi.useRealTimers();
      });
      const settle = () => vi.advanceTimersByTime(4000);

      it("opens on operational and follows every framing command", () => {
        expect(h.last().level).toBe("operational");
        h.controller.zoomToLevel("detailed");
        settle();
        expect(h.last().level).toBe("detailed");
        h.controller.zoomToLevel("strategic");
        settle();
        expect(h.last().level).toBe("strategic");
        h.controller.frameOffice();
        settle();
        expect(h.last().level).toBe("strategic");
        h.controller.reset();
        settle();
        expect(h.last().level).toBe("operational");
      });

      it("tracks zoomBy (wheel / keys) and a snapped flyTo", () => {
        const levels = h.controller.getLevels();
        h.controller.zoomBy(levels.detailed / levels.operational);
        settle();
        expect(h.last().level).toBe("detailed");
        h.controller.flyToWorld(project(10, 5, 0), levels.strategic, { snap: true });
        expect(h.last().level).toBe("strategic");
        key("z");
        settle();
        expect(h.last().level).toBe("operational");
      });

      it("re-derives the level after a resize", () => {
        h.controller.zoomToLevel("detailed");
        settle();
        h.resize(1920, 1000);
        expect(h.last().level).toBe("detailed");
        expect(h.controller.debugSnapshot().indicator).toBe(h.controller.debugSnapshot().level);
      });

      it("the debug snapshot and the indicator never disagree", () => {
        for (const level of ["strategic", "detailed", "operational"] as const) {
          h.controller.zoomToLevel(level);
          settle();
          const snap = h.controller.debugSnapshot();
          expect(snap.indicator).toBe(level);
          expect(snap.level).toBe(level);
        }
      });
    });
  }
});

describe("manual input always wins over the automatic camera", () => {
  let h: ReturnType<typeof setup>;
  let now = 100_000;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "setTimeout", "clearTimeout"] });
    vi.spyOn(performance, "now").mockImplementation(() => now);
    h = setup(true);
  });
  afterEach(() => {
    h.dispose();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const idleAfter = (action: () => void, reason: ManualReason) => {
    now += 60_000;
    expect(h.controller.idleMs()).toBeGreaterThan(30_000);
    action();
    expect(h.controller.idleMs()).toBe(0);
    expect(h.controller.lastManual()).toBe(reason);
  };

  it("wheel", () => idleAfter(() => h.container.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true })), "wheel"));
  it("mouse drag", () =>
    idleAfter(() => {
      h.host.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: 100, clientY: 100, bubbles: true }));
      window.dispatchEvent(new MouseEvent("mousemove", { clientX: 160, clientY: 140 }));
      window.dispatchEvent(new MouseEvent("mouseup", {}));
    }, "drag"));
  it("arrow keys", () => idleAfter(() => key("ArrowLeft"), "keyboard"));
  it("zoom keys", () => idleAfter(() => key("+"), "keyboard"));
  it("Z / O / Home", () => {
    idleAfter(() => key("z"), "keyboard");
    idleAfter(() => key("o"), "keyboard");
    idleAfter(() => key("Home"), "keyboard");
  });
  it("HUD buttons (zoom level, frame office)", () => {
    idleAfter(() => h.controller.zoomToLevel("detailed"), "button");
    idleAfter(() => h.controller.frameOffice(), "button");
  });
  it("minimap", () => idleAfter(() => h.controller.panToWorld(project(5, 5, 0), { reason: "minimap" }), "minimap"));
  it("selecting a person or a rack", () => {
    idleAfter(() => h.controller.follow(() => project(4, 4, 0)), "follow");
    idleAfter(() => h.controller.markManual("select"), "select");
    idleAfter(() => h.host.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: 10, clientY: 10, bubbles: true })), "click");
  });
  it("touch pinch", () =>
    idleAfter(() => {
      const ev = (type: string, id: number, x: number) => {
        const e = new Event(type, { bubbles: true, cancelable: true });
        Object.assign(e, { pointerType: "touch", pointerId: id, clientX: x, clientY: 300 });
        (type === "pointerdown" ? h.host : window).dispatchEvent(e);
      };
      ev("pointerdown", 1, 400);
      ev("pointerdown", 2, 500);
    }, "touch"));
  it("sector shortcut (Shift+digit)", () => {
    h.controller.sectorJump = () => true;
    idleAfter(() => key("!", { shiftKey: true, code: "Digit1" }), "keyboard");
  });

  it("game-issued commands (P1 glide, cinematic) never count as player input", () => {
    now += 60_000;
    h.controller.flyToWorld(project(3, 3, 0), 1.5, { auto: true });
    expect(h.controller.idleMs()).toBeGreaterThan(30_000);
  });
});

describe("framing history, follow and the cinematic tour", () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] });
    h = setup(true);
  });
  afterEach(() => {
    h.dispose();
    vi.useRealTimers();
  });

  it("returns to the previous framing", () => {
    const start = h.controller.getTarget();
    expect(h.last().canGoBack).toBe(false);
    h.controller.flyToWorld(project(20, 10, 0), 2.2, { remember: true });
    expect(h.last().canGoBack).toBe(true);
    key("Backspace");
    const back = h.controller.getTarget();
    expect(back.x).toBeCloseTo(start.x, 3);
    expect(back.scale).toBeCloseTo(start.scale, 3);
    expect(h.last().canGoBack).toBe(false);
  });

  it("following publishes who is followed and F stops it", () => {
    h.controller.follow(() => project(6, 6, 0), "detailed", { id: "eng-7" });
    expect(h.last().following).toBe(true);
    expect(h.controller.getFollowId()).toBe("eng-7");
    key("f");
    expect(h.last().following).toBe(false);
    expect(h.controller.getFollowId()).toBeNull();
  });

  it("the cinematic tour advances shots on its own and any manual input ends it", () => {
    const visited: string[] = [];
    h.controller.actorSource = (id) => {
      visited.push(id);
      return () => project(8, 8, 0);
    };
    h.controller.startCinematic(() => [
      { kind: "actor", id: "a", seconds: 2 },
      { kind: "point", world: project(2, 2, 0), level: "operational", seconds: 2 },
      { kind: "actor", id: "b", seconds: 2 },
    ]);
    expect(h.last().cinematic).toBe(true);
    expect(h.controller.isFollowing()).toBe(true);
    vi.advanceTimersByTime(2100);
    expect(h.controller.isFollowing()).toBe(false);
    vi.advanceTimersByTime(2100);
    expect(visited).toEqual(["a", "b"]);
    // the tour's own moves do not count as player input...
    expect(h.controller.isCinematic()).toBe(true);
    // ...but the player's do
    h.container.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, bubbles: true, cancelable: true }));
    expect(h.controller.isCinematic()).toBe(false);
    expect(h.last().cinematic).toBe(false);
  });

  it("V toggles the tour through the scene hook", () => {
    let toggled = 0;
    h.controller.cinematicToggle = () => toggled++;
    key("v");
    expect(toggled).toBe(1);
  });
});
