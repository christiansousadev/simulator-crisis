// LIVE REGISTRY OF THE PEOPLE ON THE FLOOR. Each OfficeWorker registers a cheap position getter so
// the camera can follow someone and the minimap can plot everyone, without React state per frame.

/**
 * STABLE ANIMATION CONTRACT for tests, benchmarks and debugging. It describes the person's motion in
 * world terms (root, knees, feet, state) and never the SVG structure, so a redesign of the figure's
 * markup cannot silently break the "the character really moves and articulates" checks.
 */
export interface ActorProbe {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  state: string;
  gait: string;
  gesture: string | null;
  // body-local knee/ankle heights and forward offsets of both legs, rounded (articulation proof)
  legs: [number, number, number, number, number, number, number, number];
  // world positions of both feet (foot locking proof) and whether each is planted
  feet: Array<{ x: number; y: number; planted: boolean }>;
  // how many full animation updates this person received (throttling/culling proof)
  updates: number;
}

export interface ActorEntry {
  id: string;
  label: string;
  role: string;
  // grid position (tiles) and height (z units)
  position: () => { x: number; y: number; z: number };
  /** scene role of the actor ("engineer", "patrol", "ambient-…") */
  kind?: string;
  probe?: () => ActorProbe;
}

const actors = new Map<string, ActorEntry>();
const listeners = new Set<() => void>();

export function registerActor(entry: ActorEntry): () => void {
  actors.set(entry.id, entry);
  listeners.forEach((l) => l());
  return () => {
    if (actors.get(entry.id) === entry) actors.delete(entry.id);
    listeners.forEach((l) => l());
  };
}

export function getActor(id: string): ActorEntry | undefined {
  return actors.get(id);
}

export function listActors(): ActorEntry[] {
  return [...actors.values()];
}

export function subscribeActors(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** snapshot of every registered person's probe (read-only; exposed as window.__IZ_ACTORS__) */
export function probeActors(kind?: string): Array<ActorProbe & { id: string; kind?: string }> {
  const out: Array<ActorProbe & { id: string; kind?: string }> = [];
  for (const a of actors.values()) {
    if (kind && a.kind !== kind) continue;
    const p = a.probe?.();
    if (p) out.push({ id: a.id, kind: a.kind, ...p });
  }
  return out;
}

if (typeof window !== "undefined") {
  (window as unknown as { __IZ_ACTORS__?: typeof probeActors }).__IZ_ACTORS__ = probeActors;
}

// ask the office camera to follow a person (handled by IsometricOffice)
export const FOCUS_ACTOR_EVENT = "incidentzero:focus-actor";

export function requestFocusActor(id: string): void {
  window.dispatchEvent(new CustomEvent(FOCUS_ACTOR_EVENT, { detail: { id } }));
}

// ask the office camera to centre a person once, without following them ("locate")
export const LOCATE_ACTOR_EVENT = "incidentzero:locate-actor";

export function requestLocateActor(id: string): void {
  window.dispatchEvent(new CustomEvent(LOCATE_ACTOR_EVENT, { detail: { id } }));
}

// the camera publishes who it is following so UI (roster cards, character sheet) can show it
let followedId: string | null = null;
const followListeners = new Set<() => void>();

export function setFollowedActor(id: string | null): void {
  if (followedId === id) return;
  followedId = id;
  followListeners.forEach((l) => l());
}

export function getFollowedActor(): string | null {
  return followedId;
}

export function subscribeFollowedActor(listener: () => void): () => void {
  followListeners.add(listener);
  return () => followListeners.delete(listener);
}

// stop following (the camera listens; UI buttons call this)
export const STOP_FOLLOW_EVENT = "incidentzero:stop-follow";

export function requestStopFollow(): void {
  window.dispatchEvent(new CustomEvent(STOP_FOLLOW_EVENT));
}
