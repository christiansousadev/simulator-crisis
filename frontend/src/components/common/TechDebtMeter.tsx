import { Wrench } from "lucide-react";
import { memo } from "react";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";
import { useTranslation } from "../../i18n/useTranslation";
import { techDebtBand } from "../../utils/kpiBands";
import DeltaTag from "./DeltaTag";
import MeterShell from "./MeterShell";
import { hudTone } from "./tone";
import { ProgressBar } from "./ui";

interface TechDebtMeterProps {
  techDebt: number;
}

// office stress / messy-code meter standing in for the technical debt index
export default memo(function TechDebtMeter({ techDebt }: TechDebtMeterProps) {
  const t = useTranslation();
  const band = techDebtBand(techDebt);
  const tone = hudTone("techDebt", band);
  const ratio = Math.min(1, Math.max(0, techDebt / 100));
  const shown = useAnimatedNumber(techDebt);

  return (
    <MeterShell kpi="techDebt" icon={Wrench} iconClass={tone.text} label={t.topbar.techDebt} band={band}>
      <ProgressBar value={ratio * 100} barClass={tone.bar} className="w-14 shrink-0" />
      <span className={`min-w-[1.6rem] iz-num text-[0.9375rem] leading-none transition-colors duration-slow ${tone.text}`}>{Math.round(shown)}</span>
      <DeltaTag value={techDebt} invert format={(r) => `${r > 0 ? "+" : ""}${r.toFixed(1)} / tick`} />
    </MeterShell>
  );
});
