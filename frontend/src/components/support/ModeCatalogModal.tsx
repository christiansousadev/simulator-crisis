import { CalendarDays, ArrowLeft, Briefcase, Gamepad2, GraduationCap, Headset, Play, Shield, Timer, AlertTriangle } from "lucide-react";
import { KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useFlowStore } from "../../store/useFlowStore";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { ModeCatalogEntry, SupportDifficulty } from "../../types/support";
import { playUiHoverSound } from "../../utils/sound";
import { newCommandId } from "../../utils/supportCommands";
import { launchSupportMode } from "../../utils/supportLaunch";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import ModeScene from "./ModeScene";
import { OfficialAttemptWarning } from "./OfficialAttemptWarning";
import { staffSummary } from "./supportFormat";

const GROUP_ORDER: ModeCatalogEntry["group"][] = ["support", "operations", "crisis", "academy", "progression", "classic"];
const DIFFICULTIES: SupportDifficulty[] = ["intern", "standard", "chaos"];
type Step = "mode" | "difficulty" | "briefing";

interface Conflict {
  runId: string;
  label: string;
  tick: number;
}

// B05 "NEW GAME": only games the server lists are shown. Mode -> difficulty -> briefing -> start
// paused. The classic entry hands over to the existing chapter selector (M13).
export default function ModeCatalogModal() {
  const t = useTranslation();
  const s = t.support;
  const open = useSupportStore((st) => st.catalogOpen);
  const close = useSupportStore((st) => st.closeCatalog);
  const openCareer = useSupportStore((st) => st.openCareer);
  const openDaily = useSupportStore((st) => st.openDaily);
  const openScenarioSelect = useGameStore((st) => st.openScenarioSelect);
  const [catalog, setCatalog] = useState<ModeCatalogEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [step, setStep] = useState<Step>("mode");
  const [modeId, setModeId] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<SupportDifficulty>(useFlowStore.getState().difficulty);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState(false);
  const requestId = useRef<string>(newCommandId());
  const firstRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(() => {
    setError(false);
    setCatalog(null);
    api
      .getModes()
      .then((c) => setCatalog(c.modes))
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    if (!open) return;
    setStep("mode");
    setConflict(null);
    setLaunchError(null);
    requestId.current = newCommandId();
    load();
  }, [open, load]);

  // keyboard users land on the first card of each step (the list arrives after the dialog opens)
  useEffect(() => {
    if (open && catalog) firstRef.current?.focus({ preventScroll: true });
  }, [open, catalog, step]);

  const mode = useMemo(() => catalog?.find((m) => m.mode_id === modeId) ?? null, [catalog, modeId]);
  const grouped = useMemo(() => {
    const by = new Map<string, ModeCatalogEntry[]>();
    for (const entry of catalog ?? []) {
      by.set(entry.group, [...(by.get(entry.group) ?? []), entry]);
    }
    return GROUP_ORDER.filter((g) => by.has(g)).map((g) => [g, by.get(g)!] as const);
  }, [catalog]);

  const chooseMode = (entry: ModeCatalogEntry) => {
    if (entry.mode_id === "classic") {
      close();
      openScenarioSelect();
      return;
    }
    setEvents(false);
    setModeId(entry.mode_id);
    setStep("difficulty");
  };

  const start = async (replaceRunId?: string) => {
    if (!mode || busy) return;
    setBusy(true);
    setLaunchError(null);
    useFlowStore.setState({ difficulty });
    const outcome = await launchSupportMode({
      modeId: mode.mode_id,
      difficulty,
      label: s.catalog.starting,
      replaceRunId: replaceRunId ?? null,
      requestId: requestId.current,
      events: events && mode.capabilities.includes("events"),
    });
    setBusy(false);
    if (outcome.kind === "conflict") {
      const title = outcome.modeId ? s.modes[outcome.modeId]?.title ?? outcome.modeId : s.modes.classic.title;
      // a confirmed replacement is a new intention: it gets its own request id
      requestId.current = newCommandId();
      setConflict({ runId: outcome.runId, label: title, tick: outcome.tick });
    } else if (outcome.kind === "failed") {
      setLaunchError(outcome.message);
    }
  };

  // arrow keys move between the cards of the current step
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("[data-catalog-item]"));
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    e.preventDefault();
    const delta = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
    items[(index + delta + items.length) % items.length]?.focus();
    playUiHoverSound();
  };

  const stepIndex = step === "mode" ? 1 : step === "difficulty" ? 2 : 3;
  const facts = mode ? mode.difficulties[difficulty] : undefined;
  const copy = mode ? s.modes[mode.mode_id] : undefined;

  return (
    <Modal open={open} onClose={close} size="xl" labelledBy="mode-catalog-title" initialFocusRef={firstRef} panelClass="max-h-[92vh]">
      <ModalHeader
        id="mode-catalog-title"
        title={s.catalog.title}
        icon={<Gamepad2 className="h-5 w-5 text-brand-300" aria-hidden />}
        onClose={close}
        closeLabel={t.common.close}
      >
        <span className="iz-chip hidden sm:inline-flex" data-testid="catalog-step">{s.catalog.stepOf(stepIndex, 3)}</span>
      </ModalHeader>
      <ModalBody className="px-5 py-4" data-testid="mode-catalog">
        <div onKeyDown={onKeyDown}>
          {step === "mode" && (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-ink-300">{s.catalog.subtitle}</p>
                {/* M11: the career is reachable from here too; it is the same progress */}
                <span className="flex flex-wrap gap-2">
                  <button type="button" className="iz-btn iz-btn-secondary" data-testid="catalog-daily" onClick={() => { close(); openDaily(); }}>
                    <CalendarDays className="h-4 w-4" aria-hidden /> {s.daily.open}
                  </button>
                  <button type="button" className="iz-btn iz-btn-secondary" data-testid="catalog-career" onClick={() => { close(); openCareer(); }}>
                    <GraduationCap className="h-4 w-4" aria-hidden /> {t.career.menu}
                  </button>
                </span>
              </div>
              {!catalog && !error && <p role="status" className="text-sm text-ink-300">{s.catalog.loading}</p>}
              {error && (
                <div role="alert" className="iz-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-crit-200">
                  {s.catalog.unavailable}
                  <button type="button" className="iz-btn iz-btn-secondary" onClick={load}>{s.catalog.retry}</button>
                </div>
              )}
              {grouped.map(([group, entries], gi) => (
                <section key={group} className="mb-5" aria-labelledby={`catalog-group-${group}`}>
                  <h3 id={`catalog-group-${group}`} className="iz-label mb-2">{s.groups[group]}</h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {entries.map((entry, ei) => {
                      const c = s.modes[entry.mode_id];
                      const minutes = entry.real_seconds_1x ? Math.round(entry.real_seconds_1x / 60) : null;
                      return (
                        <button
                          key={entry.mode_id}
                          ref={gi === 0 && ei === 0 ? firstRef : undefined}
                          type="button"
                          data-catalog-item
                          data-testid={`mode-${entry.mode_id}`}
                          onMouseEnter={playUiHoverSound}
                          onClick={() => chooseMode(entry)}
                          className="iz-card iz-card-interactive flex flex-col gap-2 p-4 text-left"
                        >
                          <span className="flex items-center gap-2 text-base font-extrabold text-ink-50">
                            {entry.mode_id === "classic" ? <Shield className="h-4 w-4 text-info-300" aria-hidden /> : <Headset className="h-4 w-4 text-brand-300" aria-hidden />}
                            {c?.title ?? entry.mode_id}
                          </span>
                          <span className="text-sm text-ink-300">{c?.tagline}</span>
                          <span className="text-xs font-semibold text-brand-200">{c?.decision}</span>
                          {minutes !== null && (
                            <span className="flex items-center gap-1 text-xs text-ink-400">
                              <Timer className="h-3 w-3" aria-hidden />
                              {s.catalog.duration(minutes)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </>
          )}

          {step === "difficulty" && mode && copy && (
            <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
              <div className="flex flex-col gap-3">
                <h3 className="iz-title text-lg">{copy.title}</h3>
                <p className="text-sm text-ink-200">{copy.description}</p>
                <ModeScene modeId={mode.mode_id} caption={copy.scene} />
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="iz-label mb-2">{s.catalog.chooseDifficulty}</legend>
                {DIFFICULTIES.filter((d) => mode.difficulties[d]).map((d, i) => {
                  const f = mode.difficulties[d]!;
                  const best = mode.best?.[d];
                  return (
                    <button
                      key={d}
                      ref={i === 0 ? firstRef : undefined}
                      type="button"
                      data-catalog-item
                      data-testid={`mode-difficulty-${d}`}
                      aria-pressed={difficulty === d}
                      onClick={() => setDifficulty(d)}
                      onDoubleClick={() => setStep("briefing")}
                      className={`iz-card iz-card-interactive p-3 text-left ${difficulty === d ? "ring-2 ring-brand-400" : ""}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-ink-50">{s.difficulty[d].name}</span>
                        <span className="text-right text-xs text-ink-400">
                          {!best ? s.catalog.noRecord : best.score == null ? s.catalog.best(best.outcome, best.closed) : (
                            <>
                              {s.history.record} · {s.time.points(best.score)}
                              {mode.mode_id === "survival" && ` · ${best.outcome === "victory" ? s.result.victory : s.result.defeat}`}
                              {mode.mode_id !== "crisis_room" && <span className="block">{s.history.seed(best.seed)}</span>}
                            </>
                          )}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs text-ink-300">{s.difficulty[d].blurb}</span>
                      <span className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold text-ink-200">
                        {f.tickets !== undefined && <span className="iz-chip">{s.difficultyFacts.tickets(f.tickets)}</span>}
                        {f.staff && <span className="iz-chip">{s.difficultyFacts.staff(staffSummary(f.staff))}</span>}
                        {f.min_closed !== undefined && <span className="iz-chip">{s.difficultyFacts.minClosed(f.min_closed)}</span>}
                        {f.min_sla !== undefined && <span className="iz-chip">{s.difficultyFacts.minSla(f.min_sla)}</span>}
                        {f.min_csat !== undefined && <span className="iz-chip">{s.difficultyFacts.minCsat(f.min_csat)}</span>}
                        {f.stock_per_part !== undefined && <span className="iz-chip">{s.difficultyFacts.stock(f.stock_per_part)}</span>}
                        {f.restock_ticks !== undefined && <span className="iz-chip">{s.difficultyFacts.restock(f.restock_ticks * 5)}</span>}
                        {Array.isArray(f.waves) && <span className="iz-chip">{s.difficultyFacts.waves(f.waves.length)}</span>}
                        {typeof f.energy === "number" && <span className="iz-chip">{s.difficultyFacts.energy(f.energy)}</span>}
                        {typeof f.n3_wait === "number" && <span className="iz-chip">{s.difficultyFacts.n3Wait(f.n3_wait * 5)}</span>}
                        {typeof f.pages === "number" && <span className="iz-chip">{s.difficultyFacts.pages(f.pages)}</span>}
                        {Array.isArray(f.extras) && <span className="iz-chip">{s.difficultyFacts.extras(f.extras.length)}</span>}
                        {typeof f.per_wave === "number" && <span className="iz-chip">{s.difficultyFacts.perWave(f.per_wave)}</span>}
                        {Array.isArray(f.incidents) && <span className="iz-chip">{s.difficultyFacts.incidentsCount(f.incidents.length)}</span>}
                        {typeof f.leads === "number" && <span className="iz-chip">{s.difficultyFacts.leads(f.leads)}</span>}
                        {typeof f.first_update_ticks === "number" && <span className="iz-chip">{s.difficultyFacts.firstUpdate(f.first_update_ticks * 5)}</span>}
                        {typeof f.restore_ticks === "number" && <span className="iz-chip">{s.difficultyFacts.restoreWithin(f.restore_ticks * 5)}</span>}
                        {typeof f.confidence === "number" && <span className="iz-chip">{s.difficultyFacts.startConfidence(f.confidence)}</span>}
                        {typeof f.initial_wave === "number" && <span className="iz-chip">{s.difficultyFacts.initialWave(f.initial_wave)}</span>}
                        {typeof f.wave_cap === "number" && <span className="iz-chip">{s.difficultyFacts.waveCap(f.wave_cap)}</span>}
                        {typeof f.tokens === "number" && <span className="iz-chip">{s.difficultyFacts.tokensStart(f.tokens)}</span>}
                        {typeof f.queue_limit === "number" && <span className="iz-chip">{s.difficultyFacts.queueLimit(f.queue_limit)}</span>}
                        {typeof f.second_crisis_shift === "number" && <span className="iz-chip">{s.difficultyFacts.secondCrisis(f.second_crisis_shift)}</span>}
                        {typeof f.budget === "number" && <span className="iz-chip">{s.difficultyFacts.budget(f.budget)}</span>}
                        {typeof f.cash === "number" && <span className="iz-chip">{s.difficultyFacts.cash(f.cash)}</span>}
                        {typeof f.min_morale === "number" && <span className="iz-chip">{s.difficultyFacts.minMorale(f.min_morale)}</span>}
                        {typeof f.min_reserve === "number" && <span className="iz-chip">{s.difficultyFacts.minReserve(f.min_reserve)}</span>}
                        {typeof f.min_clients === "number" && <span className="iz-chip">{s.difficultyFacts.minClients(f.min_clients)}</span>}
                        {typeof f.min_monthly === "number" && <span className="iz-chip">{s.difficultyFacts.minMonthly(f.min_monthly)}</span>}
                        {typeof f.reputation === "number" && <span className="iz-chip">{s.difficultyFacts.startReputation(f.reputation)}</span>}
                        {typeof f.individual === "number" && <span className="iz-chip">{s.difficultyFacts.individual(f.individual)}</span>}
                        {Array.isArray(f.events) && <span className="iz-chip">{s.difficultyFacts.eventsCount(f.events.length)}</span>}
                        {typeof f.max_impact === "number" && <span className="iz-chip">{s.difficultyFacts.maxImpact(f.max_impact)}</span>}
                        {typeof f.estimate === "string" && <span className="iz-chip">{s.difficultyFacts.estimateAt(f.estimate)}</span>}
                        {f.hints && <span className="iz-chip">{s.difficultyFacts.hints}</span>}
                        {f.hide_ambiguous_impact === true && <span className="iz-chip">{s.difficultyFacts.hiddenReach}</span>}
                      </span>
                    </button>
                  );
                })}
              </fieldset>
            </div>
          )}

          {step === "briefing" && mode && copy && (
            <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]" data-testid="mode-briefing">
              <div className="flex flex-col gap-3">
                <h3 className="iz-title text-lg">{copy.title} · {s.difficulty[difficulty].name}</h3>
                <p className="text-sm text-ink-200">{copy.description}</p>
                <dl className="grid gap-2 text-sm">
                  <div className="iz-well p-3"><dt className="iz-label">{s.catalog.decisionLabel}</dt><dd className="mt-1 text-ink-50">{copy.decision}</dd></div>
                  <div className="iz-well p-3">
                    <dt className="iz-label">{s.catalog.objectivesLabel}</dt>
                    <dd className="mt-1 flex flex-wrap gap-1.5">
                      {facts?.min_closed !== undefined && <span className="iz-chip">{s.difficultyFacts.minClosed(facts.min_closed)}</span>}
                      {facts?.min_sla !== undefined && <span className="iz-chip">{s.difficultyFacts.minSla(facts.min_sla)}</span>}
                      {facts?.min_csat !== undefined && <span className="iz-chip">{s.difficultyFacts.minCsat(facts.min_csat)}</span>}
                      {(mode.mode_id === "help_desk" || mode.mode_id === "time_attack") && <span className="iz-chip">{s.difficultyFacts.noOpenP1}</span>}
                      {mode.mode_id === "survival" && (
                        <>
                          <span className="iz-chip">{s.survival.retire}</span>
                          <span className="iz-chip">{s.objectives.stability("> 0", "100")}</span>
                        </>
                      )}
                      {mode.mode_id === "crisis_room" && (
                        <>
                          <span className="iz-chip">{s.objectives.all_closed("0", "0")}</span>
                          <span className="iz-chip">{s.crisis.stage.investigating} → {s.crisis.stage.identified} → {s.crisis.stage.mitigating}</span>
                          <span className="iz-chip">{s.objectives.confidence("≥ 50", "100")}</span>
                        </>
                      )}
                      {mode.mode_id === "field_support" && <span className="iz-chip">{s.difficultyFacts.noOpenP2}</span>}
                      {mode.mode_id === "technical_investigation" && <span className="iz-chip">{s.objectives.local_cases_closed("0", "0")}</span>}
                      {mode.mode_id === "night_shift" && (
                        <>
                          <span className="iz-chip">{s.difficultyFacts.criticalOnTime}</span>
                          <span className="iz-chip">{s.difficultyFacts.maxPending(facts?.max_pending as number ?? 2)}</span>
                          <span className="iz-chip">{s.difficultyFacts.handoffRequired}</span>
                        </>
                      )}
                    </dd>
                  </div>
                  <div className="iz-well p-3"><dt className="iz-label flex items-center gap-1"><AlertTriangle className="h-3 w-3" aria-hidden />{s.catalog.defeatLabel}</dt><dd className="mt-1 text-ink-100">{copy.defeat}</dd></div>
                  {mode.capabilities.includes("events") && (
                    <label className="iz-well flex items-start gap-2 p-3 text-sm text-ink-100">
                      <input type="checkbox" checked={events} onChange={(e) => setEvents(e.target.checked)} data-testid="catalog-events" className="mt-1" />
                      <span><span className="font-semibold">{s.deck.toggle}</span><span className="block text-xs text-ink-400">{s.deck.modeHints[mode.mode_id] ?? s.deck.toggleHint}</span></span>
                    </label>
                  )}
                  {mode.duration_ticks && mode.real_seconds_1x && (
                    <div className="iz-well p-3 text-ink-200">
                      <Timer className="mr-1 inline h-3 w-3" aria-hidden />
                      {s.catalog.duration(Math.round(mode.real_seconds_1x / 60))} · {s.catalog.shiftLength(mode.duration_ticks)}
                    </div>
                  )}
                </dl>
              </div>
              <ModeScene modeId={mode.mode_id} caption={copy.scene} />
            </div>
          )}

          {conflict && (
            <div role="alertdialog" aria-labelledby="replace-title" className="iz-card mt-4 border border-warn-400/40 p-4" data-testid="replace-confirm">
              <h3 id="replace-title" className="font-extrabold text-warn-200">{s.catalog.replaceTitle}</h3>
              <p className="mt-1 text-sm text-ink-200">{s.catalog.replaceBody(conflict.label, conflict.tick)}</p>
              <OfficialAttemptWarning runId={conflict.runId} />
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="iz-btn iz-btn-secondary" onClick={() => setConflict(null)}>{s.catalog.keepPlaying}</button>
                <button type="button" data-testid="replace-confirm-btn" className="iz-btn iz-btn-danger" disabled={busy} onClick={() => void start(conflict.runId)}>
                  {s.catalog.replaceConfirm}
                </button>
              </div>
            </div>
          )}
          {launchError && <p role="alert" className="mt-3 text-sm text-crit-200">{launchError}</p>}
        </div>
      </ModalBody>
      <ModalFooter className="justify-between">
        <button
          type="button"
          className="iz-btn iz-btn-ghost"
          onClick={() => (step === "briefing" ? setStep("difficulty") : step === "difficulty" ? setStep("mode") : close())}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> {step === "mode" ? t.common.close : s.catalog.back}
        </button>
        {step === "difficulty" && (
          <button type="button" data-testid="catalog-next" className="iz-btn iz-btn-primary" onClick={() => setStep("briefing")}>
            <Briefcase className="h-4 w-4" aria-hidden /> {s.catalog.next}
          </button>
        )}
        {step === "briefing" && (
          <button type="button" data-testid="catalog-start" className="iz-btn iz-btn-primary" disabled={busy || Boolean(conflict)} onClick={() => void start()}>
            <Play className="h-4 w-4" aria-hidden /> {busy ? s.catalog.starting : s.catalog.start}
          </button>
        )}
      </ModalFooter>
    </Modal>
  );
}
