import { Check } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { playUiConfirmSound } from "../../utils/sound";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import { moduleRange, TUTORIAL_MODULES } from "./tutorialSteps";

const TITLE_ID = "academy-title";

// SRE FLIGHT ACADEMY MENU (the help button and the pause menu open it): four independent missions,
// each starting at its own first tutorial step, with a check mark once its last step was reached.
export default function AcademyModal() {
  const t = useTranslation();
  const copy = t.evolution.academy;
  const open = useGameStore((s) => s.academyOpen);
  const done = useGameStore((s) => s.academyDone);
  const close = useGameStore((s) => s.closeAcademy);
  const openOnboarding = useGameStore((s) => s.openOnboarding);
  const openGlossary = useGameStore((s) => s.openGlossary);
  const firstRef = useRef<HTMLButtonElement>(null);

  return (
    <Modal open={open} onClose={close} labelledBy={TITLE_ID} layer="dialog" size="lg" material="paper" initialFocusRef={firstRef}>
      <ModalHeader id={TITLE_ID} title={copy.title} onClose={close} closeLabel={copy.close} />
      <ModalBody className="px-5 pb-4">
        <p className="text-base leading-relaxed text-ink-100">{copy.intro}</p>
        <p className="mt-1 text-sm text-ink-300">{copy.progress(done.length, TUTORIAL_MODULES.length)}</p>
        <ol className="m-modules">
          {TUTORIAL_MODULES.map((module, i) => {
            const completed = done.includes(module);
            const info = copy.modules[i];
            return (
              <li key={module} data-done={completed || undefined}>
                <div className="min-w-0">
                  <h3>
                    {info.title}
                    {completed && <span className="m-module-done"><Check className="h-4 w-4" aria-hidden />{copy.done}</span>}
                  </h3>
                  <p>{info.summary}</p>
                  <small>{copy.moduleLabel(module)} · {moduleRange(module).count}</small>
                </div>
                <button
                  ref={module === 1 ? firstRef : undefined}
                  type="button"
                  onClick={() => {
                    playUiConfirmSound();
                    openOnboarding(module);
                  }}
                  aria-label={`${completed ? copy.replay : copy.start}: ${copy.moduleLabel(module)} — ${info.title}`}
                  className={`iz-btn ${completed ? "iz-btn-ghost" : "iz-btn-primary"}`}
                >
                  {completed ? copy.replay : copy.start}
                </button>
              </li>
            );
          })}
        </ol>
      </ModalBody>
      <ModalFooter>
        <button
          type="button"
          onClick={() => {
            close();
            openGlossary();
          }}
          className="iz-btn iz-btn-ghost"
        >
          {copy.glossary}
        </button>
      </ModalFooter>
    </Modal>
  );
}
