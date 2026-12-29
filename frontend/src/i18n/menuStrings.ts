import type { Language } from "./language";

// copy of the redesigned menus that has no older home (reception wall, shift sheets, scenes)
export interface MenuStrings {
  runSheet: string;
  runCompany: string;
  runRole: string;
  runClock: string;
  runNow: string;
  runGoal: string;
  runTickets: (n: number) => string;
  soundOn: string;
  soundOff: string;
  team: string;
  length: string;
  record: string;
  sameForAll: string;
  shiftHours: (ticks: number) => string;
  open: string;
  careerLine: string;
  dailyLine: string;
  restartBody: string;
  notPlayed: string;
  shelfHint: string;
  victories: string;
  rules: string;
  shareCode: string;
  levelDefault: string;
}

const EN: MenuStrings = {
  runSheet: "Shift in progress",
  runCompany: "Company",
  runRole: "Your role",
  runClock: "Clock",
  runNow: "Right now",
  runGoal: "Still to do",
  runTickets: (n) => (n === 1 ? "1 open ticket" : `${n} open tickets`),
  soundOn: "Sound on",
  soundOff: "Sound off",
  team: "Team",
  length: "Length",
  record: "Your best",
  sameForAll: "Everything else is the same at every level.",
  shiftHours: (ticks) => (ticks > 288 ? `${Math.round(ticks / 96)} working days` : `${ticks / 12} hours on the office clock`),
  open: "Open",
  careerLine: "From trainee to CTO, one promotion at a time. Your progress stays between games.",
  dailyLine: "One shift a day, the same for everyone, with a single official attempt.",
  restartBody: "The current game ends here and starts again from the beginning. Saved games are kept.",
  notPlayed: "Not finished yet",
  shelfHint: "Choose a trophy to read its record.",
  victories: "Victories",
  rules: "Rules",
  shareCode: "Share it",
  levelDefault: "Starting point",
};

const PT: MenuStrings = {
  runSheet: "Turno em andamento",
  runCompany: "Empresa",
  runRole: "Seu cargo",
  runClock: "Relógio",
  runNow: "Agora",
  runGoal: "Falta cumprir",
  runTickets: (n) => (n === 1 ? "1 chamado aberto" : `${n} chamados abertos`),
  soundOn: "Som ligado",
  soundOff: "Som desligado",
  team: "Equipe",
  length: "Duração",
  record: "Seu recorde",
  sameForAll: "O resto é igual em todos os níveis.",
  shiftHours: (ticks) => (ticks > 288 ? `${Math.round(ticks / 96)} dias úteis` : `${ticks / 12} horas no relógio do escritório`),
  open: "Abrir",
  careerLine: "De estagiário a CTO, uma promoção por vez. O progresso continua de um jogo para o outro.",
  dailyLine: "Um turno por dia, igual para todo mundo, com uma única tentativa oficial.",
  restartBody: "A partida atual termina aqui e recomeça do início. As partidas salvas continuam guardadas.",
  notPlayed: "Ainda não concluída",
  shelfHint: "Escolha um troféu para ler o registro.",
  victories: "Vitórias",
  rules: "Regras",
  shareCode: "Compartilhar",
  levelDefault: "Ponto de partida",
};

const ES: MenuStrings = {
  runSheet: "Turno en curso",
  runCompany: "Empresa",
  runRole: "Tu cargo",
  runClock: "Reloj",
  runNow: "Ahora",
  runGoal: "Falta cumplir",
  runTickets: (n) => (n === 1 ? "1 ticket abierto" : `${n} tickets abiertos`),
  soundOn: "Sonido activado",
  soundOff: "Sonido desactivado",
  team: "Equipo",
  length: "Duración",
  record: "Tu récord",
  sameForAll: "Lo demás es igual en todos los niveles.",
  shiftHours: (ticks) => (ticks > 288 ? `${Math.round(ticks / 96)} días hábiles` : `${ticks / 12} horas en el reloj de la oficina`),
  open: "Abrir",
  careerLine: "De aprendiz a CTO, un ascenso a la vez. El progreso sigue de un juego a otro.",
  dailyLine: "Un turno al día, igual para todos, con un único intento oficial.",
  restartBody: "La partida actual termina aquí y vuelve a empezar. Las partidas guardadas se conservan.",
  notPlayed: "Aún sin terminar",
  shelfHint: "Elige un trofeo para leer su registro.",
  victories: "Victorias",
  rules: "Reglas",
  shareCode: "Compartir",
  levelDefault: "Punto de partida",
};

export const MENU_STRINGS: Record<Language, MenuStrings> = { en: EN, "pt-BR": PT, es: ES };

export function menuStrings(language: Language): MenuStrings {
  return MENU_STRINGS[language] ?? EN;
}
