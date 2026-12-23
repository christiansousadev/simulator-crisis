import { useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import { OfficialAttemptWarning } from "../support/OfficialAttemptWarning";

// Classic reset and custom launch have no support-mode conflict response.
// Confirm on launch so browsing chapters or cancelling never drops a shift.
export function useConfirmReplacement() {
  const t = useTranslation();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<{ id: string; label: string; tick: number; start: () => void } | null>(null);
  const close = () => setPending(null);
  const guard = (start: () => void) => {
    const { telemetry } = useGameStore.getState();
    const active = telemetry.support ? telemetry.support.phase !== "finished"
      : telemetry.tick > 0 && telemetry.status !== "bankrupted" && telemetry.status !== "victory";
    if (!active || !telemetry.run_id) {
      start();
      return;
    }
    const mode = telemetry.support?.mode_id ?? "classic";
    const label = t.support.modes[mode]?.title ?? mode;
    setPending({ id: telemetry.run_id, tick: telemetry.tick, label, start });
  };

  const confirmation = pending && (
    <Modal open role="alertdialog" layer="critical" initialFocusRef={cancelRef}
      title={t.support.catalog.replaceTitle} onClose={close} size="sm">
      <ModalHeader title={t.support.catalog.replaceTitle} />
      <ModalBody className="px-5 py-4 text-sm text-ink-100">
        {t.support.catalog.replaceBody(pending.label, pending.tick)}
        <OfficialAttemptWarning runId={pending.id} />
      </ModalBody>
      <ModalFooter>
        <button ref={cancelRef} type="button" className="iz-btn iz-btn-secondary" onClick={close}>{t.flow.cancel}</button>
        <button type="button" className="iz-btn iz-btn-danger" data-testid="classic-replace-confirm" onClick={() => {
          close();
          if (pending.id !== useGameStore.getState().telemetry.run_id) guard(pending.start);
          else pending.start();
        }}>{t.support.catalog.replaceConfirm}</button>
      </ModalFooter>
    </Modal>
  );
  return { guard, confirmation };
}
