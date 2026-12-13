import { KpiBand, KpiId, KpiTone, toneFor } from "../../utils/kpiBands";

// UI TONE TOKENS. utils/kpiBands.ts still speaks Tailwind's stock palette (emerald/sky/amber/rose);
// the HUD speaks the Phase 9 tokens (ok/info/warn/crit, see index.css). This maps one onto the
// other so the thresholds stay in one place. The resulting classes are safelisted in
// tailwind.config.js because they are assembled at runtime.
export type UiTone = "ok" | "info" | "warn" | "crit";

const STOCK_TO_TOKEN: Record<string, UiTone> = { emerald: "ok", sky: "info", amber: "warn", rose: "crit" };

export function tokenClass(cls: string): string {
  return cls.replace(/\b(text|bg|border)-(emerald|sky|amber|rose)-(\d{3})\b/g, (_m, p: string, c: string, n: string) => `${p}-${STOCK_TO_TOKEN[c]}-${n}`);
}

export function hudTone(kpi: KpiId, band: KpiBand): KpiTone {
  const tone = toneFor(kpi, band);
  return { text: tokenClass(tone.text), bar: tokenClass(tone.bar), dot: tokenClass(tone.dot) };
}

// literal class sets per tone, for components that pick a tone themselves
export const TONE_TEXT: Record<UiTone, string> = {
  ok: "text-ok-400",
  info: "text-info-400",
  warn: "text-warn-400",
  crit: "text-crit-400",
};
export const TONE_BAR: Record<UiTone, string> = {
  ok: "bg-ok-500",
  info: "bg-info-500",
  warn: "bg-warn-500",
  crit: "bg-crit-500",
};
