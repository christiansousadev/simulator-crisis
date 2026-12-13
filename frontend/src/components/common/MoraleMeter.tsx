import { Frown, Meh, Smile } from "lucide-react";
import { memo } from "react";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";
import { useTranslation } from "../../i18n/useTranslation";
import { moraleBand } from "../../utils/kpiBands";
import DeltaTag from "./DeltaTag";
import MeterShell from "./MeterShell";
import { hudTone } from "./tone";
import { ProgressBar } from "./ui";

interface MoraleMeterProps {
  happiness: number;
}

const ICONS = [Frown, Meh, Smile] as const;

// clean morale meter for the office's overall satisfaction
export default memo(function MoraleMeter({ happiness }: MoraleMeterProps) {
  const t = useTranslation();
  const band = moraleBand(happiness);
  const tone = hudTone("morale", band);
  const ratio = Math.min(1, Math.max(0, happiness / 100));
  const shown = useAnimatedNumber(happiness);

  return (
    <MeterShell kpi="morale" icon={ICONS[band]} iconClass={tone.text} label={t.topbar.morale} band={band}>
      <ProgressBar value={ratio * 100} barClass={tone.bar} className="w-14 shrink-0" />
      <span className={`min-w-[2.2rem] iz-num text-[0.9375rem] leading-none transition-colors duration-slow ${tone.text}`}>{shown.toFixed(0)}%</span>
      <DeltaTag value={happiness} threshold={0.05} format={(r) => `${r > 0 ? "+" : ""}${r.toFixed(1)}% / tick`} />
    </MeterShell>
  );
});
