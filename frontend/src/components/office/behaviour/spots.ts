// THE SPOT CATALOGUE: every place a person stays at (seats, standing spots, posts), with its zone,
// what it is used for, which way a person faces there and what they look at. Positions come from
// the waypoint graph (officeGeometry.LIVING_POINTS + the original roster nodes).
import { CAFE_ORIGIN, GridPoint, NOC_ORIGIN, RACK_ORDER, rackOrigin } from "../officeGeometry";
import { WalkerBand, bandOf } from "../rosterPlan";
import { GraphNode, Heading, LIVE, NODE, OFFICE_GRAPH, WaypointGraph, rackStandNodeId } from "../waypointGraph";
import { OBJECT } from "./reservations";
import type { NocStageName } from "./types";

export type Zone = "bay" | "huddle" | "open" | "lounge" | "vault" | "lobby" | "exec" | "noc" | "cafe";

export type SpotUse =
  | "coffee"
  | "chat"
  | "rest-seat"
  | "pingpong"
  | "present"
  | "audience"
  | "window"
  | "rack"
  | "panel"
  | "wait"
  | "host"
  | "exec-home"
  | "exec-talk"
  | "host-meeting"
  | "guest"
  | "exec-rest"
  | "operator"
  | "watch"
  | "crisis-table"
  | "stool"
  | "barista"
  | "sofa"
  | "beanbag"
  | "game";

export interface Spot {
  id: string;
  x: number;
  y: number;
  zone: Zone;
  uses: readonly SpotUse[];
  heading: Heading;
  lookAt?: GridPoint;
  seat: boolean;
  lounging: boolean;
  // a shared object the spot operates (claimed together with the spot)
  object?: string;
  minNoc?: NocStageName;
  minTeam?: number;
  // a post nobody walks to (the barista's)
  isStatic?: boolean;
  band: WalkerBand;
}

// the unit vector each isometric heading faces (world grid): n* = toward -(x+y), *e = toward +(x-y)
export const HEADING_VEC: Record<Heading, GridPoint> = {
  ne: { x: 0, y: -1 },
  nw: { x: -1, y: 0 },
  se: { x: 1, y: 0 },
  sw: { x: 0, y: 1 },
};

// THE HEADING THAT BEST FACES A WORLD POINT (one of the four; within 45 degrees by construction)
export function headingToward(from: GridPoint, to: GridPoint, fallback: Heading = "se"): Heading {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.hypot(dx, dy) < 1e-6) return fallback;
  let best: Heading = fallback;
  let bestDot = -Infinity;
  for (const h of ["ne", "nw", "se", "sw"] as Heading[]) {
    const v = HEADING_VEC[h];
    const dot = v.x * dx + v.y * dy;
    if (dot > bestDot) {
      bestDot = dot;
      best = h;
    }
  }
  return best;
}

export function facingDot(heading: Heading, from: GridPoint, to: GridPoint): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return 1;
  const v = HEADING_VEC[heading];
  return (v.x * dx + v.y * dy) / len;
}

const VIDEO_WALL: GridPoint = { x: NOC_ORIGIN.x + 3.0, y: NOC_ORIGIN.y + 0.1 };
const CRISIS_TABLE: GridPoint = { x: NOC_ORIGIN.x + 4.775, y: NOC_ORIGIN.y + 3.875 };
const WHITEBOARD: GridPoint = { x: 10.95, y: 3.0 };
const ESPRESSO: GridPoint = { x: 10.4, y: 9.35 };
const GAME_TABLE: GridPoint = { x: CAFE_ORIGIN.x + 0.9, y: CAFE_ORIGIN.y + 2.5 };

interface SpotDef {
  id: string;
  zone: Zone;
  uses: SpotUse[];
  heading?: Heading;
  lookAt?: GridPoint;
  lounging?: boolean;
  object?: string;
  minNoc?: NocStageName;
  minTeam?: number;
  isStatic?: boolean;
}

