import { project, type Point } from "../isoMath";
import type { ZoomLevel } from "../cameraMath";
import {
  BOARDROOM_ORIGIN,
  BOARDROOM_SIZE,
  BREAKROOM_ORIGIN,
  BREAKROOM_SIZE,
  CAFE_ORIGIN,
  CAFE_SIZE,
  ENGINEERING_ORIGIN,
  ENGINEERING_SIZE,
  EXECUTIVE_ORIGIN,
  EXECUTIVE_SIZE,
  NOC_ORIGIN,
  NOC_SIZE,
  RECEPTION_ORIGIN,
  SERVER_ROOM_ORIGIN,
  SERVER_ROOM_SIZE,
} from "../officeGeometry";

// CAMERA SECTOR SHORTCUTS (Shift + 1..8 and the sector menu). Each sector frames the middle of a room
// at the zoom level that shows it whole. Order = shortcut digit.
export type SectorId = "datacenter" | "engineering" | "warroom" | "breakroom" | "reception" | "executive" | "noc" | "cafe";

export interface Sector {
  id: SectorId;
  world: Point;
  level: ZoomLevel;
}

const centre = (o: { x: number; y: number }, s: { width: number; depth: number }, z = 0.4): Point =>
  project(o.x + s.width / 2, o.y + s.depth / 2, z);

export const SECTORS: readonly Sector[] = [
  { id: "datacenter", world: centre(SERVER_ROOM_ORIGIN, SERVER_ROOM_SIZE), level: "operational" },
  { id: "engineering", world: centre(ENGINEERING_ORIGIN, ENGINEERING_SIZE), level: "operational" },
  { id: "warroom", world: centre(BOARDROOM_ORIGIN, BOARDROOM_SIZE), level: "operational" },
  { id: "breakroom", world: centre(BREAKROOM_ORIGIN, BREAKROOM_SIZE), level: "operational" },
  { id: "reception", world: project(RECEPTION_ORIGIN.x + 1, RECEPTION_ORIGIN.y + 1, 0.4), level: "operational" },
  { id: "executive", world: centre(EXECUTIVE_ORIGIN, EXECUTIVE_SIZE), level: "detailed" },
  { id: "noc", world: centre(NOC_ORIGIN, NOC_SIZE), level: "detailed" },
  { id: "cafe", world: centre(CAFE_ORIGIN, CAFE_SIZE), level: "detailed" },
];

export interface SectorStrings {
  menu: string;
  names: Record<SectorId, string>;
}

const EN: SectorStrings = {
  menu: "Go to sector (Shift+1…8)",
  names: {
    datacenter: "Data center",
    engineering: "Engineering",
    warroom: "War room",
    breakroom: "Break room",
    reception: "Reception",
    executive: "Executive suite",
    noc: "Operations center",
    cafe: "Café",
  },
};

const PT: SectorStrings = {
  menu: "Ir para setor (Shift+1…8)",
  names: {
    datacenter: "Data center",
    engineering: "Engenharia",
    warroom: "Sala de guerra",
    breakroom: "Copa",
    reception: "Recepção",
    executive: "Diretoria",
    noc: "Centro de operações",
    cafe: "Cafeteria",
  },
};

const ES: SectorStrings = {
  menu: "Ir al sector (Shift+1…8)",
  names: {
    datacenter: "Centro de datos",
    engineering: "Ingeniería",
    warroom: "Sala de crisis",
    breakroom: "Comedor",
    reception: "Recepción",
    executive: "Dirección",
    noc: "Centro de operaciones",
    cafe: "Cafetería",
  },
};

export function sectorStrings(language: string): SectorStrings {
  if (language === "pt-BR") return PT;
  if (language === "es") return ES;
  return EN;
}
