import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { CareerReceipt } from "../../types/support";
import { officeLife } from "../office/behaviour/officeLife";
import CableNav, { CableOption } from "../menu/CableNav";
import { SceneCanvas } from "../menu/scenes/kit";
import { BadgePhoto } from "../menu/scenes/sets";
import Stage from "../menu/Stage";
import ModeScene from "../menu/scenes/ModeScene";

// WHAT ONE CAREER ATTEMPT CHANGED (M11): XP before/after, each mission condition with its measured
// value, the promotion or the reason it did not happen. Everything comes from the server receipt.
export function CareerReceiptCard({ receipt }: { receipt: CareerReceipt }) {
  const tr = useTranslation();
  const c = tr.career;
  const rank = (id: string) => c.ranks[id]?.title ?? id;
  return (
    <section data-testid="career-receipt" data-promoted={receipt.promoted || undefined}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="iz-label !mt-0">{c.receipt.title}</h3>
        <span className="flex items-baseline gap-3 tabular-nums">
          <b className="text-xl text-ok-300" data-testid="career-receipt-xp">{c.receipt.xpGained(receipt.xp_awarded)}</b>
          <span className="text-ink-300">{c.receipt.xpTotal(receipt.xp_before, receipt.xp_after)}</span>
        </span>
      </div>
      <p className="mt-1 text-xl font-bold leading-tight text-ink-50" data-testid="career-receipt-rank">
        {receipt.promoted ? c.receipt.promoted(rank(receipt.rank_after)) : c.receipt.stays(rank(receipt.rank_after))}
      </p>
      {receipt.conditions.length > 0 && (
        <ul className="m-tally mt-2" data-testid="career-receipt-conditions">
          {receipt.conditions.map((cond) => {
            const label = cond.measure ? c.measure[cond.measure] ?? cond.measure : c.outcome.victory;
            const text = cond.measure
              ? c.receipt.condition(label, cond.value, cond.minimum)
              : `${c.requirement[cond.requirement_id]?.(cond.minimum) ?? cond.requirement_id}`;
            return (
              <li key={cond.requirement_id} data-met={cond.met}>
                <span>{text}</span>
                <small>{cond.met ? c.receipt.conditionMet : c.receipt.conditionMissed}</small>
              </li>
            );
          })}
        </ul>
      )}
      {receipt.reason && <p className="mt-2 text-ink-300" data-testid="career-receipt-reason">{c.receipt.reason[receipt.reason]}</p>}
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
    <Stage
      open={open}
      onClose={() => close(false)}
      labelledBy="career-promotion-title"
      layer="system"
      initialFocusRef={continueRef}
      testId="career-promotion"
      dataReduced={reduced || undefined}
      className="m-promotion"
      back={{ label: c.promotion.continue, onClick: () => close(false) }}
      heading={<h2 id="career-promotion-title" className="m-verdict">{c.promotion.title}</h2>}
      wall={
        <>
          <p className="sr-only" role="status" aria-live="assertive">{c.promotion.announce(rank)}</p>
          <p className="m-subtitle !mt-0">{c.promotion.handover}</p>
          <div className="m-side">
            {receipt.rewards.length > 0 && <>
              <h3>{c.promotion.newRewards}</h3>
              <ul>{receipt.rewards.map((r) => <li key={r}><strong>{c.rewards[r] ?? r}</strong></li>)}</ul>
            </>}
            {!reduced && <p className="mt-4">{reaction}</p>}
          </div>
          <CableNav label={c.promotion.title} className="mt-6">
            <CableOption primary preselected innerRef={continueRef} itemKey="continue" label={c.promotion.continue} onClick={() => close(false)} testId="career-promotion-continue" />
            <CableOption itemKey="career" label={c.receipt.openCareer} onClick={() => close(true)} testId="career-promotion-open" />
          </CableNav>
        </>
      }
      view={<ModeScene modeId="promotion" />}
      sheet={
        <div className="m-handover">
          <div className="m-paper m-badge">
            <span className="m-badge-slot" aria-hidden="true" />
            <div className="m-badge-photo" aria-hidden="true"><SceneCanvas view={[-32, -62, 64, 28]}><BadgePhoto /></SceneCanvas></div>
            <p className="m-badge-rank" data-testid="career-promotion-rank">{rank}</p>
          </div>
        </div>
      }
    />
  );
}
