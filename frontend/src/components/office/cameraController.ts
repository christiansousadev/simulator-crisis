import { hasOpenModal } from "../../utils/modalStack";
import { publishCamera } from "./cameraBus";
import {
  CAMERA_FOCUS_BOUNDS,
  DEFAULT_CAMERA,
  VIEW_CENTER,
  cameraCenteredOn,
  cameraFocus,
  clamp,
  clampCamera,
  getScaleLimits,
  nearestZoomLevel,
  setScaleLimits,
  zoomLevelScales,
  type UserRect,
  type ZoomLevel,
  isCameraSettled,
  pinchScale,
  pointerMidpoint,
  pointerSpread,
  pxToUser,
  stepCameraSpring,
  viewScale,
  wheelZoomFactor,
  zoomAt,
  type Camera,
  type ViewSize,
} from "./cameraMath";
import { CAMERA_ORIGIN, ENGINEERING_ORIGIN, ENGINEERING_SIZE, FLOOR, PERSON_HEIGHT_UNITS, WALL_HEIGHT } from "./officeGeometry";
import { project, type Point } from "./isoMath";

// the office floor and its walls in user space: what the strategic framing must show
export const OFFICE_RECT: UserRect = (() => {
  const top = project(FLOOR.minX, FLOOR.minY, WALL_HEIGHT).y;
  const bottom = project(FLOOR.maxX, FLOOR.maxY, 0).y;
  const left = project(FLOOR.minX, FLOOR.maxY, 0).x;
  const right = project(FLOOR.maxX, FLOOR.minY, 0).x;
  return { x: left, y: top, w: right - left, h: bottom - top };
})();
export const OFFICE_CENTER: Point = { x: OFFICE_RECT.x + OFFICE_RECT.w / 2, y: OFFICE_RECT.y + OFFICE_RECT.h / 2 };
// where a new session opens: the engineering bay, where the team works
export const DEFAULT_FOCUS: Point = project(
  ENGINEERING_ORIGIN.x + ENGINEERING_SIZE.width * 0.32,
  ENGINEERING_ORIGIN.y + ENGINEERING_SIZE.depth * 0.42,
  0.4
);

export interface CameraState {
  level: ZoomLevel;
  following: boolean;
}

const DRAG_THRESHOLD_PX = 4;
const KEY_PAN_SPEED = 560;
const KEY_ZOOM_STEP = 1.2;
const OMEGA_ZOOM = 15;
const OMEGA_FLY = 9;
const OMEGA_INERTIA = 8;
// how far a release keeps travelling, in seconds of the release velocity
const INERTIA_SECONDS = 0.28;
const SKYLINE_PARALLAX = 0.05;
const SKYLINE_MAX_SHIFT_PX = 26;

export interface CameraControllerOptions {
  // the whole office canvas: receives the wheel and keyboard-adjacent events
  container: HTMLElement;
  // the element that wraps the svg: drags only start here, never on the hud
  sceneHost: HTMLElement;
  // the <g> whose inline transform is the camera
  rig: SVGGElement;
  // further layers that share the camera (the static background svg)
  extraRigs?: SVGGElement[];
  isReducedMotion: () => boolean;
  onDragStart?: () => void;
  // zoom level / follow state changes, for the HUD (not called per frame)
  onStateChange?: (state: CameraState) => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return true;
  // widgets that use the arrow keys themselves
  return Boolean(target.closest('[role="slider"],[role="listbox"],[role="menu"],[role="radiogroup"],[role="dialog"]'));
}

// SPRING-DAMPED CAMERA FOR THE OFFICE. All state lives here (not in React): input handlers move a
// TARGET, a rAF loop chases it with a critically damped spring and writes the result straight to
// the rig's inline transform. React never re-renders for a wheel tick or a mousemove.
export class CameraController {
  private cam: Camera = { ...DEFAULT_CAMERA };
  private vel: Camera = { scale: 0, x: 0, y: 0 };
  private target: Camera = { ...DEFAULT_CAMERA };
  private omega = OMEGA_FLY;
  private view: ViewSize = { width: 0, height: 0 };
  private raf = 0;
  private lastT = 0;
  private keys = new Set<string>();
  private skyline: HTMLElement | null = null;
  private dragMoved = false;
  private drag: { startX: number; startY: number; origin: Camera; moved: boolean; samples: Array<{ t: number; x: number; y: number }> } | null = null;
  private resizeObserver: ResizeObserver | null = null;
  // touch gestures (pointer events): live touch pointers, and the pinch in progress when there are two
  private touches = new Map<number, Point>();
  private pinch: { spread: number; scale: number } | null = null;
  private previousTouchAction = "";
  private levels: Record<ZoomLevel, number> = { strategic: 1, operational: 1.5, detailed: 2.6 };
  private placed = false;
  // manual input always wins over this: any drag, wheel, key pan or fly command cancels it
  private followSource: (() => Point | null) | null = null;
  private lastState: CameraState | null = null;
  // wall-clock time of the last manual camera input; automatic framing never fights a busy player
  private lastManualInput = -Infinity;

