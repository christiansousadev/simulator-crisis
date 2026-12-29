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
// and shows a badge in the SAME reserved slot as the bar, so the meter never changes width when the
// freeze toggles. The meter itself is sized by its content (no fixed width): the old fixed
// 7.25/8.75/9 rem box was narrower than icon + bar + "100%", so the percentage and the label
// spilled 7–37 px into the cash counter next to it (layout audit, Dec 2026).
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
      className="shrink-0"
    >
      {frozen ? (
        <span title={t.hud.topbar.freezeTitle} data-part="freeze-badge"
          className="w-[4.5rem] hd:w-[4.5rem] min-[1880px]:w-20 shrink-0 whitespace-nowrap rounded-full px-0.5 text-center bg-crit-500/20 py-1 text-micro font-bold uppercase leading-none tracking-normal text-crit-300 animate-badge-bump">
          {t.hud.topbar.freeze}
        </span>
      ) : (
      <ProgressBar value={pct} barClass={tone.bar} className="w-[4.5rem] hd:w-[4.5rem] min-[1880px]:w-20 shrink-0" />
      )}
      <span data-part="value" className={`min-w-[4ch] shrink-0 whitespace-nowrap text-right iz-num tabular-nums text-[0.9375rem] leading-none transition-colors duration-slow ${tone.text}`}>{shownPct.toFixed(0)}%</span>
      <DeltaTag value={Math.round(pct)} format={(r) => `${r > 0 ? "+" : ""}${r.toFixed(1)}% / tick`} />
    </MeterShell>
  );
});
