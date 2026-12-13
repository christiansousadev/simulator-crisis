// LIVE REGISTRY OF THE PEOPLE ON THE FLOOR. Each OfficeWorker registers a cheap position getter so
// the camera can follow someone and the minimap can plot everyone, without React state per frame.

export interface ActorEntry {
  id: string;
  label: string;
  role: string;
  // grid position (tiles) and height (z units)
  position: () => { x: number; y: number; z: number };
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

// ask the office camera to follow a person (handled by IsometricOffice)
export const FOCUS_ACTOR_EVENT = "incidentzero:focus-actor";

export function requestFocusActor(id: string): void {
  window.dispatchEvent(new CustomEvent(FOCUS_ACTOR_EVENT, { detail: { id } }));
}
