import { ShieldCheck } from "lucide-react";
import { memo } from "react";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";
import { useTranslation } from "../../i18n/useTranslation";
import { slaBand } from "../../utils/kpiBands";
import DeltaTag from "./DeltaTag";
import MeterShell from "./MeterShell";
import { hudTone } from "./tone";

interface ShieldGaugeProps {
  slaPercentage: number;
}

const SEGMENT_COUNT = 12;
// zoom the visible band into the range that actually matters for gameplay
const GAUGE_FLOOR = 95.0;
const GAUGE_CEIL = 100.0;
const SEGMENTS = Array.from({ length: SEGMENT_COUNT }, (_, i) => i);

// segmented sla shield meter, zoomed into the 95-100% band where breaches actually happen
export default memo(function ShieldGauge({ slaPercentage }: ShieldGaugeProps) {
  const t = useTranslation();
  const shown = useAnimatedNumber(slaPercentage);
  const ratio = Math.min(1, Math.max(0, (shown - GAUGE_FLOOR) / (GAUGE_CEIL - GAUGE_FLOOR)));
  const litSegments = Math.round(ratio * SEGMENT_COUNT);
  const band = slaBand(slaPercentage);
  const tone = hudTone("sla", band);

  return (
    <MeterShell kpi="sla" icon={ShieldCheck} iconClass={tone.text} label={t.topbar.slaShield} band={band}>
      <div className="hidden min-[1536px]:flex gap-[2px] rounded-full bg-ink-950/70 p-[3px] shadow-[inset_0_1px_2px_rgb(0_0_0/0.45)]" aria-hidden>
        {SEGMENTS.map((i) => (
          <span
            key={i}
            className={`h-2.5 w-[5px] rounded-full transition-colors duration-slow ${i < litSegments ? tone.bar : "bg-ink-700/80"}`}
          />
        ))}
      </div>
      <span className={`min-w-[3.6rem] iz-num text-[0.9375rem] leading-none transition-colors duration-slow ${tone.text}`}>
        {shown.toFixed(2)}%
      </span>
      <DeltaTag value={slaPercentage} threshold={0.01} format={(r) => `${r > 0 ? "+" : ""}${r.toFixed(2)}% / tick`} />
    </MeterShell>
  );
});
