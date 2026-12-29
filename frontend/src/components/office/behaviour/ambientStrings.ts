import type { Language } from "../../../i18n/language";
import type { AmbientRole } from "./types";

// role labels of the ambient cast (hover title), kept in their own tiny module like cameraStrings
const LABELS: Record<Language, Record<AmbientRole, string>> = {
  en: {
    executive: "Executive",
    operator: "NOC operator",
    barista: "Barista",
    patron: "Cafe guest",
    visitor: "Visitor",
    technician: "Field technician",
  },
  "pt-BR": {
    executive: "Executivo(a)",
    operator: "Operador(a) do NOC",
    barista: "Barista",
    patron: "Cliente do café",
    visitor: "Visitante",
    technician: "Técnico(a) de campo",
  },
  es: {
    executive: "Ejecutivo(a)",
    operator: "Operador(a) del NOC",
    barista: "Barista",
    patron: "Cliente del café",
    visitor: "Visitante",
    technician: "Técnico(a) de campo",
  },
};

export function ambientLabel(language: Language, role: AmbientRole): string {
  return (LABELS[language] ?? LABELS.en)[role] ?? LABELS.en[role];
}
