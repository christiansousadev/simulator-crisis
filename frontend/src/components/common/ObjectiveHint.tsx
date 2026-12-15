import { Lightbulb, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { TelemetryState } from "../../types/game";

// THE SINGLE HIGHEST-PRIORITY NEXT ACTION FOR A NEW PLAYER, OR NULL FOR AN EXPERIENCED ONE. Pure over
// telemetry so it can run as a store selector and hand back a plain string.
export function deriveObjectiveKey(telemetry: TelemetryState): string | null {
  const unacknowledged = telemetry.active_incidents.some((i) => i.status === "active");
  if (unacknowledged) return "acknowledgeIncident";
  if (telemetry.engineers.length === 0) return "hireEngineer";
  if (telemetry.purchased_upgrades.length === 0 && telemetry.budget >= 9000) return "buyUpgrade";
  if (telemetry.infrastructure_nodes.length === 0 && telemetry.budget >= 12000 && telemetry.tick > 20) return "tryBuildMode";
  if (telemetry.achievements_unlocked.length === 0 && telemetry.tick > 40) return "earnAchievement";
  return null;
}

// selecting the derived key (a string) instead of the whole telemetry object means this only
// re-renders when the suggestion itself changes, not on every tick
export function useNextObjectiveKey(): string | null {
  return useGameStore((s) => deriveObjectiveKey(s.telemetry));
}

// SMALL DISMISSIBLE HINT BANNER SUGGESTING THE NEXT MEANINGFUL ACTION FOR A NEW PLAYER
export default function ObjectiveHint() {
  const t = useTranslation();
  const objectiveKey = useNextObjectiveKey();
  const [dismissed, setDismissed] = useState<string | null>(null);

  if (!objectiveKey || dismissed === objectiveKey) return null;

  return (
    <div
      role="status"
      data-testid="objective-hint"
      className="iz-pop relative flex max-w-xs items-center gap-2.5 py-2 pl-2 pr-3 animate-toast-in"
    >
      <span className="iz-icon-tile shrink-0 text-brand-300" aria-hidden>
        <Lightbulb className="h-4 w-4" />
      </span>
      <p className="flex-1 text-xs font-semibold leading-snug text-ink-100">
        {t.objectiveHints[objectiveKey as keyof typeof t.objectiveHints]}
      </p>
      <button
        type="button"
        onClick={() => setDismissed(objectiveKey)}
        aria-label={t.hud.common.dismiss}
        className="iz-icon-btn shrink-0 !p-1 text-ink-400"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
