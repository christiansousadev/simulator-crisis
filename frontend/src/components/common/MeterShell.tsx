import { LucideIcon } from "lucide-react";
import { memo, ReactNode, useEffect, useRef } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useChangeSeq } from "../../hooks/useChangeSeq";
import { KpiId } from "../../utils/kpiBands";
import KpiChips from "./KpiChips";

interface MeterShellProps {
  kpi: KpiId;
  icon: LucideIcon;
  // tone text class for the icon (also what the band-crossing flash glows in)
  iconClass: string;
  label: string;
  // current band; a change plays the one-shot flash
  band: number;
  title?: string;
  // spotlight target for the guided tutorial
  tour?: string;
  className?: string;
  children: ReactNode;
}

// SHARED CHROME FOR EVERY TOPBAR METER: icon + label row, the value row, the chips that fly off it
// and a one-shot flash whenever the value crosses into another band
export default memo(function MeterShell({ kpi, icon: Icon, iconClass, label, band, title, tour, className = "", children }: MeterShellProps) {
  const flashSeq = useChangeSeq(band);
  const valueRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  // played through the Web Animations API so the value row is never remounted (that would reset
  // the trend arrow's history inside it)
  useEffect(() => {
    if (flashSeq === 0 || reduced) return;
    valueRef.current?.animate?.(
      [{ transform: "translateY(0)" }, { transform: "translateY(-2px) scale(1.06)", offset: 0.3 }, { transform: "none" }],
      { duration: 450, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
  }, [flashSeq, reduced]);

  return (
    // intrinsic size: the meter is exactly as wide as its widest row (label or value), never a fixed
    // box its parts could leak out of
    <div className={`relative flex w-max shrink-0 items-center gap-2 ${className}`} data-kpi={kpi} data-tour={tour} title={title}>
      {/* framed glyph: the tile picks up the band colour, and flashes once on a band crossing */}
      <span
        key={flashSeq}
        className={`iz-icon-tile iz-icon-tile-sm transition-colors duration-slow ${iconClass} ${flashSeq > 0 ? "animate-kpi-band-flash" : ""}`}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
      </span>
      <div className="flex flex-col justify-center gap-1">
        {/* the value row sets the meter's width; a longer label (pt-BR / es) wraps onto a second,
            balanced line instead of widening the cluster, being truncated or shrinking its font */}
        <span className="iz-label hidden w-0 min-w-full !leading-[0.7rem] [text-wrap:balance] hd:block">{label}</span>
        {/* the value row lifts once on a band change: resource-counter feedback, never per tick */}
        <div ref={valueRef} className="relative flex items-center gap-2 whitespace-nowrap">
          {children}
        </div>
      </div>
      <KpiChips kpi={kpi} className="absolute left-0 top-0" />
    </div>
  );
});
