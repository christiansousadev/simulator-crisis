// THE SPATIAL ONE-SHOT API FOR GAMEPLAY / BEHAVIOUR / ANIMATION CODE. Callers say what happened and
// where; this module decides whether it is heard, how loud, from which side, and keeps crowds sane:
//
//   import { sfx } from "../../utils/sfx";
//   sfx.emit("footstep", { x, y });                    // svg user-space point (isoMath.project output)
//   sfx.emit("door", { x: 12.5, y: 4, space: "grid" }); // or tile coordinates
//   sfx.emit("coffee");                                 // no position: centred, full level
//
// emit() is rate limited per kind (FOLEY[kind].minGapMs) and capped per kind (maxVoices), so twenty
// walkers never produce twenty simultaneous footsteps. Sounds that would be inaudible (far off
// screen, zoomed far out) are culled before they spend the rate budget or a voice.

import { allowRate, beginVoice } from "./audioEngine";
import { gridToWorld, spatialFor, SPATIAL, type SpatialParams } from "./audioSpatial";
import { FOLEY, type FoleyKind } from "./foley";

export type { FoleyKind } from "./foley";

export interface EmitPoint {
  x: number;
  y: number;
  // "world" (default): svg user space before the camera; "grid": tile coordinates
  space?: "world" | "grid";
}

function placement(at?: EmitPoint): SpatialParams {
  if (!at) return { pan: 0, gain: 1, distance: 0 };
  const world = at.space === "grid" ? gridToWorld(at.x, at.y) : { x: at.x, y: at.y };
  return spatialFor(world);
}

function play(kind: FoleyKind, place: SpatialParams, positioned: boolean): boolean {
  const rule = FOLEY[kind];
  const v = beginVoice({
    bus: rule.bus,
    priority: rule.priority,
    kind,
    maxPerKind: rule.maxVoices,
    gain: place.gain,
    pan: positioned ? place.pan : undefined,
  });
  if (!v) return false;
  rule.play(v);
  return true;
}

// PLAY A WORLD SOUND AT A WORLD POINT NOW (VOICE LIMITS APPLY, NO RATE LIMIT). True if it sounded
export function playAt(kind: FoleyKind, worldX: number, worldY: number): boolean {
  if (!FOLEY[kind]) return false;
  const place = placement({ x: worldX, y: worldY });
  if (place.gain < SPATIAL.minAudible) return false;
  return play(kind, place, true);
}

// REPORT A WORLD EVENT; RATE LIMITED AND CULLED. True if it sounded
export function emit(kind: FoleyKind, at?: EmitPoint): boolean {
  if (!FOLEY[kind]) return false;
  const place = placement(at);
  if (place.gain < SPATIAL.minAudible) return false;
  if (!allowRate(`foley:${kind}`, FOLEY[kind].minGapMs)) return false;
  return play(kind, place, at !== undefined);
}

export const sfx = { emit, playAt };
