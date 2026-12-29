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
  back: string;
  cinematicStart: string;
  cinematicStop: string;
  cinematicOn: string;
  autoFocus: string;
  autoFocusHint: string;
  cameraSection: string;
  controls: string;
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
  back: "Back to the previous framing (Backspace)",
  cinematicStart: "Cinematic tour (V)",
  cinematicStop: "Stop the cinematic tour",
  cinematicOn: "Cinematic tour — any input takes the camera back",
  autoFocus: "Glide to new P1 incidents",
  autoFocusHint: "When the camera has been left alone for 8 s, it glides to a new critical incident. Manual input always wins.",
  cameraSection: "Camera",
  controls: "Camera controls",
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
  back: "Voltar ao enquadramento anterior (Backspace)",
  cinematicStart: "Passeio cinematográfico (V)",
  cinematicStop: "Encerrar o passeio cinematográfico",
  cinematicOn: "Passeio cinematográfico — qualquer comando devolve a câmera",
  autoFocus: "Ir até novos incidentes P1",
  autoFocusHint: "Quando a câmera fica parada por 8 s, ela desliza até um novo incidente crítico. O comando manual sempre tem prioridade.",
  cameraSection: "Câmera",
  controls: "Controles da câmera",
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
  back: "Volver al encuadre anterior (Retroceso)",
  cinematicStart: "Recorrido cinematográfico (V)",
  cinematicStop: "Detener el recorrido cinematográfico",
  cinematicOn: "Recorrido cinematográfico — cualquier acción devuelve la cámara",
  autoFocus: "Ir a nuevos incidentes P1",
  autoFocusHint: "Si la cámara queda quieta 8 s, se desliza hacia un nuevo incidente crítico. La acción manual siempre tiene prioridad.",
  cameraSection: "Cámara",
  controls: "Controles de cámara",
};

export function cameraStrings(language: Language): CameraStrings {
  if (language === "pt-BR") return PT;
  if (language === "es") return ES;
  return EN;
}
