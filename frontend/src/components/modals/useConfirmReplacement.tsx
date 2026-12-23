import { useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import Modal from "../common/Modal";
import LockoutTag from "../menu/LockoutTag";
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
    <Modal open role="alertdialog" layer="critical" initialFocusRef={cancelRef} labelledBy="replace-run-title" onClose={close} size="md" material="tag">
      <LockoutTag
        bare
        titleId="replace-run-title"
        title={t.support.catalog.replaceTitle}
        body={<>{t.support.catalog.replaceBody(pending.label, pending.tick)}<OfficialAttemptWarning runId={pending.id} /></>}
        keepRef={cancelRef}
        keep={{ label: t.flow.cancel, onClick: close }}
        go={{
          label: t.support.catalog.replaceConfirm,
          testId: "classic-replace-confirm",
          onClick: () => {
            close();
            if (pending.id !== useGameStore.getState().telemetry.run_id) guard(pending.start);
            else pending.start();
          },
        }}
      />
    </Modal>
  );
  return { guard, confirmation };
}
