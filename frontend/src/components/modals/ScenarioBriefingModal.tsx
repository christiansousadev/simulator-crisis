import { useRef } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { missionCopy } from "../../utils/campaign";
import { ScenarioIdKey } from "../../i18n/translations";
import { sentence, translateDifficulty, translateObjective } from "../../i18n/dynamicContent";
import { usePresence } from "../../hooks/usePresence";
import { useFlowStore } from "../../store/useFlowStore";
import { useGameStore } from "../../store/useGameStore";
import { SANDBOX_BRIEFING_ID } from "../../utils/launchFlow";
import { playReadySound } from "../../utils/sound";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import Key from "../menu/Key";

// brief presentation shown right after a run launches: name, narrative, the real objective list
// the backend just started computing (or the sandbox rules), and a Begin button. While it is open
// the simulation is held (useSimulationHolds), so the player reads without burning scenario time;
// closing it by any route, Escape included, simply begins the shift.
export default function ScenarioBriefingModal() {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const difficulty = useGameStore((s) => s.telemetry.difficulty);
  const live = useGameStore((s) => s.scenarioBriefing);
  const close = useGameStore((s) => s.closeScenarioBriefing);
  // keep the card content on screen while it animates out
  const { data: scenario } = usePresence(live, 160);
  const beginRef = useRef<HTMLButtonElement>(null);

  const handleBegin = () => {
    playReadySound();
    close();
    useFlowStore.getState().announceShiftStarted();
  };

  const isSandbox = scenario?.scenario_id === SANDBOX_BRIEFING_ID;
  const isCustom = scenario?.scenario_id === "custom";
  const key = scenario?.scenario_id as ScenarioIdKey | undefined;
  const name = isSandbox ? t.scenarios.sandbox : isCustom ? t.flow.customScenario : key ? t.scenarios.names[key] : undefined;
  const description = isSandbox
    ? t.scenarios.sandboxDescription
    : isCustom
    ? t.flow.customDescription
    : key
    ? t.scenarios.descriptions[key] || missionCopy({
        scenario_id: key, display_name: name ?? "", duration_ticks: scenario?.duration_ticks ?? 0,
        description: scenario?.objectives[0]?.description,
      }, language).description
    : undefined;
  const title = name ?? t.scenarios.briefingContext;

  const goals = isSandbox
    ? t.flow.sandboxObjectives.map((text) => ({ id: text, text }))
    : isCustom ? [] : (scenario?.objectives ?? []).map((o) => ({ id: o.id, text: translateObjective(o.id, o.description, language) }));

  return (
    <Modal
      open={live !== null && Boolean(name)}
      onClose={handleBegin}
      closeOnBackdrop={false}
      labelledBy="scenario-briefing-title"
      size="lg"
      layer="system"
      initialFocusRef={beginRef}
      material="paper"
      backdropClass="m-beside"
    >
      <ModalHeader id="scenario-briefing-title" title={title} />
      <ModalBody className="space-y-4 px-6 pb-5">
        <p className="text-ink-300">
          {sentence(translateDifficulty(difficulty ?? "standard", language))}
          {scenario && !isCustom && `, ${isSandbox ? t.flow.durationLabel(720, 30) : t.flow.durationLabel(scenario.duration_ticks, Math.ceil(scenario.duration_ticks / 24))}`}
        </p>
        <p className="text-xl font-bold leading-snug text-ink-50">{description}</p>
        {goals.length > 0 && (
          <section>
            <h3 className="iz-label">{t.scenarios.briefingObjectives}</h3>
            <ul className="m-checks" data-stacked>{goals.map((g) => <li key={g.id}>{g.text}</li>)}</ul>
          </section>
        )}
      </ModalBody>
      <ModalFooter className="!px-6">
        <Key ref={beginRef} tone="go" size="lg" data-testid="begin-shift" onClick={handleBegin}>{t.scenarios.briefingBegin}</Key>
      </ModalFooter>
    </Modal>
  );
}
