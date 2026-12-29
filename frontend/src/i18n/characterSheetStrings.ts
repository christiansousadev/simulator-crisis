import type { Language } from "./language";

// strings for the engineer character sheet (opened from the roster) and the roster card's sheet /
// camera affordances. Kept in their own small module like cameraStrings.ts, so the sheet does not
// grow the large dictionaries.
export type SheetMoodKey = "idle" | "panic" | "running" | "tired" | "happy" | "recovering";

export interface CharacterSheetStrings {
  title: string;
  openSheet: (name: string) => string;
  close: string;
  level: (n: number) => string;
  maxLevel: string;
  xpOf: (xp: number, total: number) => string;
  xpToNext: (n: number, level: number) => string;
  xpLabel: string;
  progressUnavailable: string;
  vitals: string;
  energy: string;
  stress: string;
  mood: string;
  moods: Record<SheetMoodKey, string>;
  shift: string;
  now: string;
  activity: string;
  location: string;
  activities: {
    offShift: string;
    resting: string;
    working: (title: string) => string;
    alarm: (service: string) => string;
    monitoring: (service: string) => string;
    standby: string;
  };
  places: {
    desk: (service: string) => string;
    deskPlain: string;
    reserve: string;
    server: (service: string) => string;
    serverPlain: string;
    lounge: string;
    entering: string;
    heading: (place: string) => string;
  };
  locationUnknown: string;
  assignment: string;
  reserveAssignment: string;
  specialist: string;
  offSpecialty: string;
  joined: string;
  joinedAt: (day: number, hour: string) => string;
  tenure: (hours: number) => string;
  history: string;
  historyHint: string;
  historyEmpty: string;
  historyUnassigned: string;
  active: string;
  resolved: string;
  mtta: string;
  mttr: string;
  record: string;
  recordEmpty: string;
  hired: string;
  rotated: (status: string) => string;
  leveled: (level: number) => string;
  tick: (n: number) => string;
  locate: string;
  locateHint: string;
  follow: string;
  followHint: string;
  following: string;
  stopFollow: string;
  notOnFloor: string;
  gone: string;
}

const EN: CharacterSheetStrings = {
  title: "Character sheet",
  openSheet: (name) => `Open ${name}'s character sheet`,
  close: "Close character sheet",
  level: (n) => `Level ${n}`,
  maxLevel: "Max level reached",
  xpOf: (xp, total) => `${xp} / ${total} XP`,
  xpToNext: (n, level) => `${n} XP to level ${level}`,
  xpLabel: "Experience",
  progressUnavailable: "No progression data for this engineer yet",
  vitals: "Condition",
  energy: "Energy",
  stress: "Stress",
  mood: "Mood",
  moods: {
    idle: "Steady",
    panic: "Overwhelmed",
    running: "Under pressure",
    tired: "Exhausted",
    happy: "Upbeat",
    recovering: "Recovering",
  },
  shift: "Shift",
  now: "Right now",
  activity: "Activity",
  location: "Location",
  activities: {
    offShift: "Off shift",
    resting: "Resting to recover energy",
    working: (title) => `Working the incident “${title}”`,
    alarm: (service) => `Alarm on ${service}, waiting for acknowledgement`,
    monitoring: (service) => `Monitoring ${service}`,
    standby: "On standby, no service assigned",
  },
  places: {
    desk: (service) => `Desk, ${service} station`,
    deskPlain: "At their desk",
    reserve: "Reserve desk",
    server: (service) => `Server room, ${service} rack`,
    serverPlain: "Server room",
    lounge: "Break lounge",
    entering: "Arriving at reception",
    heading: (place) => `Walking to: ${place}`,
  },
  locationUnknown: "Not on the office floor right now",
  assignment: "Covers",
  reserveAssignment: "Reserve, no service",
  specialist: "Specialist match",
  offSpecialty: "Off-specialty, reduced quality",
  joined: "Joined",
  joinedAt: (day, hour) => `Day ${day} · ${hour}`,
  tenure: (hours) => `${hours} h on the team`,
  history: "Incidents on their service",
  historyHint: "Live and recently resolved incidents on the service this engineer covers, this session",
  historyEmpty: "No incidents on their service so far.",
  historyUnassigned: "Not covering a service, so there is no incident history to show.",
  active: "Active",
  resolved: "Resolved",
  mtta: "MTTA",
  mttr: "MTTR",
  record: "Service record",
  recordEmpty: "Nothing logged for this engineer in the recent audit window.",
  hired: "Hired",
  rotated: (status) => `Shift changed: ${status}`,
  leveled: (level) => `Reached level ${level}`,
  tick: (n) => `Tick ${n}`,
  locate: "Locate in office",
  locateHint: "Centre the camera on them once",
  follow: "Follow",
  followHint: "Keep the camera on them as they move",
  following: "Following",
  stopFollow: "Stop following",
  notOnFloor: "Switch to the office view to find them on the floor",
  gone: "This engineer is no longer on the roster.",
};

