import { Landmark, ShieldAlert, ShieldCheck } from "lucide-react";
import { memo } from "react";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";
import { useTranslation } from "../../i18n/useTranslation";
import { reputationBand } from "../../utils/kpiBands";
import DeltaTag from "./DeltaTag";
import MeterShell from "./MeterShell";
import { hudTone } from "./tone";
import { ProgressBar } from "./ui";

interface ReputationMeterProps {
  reputation: number;
}

const ICONS = [ShieldAlert, Landmark, ShieldCheck] as const;

// board-of-directors trust meter, shaped by cumulative CAB dilemma choices across the run
export default memo(function ReputationMeter({ reputation }: ReputationMeterProps) {
  const t = useTranslation();
  const band = reputationBand(reputation);
  const tone = hudTone("reputation", band);
  const ratio = Math.min(1, Math.max(0, reputation / 100));
  const shown = useAnimatedNumber(reputation);

  return (
    <MeterShell
      kpi="reputation"
      icon={ICONS[band]}
      iconClass={tone.text}
      label={t.governance.reputationLabel}
      band={band}
      title={t.governance.reputationTooltip}
    >
      <ProgressBar value={ratio * 100} barClass={tone.bar} className="w-14 shrink-0" />
      <span className={`min-w-[1.6rem] iz-num text-[0.9375rem] leading-none transition-colors duration-slow ${tone.text}`}>{shown.toFixed(0)}</span>
      <DeltaTag value={reputation} threshold={0.05} format={(r) => `${r > 0 ? "+" : ""}${r.toFixed(1)} / tick`} />
    </MeterShell>
  );
});
