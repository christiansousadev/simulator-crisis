import { useRef } from "react";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { playUiBackSound, playUiConfirmSound } from "../../utils/sound";

// FIRST-RUN CHOICE: do the guided tutorial or skip it. Either answer is remembered, so it never
// comes back on its own; the help button and the pause menu replay it any time.
export default function TutorialOffer({ open }: { open: boolean }) {
  const t = useTranslation();
  const openOnboarding = useGameStore((s) => s.openOnboarding);
  const closeOnboarding = useGameStore((s) => s.closeOnboarding);
  const startRef = useRef<HTMLButtonElement>(null);

  const start = () => {
    playUiConfirmSound();
    openOnboarding();
  };
  const skip = () => {
    playUiBackSound();
    closeOnboarding();
  };

  return (
    <Modal open={open} onClose={skip} labelledBy="tutorial-offer-title" layer="tutorial" size="sm" material="paper" initialFocusRef={startRef}>
      <ModalHeader id="tutorial-offer-title" title={t.onboarding.offerTitle} />
      <ModalBody className="px-5 py-4">
        <p className="text-base leading-relaxed text-ink-100">{t.onboarding.offerBody}</p>
      </ModalBody>
      <ModalFooter>
        <button
          type="button"
          onClick={skip}
          className="iz-btn iz-btn-ghost"
        >
          {t.onboarding.offerSkip}
        </button>
        <button
          ref={startRef}
          type="button"
          onClick={start}
          className="iz-btn iz-btn-primary"
        >
          {t.onboarding.offerStart}
        </button>
      </ModalFooter>
    </Modal>
  );
}
