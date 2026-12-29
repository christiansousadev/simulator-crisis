// THE OFFICE'S EMOTIONAL STATE, read from real telemetry only:
//   calm      nothing open                         -> routines, breaks, chats, games
//   attentive a P2/P3 is open                      -> shorter breaks, glances at monitors, faster pace
//   critical  a P1 is open or the office is on red -> secondary activities interrupted, war room
//   relief    a critical period just ended         -> celebration, gradual return to routine
export type CrisisPhase = "calm" | "attentive" | "critical" | "relief";

export interface CrisisSignal {
  p1: number;
  p2: number;
  p3: number;
  redAlert: boolean;
}

export const RELIEF_MS = 45_000;

export const CALM_SIGNAL: CrisisSignal = { p1: 0, p2: 0, p3: 0, redAlert: false };

export function basePhase(signal: CrisisSignal): "calm" | "attentive" | "critical" {
  if (signal.p1 > 0 || signal.redAlert) return "critical";
  if (signal.p2 > 0 || signal.p3 > 0) return "attentive";
  return "calm";
}

export interface PhaseChange {
  phase: CrisisPhase;
  previous: CrisisPhase;
  changed: boolean;
}

export class CrisisTracker {
  phase: CrisisPhase = "calm";
  since = 0;
  private reliefUntil = 0;

  update(signal: CrisisSignal, now: number): PhaseChange {
    const previous = this.phase;
    const base = basePhase(signal);
    let next: CrisisPhase;
    if (base === "critical") next = "critical";
    else if (previous === "critical") {
      next = "relief";
      this.reliefUntil = now + RELIEF_MS;
    } else if (previous === "relief" && now < this.reliefUntil) next = "relief";
    else next = base;
    if (next !== previous) {
      this.phase = next;
      this.since = now;
    }
    return { phase: this.phase, previous, changed: next !== previous };
  }

  reset(): void {
    this.phase = "calm";
    this.since = 0;
    this.reliefUntil = 0;
  }
}
