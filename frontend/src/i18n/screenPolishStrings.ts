import type { Language } from "./language";

// small strings added by the Phase 14 interface finish (loading / empty / disabled-reason lines
// across menus and dock panels). Kept in their own module like cameraStrings.ts.
export interface ScreenPolishStrings {
  savesLoading: string;
  emptySlotHint: string;
  saveUnavailable: string;
  incompatibleReason: string;
  completed: string;
  lockedHint: (requirement: string) => string;
  needPrestige: (missing: number) => string;
  alreadyPosted: string;
  actionInProgress: string;
  companyNameRequired: string;
  maxInjections: (n: number) => string;
  pasteCodeFirst: string;
  fixErrorsFirst: (n: number) => string;
  replayNoEvents: string;
  replayFinished: string;
  launchInProgress: string;
}

const EN: ScreenPolishStrings = {
  savesLoading: "Loading saved games…",
  emptySlotHint: "Nothing saved here yet",
  saveUnavailable: "Saving is unavailable right now",
  incompatibleReason: "Saved by an older version, it can no longer be loaded",
  completed: "Completed",
  lockedHint: (requirement) => `Locked: ${requirement}`,
  needPrestige: (missing) => `Needs ${missing} more prestige points`,
  alreadyPosted: "Already posted",
  actionInProgress: "Another update is being posted",
  companyNameRequired: "Type a company name to continue",
  maxInjections: (n) => `Up to ${n} injections per scenario`,
  pasteCodeFirst: "Paste a scenario code first",
  fixErrorsFirst: (n) => (n === 1 ? "Fix 1 problem before launching" : `Fix ${n} problems before launching`),
  replayNoEvents: "No recorded events to replay",
  replayFinished: "Replay finished",
  launchInProgress: "A launch is already in progress",
};

const PT: ScreenPolishStrings = {
  savesLoading: "Carregando partidas salvas…",
  emptySlotHint: "Nada salvo aqui ainda",
  saveUnavailable: "Não é possível salvar agora",
  incompatibleReason: "Salvo por uma versão antiga, não pode mais ser carregado",
  completed: "Concluído",
  lockedHint: (requirement) => `Bloqueado: ${requirement}`,
  needPrestige: (missing) => `Faltam ${missing} pontos de prestígio`,
  alreadyPosted: "Já publicado",
  actionInProgress: "Outra atualização está sendo publicada",
  companyNameRequired: "Digite um nome de empresa para continuar",
  maxInjections: (n) => `Até ${n} injeções por cenário`,
  pasteCodeFirst: "Cole um código de cenário primeiro",
  fixErrorsFirst: (n) => (n === 1 ? "Corrija 1 problema antes de iniciar" : `Corrija ${n} problemas antes de iniciar`),
  replayNoEvents: "Nenhum evento gravado para reproduzir",
  replayFinished: "Reprodução concluída",
  launchInProgress: "Já há uma operação sendo iniciada",
};

const ES: ScreenPolishStrings = {
  savesLoading: "Cargando partidas guardadas…",
  emptySlotHint: "Todavía no hay nada guardado aquí",
  saveUnavailable: "No se puede guardar en este momento",
  incompatibleReason: "Guardada con una versión antigua, ya no se puede cargar",
  completed: "Completado",
  lockedHint: (requirement) => `Bloqueado: ${requirement}`,
  needPrestige: (missing) => `Faltan ${missing} puntos de prestigio`,
  alreadyPosted: "Ya publicado",
  actionInProgress: "Se está publicando otra actualización",
  companyNameRequired: "Escribe un nombre de empresa para continuar",
  maxInjections: (n) => `Hasta ${n} inyecciones por escenario`,
  pasteCodeFirst: "Pega primero un código de escenario",
  fixErrorsFirst: (n) => (n === 1 ? "Corrige 1 problema antes de iniciar" : `Corrige ${n} problemas antes de iniciar`),
  replayNoEvents: "No hay eventos grabados para reproducir",
  replayFinished: "Reproducción terminada",
  launchInProgress: "Ya se está iniciando una operación",
};

export const SCREEN_POLISH_STRINGS: Record<Language, ScreenPolishStrings> = { en: EN, "pt-BR": PT, es: ES };

export function screenPolishStrings(language: Language): ScreenPolishStrings {
  return SCREEN_POLISH_STRINGS[language] ?? EN;
}