const PT: CharacterSheetStrings = {
  title: "Ficha do personagem",
  openSheet: (name) => `Abrir a ficha de ${name}`,
  close: "Fechar a ficha",
  level: (n) => `Nível ${n}`,
  maxLevel: "Nível máximo alcançado",
  xpOf: (xp, total) => `${xp} / ${total} XP`,
  xpToNext: (n, level) => `${n} XP para o nível ${level}`,
  xpLabel: "Experiência",
  progressUnavailable: "Ainda sem dados de progressão para este engenheiro",
  vitals: "Condição",
  energy: "Energia",
  stress: "Estresse",
  mood: "Humor",
  moods: {
    idle: "Tranquilo",
    panic: "Sobrecarregado",
    running: "Sob pressão",
    tired: "Exausto",
    happy: "Animado",
    recovering: "Recuperando",
  },
  shift: "Turno",
  now: "Agora",
  activity: "Atividade",
  location: "Localização",
  activities: {
    offShift: "Fora do turno",
    resting: "Descansando para recuperar energia",
    working: (title) => `Trabalhando no incidente “${title}”`,
    alarm: (service) => `Alarme em ${service}, aguardando reconhecimento`,
    monitoring: (service) => `Monitorando ${service}`,
    standby: "De prontidão, sem serviço atribuído",
  },
  places: {
    desk: (service) => `Mesa, estação de ${service}`,
    deskPlain: "Na própria mesa",
    reserve: "Mesa reserva",
    server: (service) => `Sala de servidores, rack de ${service}`,
    serverPlain: "Sala de servidores",
    lounge: "Copa / área de descanso",
    entering: "Chegando pela recepção",
    heading: (place) => `A caminho de: ${place}`,
  },
  locationUnknown: "Fora do escritório no momento",
  assignment: "Cobre",
  reserveAssignment: "Reserva, sem serviço",
  specialist: "Especialista no serviço",
  offSpecialty: "Fora da especialidade, qualidade reduzida",
  joined: "Contratado",
  joinedAt: (day, hour) => `Dia ${day} · ${hour}`,
  tenure: (hours) => `${hours} h na equipe`,
  history: "Incidentes no serviço coberto",
  historyHint: "Incidentes ativos e resolvidos recentemente no serviço que este engenheiro cobre, nesta partida",
  historyEmpty: "Nenhum incidente neste serviço até agora.",
  historyUnassigned: "Não cobre nenhum serviço, então não há histórico de incidentes.",
  active: "Ativo",
  resolved: "Resolvido",
  mtta: "MTTA",
  mttr: "MTTR",
  record: "Registro de serviço",
  recordEmpty: "Nada registrado para este engenheiro na janela recente de auditoria.",
  hired: "Contratado",
  rotated: (status) => `Turno alterado: ${status}`,
  leveled: (level) => `Chegou ao nível ${level}`,
  tick: (n) => `Tick ${n}`,
  locate: "Localizar no escritório",
  locateHint: "Centraliza a câmera na pessoa uma vez",
  follow: "Acompanhar",
  followHint: "Mantém a câmera na pessoa enquanto ela se move",
  following: "Acompanhando",
  stopFollow: "Parar de acompanhar",
  notOnFloor: "Mude para a visão do escritório para encontrar a pessoa",
  gone: "Este engenheiro não está mais na equipe.",
};

