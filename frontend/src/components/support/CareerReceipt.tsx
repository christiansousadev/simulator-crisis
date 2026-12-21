import { Award, BadgeCheck, CheckCircle2, Circle, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { CareerReceipt } from "../../types/support";
import { officeLife } from "../office/behaviour/officeLife";
import Modal, { ModalBody, ModalFooter } from "../common/Modal";

// WHAT ONE CAREER ATTEMPT CHANGED (M11): XP before/after, each mission condition with its measured
// value, the promotion or the reason it did not happen. Everything comes from the server receipt.
export function CareerReceiptCard({ receipt }: { receipt: CareerReceipt }) {
  const tr = useTranslation();
  const c = tr.career;
  const rank = (id: string) => c.ranks[id]?.title ?? id;
  return (
    <section className="iz-card border border-brand-400/30 p-4" data-testid="career-receipt" data-promoted={receipt.promoted || undefined}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="iz-label flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-brand-300" aria-hidden />{c.receipt.title}</h3>
        <span className="flex items-center gap-2 text-sm font-bold tabular-nums">
          <span className="text-ok-300" data-testid="career-receipt-xp">{c.receipt.xpGained(receipt.xp_awarded)}</span>
          <span className="text-ink-300">{c.receipt.xpTotal(receipt.xp_before, receipt.xp_after)}</span>
        </span>
      </div>
      <p className={`mt-2 text-base font-extrabold ${receipt.promoted ? "text-brand-200" : "text-ink-100"}`} data-testid="career-receipt-rank">
        {receipt.promoted ? c.receipt.promoted(rank(receipt.rank_after)) : c.receipt.stays(rank(receipt.rank_after))}
      </p>
      {receipt.conditions.length > 0 && (
        <ul className="mt-2 grid gap-1 text-sm" data-testid="career-receipt-conditions">
          {receipt.conditions.map((cond) => {
            const label = cond.measure ? c.measure[cond.measure] ?? cond.measure : c.outcome.victory;
            const text = cond.measure
              ? c.receipt.condition(label, cond.value, cond.minimum)
              : `${c.requirement[cond.requirement_id]?.(cond.minimum) ?? cond.requirement_id}`;
            return (
              <li key={cond.requirement_id} className="flex items-center gap-2">
                {cond.met ? <CheckCircle2 className="h-4 w-4 shrink-0 text-ok-300" aria-hidden /> : <Circle className="h-4 w-4 shrink-0 text-crit-300" aria-hidden />}
                <span className="text-ink-100">{text}</span>
                <span className={`ml-auto text-xs font-bold uppercase ${cond.met ? "text-ok-300" : "text-crit-300"}`}>
                  {cond.met ? c.receipt.conditionMet : c.receipt.conditionMissed}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {receipt.reason && <p className="mt-2 text-sm text-ink-300" data-testid="career-receipt-reason">{c.receipt.reason[receipt.reason]}</p>}
    </section>
  );
}

// fetch the receipt of the career attempt shown in telemetry once its result exists (the server
// settles it in the same transaction as the result, so one read after the end is enough)
export function useCareerReceiptSync(): void {
  const support = useGameStore((s) => s.telemetry.support);
  const setReceipt = useSupportStore((s) => s.setCareerReceipt);
  const runId = support?.variant === "career" && support.result ? support.run_id : null;
  useEffect(() => {
    if (!runId) return;
    let cancelled = false;
    const read = (attempt: number) => {
      api
        .getCareer()
        .then((view) => {
          if (cancelled) return;
          const found = view.pending_receipt?.run_id === runId ? view.pending_receipt : view.history?.items.find((r) => r.run_id === runId);
          if (found) setReceipt(found);
          else if (attempt < 3) window.setTimeout(() => read(attempt + 1), 800);
        })
        .catch(() => {
          if (!cancelled && attempt < 3) window.setTimeout(() => read(attempt + 1), 1200);
        });
    };
    read(0);
    return () => {
      cancelled = true;
    };
  }, [runId, setReceipt]);
}

// BADGE HANDOVER (M11): the desk lead hands over the new badge, a handshake, a short reaction from
// colleagues in the office (huddle space), then focus returns to the next goal. With reduced motion
// it is a static badge, an accessible announcement and a continue button.
export function CareerPromotionOverlay() {
  const tr = useTranslation();
  const c = tr.career;
  const reduced = useReducedMotion();
  const receipt = useSupportStore((s) => s.careerReceipt);
  const setReceipt = useSupportStore((s) => s.setCareerReceipt);
  const openCareer = useSupportStore((s) => s.openCareer);
  const [checked, setChecked] = useState(false);
  const continueRef = useRef<HTMLButtonElement>(null);
  const celebrated = useRef<string | null>(null);
  const open = Boolean(receipt?.promoted && !receipt.acknowledged);

  // reconnecting after a drop during the animation: the unacknowledged receipt comes back, and it
  // is only shown (the server never settles it again)
  useEffect(() => {
    if (checked) return;
    setChecked(true);
    api
      .getCareer()
      .then((view) => {
        if (view.pending_receipt?.promoted && !useSupportStore.getState().careerReceipt) setReceipt(view.pending_receipt);
      })
      .catch(() => undefined);
  }, [checked, setReceipt]);

  useEffect(() => {
    if (!open || !receipt || celebrated.current === receipt.run_id) return;
    celebrated.current = receipt.run_id;
    if (!reduced) officeLife.celebratePromotion();
  }, [open, receipt, reduced]);

  if (!receipt) return null;
  const rank = c.ranks[receipt.rank_after]?.title ?? receipt.rank_after;
  const reactions = c.promotion.reactions;
  const reaction = reactions[receipt.run_id.charCodeAt(0) % reactions.length];
  const close = (thenCareer: boolean) => {
    setReceipt({ ...receipt, acknowledged: true });
    void api.ackCareerReceipt(receipt.run_id).catch(() => undefined);
    if (thenCareer) openCareer();
  };
  return (
    <Modal open={open} onClose={() => close(false)} size="md" labelledBy="career-promotion-title" layer="system" initialFocusRef={continueRef}>
      <ModalBody className="px-6 py-6 text-center" data-testid="career-promotion" data-reduced={reduced || undefined}>
        <p className="sr-only" role="status" aria-live="assertive">{c.promotion.announce(rank)}</p>
        <div className={`career-handover mx-auto ${reduced ? "career-handover-static" : ""}`} aria-hidden>
          <span className="career-person career-person-lead" />
          <span className="career-badge"><Award className="h-7 w-7" /></span>
          <span className="career-person career-person-you" />
          {!reduced && <Sparkles className="career-sparkle h-5 w-5" />}
        </div>
        <h2 id="career-promotion-title" className="iz-title mt-4 text-2xl">{c.promotion.title}</h2>
        <p className="mt-1 text-lg font-extrabold text-brand-200" data-testid="career-promotion-rank">{rank}</p>
        <p className="mt-2 text-sm text-ink-300">{c.promotion.handover}</p>
        {!reduced && <p className="mt-1 text-xs text-ink-400">{reaction}</p>}
        {receipt.rewards.length > 0 && (
          <div className="mt-4">
            <h3 className="iz-label mb-1.5">{c.promotion.newRewards}</h3>
            <ul className="flex flex-wrap justify-center gap-1.5">
              {receipt.rewards.map((r) => <li key={r} className="iz-chip">{c.rewards[r] ?? r}</li>)}
            </ul>
          </div>
        )}
      </ModalBody>
      <ModalFooter className="justify-center">
        <button type="button" className="iz-btn iz-btn-secondary" onClick={() => close(true)} data-testid="career-promotion-open">
          {c.receipt.openCareer}
        </button>
        <button ref={continueRef} type="button" className="iz-btn iz-btn-primary" onClick={() => close(false)} data-testid="career-promotion-continue">
          {c.promotion.continue}
        </button>
      </ModalFooter>
    </Modal>
  );
}