  constructor(private readonly opts: CameraControllerOptions) {}

  attach() {
    const { container } = this.opts;
    this.measure();
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        this.measure();
        this.publish();
      });
      this.resizeObserver.observe(container);
    }
    container.addEventListener("wheel", this.onWheel, { passive: false });
    container.addEventListener("mousedown", this.onMouseDown);
    container.addEventListener("pointerdown", this.onPointerDown);
    container.addEventListener("click", this.onClickCapture, true);
    // the camera owns touch gestures on the canvas: without this the browser pans/zooms the whole page
    this.previousTouchAction = container.style.getPropertyValue("touch-action");
    container.style.setProperty("touch-action", "none");
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    this.apply();
    this.publish();
  }

  dispose() {
    const { container } = this.opts;
    container.removeEventListener("wheel", this.onWheel);
    container.removeEventListener("mousedown", this.onMouseDown);
    container.removeEventListener("pointerdown", this.onPointerDown);
    container.removeEventListener("click", this.onClickCapture, true);
    if (this.previousTouchAction) container.style.setProperty("touch-action", this.previousTouchAction);
    else container.style.removeProperty("touch-action");
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerEnd);
    window.removeEventListener("pointercancel", this.onPointerEnd);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("mouseup", this.onMouseUp);
    this.resizeObserver?.disconnect();
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  setSkyline(el: HTMLElement | null) {
    this.skyline = el;
    this.apply();
  }

  getCamera(): Camera {
    return { ...this.cam };
  }

  getTarget(): Camera {
    return { ...this.target };
  }

  // ---- commands ------------------------------------------------------------------------------

  flyTo(camera: Camera, opts: { snap?: boolean; omega?: number; keepFollow?: boolean } = {}) {
    if (!opts.keepFollow) this.stopFollow();
    this.target = clampCamera(camera, CAMERA_ORIGIN);
    this.omega = opts.omega ?? OMEGA_FLY;
    if (opts.snap || this.opts.isReducedMotion()) {
      this.cam = { ...this.target };
      this.vel = { scale: 0, x: 0, y: 0 };
      this.apply();
      this.publish();
      return;
    }
    this.start();
  }

  // centre the view on a user-space world point
  flyToWorld(world: Point, scale: number, opts: { snap?: boolean } = {}) {
    this.flyTo(cameraCenteredOn(world, scale, CAMERA_ORIGIN), opts);
  }

  // pan to a world point keeping the zoom the player already has
  panToWorld(world: Point, opts: { snap?: boolean } = {}) {
    this.flyToWorld(world, this.target.scale, opts);
  }

  // back to the opening framing: the engineering bay at the operational zoom
  reset() {
    this.flyToWorld(DEFAULT_FOCUS, this.levels.operational);
  }

  // the whole company in view
  frameOffice() {
    this.flyToWorld(OFFICE_CENTER, this.levels.strategic);
  }

  getLevels(): Record<ZoomLevel, number> {
    return { ...this.levels };
  }

  zoomToLevel(level: ZoomLevel) {
    const focus = cameraFocus(this.target, CAMERA_ORIGIN);
    if (level === "strategic") this.frameOffice();
    else this.flyTo(cameraCenteredOn(focus, this.levels[level], CAMERA_ORIGIN), { keepFollow: true });
  }

  cycleZoom() {
    const current = nearestZoomLevel(this.target.scale, this.levels);
    const order: ZoomLevel[] = ["strategic", "operational", "detailed"];
    this.zoomToLevel(order[(order.indexOf(current) + 1) % order.length]);
  }

  // keep a moving point (a person) centred until the player takes the camera back
  follow(source: () => Point | null, level: ZoomLevel = "detailed") {
    const p = source();
    if (!p) return;
    const scale = Math.max(this.target.scale, this.levels[level]);
    this.flyTo(cameraCenteredOn(p, scale, CAMERA_ORIGIN), { keepFollow: true });
    this.followSource = source;
    this.omega = OMEGA_FLY;
    this.start();
    this.notify();
  }

  stopFollow() {
    if (!this.followSource) return;
    this.followSource = null;
    this.notify();
  }

  isFollowing(): boolean {
    return this.followSource !== null;
  }

  // ms since the player last moved the camera themselves
  idleMs(): number {
    return performance.now() - this.lastManualInput;
  }

  private touchedByPlayer() {
    this.lastManualInput = performance.now();
  }

  private notify() {
    const state: CameraState = { level: nearestZoomLevel(this.target.scale, this.levels), following: this.followSource !== null };
    if (this.lastState && this.lastState.level === state.level && this.lastState.following === state.following) return;
    this.lastState = state;
    this.opts.onStateChange?.(state);
  }

  zoomBy(factor: number, anchor: Point = VIEW_CENTER) {
    // zooming toward the cursor while following would fight the follow: zoom on the subject instead
    if (this.followSource) anchor = VIEW_CENTER;
    this.target = clampCamera(zoomAt(this.target, this.target.scale * factor, anchor, CAMERA_ORIGIN), CAMERA_ORIGIN);
    this.omega = OMEGA_ZOOM;
    if (this.opts.isReducedMotion()) {
      this.cam = { ...this.target };
      this.apply();
      this.publish();
      return;
    }
    this.start();
  }

  // a drag that just finished must not also register as a click on whatever is under the cursor
  consumeDragMoved(): boolean {
    const moved = this.dragMoved;
    this.dragMoved = false;
    return moved;
  }

  // ---- input ---------------------------------------------------------------------------------

  private onWheel = (evt: WheelEvent) => {
    const target = evt.target as Element | null;
    if (target?.closest?.("[data-camera-ignore]")) return;
    evt.preventDefault();
    this.touchedByPlayer();
    const rect = this.opts.container.getBoundingClientRect();
    const anchor = pxToUser(evt.clientX - rect.left, evt.clientY - rect.top, this.view);
    this.zoomBy(wheelZoomFactor(evt.deltaY, evt.deltaMode), anchor);
  };

  private onMouseDown = (evt: MouseEvent) => {
    if (evt.button !== 0 && evt.button !== 2) return;
    if (!this.opts.sceneHost.contains(evt.target as Node)) return;
    this.beginDrag(evt.clientX, evt.clientY);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("mouseup", this.onMouseUp);
  };

  private onMouseMove = (evt: MouseEvent) => this.moveDrag(evt.clientX, evt.clientY);

  private onMouseUp = () => {
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("mouseup", this.onMouseUp);
    this.endDrag();
  };

  // ---- touch: one finger pans, two fingers pinch-zoom around their midpoint ---------------------

  private onPointerDown = (evt: PointerEvent) => {
    if (evt.pointerType !== "touch") return;
    if (!this.opts.sceneHost.contains(evt.target as Node)) return;
    this.touches.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
    if (this.touches.size === 1) {
      this.beginDrag(evt.clientX, evt.clientY);
      window.addEventListener("pointermove", this.onPointerMove);
      window.addEventListener("pointerup", this.onPointerEnd);
      window.addEventListener("pointercancel", this.onPointerEnd);
    } else if (this.touches.size === 2) {
      // the second finger turns the pan into a pinch; the pan ends without a fling
      this.drag = null;
      const [a, b] = [...this.touches.values()];
      this.pinch = { spread: pointerSpread(a, b), scale: this.target.scale };
      this.vel = { scale: 0, x: 0, y: 0 };
      this.opts.onDragStart?.();
    }
  };

  private onPointerMove = (evt: PointerEvent) => {
    if (!this.touches.has(evt.pointerId)) return;
    this.touches.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
    if (this.pinch && this.touches.size >= 2) {
      const [a, b] = [...this.touches.values()];
      const rect = this.opts.container.getBoundingClientRect();
      const mid = pointerMidpoint(a, b);
      const anchor = pxToUser(mid.x - rect.left, mid.y - rect.top, this.view);
      this.target = clampCamera(zoomAt(this.target, pinchScale(this.pinch.scale, this.pinch.spread, pointerSpread(a, b)), anchor, CAMERA_ORIGIN), CAMERA_ORIGIN);
      this.cam = { ...this.target };
      this.apply();
      this.publish();
      return;
    }
    this.moveDrag(evt.clientX, evt.clientY);
  };

  private onPointerEnd = (evt: PointerEvent) => {
    if (!this.touches.delete(evt.pointerId)) return;
    if (this.touches.size >= 2) return;
    this.pinch = null;
    if (this.touches.size === 1) {
      // a finger left the pinch: the remaining one carries on as a fresh pan
      const [rest] = [...this.touches.values()];
      this.beginDrag(rest.x, rest.y);
      return;
    }
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerEnd);
    window.removeEventListener("pointercancel", this.onPointerEnd);
    this.endDrag();
  };

  private beginDrag(clientX: number, clientY: number) {
    this.drag = { startX: clientX, startY: clientY, origin: { ...this.target }, moved: false, samples: [] };
  }

  private moveDrag(clientX: number, clientY: number) {
    const drag = this.drag;
    if (!drag) return;
    const dx = clientX - drag.startX;
    const dy = clientY - drag.startY;
    if (!drag.moved) {
      if (Math.abs(dx) <= DRAG_THRESHOLD_PX && Math.abs(dy) <= DRAG_THRESHOLD_PX) return;
      drag.moved = true;
      // the pointer now owns the camera: drop any glide in flight and any follow
      this.vel = { scale: 0, x: 0, y: 0 };
      this.stopFollow();
      this.touchedByPlayer();
      this.opts.onDragStart?.();
    }
    const k = viewScale(this.view);
    // a rubber band: past the soft limit only a third of the drag gets through
    const next = clampCamera({ ...drag.origin, x: drag.origin.x + dx / k, y: drag.origin.y + dy / k }, CAMERA_ORIGIN, CAMERA_FOCUS_BOUNDS, 0.33);
    this.target = next;
    this.cam = { ...next };
    const now = performance.now();
    drag.samples.push({ t: now, x: next.x, y: next.y });
    while (drag.samples.length > 2 && now - drag.samples[0].t > 100) drag.samples.shift();
    this.apply();
    this.publish();
  };

  private endDrag() {
    const drag = this.drag;
    this.drag = null;
    if (!drag?.moved) return;
    this.dragMoved = true;
    // the click that follows the release fires synchronously; clear the flag if none does
    setTimeout(() => {
      this.dragMoved = false;
    }, 0);

    let carry = { x: 0, y: 0 };
    const reduced = this.opts.isReducedMotion();
    const first = drag.samples[0];
    const last = drag.samples[drag.samples.length - 1];
    if (!reduced && first && last && performance.now() - last.t < 80 && last.t > first.t) {
      const dt = (last.t - first.t) / 1000;
      carry = { x: ((last.x - first.x) / dt) * INERTIA_SECONDS, y: ((last.y - first.y) / dt) * INERTIA_SECONDS };
    }
    this.flyTo({ ...this.cam, x: this.cam.x + carry.x, y: this.cam.y + carry.y }, { omega: OMEGA_INERTIA });
  }

  private onClickCapture = (evt: MouseEvent) => {
    if (this.dragMoved) {
      evt.stopPropagation();
      evt.preventDefault();
      this.dragMoved = false;
    }
  };

  private onKeyDown = (evt: KeyboardEvent) => {
    if (evt.ctrlKey || evt.metaKey || evt.altKey) return;
    if (hasOpenModal() || isTypingTarget(evt.target)) return;
    switch (evt.key) {
      case "ArrowLeft":
      case "ArrowRight":
      case "ArrowUp":
      case "ArrowDown":
        evt.preventDefault();
        this.keys.add(evt.key);
        this.stopFollow();
        this.touchedByPlayer();
        this.omega = OMEGA_ZOOM;
        this.start();
        break;
      case "z":
      case "Z":
        evt.preventDefault();
        this.cycleZoom();
        break;
      case "o":
      case "O":
        evt.preventDefault();
        this.frameOffice();
        break;
      case "f":
      case "F":
        if (this.followSource) {
          evt.preventDefault();
          this.stopFollow();
        }
        break;
      case "+":
      case "=":
        evt.preventDefault();
        this.zoomBy(KEY_ZOOM_STEP);
        break;
      case "-":
      case "_":
        evt.preventDefault();
        this.zoomBy(1 / KEY_ZOOM_STEP);
        break;
      case "Home":
        evt.preventDefault();
        this.reset();
        break;
      default:
        break;
    }
  };

  private onKeyUp = (evt: KeyboardEvent) => {
    this.keys.delete(evt.key);
  };

  private onBlur = () => {
    this.keys.clear();
  };

  // ---- frame loop ----------------------------------------------------------------------------

  private measure() {
    const rect = this.opts.container.getBoundingClientRect();
    this.view = { width: rect.width, height: rect.height };
    if (rect.width <= 0 || rect.height <= 0) return;
    const prevLevels = this.levels;
    const levels = zoomLevelScales(this.view, OFFICE_RECT, PERSON_HEIGHT_UNITS);
    this.levels = { strategic: levels.strategic, operational: levels.operational, detailed: levels.detailed };
    setScaleLimits(levels.min, levels.max);
    if (!this.placed) {
      // first real measurement: open on the operational framing of the engineering bay
      this.placed = true;
      const cam = clampCamera(cameraCenteredOn(DEFAULT_FOCUS, levels.operational, CAMERA_ORIGIN), CAMERA_ORIGIN);
      this.cam = { ...cam };
      this.target = { ...cam };
      this.apply();
      this.notify();
      return;
    }
    // a resize keeps the same framing class (a person stays the same on-screen size class)
    const level = nearestZoomLevel(this.target.scale, prevLevels);
    const ratio = this.target.scale / prevLevels[level];
    const focus = cameraFocus(this.target, CAMERA_ORIGIN);
    const next = clampCamera(cameraCenteredOn(focus, this.levels[level] * ratio, CAMERA_ORIGIN), CAMERA_ORIGIN);
    this.cam = { ...next };
    this.target = { ...next };
    this.apply();
  }

  private start() {
    if (this.raf) return;
    this.lastT = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.05, this.lastT ? (now - this.lastT) / 1000 : 1 / 60);
    this.lastT = now;

    if (this.followSource) {
      const p = this.followSource();
      if (p) this.target = clampCamera(cameraCenteredOn(p, this.target.scale, CAMERA_ORIGIN), CAMERA_ORIGIN);
      else this.stopFollow();
    }

    if (this.keys.size > 0) {
      const speed = (KEY_PAN_SPEED * dt) / Math.max(0.5, this.target.scale);
      let dx = 0;
      let dy = 0;
      if (this.keys.has("ArrowLeft")) dx += 1;
      if (this.keys.has("ArrowRight")) dx -= 1;
      if (this.keys.has("ArrowUp")) dy += 1;
      if (this.keys.has("ArrowDown")) dy -= 1;
      this.target = clampCamera({ ...this.target, x: this.target.x + dx * speed, y: this.target.y + dy * speed }, CAMERA_ORIGIN);
    }

    if (this.opts.isReducedMotion()) {
      this.cam = { ...this.target };
      this.vel = { scale: 0, x: 0, y: 0 };
    } else {
      const next = stepCameraSpring({ cam: this.cam, vel: this.vel }, this.target, dt, this.omega);
      const limits = getScaleLimits();
      this.cam = { ...next.cam, scale: clamp(next.cam.scale, limits.min * 0.9, limits.max * 1.05) };
      this.vel = next.vel;
    }

    const settled = isCameraSettled(this.cam, this.vel, this.target);
    if (settled) {
      this.cam = { ...this.target };
      this.vel = { scale: 0, x: 0, y: 0 };
    }
    this.apply();
    this.publish();
    if (settled) this.notify();
    if (!settled || this.keys.size > 0 || this.followSource) this.raf = requestAnimationFrame(this.frame);
  };

  private apply() {
    const { cam } = this;
    const transform = `translate(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px) scale(${cam.scale.toFixed(4)})`;
    this.opts.rig.style.transform = transform;
    for (const extra of this.opts.extraRigs ?? []) extra.style.transform = transform;
    if (this.skyline) {
      const k = viewScale(this.view);
      const px = clamp(cam.x * k * SKYLINE_PARALLAX, -SKYLINE_MAX_SHIFT_PX, SKYLINE_MAX_SHIFT_PX);
      const py = clamp(cam.y * k * SKYLINE_PARALLAX, -SKYLINE_MAX_SHIFT_PX, SKYLINE_MAX_SHIFT_PX);
      this.skyline.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    }
  }

  private publish() {
    publishCamera({ camera: { ...this.cam }, view: this.view });
  }
}
