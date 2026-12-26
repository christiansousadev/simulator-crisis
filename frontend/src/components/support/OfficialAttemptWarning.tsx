import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";

// A conflict may refer to a different session after a change in another tab.
export function OfficialAttemptWarning({ runId }: { runId?: string }) {
  const t = useTranslation().support.daily;
  const official = useGameStore(({ telemetry: { support } }) =>
    support?.variant === "daily_challenge" && support.daily_kind === "official"
    && support.phase !== "finished" && (!runId || support.run_id === runId));
  if (!official) return null;
  return <p role="alert" className="mt-2 text-sm font-semibold text-warn-200">{t.forfeitWarning}</p>;
}
