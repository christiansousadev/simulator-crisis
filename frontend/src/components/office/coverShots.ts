import type { CameraController } from "./cameraController";
import { DEFAULT_FOCUS } from "./cameraController";
import type { ZoomLevel } from "./cameraMath";
import { project, type Point } from "./isoMath";
import { BOARDROOM_ORIGIN, BREAKROOM_ORIGIN, ENGINEERING_ORIGIN, EXECUTIVE_ORIGIN, HUDDLE_ORIGIN, NOC_ORIGIN, RECEPTION_ORIGIN, SERVER_ROOM_ORIGIN } from "./officeGeometry";

// COVER CAMERA. Each entry of the title menu looks at the corner of the company it is about: the team
// for a shift, the boardroom for a career, the racks for the saved games... The menu only names a
// shot; the office moves its own camera (IsometricOffice) and restores the player's framing on exit.
export type CoverShot = "shift" | "catalog" | "career" | "daily" | "saves" | "hall" | "settings" | "credits";

interface Framing { world: Point; level: ZoomLevel; zoom: number }
const at = (x: number, y: number, level: ZoomLevel = "operational", zoom = 1.22): Framing => ({ world: project(x, y, 0.4), level, zoom });

export const COVER_SHOTS: Record<CoverShot, Framing> = {
  shift: { world: { x: DEFAULT_FOCUS.x - 34, y: DEFAULT_FOCUS.y + 74 }, level: "operational", zoom: 1.22 },
  catalog: at(ENGINEERING_ORIGIN.x + 5.4, ENGINEERING_ORIGIN.y + 6.4, "operational", 1),
  career: at(BOARDROOM_ORIGIN.x + 3.2, BOARDROOM_ORIGIN.y + 1.8),
  daily: at(HUDDLE_ORIGIN.x + 2, HUDDLE_ORIGIN.y + 1.2, "operational", 1.45),
  saves: at(SERVER_ROOM_ORIGIN.x + 4.2, SERVER_ROOM_ORIGIN.y + 2.4, "operational", 1.35),
  hall: at(EXECUTIVE_ORIGIN.x + 1.6, EXECUTIVE_ORIGIN.y + 2.4, "operational", 1.35),
  settings: at(NOC_ORIGIN.x + 1.6, NOC_ORIGIN.y + 2.2, "operational", 1.35),
  credits: at((BREAKROOM_ORIGIN.x + RECEPTION_ORIGIN.x) / 2, BREAKROOM_ORIGIN.y + 2),
};

// a slow glide between framings; under reduced motion the controller snaps, so the menu keeps one shot
const OMEGA_SHOT = 2.4;
const OMEGA_LEAVE = 4.2;

// the title slides the scene 17.5 % to the right and hangs the wall over the left third (game.css):
// this much of the view, on each side, cannot be seen
const COVER_SHIFT = 0.175;
let covering = false;
export function coverClipPx(viewWidth: number): number {
  return covering && typeof window !== "undefined" && window.innerWidth > 820 ? viewWidth * COVER_SHIFT : 0;
}

let current: CoverShot = "shift";
const listeners = new Set<(shot: CoverShot) => void>();

export function lookAtCover(shot: CoverShot): void {
  if (shot === current) return;
  current = shot;
  listeners.forEach((l) => l(shot));
}

// attaches the cover camera while the title is up; the returned function gives the camera back
/**
 * How often someone standing or sitting still updates. The title frames the office closer than play
 * does, which would double the work for people nobody is directing: on the lighter tiers they keep the
 * pace of small figures there. Walkers are never slowed.
 */
export function stillHz(idleHz: number, far: boolean): number {
  return far || (covering && idleHz <= 20) ? Math.max(6, idleHz / 2) : idleHz;
}

export function offscreenHz(): number {
  return covering ? 2 : 5;
}

export function runCoverCamera(controller: CameraController, reduced: () => boolean): () => void {
  const before = controller.getTarget();
  const fly = (shot: CoverShot, snap = false) => {
    const f = COVER_SHOTS[shot];
    controller.flyToWorld(f.world, controller.getLevels()[f.level] * f.zoom, { auto: true, snap, omega: OMEGA_SHOT });
  };
  current = "shift";
  covering = true;
  fly("shift", true);
  const listener = (shot: CoverShot) => { if (!reduced()) fly(shot); };
  listeners.add(listener);
  return () => {
    covering = false;
    listeners.delete(listener);
    controller.flyTo(before, { auto: true, omega: OMEGA_LEAVE });
  };
}
