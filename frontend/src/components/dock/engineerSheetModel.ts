import type { AuditLogEntry, Engineer, Incident } from "../../types/game";
import { deriveWorkerMood } from "../office/engineerMood";
import type { WorkerMood } from "../office/OfficeWorker";
import { planTargets, workedServiceIds, type WalkerPlace } from "../office/rosterPlan";
import { isSpecialistMatch } from "../../utils/staffCoverage";

// PURE READ MODEL FOR THE ENGINEER CHARACTER SHEET. Everything here is derived from telemetry the
// client already has (the engineer row, the live incidents, the client-side resolved history, the
// recent audit window) and from the same office plan the scene animates. Nothing is invented: when a
// value is not in the data, the model says so (null / empty) and the sheet shows an honest empty state.

export type SheetActivity =
  | { kind: "off_shift" }
  | { kind: "resting" }
  | { kind: "working"; incidentTitle: string; serviceId: string }
  | { kind: "alarm"; serviceId: string }
  | { kind: "monitoring"; serviceId: string }
  | { kind: "standby" };

export type SheetPlace = WalkerPlace | "entering";

export interface SheetLocation {
  place: SheetPlace;
  // the service whose desk / rack they are at (null for reserve desks and the lounge)
  serviceId: string | null;
  // set while the sprite is walking somewhere else
  heading: WalkerPlace | null;
}

export interface SheetProgress {
  level: number;
  xp: number;
  // XP still needed for the next level; null at the level cap
  toNext: number | null;
  // 0..1 share of the total XP the next level needs (1 at the cap)
  ratio: number;
}

export interface SheetIncidentRow {
  id: string;
  title: string;
  severity: Incident["severity"];
  status: Incident["status"];
  createdTick: number;
  resolvedTick: number | null;
  mttaSeconds: number;
  mttrSeconds: number;
  active: boolean;
}

export type SheetRecordEvent =
  | { kind: "hired"; tick: number; id: string }
  | { kind: "rotated"; tick: number; id: string; status: Engineer["on_call_status"] }
  | { kind: "leveled"; tick: number; id: string; level: number };

// XP progress without duplicating the backend level thresholds: the share of the XP total the next
// level requires (xp / (xp + still-needed)). Missing progression fields (older frames) -> null
export function progressOf(engineer: Pick<Engineer, "xp" | "level" | "xp_to_next">): SheetProgress | null {
  if (engineer.level === undefined) return null;
  const xp = Math.max(0, engineer.xp ?? 0);
  const toNext = engineer.xp_to_next ?? null;
  if (toNext === null) return { level: engineer.level, xp, toNext: null, ratio: 1 };
  const need = xp + Math.max(0, toNext);
  return { level: engineer.level, xp, toNext, ratio: need > 0 ? xp / need : 0 };
}

const WORKED: ReadonlySet<Incident["status"]> = new Set(["acknowledged", "mitigated"]);

export function activityOf(engineer: Engineer, incidents: readonly Incident[]): SheetActivity {
  if (engineer.on_call_status === "off_duty") return { kind: "off_shift" };
  if (engineer.on_call_status === "resting") return { kind: "resting" };
  const serviceId = engineer.assigned_service_id;
  if (!serviceId) return { kind: "standby" };
  const open = incidents.filter((i) => i.service_id === serviceId && i.status !== "resolved");
  const worked = open.find((i) => WORKED.has(i.status));
  if (worked) return { kind: "working", incidentTitle: worked.title, serviceId };
  if (open.length > 0) return { kind: "alarm", serviceId };
  return { kind: "monitoring", serviceId };
}

export function moodOf(engineer: Engineer, incidents: readonly Incident[]): WorkerMood {
  const serviceId = engineer.assigned_service_id;
  const open = serviceId ? incidents.filter((i) => i.service_id === serviceId && i.status !== "resolved") : [];
  const investigating = open.some((i) => i.status === "acknowledged");
  const mitigating = open.some((i) => i.status === "mitigated");
  return deriveWorkerMood(engineer, open.length > 0, investigating, mitigating);
}

// where the office plan puts this engineer; a live walker (when the office scene is mounted) wins,
// because it also knows when someone is still walking in or crossing the floor
export function locationOf(
  engineer: Engineer,
  engineers: readonly Engineer[],
  incidents: readonly Incident[],
  live?: { place: SheetPlace; destination?: WalkerPlace } | null
): SheetLocation | null {
  const planned = planTargets(engineers, new Set(workedServiceIds(incidents))).find((p) => p.id === engineer.id);
  if (live) {
    const heading = live.destination && live.destination !== live.place ? live.destination : null;
    const serviceId = live.place === "desk" || live.place === "server" ? engineer.assigned_service_id : null;
    return { place: live.place, serviceId, heading };
  }
  if (!planned) return null;
  return { place: planned.place, serviceId: planned.place === "server" ? engineer.assigned_service_id : planned.serviceId, heading: null };
}

export function specialistOf(engineer: Engineer): boolean | null {
  return engineer.assigned_service_id ? isSpecialistMatch(engineer.core_competency, engineer.assigned_service_id) : null;
}

// incidents on the service this engineer covers: the live ones first, then the client's resolved
// history (the store keeps the last few of this session). The backend does not attribute incidents
// to people, so this is "their service", never "their personal record"
export function incidentHistoryOf(
  engineer: Engineer,
  active: readonly Incident[],
  resolved: readonly Incident[],
  limit = 6
): SheetIncidentRow[] {
  const serviceId = engineer.assigned_service_id;
  if (!serviceId) return [];
  const row = (i: Incident, isActive: boolean): SheetIncidentRow => ({
    id: i.id,
    title: i.title,
    severity: i.severity,
    status: i.status,
    createdTick: i.created_tick,
    resolvedTick: i.resolved_tick,
    mttaSeconds: i.mtta_seconds,
    mttrSeconds: i.mttr_seconds,
    active: isActive,
  });
  const live = active.filter((i) => i.service_id === serviceId && i.status !== "resolved").map((i) => row(i, true));
  const seen = new Set(live.map((r) => r.id));
  const done = resolved.filter((i) => i.service_id === serviceId && !seen.has(i.id)).map((i) => row(i, false));
  return [...live, ...done].slice(0, limit);
}

// the audit events the backend ledgers with this engineer's id, newest first
export function recordOf(engineerId: string, audits: readonly AuditLogEntry[]): SheetRecordEvent[] {
  const out: SheetRecordEvent[] = [];
  for (const a of audits) {
    if (a.details?.engineer_id !== engineerId) continue;
    if (a.event_type === "ENGINEER_HIRED") out.push({ kind: "hired", tick: a.tick, id: a.id });
    else if (a.event_type === "SHIFT_ROTATED") {
      const status = a.details.new_status;
      if (status === "on_duty" || status === "off_duty" || status === "resting") out.push({ kind: "rotated", tick: a.tick, id: a.id, status });
    } else if (a.event_type === "ENGINEER_LEVELED_UP") {
      const level = Number(a.details.level);
      if (Number.isFinite(level)) out.push({ kind: "leveled", tick: a.tick, id: a.id, level });
    }
  }
  return out.sort((x, y) => y.tick - x.tick);
}
