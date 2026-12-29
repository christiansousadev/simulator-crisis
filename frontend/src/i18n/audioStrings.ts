import type { Language } from "./language";
import type { AudioBusId } from "../store/useAudioStore";

// strings for the audio mixer in the settings dialog. Kept in their own tiny module (like
// cameraStrings) so the audio settings do not depend on the large dictionaries.
export interface AudioStrings {
  section: string;
  muteAll: string;
  muteAllHint: string;
  buses: Record<AudioBusId, string>;
  hints: Record<AudioBusId, string>;
  // spoken value of a slider, e.g. "65 percent" / "65 percent, muted"
  valueText: (percent: number, muted: boolean) => string;
  reset: string;
}

const EN: AudioStrings = {
  section: "Audio",
  muteAll: "Mute all audio",
  muteAllHint: "Silences music, ambience, interface, alerts and effects.",
  buses: {
    master: "Master",
    music: "Music",
    ambience: "Ambience",
    ui: "Interface",
    alerts: "Alerts",
    sfx: "Effects",
  },
  hints: {
    master: "Overall level of the game",
    music: "Soundtrack and tension layers",
    ambience: "Office, servers, rain and city",
    ui: "Clicks, menus and confirmations",
    alerts: "Incident alarms by severity",
    sfx: "Purchases, unlocks and office sounds",
  },
  valueText: (p, muted) => (muted ? `${p} percent, muted` : `${p} percent`),
  reset: "Reset audio levels",
};

const PT: AudioStrings = {
  section: "Áudio",
  muteAll: "Silenciar todo o áudio",
  muteAllHint: "Silencia música, ambiente, interface, alertas e efeitos.",
  buses: {
    master: "Geral",
    music: "Música",
    ambience: "Ambiente",
    ui: "Interface",
    alerts: "Alertas",
    sfx: "Efeitos",
  },
  hints: {
    master: "Volume geral do jogo",
    music: "Trilha sonora e camadas de tensão",
    ambience: "Escritório, servidores, chuva e cidade",
    ui: "Cliques, menus e confirmações",
    alerts: "Alarmes de incidente por severidade",
    sfx: "Compras, desbloqueios e sons do escritório",
  },
  valueText: (p, muted) => (muted ? `${p} por cento, silenciado` : `${p} por cento`),
  reset: "Restaurar volumes de áudio",
};

const ES: AudioStrings = {
  section: "Audio",
  muteAll: "Silenciar todo el audio",
  muteAllHint: "Silencia música, ambiente, interfaz, alertas y efectos.",
  buses: {
    master: "General",
    music: "Música",
    ambience: "Ambiente",
    ui: "Interfaz",
    alerts: "Alertas",
    sfx: "Efectos",
  },
  hints: {
    master: "Volumen general del juego",
    music: "Banda sonora y capas de tensión",
    ambience: "Oficina, servidores, lluvia y ciudad",
    ui: "Clics, menús y confirmaciones",
    alerts: "Alarmas de incidentes por severidad",
    sfx: "Compras, desbloqueos y sonidos de la oficina",
  },
  valueText: (p, muted) => (muted ? `${p} por ciento, silenciado` : `${p} por ciento`),
  reset: "Restablecer volúmenes de audio",
};

export function audioStrings(language: Language): AudioStrings {
  if (language === "pt-BR") return PT;
  if (language === "es") return ES;
  return EN;
}
