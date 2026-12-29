import { memo } from "react";
import { useGameStore } from "../../../store/useGameStore";
import { useRedAlert } from "../../../hooks/useRedAlert";
import type { CharacterRole } from "../characters/appearance";
import OfficeWorker, { type WorkerMood } from "../OfficeWorker";
import type { WalkerView } from "../rosterStage";
import { ambientLabel } from "./ambientStrings";
import { useBehaviourStage } from "./officeLife";
import type { AmbientRole } from "./types";

const LOOK: Record<AmbientRole, CharacterRole> = {
  executive: "executive",
  operator: "engineer",
  barista: "barista",
  patron: "casual",
  visitor: "visitor",
  technician: "technician",
};

// ONE PERSON OF THE AMBIENT CAST (never staff: data-actor="ambient-<role>"). The walking stage moves
// them, the behaviour store says what they do at the spot; this component only draws that.
function AmbientPerson({ view }: { view: WalkerView }) {
  const entry = useBehaviourStage((s) => s.entries[view.id]);
  const language = useGameStore((s) => s.language);
  const redAlert = useRedAlert();
  const role = (view.role ?? "patron") as AmbientRole;
  const still = view.hopMs === 0;
  const pose = still ? entry?.pose ?? null : null;
  const seated = view.seated;
  let mood: WorkerMood = "idle";
  if (pose?.activity === "relieved" || pose?.cheering) mood = "happy";
  else if (redAlert && (role === "executive" || role === "operator")) mood = "running";

  return (
    <OfficeWorker
      actor={`ambient-${role}`}
      task={entry?.task}
      x={view.x}
      y={view.y}
      z={view.z}
      role={LOOK[role]}
      seedKey={view.id}
      name={ambientLabel(language, role)}
      mood={mood}
      seated={seated}
      lounging={seated && (pose?.lounging ?? false)}
      typing={seated && (pose?.typing ?? false)}
      facing={view.facing}
      heading={pose?.heading ?? view.heading}
      activity={seated ? undefined : pose?.activity}
      action={seated ? undefined : pose?.action}
      lookAt={pose?.lookAt}
      gestures={pose?.gestures}
      brewing={Boolean(pose?.brewing)}
      cheering={Boolean(pose?.cheering)}
      alarmed={Boolean(pose?.alarmed)}
      holdsMug={Boolean(entry?.carry.mug) && !pose?.brewing}
      carriesLaptop={Boolean(entry?.carry.laptop) && pose?.activity !== "inspect" && pose?.activity !== "diagnose"}
      badge={role === "operator" || role === "technician" || role === "visitor"}
      transitionMs={view.hopMs || (seated ? 220 : 0)}
      transitionEasing={view.easing}
      fadeIn={view.place === "entering"}
    />
  );
}

export default memo(AmbientPerson);