function spotDefs(): SpotDef[] {
  const L = LIVE;
  const defs: SpotDef[] = [
    { id: L.huddleBoard, zone: "huddle", uses: ["present"], lookAt: WHITEBOARD },
    { id: L.huddleA, zone: "huddle", uses: ["audience"], lookAt: WHITEBOARD },
    { id: L.huddleB, zone: "huddle", uses: ["audience"], lookAt: WHITEBOARD },
    { id: L.huddleC, zone: "huddle", uses: ["audience"], lookAt: WHITEBOARD },
    { id: L.eastSofaA, zone: "open", uses: ["rest-seat"], lounging: true },
    { id: L.eastSofaB, zone: "open", uses: ["rest-seat"], lounging: true },
    { id: L.openWindow, zone: "open", uses: ["window"], lookAt: { x: 21.2, y: -0.3 } },
    { id: NODE.loungeCoffee, zone: "lounge", uses: ["coffee"], heading: "ne", lookAt: ESPRESSO, object: OBJECT.espresso },
    { id: L.loungeChat, zone: "lounge", uses: ["chat"] },
    { id: NODE.loungeSofaA, zone: "lounge", uses: ["rest-seat"], heading: "sw", lounging: true },
    { id: NODE.loungeSofaB, zone: "lounge", uses: ["rest-seat"], heading: "sw", lounging: true },
    { id: L.pingpongWest, zone: "lounge", uses: ["pingpong"], object: OBJECT.pingpong },
    { id: L.pingpongEast, zone: "lounge", uses: ["pingpong"], object: OBJECT.pingpong },
    { id: L.vaultPanel, zone: "vault", uses: ["panel"], lookAt: { x: 7.6, y: 3.3 } },
    { id: L.lobbyWait, zone: "lobby", uses: ["wait"] },
    { id: L.lobbyHost, zone: "lobby", uses: ["host"] },
    { id: L.execWindow, zone: "exec", uses: ["exec-home", "window"], lookAt: { x: 25.3, y: -0.8 } },
    { id: L.execTalkA, zone: "exec", uses: ["exec-talk"] },
    { id: L.execTalkB, zone: "exec", uses: ["exec-talk"] },
    { id: L.execHost, zone: "exec", uses: ["host-meeting"] },
    { id: L.execGuest, zone: "exec", uses: ["guest"] },
    { id: L.execSofa, zone: "exec", uses: ["exec-rest"], lounging: true },
    { id: L.nocWatchA, zone: "noc", uses: ["watch"], lookAt: VIDEO_WALL, minNoc: "operational" },
    { id: L.nocWatchB, zone: "noc", uses: ["watch"], lookAt: VIDEO_WALL, minNoc: "operational" },
    { id: L.nocTableA, zone: "noc", uses: ["crisis-table"], lookAt: CRISIS_TABLE, minNoc: "full" },
    { id: L.nocTableB, zone: "noc", uses: ["crisis-table"], lookAt: CRISIS_TABLE, minNoc: "full" },
    { id: L.nocTableC, zone: "noc", uses: ["crisis-table"], lookAt: CRISIS_TABLE, minNoc: "full" },
    { id: L.cafeBarista, zone: "cafe", uses: ["barista"], lookAt: { x: CAFE_ORIGIN.x + 1.0, y: CAFE_ORIGIN.y + 0.4 }, isStatic: true },
    { id: L.cafeSofaA, zone: "cafe", uses: ["sofa"], lounging: true },
    { id: L.cafeSofaB, zone: "cafe", uses: ["sofa"], lounging: true },
    { id: L.cafeBeanbagA, zone: "cafe", uses: ["beanbag"], lounging: true, minTeam: 3 },
    { id: L.cafeBeanbagB, zone: "cafe", uses: ["beanbag"], lounging: true, minTeam: 3 },
    { id: L.cafeGameWest, zone: "cafe", uses: ["game"], lookAt: GAME_TABLE },
    { id: L.cafeGameSouth, zone: "cafe", uses: ["game"], lookAt: GAME_TABLE },
  ];
  ([0, 1, 2] as const).forEach((i) =>
    defs.push({ id: L[`nocSeat${i}`], zone: "noc", uses: ["operator"], lookAt: VIDEO_WALL, minNoc: "operational" })
  );
  ([0, 1, 2, 3] as const).forEach((i) => {
    const node = OFFICE_GRAPH.nodes.get(L[`cafeStool${i}`])!;
    defs.push({ id: L[`cafeStool${i}`], zone: "cafe", uses: ["stool"], lookAt: { x: node.x, y: CAFE_ORIGIN.y + 0.4 } });
  });
  RACK_ORDER.forEach((serviceId, i) => {
    const o = rackOrigin(i);
    defs.push({ id: rackStandNodeId(serviceId), zone: "vault", uses: ["rack"], heading: "ne", lookAt: { x: o.x + 0.27, y: o.y + 0.27 } });
  });
  return defs;
}

export function buildSpots(graph: WaypointGraph = OFFICE_GRAPH): Map<string, Spot> {
  const spots = new Map<string, Spot>();
  for (const def of spotDefs()) {
    const node: GraphNode | undefined = graph.nodes.get(def.id);
    if (!node) continue;
    spots.set(def.id, {
      id: def.id,
      x: node.x,
      y: node.y,
      zone: def.zone,
      uses: def.uses,
      heading: def.heading ?? node.heading ?? (node.face === "left" ? "sw" : "se"),
      lookAt: def.lookAt,
      seat: Boolean(node.seat),
      lounging: Boolean(def.lounging),
      object: def.object,
      minNoc: def.minNoc,
      minTeam: def.minTeam,
      isStatic: def.isStatic,
      band: bandOf(node.x, node.y),
    });
  }
  return spots;
}

export const SPOTS = buildSpots();

const NOC_RANK: Record<NocStageName, number> = { construction: 0, operational: 1, full: 2 };

// IS THE SPOT THERE TODAY (the NOC is fitted out, the cafe has its bean bags, its band is painted)?
export function spotAvailable(spot: Spot, ctx: { nocStage: NocStageName; headcount: number; bands: ReadonlySet<WalkerBand> }): boolean {
  if (spot.minNoc && NOC_RANK[ctx.nocStage] < NOC_RANK[spot.minNoc]) return false;
  if (spot.minTeam && ctx.headcount < spot.minTeam) return false;
  return ctx.bands.has(spot.band);
}

export function spotsFor(use: SpotUse, spots: ReadonlyMap<string, Spot> = SPOTS): Spot[] {
  return [...spots.values()].filter((s) => s.uses.includes(use));
}
