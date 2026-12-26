import { LucideIcon } from "lucide-react";
import { memo, ReactNode } from "react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  hint?: string;
  // tone class for the icon, e.g. "text-ok-400" for a good empty ("all clear")
  iconClass?: string;
  children?: ReactNode;
  className?: string;
}

// ONE EMPTY-STATE SHAPE FOR EVERY DOCK PANEL: icon, a short title, an optional one-line hint
export default memo(function EmptyState({ icon: Icon, title, hint, iconClass = "text-ink-400", children, className = "" }: EmptyStateProps) {
  return (
    <div className={`flex h-full min-h-[8rem] flex-col items-center justify-center gap-1.5 px-4 py-3 text-center ${className}`}>
      <span className={`iz-icon-tile iz-icon-tile-lg mb-0.5 !rounded-full ${iconClass}`} aria-hidden>
        <Icon className="h-5 w-5" />
      </span>
      <p className="text-[13px] font-bold text-ink-100">{title}</p>
      {hint && <p className="max-w-xs text-caption text-ink-400">{hint}</p>}
      {children}
    </div>
  );
});
