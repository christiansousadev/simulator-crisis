// the hierarchical state of one person: Routine (mode) -> Task (Run) -> Step
import type { GridPoint } from "../officeGeometry";
import type { ActorKind, StagePlace } from "../rosterStage";
import type { Heading } from "../waypointGraph";
import type { Rng } from "./random";
import type { Traits } from "./traits";
import type { ActorRole, Carry, EngineerInput, Pose } from "./types";

// ROUTINE: what kind of day the person is having right now (set by the simulation/telemetry)
export type Routine = "arriving" | "working" | "pinned" | "responding" | "resting" | "ambient";

// STEP: walk to a node / hold a pose for a while / take part in an interaction / leave the building
export type Step =
  | { kind: "go"; nodeId: string; place: StagePlace }
  | { kind: "do"; ms: number; pose: Pose }
  | { kind: "meet"; interactionId: string }
  | { kind: "leave" };

// TASK RUN: one task in progress. Every run has a hard deadline, so nobody is ever stuck in it.
export interface Run {
  task: string;
  // a pastime: interrupted by a critical alarm
  secondary: boolean;
  // part of the crisis response: never interrupted by the alarm reaction
  crisis: boolean;
  steps: Step[];
  index: number;
  startedAt: number;
  stepStartedAt: number;
  deadline: number;
  // time allowed for the current walk before the run is abandoned and re-planned
  goBudget: number;
  // reservation keys held for this run (released when it ends, whatever the reason)
  claims: string[];
  carry: Carry;
  // the carried props show from this step on (the mug only once it is brewed)
  carryFrom: number;
  hurry: boolean;
  priority: number;
}

export interface Actor {
  id: string;
  kind: ActorKind;
  role: ActorRole;
  traits: Traits;
  rng: Rng;
  present: boolean;
  routine: Routine;
  // the node a person returns to (own desk seat, a resident's post); null = picks a free spot
  home: string | null;
  // where they are being sent right now (kept between runs)
  nodeId: string;
  place: StagePlace;
  run: Run | null;
  nextDecisionAt: number;
  cooldowns: Map<string, number>;
  // a pending reaction (alarm or relief) and its kind
  reactAt: number | null;
  reactKind: "alarm" | "relief";
  fresh: boolean;
  arrived: boolean;
  transient: boolean;
  spawnedAt: number;
  // permanent claims (own desk seat, resident post), outside any run
  homeClaims: string[];
  // the spot a person is standing on between two runs stays theirs until they walk off
  parked: string[];
  eng?: EngineerInput;
}

export type InteractionKind =
  | "chat"
  | "lounge-chat"
  | "desk-help"
  | "standup"
  | "war-room"
  | "pingpong"
  | "greet"
  | "welcome"
  | "exec-metrics"
  | "visitor-meeting"
  | "board-game"
  | "celebrate"
  | "noc-briefing"
  | "barista-chat";

export interface Member {
  actorId: string;
  nodeId: string;
  lead: boolean;
  pos: GridPoint;
  heading: Heading;
  seat: boolean;
  lounging: boolean;
  // where the eyes go while listening when nobody in particular is speaking
  focus: GridPoint;
  // a screen / board / wall this member points at while speaking (desk help, briefing)
  screen?: GridPoint;
}

export interface Interaction {
  id: string;
  kind: InteractionKind;
  members: Member[];
  phase: "gathering" | "active" | "closing" | "ended";
  createdAt: number;
  gatherDeadline: number;
  durationMs: number;
  activeAt: number;
  endsAt: number;
  closingUntil: number;
  speaker: number;
  nextTurnAt: number;
  endReason?: string;
}
