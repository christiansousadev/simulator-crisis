import { Gauge, Snowflake } from "lucide-react";
import { memo } from "react";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";
import { useTranslation } from "../../i18n/useTranslation";
import { errorBudgetBand } from "../../utils/kpiBands";
import DeltaTag from "./DeltaTag";
import MeterShell from "./MeterShell";
import { hudTone } from "./tone";
import { ProgressBar } from "./ui";

interface ErrorBudgetMeterProps {
  remainingRatio: number;
  frozen: boolean;
}

// GUARD AGAINST NaN/NULL/UNDEFINED/INFINITE INPUT, DEFAULTING TO A FULL (SAFE) BUDGET
function safeRatio(value: number): number {
  if (typeof value !== "number" || Number.isNaN(value) || !Number.isFinite(value)) return 1.0;
  return Math.max(0, Math.min(1, value));
}

// horizontal burn-down bar for the sre error budget. A feature freeze swaps the icon for a snowflake
// and shows a badge in a reserved slot, so the meter never changes width when the freeze toggles
// (the old inline badge made the whole centered kpi cluster re-center).
export default memo(function ErrorBudgetMeter({ remainingRatio, frozen }: ErrorBudgetMeterProps) {
  const t = useTranslation();
  const clamped = safeRatio(remainingRatio);
  const band = errorBudgetBand(clamped);
  const tone = hudTone("errorBudget", band);
  const pct = clamped * 100;
  const shownPct = useAnimatedNumber(pct);

  return (
    <MeterShell
      kpi="errorBudget"
      icon={frozen ? Snowflake : Gauge}
      iconClass={frozen ? "text-crit-400" : tone.text}
      label={t.errorBudget.label}
      band={band}
      className="w-[7.25rem] hd:w-[8.75rem] min-[1720px]:w-[9rem]"
    >
      {frozen ? (
        <span title={t.hud.topbar.freezeTitle}
          className="w-14 hd:w-20 shrink-0 rounded-full text-center bg-crit-500/20 py-1 text-micro font-bold uppercase leading-none tracking-wide text-crit-300 animate-badge-bump">
          {t.hud.topbar.freeze}
        </span>
      ) : (
      <ProgressBar value={pct} barClass={tone.bar} className="w-12 hd:w-20 shrink-0" />
      )}
      <span className={`min-w-[2.2rem] iz-num text-[0.9375rem] leading-none transition-colors duration-slow ${tone.text}`}>{shownPct.toFixed(0)}%</span>
      <DeltaTag value={Math.round(pct)} format={(r) => `${r > 0 ? "+" : ""}${r.toFixed(1)}% / tick`} />
    </MeterShell>
  );
});
