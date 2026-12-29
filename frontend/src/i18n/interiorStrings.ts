import { useGameStore } from "../store/useGameStore";
import type { Language } from "./language";

// strings painted into the office interior (wayfinding plaques, aisle stencils, small screen labels).
// Kept in their own tiny module so the static scene layers do not pull in the large dictionaries.
export interface InteriorStrings {
  plaqueDataCenter: string;
  plaqueEngineering: string;
  plaqueBoardroom: string;
  plaqueExecutive: string;
  plaqueNoc: string;
  plaqueCafe: string;
  coldAisle: string;
  hotAisle: string;
  live: string;
}

const EN: InteriorStrings = {
  plaqueDataCenter: "DATA CENTER",
  plaqueEngineering: "ENGINEERING",
  plaqueBoardroom: "BOARDROOM",
  plaqueExecutive: "EXECUTIVE SUITE",
  plaqueNoc: "NOC",
  plaqueCafe: "CAFÉ",
  coldAisle: "COLD AISLE",
  hotAisle: "HOT AISLE",
  live: "LIVE",
};

const PT: InteriorStrings = {
  plaqueDataCenter: "DATA CENTER",
  plaqueEngineering: "ENGENHARIA",
  plaqueBoardroom: "SALA DO CONSELHO",
  plaqueExecutive: "DIRETORIA",
  plaqueNoc: "NOC",
  plaqueCafe: "CAFÉ",
  coldAisle: "CORREDOR FRIO",
  hotAisle: "CORREDOR QUENTE",
  live: "AO VIVO",
};

const ES: InteriorStrings = {
  plaqueDataCenter: "CENTRO DE DATOS",
  plaqueEngineering: "INGENIERÍA",
  plaqueBoardroom: "SALA DE JUNTAS",
  plaqueExecutive: "DIRECCIÓN",
  plaqueNoc: "NOC",
  plaqueCafe: "CAFÉ",
  coldAisle: "PASILLO FRÍO",
  hotAisle: "PASILLO CALIENTE",
  live: "EN VIVO",
};

export function interiorStrings(language: Language): InteriorStrings {
  if (language === "pt-BR") return PT;
  if (language === "es") return ES;
  return EN;
}

// the interior strings of the active language (re-renders only when the language changes)
export function useInteriorStrings(): InteriorStrings {
  const language = useGameStore((s) => s.language);
  return interiorStrings(language);
}
