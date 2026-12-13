import { LucideIcon } from "lucide-react";
import { HTMLAttributes, ReactNode, useEffect, useRef, useState } from "react";
import { TONE_BAR, TONE_TEXT, UiTone } from "./tone";

// SHARED UI PRIMITIVES (Phase 9 design system). Thin wrappers over the `iz-*` component classes in
// index.css, so screens compose the same panel, icon frame, label and meter everywhere.

// warm-ink glass panel
export function Panel({ className = "", children, ...rest }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div {...rest} className={`iz-glass ${className}`}>
      {children}
    </div>
  );
}

// a line icon inside a rounded tile tinted by its tone; every framed glyph in the UI goes through this
export function IconTile({
  icon: Icon,
  tone,
  size = "md",
  className = "",
}: {
  icon: LucideIcon;
  tone?: UiTone | "ink" | "brand";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const color = tone === "ink" || !tone ? "text-ink-300" : tone === "brand" ? "text-brand-400" : TONE_TEXT[tone];
  const box = size === "sm" ? "iz-icon-tile iz-icon-tile-sm" : size === "lg" ? "iz-icon-tile iz-icon-tile-lg" : "iz-icon-tile";
  const glyph = size === "sm" ? "h-3.5 w-3.5" : size === "lg" ? "h-5 w-5" : "h-4 w-4";
  return (
    <span className={`${box} ${color} ${className}`} aria-hidden>
      <Icon className={glyph} strokeWidth={2} />
    </span>
  );
}

// small-caps section label
export function SectionLabel({ children, className = "", as: Tag = "h3", id }: { children: ReactNode; className?: string; as?: "h2" | "h3" | "h4" | "p" | "span"; id?: string }) {
  return (
    <Tag id={id} className={`iz-label ${className}`}>
      {children}
    </Tag>
  );
}

// animated progress bar: the width eases, and a light sheen sweeps the fill whenever it grows
export function ProgressBar({
  value,
  max = 100,
  tone = "info",
  barClass,
  size = "md",
  className = "",
  label,
}: {
  value: number;
  max?: number;
  tone?: UiTone;
  // explicit fill class (e.g. a kpi band's bar class) instead of a tone
  barClass?: string;
  size?: "xs" | "sm" | "md";
  className?: string;
  // when given, the bar is exposed as a progressbar to assistive tech
  label?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const rounded = Math.round(pct);
  const grow = useGrowSeq(rounded);
  const height = size === "xs" ? "h-1" : size === "sm" ? "h-1.5" : "h-2";
  return (
    <div
      className={`iz-meter ${height} ${className}`}
      role={label ? "progressbar" : undefined}
      aria-label={label}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      aria-valuenow={label ? rounded : undefined}
    >
      <div className={`iz-meter-fill ${barClass ?? TONE_BAR[tone]}`} style={{ width: `${pct}%` }}>
        {grow > 0 && (
          <span key={grow} aria-hidden className="motion-only absolute inset-0 animate-meter-sheen bg-gradient-to-r from-transparent via-white/35 to-transparent" />
        )}
      </div>
    </div>
  );
}

// counts only increases, so the sheen celebrates gains and stays quiet on drains
function useGrowSeq(value: number): number {
  const prev = useRef(value);
  const [seq, setSeq] = useState(0);
  useEffect(() => {
    if (value > prev.current) setSeq((n) => n + 1);
    prev.current = value;
  }, [value]);
  return seq;
}

// a compact stat meter with an icon (stamina, stress, morale...) for character cards
export function StatMeter({
  icon: Icon,
  label,
  value,
  tone,
  className = "",
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone: UiTone;
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`flex min-w-0 items-center gap-1.5 ${className}`} title={`${label}: ${v}`}>
      <Icon className={`h-3 w-3 shrink-0 ${TONE_TEXT[tone]}`} aria-hidden />
      <span className="sr-only">{label}</span>
      <ProgressBar value={v} tone={tone} size="sm" className="min-w-0 flex-1" />
      <span className="w-6 shrink-0 text-right text-micro font-bold tabular-nums text-ink-300">{v}</span>
    </div>
  );
}
