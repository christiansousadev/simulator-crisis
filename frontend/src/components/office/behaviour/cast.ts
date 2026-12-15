// THE AMBIENT CAST: the people of the living office who are not hired engineers. They are a separate
// actor kind (data-actor="ambient-<role>"), never part of the roster, HR, the staff count or the store,
// and they never change anything in the simulation. How many there are follows the company's size and
// progression, under a hard performance budget.
import { LIVE } from "../waypointGraph";
import type { AmbientRole, NocStageName } from "./types";

// at most this many ambient people of the living office at once (each OfficeWorker ~0.2 ms/update)
export const AMBIENT_CAP = 8;

export interface CastMember {
  id: string;
  role: AmbientRole;
  // the node they stay at when nothing else is going on (null = picks a free spot of their zone)
  home: string | null;
  // walks in and out (visitors, technicians) instead of being part of the furniture
  transient: boolean;
  // lower numbers keep their place when the cap is reached
  rank: number;
}

export interface CastInput {
  headcount: number;
  upgrades: readonly string[];
  nocStage: NocStageName;
}

// WHO IS AROUND FOR A COMPANY OF THIS SIZE (transient visitors/technicians are scheduled separately)
export function residentCast(input: CastInput): CastMember[] {
  const { headcount, upgrades, nocStage } = input;
  const cast: CastMember[] = [{ id: "ambient-exec-ceo", role: "executive", home: LIVE.execWindow, transient: false, rank: 0 }];
  if (nocStage !== "construction") cast.push({ id: "ambient-noc-1", role: "operator", home: LIVE.nocSeat1, transient: false, rank: 1 });
  if (headcount >= 2) cast.push({ id: "ambient-patron-1", role: "patron", home: null, transient: false, rank: 4 });
  if (headcount >= 3) cast.push({ id: "ambient-barista", role: "barista", home: LIVE.cafeBarista, transient: false, rank: 2 });
  if (headcount >= 5 || upgrades.length >= 4) cast.push({ id: "ambient-exec-cfo", role: "executive", home: LIVE.execSofa, transient: false, rank: 3 });
  if (nocStage === "full") cast.push({ id: "ambient-noc-2", role: "operator", home: LIVE.nocSeat0, transient: false, rank: 5 });
  if (headcount >= 6) cast.push({ id: "ambient-patron-2", role: "patron", home: null, transient: false, rank: 7 });
  return cast;
}

// visitors come once the company has clients; a field technician once there is equipment to service
export function visitorsWelcome(input: CastInput): boolean {
  return input.headcount >= 2;
}

export function technicianWelcome(input: CastInput): boolean {
  return input.upgrades.length >= 2 || input.headcount >= 4;
}

export const VISITOR_INTERVAL_MS: [number, number] = [70_000, 150_000];
export const TECHNICIAN_INTERVAL_MS: [number, number] = [110_000, 210_000];

// KEEP THE CAST UNDER THE CAP: the lowest ranks stay
export function capCast(members: CastMember[], cap = AMBIENT_CAP): CastMember[] {
  return [...members].sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id)).slice(0, cap);
}
