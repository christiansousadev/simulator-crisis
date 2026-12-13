import { Check, CheckCircle2, HelpCircle, Loader2, Terminal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { translateIncidentTitle, translateRootCause } from "../../i18n/dynamicContent";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { useMitigations } from "../../hooks/useMitigations";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber";
import { useDialogSounds } from "../../hooks/useDialogSounds";
import { usePresence } from "../../hooks/usePresence";
import { activeDurationTicks, countDependents, ticksToRegulatoryBreach } from "../../utils/incidentImpact";
import { LIFECYCLE_STEPS, lifecycleIndex, nextIncidentAction } from "../../utils/incidentLifecycle";
import { accruedSurcharge, surchargePerTick } from "../../utils/incidentSurcharge";
import { playAcknowledgeBeep } from "../../utils/sound";
import { deriveIncidentPipelineStatus } from "../../utils/incidentPipeline";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import CooldownButton from "../common/CooldownButton";
import SeverityBadge from "../common/SeverityBadge";
import StatusPill from "../common/StatusPill";
import LiveSparkline from "../common/LiveSparkline";

const TITLE_ID = "incident-detail-title";
// the confirming status normally arrives within a tick; if the game is paused it may not, so the
// pending state is released after this long instead of leaving the button stuck
const ACK_PENDING_TIMEOUT_MS = 5000;

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

// THREE-BLOCK INCIDENT BRIEFING: WHAT'S HAPPENING / WHAT'S THE IMPACT / WHAT CAN I DO NOW --
// WITH CONTEXTUAL ACTIONS EMBEDDED SO ACKNOWLEDGING OR MITIGATING NEVER REQUIRES CLOSING THE MODAL
const awaitingHistory = {
  en: "Waiting for a second sample",
  "pt-BR": "Aguardando a segunda amostra",
  es: "Esperando la segunda muestra",
};

export default function IncidentDetailModal() {
  const t = useTranslation();
  const copy = t.gameplayModals.detail;
  const language = useGameStore((s) => s.language);
  const snapshot = useGameStore((s) => s.selectedIncident);
  const liveIncidents = useGameStore((s) => s.telemetry.active_incidents);
  const services = useGameStore((s) => s.telemetry.services);
  const currentTick = useGameStore((s) => s.telemetry.tick);
  const triageIncidentId = useGameStore((s) => s.triageIncidentId);
  const isMitigating = useGameStore((s) => {
    const sid = s.selectedIncident?.service_id;
    return sid ? s.runAnimations.some((a) => a.serviceId === sid && a.kind === "mitigate") : false;
  });
  const close = useGameStore((s) => s.closeIncidentDetail);
  const openTriageTerminal = useGameStore((s) => s.openTriageTerminal);
  const selectService = useGameStore((s) => s.selectService);
  const triggerRunAnimation = useGameStore((s) => s.triggerRunAnimation);
  const pushFloatingText = useGameStore((s) => s.pushFloatingText);
  const [ackPending, setAckPending] = useState(false);
  const ackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const live = liveIncidents.find((i) =>
    i.id === snapshot?.id && i.service_id === snapshot.service_id && (i.status === "active" || i.status === "acknowledged")
  );
  // Exit uses the last confirmed incident. Never let that frame target a later incident.
  const { data: incident } = usePresence(live ?? null);
  const open = Boolean(live);
  const latency = useGameStore((s) => s.serviceHistory[incident?.service_id ?? ""]);
  useEffect(() => {
    if (snapshot && !live) close();
  }, [close, live, snapshot]);
  useDialogSounds(open, "close");

  const { runbooks, execute } = useMitigations(live?.service_id ?? null, live?.id);

  // opening the modal on a new incident targets the action deck at its service automatically, so
  // acknowledging/mitigating never requires a separate click over in the office or the dock
  useEffect(() => {
    if (live?.service_id) selectService(live.service_id);
  }, [live?.service_id, selectService]);

  const status = incident?.status;
  // the pending acknowledge ends when the confirming status arrives (or the incident changes)
  useEffect(() => {
    if (status && status !== "active") setAckPending(false);
  }, [status, incident?.id]);
  useEffect(() => {
    setAckPending(false);
  }, [snapshot?.id]);
  useEffect(
    () => () => {
      if (ackTimer.current) clearTimeout(ackTimer.current);
    },
    []
  );

  const elapsed = incident ? activeDurationTicks(incident, currentTick) : 0;
  const isOpenIncident = open;
  const surchargeTotal = useAnimatedNumber(incident ? accruedSurcharge(incident, elapsed) : 0);

  if (!incident) return null;

  const service = services.find((s) => s.id === incident.service_id);
  const canAcknowledge = live?.status === "active";
  const canInvestigate = isOpenIncident && !incident.triage_solved;
  const next = nextIncidentAction(incident);
  const stepIndex = lifecycleIndex(incident, isMitigating);
  const pipelineStatus = deriveIncidentPipelineStatus(incident, {
    isInvestigating: triageIncidentId === incident.id,
    isMitigating,
  });
  const ticksUnit = copy.ticksUnit;

  const handleAcknowledge = async () => {
    if (!canAcknowledge || ackPending) return; // already in flight -- ignore a rapid double-click
    playAcknowledgeBeep();
    setAckPending(true);
    if (ackTimer.current) clearTimeout(ackTimer.current);
    ackTimer.current = setTimeout(() => setAckPending(false), ACK_PENDING_TIMEOUT_MS);
    triggerRunAnimation(incident.service_id, "acknowledge");
    try {
      await api.acknowledgeIncident(incident.id);
    } catch {
      // the animation already played optimistically; surface the failure explicitly instead of
      // silently leaving the player thinking it worked
      pushFloatingText(t.floatingTexts.actionFailed, "danger");
      setAckPending(false);
    }
  };

  const handleInvestigate = () => {
    // deliberately does not close this modal: selectedIncident stays set, so closing the
    // triage terminal (or its own "back to incident" button) returns straight here
    openTriageTerminal(incident.id);
  };

  const nextRing = "ring-2 ring-offset-2 ring-offset-ink-900";

  return (
    <Modal open={open} onClose={close} labelledBy={TITLE_ID} layer="dialog" size="lg" backdropClass="incident-scrim" panelClass="incident-panel">
      <ModalHeader
        id={TITLE_ID}
        title={translateIncidentTitle(incident.title, language)}
        icon={
          <div className="p-2 rounded-lg bg-crit-500/15 text-crit-400 shrink-0">
            <Terminal className="w-4 h-4" />
          </div>
        }
        onClose={close}
        closeLabel={t.common.close}
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <SeverityBadge severity={incident.severity} />
          <StatusPill status={pipelineStatus} />
        </div>
      </ModalHeader>

      <ModalBody className="p-4 flex flex-col gap-4">
        {/* BLOCK 1: WHAT'S HAPPENING */}
        <section className="flex flex-col gap-2">
          <h3 className="iz-label text-ink-300">{t.incidentDetail.whatsHappening}</h3>
          <p className="text-xs text-ink-400">
            {t.incidentDetail.affectedService}: <span className="text-ink-200 font-semibold">{service?.name ?? incident.service_id}</span>
            {" · "}
            <span className="tabular-nums">{t.incidents.activeFor(elapsed)}</span>
          </p>

          {service && (
            <div>
              <span className="iz-label">{t.incidentDetail.symptoms}</span>
              <div className="grid grid-cols-3 gap-2 text-xs mt-1 mb-2">
                <div className="rounded-md border border-ink-800 bg-ink-950/60 px-2 py-1.5">
                  <span className="iz-label block !text-[9.5px]">{t.nodeInspector.status}</span>
                  <span className="font-bold text-ink-200">{t.status[service.status]}</span>
                </div>
                <div className="rounded-md border border-ink-800 bg-ink-950/60 px-2 py-1.5">
                  <span className="iz-label block !text-[9.5px]">{t.nodeInspector.latency}</span>
                  <span className="font-bold text-ink-200 font-num tabular-nums">{service.latency_ms}ms</span>
                </div>
                <div className="rounded-md border border-ink-800 bg-ink-950/60 px-2 py-1.5">
                  <span className="iz-label block !text-[9.5px]">{t.nodeInspector.errorRate}</span>
                  <span className="font-bold text-ink-200 font-num tabular-nums">{(service.error_rate * 100).toFixed(1)}%</span>
                </div>
              </div>
              <div className="p-2 rounded-md bg-ink-950/70 border border-ink-800/80">
                <div className="flex items-center justify-between text-[10px] font-num text-ink-400 mb-1">
                  <span className="tracking-wider uppercase">{copy.oscilloscope}</span>
                  <span className="text-info-400 font-semibold font-num tabular-nums">
                    {service.latency_ms}ms · {(service.error_rate * 100).toFixed(1)}% {copy.errSuffix}
                  </span>
                </div>
                {latency && latency.length > 1 ? (
                  <LiveSparkline
                    data={latency}
                    tone={incident.severity === "P1_CRITICAL" ? "rose" : incident.severity === "P2_HIGH" ? "amber" : "cyan"}
                    height={38}
                    showArea
                  />
                ) : (
                  <div className="h-[38px] flex items-center gap-2 text-xs font-num text-info-200">
                    <span className="rounded-full h-2 w-2 bg-info-300" />
                    {awaitingHistory[language]}
                  </div>
                )}
              </div>
            </div>
          )}

          {incident.triage_solved ? (
            <div>
              <span className="iz-label">{t.incidentDetail.rootCause}</span>
              <p className="text-xs text-crit-400 font-semibold">{translateRootCause(incident.root_cause ?? "", language)}</p>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-md border border-warn-500/30 bg-warn-950/20 px-2.5 py-2 text-[11px] text-warn-300/90 italic">
              <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {t.incidentDetail.rootCausePending}
            </div>
          )}
        </section>

        {/* BLOCK 2: WHAT'S THE IMPACT */}
        <section className="flex flex-col gap-2 pt-1 border-t border-ink-800">
          <h3 className="iz-label text-ink-300">{t.incidentDetail.impactHeader}</h3>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-400">
            <span>{service?.tier === "critical" ? t.incidents.impactTier.critical : t.incidents.impactTier.standard}</span>
            <span>{t.incidents.dependentsAffected(countDependents(service, services))}</span>
            {incident.status === "active" && (
              <span className="font-num font-bold text-crit-400 tabular-nums">{t.incidents.sanctionCountdown(ticksToRegulatoryBreach(incident))}</span>
            )}
          </div>
          <dl aria-label={copy.liveMetrics} className="grid grid-cols-3 gap-2">
            <div className="rounded-md border border-ink-800 bg-ink-950/60 px-2 py-1.5">
              <dt className="iz-label !text-[9.5px]">{t.incidents.mtta}</dt>
              <dd className="font-num font-bold text-ink-200 text-sm tabular-nums">
                {incident.mtta_seconds}
                {ticksUnit}
              </dd>
            </div>
            <div className="rounded-md border border-ink-800 bg-ink-950/60 px-2 py-1.5">
              <dt className="iz-label !text-[9.5px]">{t.incidents.mttr}</dt>
              <dd className="font-num font-bold text-ink-200 text-sm tabular-nums">
                {incident.mttr_seconds}
                {ticksUnit}
              </dd>
            </div>
            <div className={`rounded-md border px-2 py-1.5 ${isOpenIncident ? "border-crit-500/30 bg-crit-950/20" : "border-ink-800 bg-ink-950/60"}`}>
              <dt className="iz-label !text-[9.5px]">{copy.surcharge}</dt>
              <dd className={`font-num font-bold text-sm tabular-nums ${isOpenIncident ? "text-crit-300" : "text-ink-200"}`}>
                {money(surchargeTotal)}
                {isOpenIncident && (
                  <span className="block text-[9px] font-semibold text-crit-400/80">{copy.surchargeRate(money(incident.surcharge_per_tick ?? surchargePerTick(incident.severity, elapsed)))}</span>
                )}
              </dd>
            </div>
          </dl>
        </section>

        {/* BLOCK 3: WHAT CAN I DO NOW */}
        <section className="flex flex-col gap-3 pt-1 border-t border-ink-800">
          <h3 className="iz-label text-ink-300">{t.incidentDetail.actionsHeader}</h3>

          <ol aria-label={copy.lifecycleLabel} className="flex items-start">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const done = idx < stepIndex || (idx === stepIndex && step === "resolved");
              const current = idx === stepIndex && !done;
              return (
                <li key={step} aria-current={current ? "step" : undefined} className="flex-1 min-w-0 flex flex-col items-center gap-1 relative">
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-3 right-1/2 w-full h-0.5 -z-0 transition-colors duration-slow ${idx <= stepIndex ? "bg-ok-500/60" : "bg-ink-700"}`}
                    />
                  )}
                  <span
                    className={`relative z-10 w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-bold transition-colors duration-slow ${
                      done
                        ? "bg-ok-500/20 border-ok-500 text-ok-300"
                        : current
                        ? "bg-info-500/20 border-info-400 text-info-200 ring-2 ring-info-400/30"
                        : "bg-ink-900 border-ink-700 text-ink-600"
                    }`}
                  >
                    {done ? <Check className="w-3 h-3" /> : idx + 1}
                  </span>
                  <span className={`text-[9px] font-semibold uppercase tracking-wide text-center leading-tight ${done ? "text-ok-400" : current ? "text-info-200" : "text-ink-600"}`}>
                    {copy.steps[step]}
                  </span>
                </li>
              );
            })}
          </ol>

          {!canAcknowledge && !canInvestigate && pipelineStatus === "resolved" && (
            <div className="flex items-center gap-2 text-xs text-ok-400 font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              {t.incidents.statusPill.resolved}
            </div>
          )}

          {isOpenIncident && (
            <div
              className={`rounded-lg p-2 -m-2 transition-shadow duration-slow ${next === "chooseRunbook" ? "ring-1 ring-info-400/50 bg-info-500/5" : ""}`}
            >
              <div className="flex items-center gap-2">
                <span className="iz-label">{t.incidentDetail.quickMitigate}</span>
                {next === "chooseRunbook" && <span className="px-1.5 py-0.5 rounded bg-info-500/20 text-info-300 text-[9px] font-bold uppercase">{copy.nextStep}</span>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-1.5">
                {runbooks.map((rb) => {
                  const Icon = rb.icon;
                  const rbCopy = t.mitigations.actions[rb.actionId];
                  return (
                    <CooldownButton
                      key={rb.actionId}
                      progress={rb.cooldownProgress}
                      onClick={() => execute(rb)}
                      disabled={!open || !!rb.blockedReason}
                      title={rb.blockedReason ? t.mitigations.blocked[rb.blockedReason] : undefined}
                      className={`rounded-lg border p-2 text-left transition-colors duration-fast disabled:opacity-40 disabled:cursor-not-allowed ${
                        rb.danger ? "border-crit-500/50 bg-crit-950/30 hover:bg-crit-950/50" : "border-ink-800 bg-ink-950/60 hover:bg-ink-800/60"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold ${rb.danger ? "text-crit-300" : "text-ink-200"}`}>{rbCopy.name}</span>
                        <Icon className={`w-3 h-3 shrink-0 ${rb.danger ? "text-crit-400" : "text-ink-400"}`} />
                      </div>
                      <div className="flex items-center justify-between mt-1 text-[9px] font-bold tabular-nums">
                        <span className="text-crit-400">-${rb.cost.toLocaleString()}</span>
                        {rb.onCooldown ? (
                          <span className="text-ink-500">{t.mitigations.readyIn(rb.readyInTicks)}</span>
                        ) : rb.blockedReason === "budget" ? (
                          <span className="text-warn-500">{t.mitigations.blocked.budget}</span>
                        ) : rb.blockedReason === "featureFreeze" ? (
                          <span className="text-warn-500">{t.mitigations.blocked.featureFreeze}</span>
                        ) : (
                          <span className={rb.techDebtDelta < 0 ? "text-ok-400" : "text-warn-400"}>
                            {rb.techDebtDelta > 0 ? "+" : ""}
                            {rb.techDebtDelta} {t.mitigations.tdiSuffix}
                          </span>
                        )}
                      </div>
                    </CooldownButton>
                  );
                })}
              </div>
            </div>
          )}

          {/* technical id, kept as secondary footnote rather than the modal's headline */}
          <p className="text-[9px] text-ink-600 font-num">
            <span title={incident.id}>#{incident.id.length > 14 ? incident.id.slice(0, 12) + "…" : incident.id}</span> · {t.incidentDetail.createdTick} {incident.created_tick}
            {incident.acknowledged_tick !== null && ` · ${t.incidentDetail.acknowledgedTick} ${incident.acknowledged_tick}`}
          </p>
        </section>
      </ModalBody>

      <ModalFooter className="incident-actions flex-wrap !justify-between">
        <button
          type="button"
          onClick={close}
          className="px-3 py-2 rounded-lg text-xs font-semibold text-ink-400 hover:text-white hover:bg-ink-800 transition-colors duration-fast"
        >
          {copy.closeAction}
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {canAcknowledge && (
            <button
              type="button"
              disabled={ackPending}
              aria-busy={ackPending}
              onClick={handleAcknowledge}
              className={`relative flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-warn-500 hover:bg-warn-400 disabled:opacity-70 disabled:hover:bg-warn-500 text-ink-950 text-xs font-bold transition-colors duration-fast ${
                next === "acknowledge" ? `${nextRing} ring-warn-300/70` : ""
              }`}
            >
              {ackPending && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              {ackPending ? copy.acknowledging : t.incidents.acknowledge}
              {next === "acknowledge" && !ackPending && <span className="px-1 rounded bg-ink-950/20 text-[9px] uppercase">{copy.nextStep}</span>}
            </button>
          )}
          {canInvestigate && (
            <button
              type="button"
              onClick={handleInvestigate}
              className={`flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors duration-fast ${
                next === "investigate"
                  ? `bg-info-500 hover:bg-info-400 text-white ${nextRing} ring-info-300/70`
                  : "bg-ink-800 hover:bg-ink-700 text-info-200 border border-ink-700"
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              {t.logTriage.investigateLogs}
              {next === "investigate" && <span className="px-1 rounded bg-ink-950/20 text-[9px] uppercase">{copy.nextStep}</span>}
            </button>
          )}
        </div>
      </ModalFooter>
    </Modal>
  );
}