const ES: CharacterSheetStrings = {
  title: "Ficha del personaje",
  openSheet: (name) => `Abrir la ficha de ${name}`,
  close: "Cerrar la ficha",
  level: (n) => `Nivel ${n}`,
  maxLevel: "Nivel máximo alcanzado",
  xpOf: (xp, total) => `${xp} / ${total} XP`,
  xpToNext: (n, level) => `${n} XP para el nivel ${level}`,
  xpLabel: "Experiencia",
  progressUnavailable: "Todavía no hay datos de progresión de este ingeniero",
  vitals: "Condición",
  energy: "Energía",
  stress: "Estrés",
  mood: "Ánimo",
  moods: {
    idle: "Tranquilo",
    panic: "Desbordado",
    running: "Bajo presión",
    tired: "Agotado",
    happy: "Animado",
    recovering: "Recuperándose",
  },
  shift: "Turno",
  now: "Ahora",
  activity: "Actividad",
  location: "Ubicación",
  activities: {
    offShift: "Fuera de turno",
    resting: "Descansando para recuperar energía",
    working: (title) => `Trabajando en el incidente «${title}»`,
    alarm: (service) => `Alarma en ${service}, esperando confirmación`,
    monitoring: (service) => `Vigilando ${service}`,
    standby: "De guardia, sin servicio asignado",
  },
  places: {
    desk: (service) => `Escritorio, puesto de ${service}`,
    deskPlain: "En su escritorio",
    reserve: "Escritorio de reserva",
    server: (service) => `Sala de servidores, rack de ${service}`,
    serverPlain: "Sala de servidores",
    lounge: "Zona de descanso",
    entering: "Llegando por la recepción",
    heading: (place) => `Caminando hacia: ${place}`,
  },
  locationUnknown: "Fuera de la oficina en este momento",
  assignment: "Cubre",
  reserveAssignment: "Reserva, sin servicio",
  specialist: "Especialista del servicio",
  offSpecialty: "Fuera de su especialidad, calidad reducida",
  joined: "Contratado",
  joinedAt: (day, hour) => `Día ${day} · ${hour}`,
  tenure: (hours) => `${hours} h en el equipo`,
  history: "Incidentes en su servicio",
  historyHint: "Incidentes activos y resueltos recientemente en el servicio que cubre este ingeniero, en esta partida",
  historyEmpty: "Ningún incidente en su servicio hasta ahora.",
  historyUnassigned: "No cubre ningún servicio, así que no hay historial de incidentes.",
  active: "Activo",
  resolved: "Resuelto",
  mtta: "MTTA",
  mttr: "MTTR",
  record: "Hoja de servicio",
  recordEmpty: "Nada registrado para este ingeniero en la ventana reciente de auditoría.",
  hired: "Contratado",
  rotated: (status) => `Cambio de turno: ${status}`,
  leveled: (level) => `Alcanzó el nivel ${level}`,
  tick: (n) => `Tick ${n}`,
  locate: "Ubicar en la oficina",
  locateHint: "Centra la cámara en esta persona una vez",
  follow: "Seguir",
  followHint: "Mantiene la cámara sobre esta persona mientras se mueve",
  following: "Siguiendo",
  stopFollow: "Dejar de seguir",
  notOnFloor: "Cambia a la vista de la oficina para encontrar a esta persona",
  gone: "Este ingeniero ya no está en el equipo.",
};

export const CHARACTER_SHEET_STRINGS: Record<Language, CharacterSheetStrings> = { en: EN, "pt-BR": PT, es: ES };

export function characterSheetStrings(language: Language): CharacterSheetStrings {
  return CHARACTER_SHEET_STRINGS[language] ?? EN;
}
