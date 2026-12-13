import type { Language } from "./language";

// strings for the office camera controls (zoom levels, follow). Kept in their own tiny module so
// the camera layer does not depend on the large dictionaries.
export interface CameraStrings {
  strategic: string;
  operational: string;
  detailed: string;
  frameOffice: string;
  following: (name: string) => string;
  stopFollow: string;
  followHint: string;
  zoomGroup: string;
  zoneExecutive: string;
  zoneNoc: string;
  zoneCafe: string;
  people: string;
}

const EN: CameraStrings = {
  strategic: "Strategic view",
  operational: "Operational view",
  detailed: "Detailed view",
  frameOffice: "Frame the whole office (O)",
  following: (name) => `Following ${name}`,
  stopFollow: "Stop following (F)",
  followHint: "Double-click a person to follow them",
  zoomGroup: "Camera zoom level (Z cycles)",
  zoneExecutive: "EXECUTIVE",
  zoneNoc: "NOC",
  zoneCafe: "CAFE",
  people: "People on the floor",
};

const PT: CameraStrings = {
  strategic: "Visão estratégica",
  operational: "Visão operacional",
  detailed: "Visão detalhada",
  frameOffice: "Enquadrar todo o escritório (O)",
  following: (name) => `Acompanhando ${name}`,
  stopFollow: "Parar de acompanhar (F)",
  followHint: "Clique duas vezes em uma pessoa para acompanhá-la",
  zoomGroup: "Nível de zoom da câmera (Z alterna)",
  zoneExecutive: "DIRETORIA",
  zoneNoc: "NOC",
  zoneCafe: "CAFÉ",
  people: "Pessoas no escritório",
};

const ES: CameraStrings = {
  strategic: "Vista estratégica",
  operational: "Vista operativa",
  detailed: "Vista detallada",
  frameOffice: "Encuadrar toda la oficina (O)",
  following: (name) => `Siguiendo a ${name}`,
  stopFollow: "Dejar de seguir (F)",
  followHint: "Haz doble clic en una persona para seguirla",
  zoomGroup: "Nivel de zoom de la cámara (Z alterna)",
  zoneExecutive: "DIRECCIÓN",
  zoneNoc: "NOC",
  zoneCafe: "CAFÉ",
  people: "Personas en la oficina",
};

export function cameraStrings(language: Language): CameraStrings {
  if (language === "pt-BR") return PT;
  if (language === "es") return ES;
  return EN;
}
