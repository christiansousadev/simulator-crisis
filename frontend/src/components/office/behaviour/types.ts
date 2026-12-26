// shared vocabulary of the living-office behaviour system (see docs/art-direction/BEHAVIOUR_SYSTEM.md)
import type { OnCallStatus } from "../../../types/game";
import type { GridPoint } from "../officeGeometry";
import type { WalkerBand, WalkerPlace } from "../rosterPlan";
import type { StagePlace, WalkerStatus } from "../rosterStage";
import type { Heading } from "../waypointGraph";
import type { CrisisSignal } from "./crisis";

// the animator activities the behaviour system drives through OfficeWorker's `activity` prop.
// The first five exist in characters/animator.ts; the rest are being added by the animation
// stream with exactly these names (OfficeWorker forwards them; until then the animator ignores them).
export type PoseActivity =
  | "inspect"
  | "talk"
  | "present"
  | "phone"
  | "listen"
  | "greet"
  | "point-screen"
  | "wait"
  | "think"
  | "clap"
  | "drink"
  | "diagnose"
  | "relieved";

export type PoseGesture = "look" | "watch" | "sip" | "stretch" | "scratch" | "crossArms" | "handsHips";

// what a person does at the spot they reached (never applied while walking)
export interface Pose {
  task: string;
  activity?: PoseActivity;
  heading?: Heading;
  lookAt?: GridPoint;
  brewing?: boolean;
  action?: "paddle" | "point";
  cheering?: boolean;
  // false = stop typing at the seat (turned to a colleague, watching the wall)
  typing?: boolean;
  lounging?: boolean;
  gestures?: readonly PoseGesture[];
  // the alarm reaction beat (startle + worry)
  alarmed?: boolean;
  interaction?: string;
}

// props carried while walking as well (a mug back from the coffee machine, a laptop to the rack)
export interface Carry {
  mug?: boolean;
  laptop?: boolean;
}

export interface BehaviourEntry {
  task: string;
  pose: Pose | null;
  carry: Carry;
}

export type AmbientRole = "executive" | "operator" | "barista" | "patron" | "visitor" | "technician";
export type ActorRole = AmbientRole | "engineer";
export type NocStageName = "construction" | "operational" | "full";

// one hired engineer as the simulation (telemetry) sees them, plus the roster plan's baseline
export interface EngineerInput {
  id: string;
  // where the roster plan (rosterPlan.planTargets) puts them: their seat, their rack, the lounge
  baseline: { nodeId: string; place: WalkerPlace; serviceId: string | null };
  onCall: OnCallStatus;
  stamina: number;
  stress: number;
  level: number;
  // their own service has an incident or is not healthy: they never wander off
  alarm: boolean;
  // a brand-new hire walking in through reception
  fresh: boolean;
  // support games (B03): what the person visibly does for a server-confirmed piece of work; a
  // new key ends the current pose so the change shows at once
  duty?: { key: string; activity?: PoseActivity; typing?: boolean; breakCoffee?: boolean; fieldKit?: boolean; hurry?: boolean };
}

export interface WorldInput {
  engineers: readonly EngineerInput[];
  crisis: CrisisSignal;
  headcount: number;
  upgrades: readonly string[];
  nocStage: NocStageName;
  reduced: boolean;
  // painter bands actually mounted in the scene (a spot in an unmounted band is never used)
  bands: ReadonlySet<WalkerBand>;
  // where the worst failing rack is (what people turn to look at when the alarm goes off)
  crisisPoint: GridPoint | null;
  // most ambient (non-staff) people on the floor at once; follows the graphics tier (performance)
  ambientCap?: number;
}

// the walking stage as the behaviour system needs it (RosterChoreographer implements it)
export interface Mover {
  status(id: string): WalkerStatus | undefined;
}

export interface TimelineEvent {
  t: number;
  text: string;
}

export type { StagePlace };
