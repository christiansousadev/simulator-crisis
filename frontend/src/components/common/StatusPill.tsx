import { memo } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { IncidentPipelineStatus } from "../../utils/incidentPipeline";

const TONE: Record<IncidentPipelineStatus, string> = {
  new: "bg-crit-500/15 text-crit-300 border-crit-500/40",
  acknowledged: "bg-warn-500/15 text-warn-300 border-warn-500/40",
  investigating: "bg-info-500/15 text-info-300 border-info-500/40",
  mitigating: "bg-info-500/15 text-info-300 border-info-500/40",
  resolved: "bg-ok-500/15 text-ok-300 border-ok-500/40",
};

interface StatusPillProps {
  status: IncidentPipelineStatus;
  className?: string;
}

// shared incident pipeline-state pill: new -> acknowledged -> investigating -> mitigating -> resolved
export default memo(function StatusPill({ status, className = "" }: StatusPillProps) {
  const t = useTranslation();
  return (
    <span
      className={`shrink-0 rounded border px-1.5 py-0.5 text-micro font-bold uppercase leading-none tracking-wide transition-colors duration-base ${TONE[status]} ${className}`}
    >
      {t.incidents.statusPill[status]}
    </span>
  );
});
