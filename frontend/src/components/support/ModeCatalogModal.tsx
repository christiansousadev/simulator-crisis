import { Check, ChevronRight, Clock3 } from "lucide-react";
import { KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { menuStrings } from "../../i18n/menuStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useFlowStore } from "../../store/useFlowStore";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { ModeCatalogEntry, SupportDifficulty } from "../../types/support";
import { getOrCreatePlayerId } from "../../utils/playerId";
import { playPlugSound, playUiConfirmSound } from "../../utils/sound";
import { newCommandId } from "../../utils/supportCommands";
import { launchSupportMode } from "../../utils/supportLaunch";
import CableNav, { CableOption } from "../menu/CableNav";
import Key from "../menu/Key";
import LockoutTag from "../menu/LockoutTag";
import Stage from "../menu/Stage";
import ModeScene from "../menu/scenes/ModeScene";
import { compareLevels, DIFFICULTIES, winConditions } from "./modeFacts";
import { OfficialAttemptWarning } from "./OfficialAttemptWarning";
import { staffSummary } from "./supportFormat";

const GROUP_ORDER: ModeCatalogEntry["group"][] = ["support", "operations", "crisis", "academy", "progression", "classic"];
// the pointer has to rest on a game before its scene is built: sweeping across the list stays instant
const PREVIEW_DWELL_MS = 110;
type Step = "mode" | "difficulty" | "briefing";

interface Conflict {
  runId: string;
  label: string;
  tick: number;
}

const shortTitle = (title: string) => title.split(" · ").pop() ?? title;

// "NEW GAME": only games the server lists are shown. Mode -> difficulty -> briefing -> start paused,
// all in the same place: the list hangs on the wall and the scene beside it is the game itself.
// The classic entry hands over to the existing chapter selector (M13).
export default function ModeCatalogModal() {
  const t = useTranslation();
  const s = t.support;
  const m = menuStrings(useGameStore((st) => st.language));
  const open = useSupportStore((st) => st.catalogOpen);
  const close = useSupportStore((st) => st.closeCatalog);
  const openCareer = useSupportStore((st) => st.openCareer);
  const openDaily = useSupportStore((st) => st.openDaily);
  const openScenarioSelect = useGameStore((st) => st.openScenarioSelect);
  // The local company can change while the catalog is closed. Keep the last list available
  // during a refresh only when its personal records belong to the current player.
  const playerId = getOrCreatePlayerId();
  const [cache, setCache] = useState<{ playerId: string; modes: ModeCatalogEntry[] } | null>(null);
  const catalog = cache?.playerId === playerId ? cache.modes : null;
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);
  const [step, setStep] = useState<Step>("mode");
  const [modeId, setModeId] = useState<string | null>(null);
  const [shown, setShown] = useState("help_desk");
  const [difficulty, setDifficulty] = useState<SupportDifficulty>(useFlowStore.getState().difficulty);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState(false);
  const requestId = useRef<string | null>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  const dwell = useRef<ReturnType<typeof setTimeout>>();
  const touched = useRef<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setError(false);
    api.getModes()
      .then(({ modes }) => { if (live) setCache({ playerId, modes }); })
      .catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [open, playerId, retry]);

  const resetLaunch = useCallback(() => {
    requestId.current = null;
    setBusy(false);
    setConflict(null);
    setLaunchError(null);
  }, []);

  useEffect(() => {
    resetLaunch();
    if (!open) return;
    setStep("mode");
    setModeId(null);
    return () => {
      requestId.current = null;
      clearTimeout(dwell.current);
    };
  }, [open, playerId, resetLaunch]);

  // Return to Start after cancelling a replacement. A background refresh must not steal focus.
  const ready = open && Boolean(catalog) && !conflict && !busy;
  useEffect(() => {
    if (ready) firstRef.current?.focus({ preventScroll: step !== "mode" });
  }, [ready, step]);

  const mode = useMemo(() => catalog?.find((e) => e.mode_id === modeId) ?? null, [catalog, modeId]);
  const grouped = useMemo(() => {
    const by = new Map<string, ModeCatalogEntry[]>();
    for (const entry of catalog ?? []) by.set(entry.group, [...(by.get(entry.group) ?? []), entry]);
    // the career and the daily challenge are reachable from here too; they are the same progress
    if (catalog && !by.has("progression")) by.set("progression", []);
    return GROUP_ORDER.filter((g) => by.has(g)).map((g) => [g, by.get(g)!] as const);
  }, [catalog]);
  const firstMode = grouped[0]?.[1][0]?.mode_id;

  const preview = (id: string) => {
    clearTimeout(dwell.current);
    dwell.current = setTimeout(() => setShown(id), PREVIEW_DWELL_MS);
  };

  const enter = (id: string) => {
    clearTimeout(dwell.current);
    if (id === "career" || id === "daily" || id === "classic") {
      close();
      (id === "career" ? openCareer : id === "daily" ? openDaily : openScenarioSelect)();
      return;
    }
    const entry = catalog?.find((e) => e.mode_id === id);
    if (!entry) return;
    setEvents(false);
    setShown(id);
    setModeId(id);
    if (!entry.difficulties[difficulty]) setDifficulty(DIFFICULTIES.find((d) => entry.difficulties[d]) ?? "intern");
    setStep("difficulty");
  };
  // on a touch screen there is no hover: the first tap shows the game, the second one opens it
  const pick = (id: string) => {
    if (touched.current === id && shown !== id) { touched.current = null; clearTimeout(dwell.current); setShown(id); return; }
    touched.current = null;
    enter(id);
  };

  const start = async (replaceRunId?: string) => {
    if (!open || step !== "briefing" || !mode || busy || replaceRunId !== conflict?.runId || playerId !== getOrCreatePlayerId()) return;
    // A retry of the same launch reuses its id. Leaving the briefing or confirming a
    // replacement starts a new intention, so a late conflict cannot change the new choice.
    const id = requestId.current ?? newCommandId();
    requestId.current = id;
    setBusy(true);
    setLaunchError(null);
    useFlowStore.setState({ difficulty });
    const outcome = await launchSupportMode({
      modeId: mode.mode_id,
      difficulty,
      label: s.modes[mode.mode_id]?.title ?? s.catalog.starting,
      replaceRunId: replaceRunId ?? null,
      requestId: id,
      events: events && mode.capabilities.includes("events"),
    });
    if (requestId.current !== id || playerId !== getOrCreatePlayerId()) return;
    setBusy(false);
    if (outcome.kind === "conflict") {
      const title = outcome.modeId ? s.modes[outcome.modeId]?.title ?? outcome.modeId : s.modes.classic.title;
      requestId.current = null;
      setConflict({ runId: outcome.runId, label: title, tick: outcome.tick });
    } else if (outcome.kind === "failed") {
      setLaunchError(outcome.message);
    }
  };

  const back = () => {
    resetLaunch();
    if (conflict) return;
    if (step === "briefing") setStep("difficulty");
    else if (step === "difficulty") setStep("mode");
    else close();
  };

  const choose = (d: SupportDifficulty) => {
    if (d === difficulty) return;
    playPlugSound();
    setDifficulty(d);
  };
  const levelKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("[data-catalog-item]"));
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    e.preventDefault();
    const next = items[(index + delta + items.length) % items.length];
    next.focus();
    choose(next.dataset.level as SupportDifficulty);
  };

  const levels = mode ? DIFFICULTIES.filter((d) => mode.difficulties[d]) : [];
  const facts = mode ? mode.difficulties[difficulty] : undefined;
  const copy = mode ? s.modes[mode.mode_id] : undefined;
  const table = mode ? compareLevels(mode, levels, s) : null;
  const shownEntry = catalog?.find((e) => e.mode_id === shown);
  const shownCopy = shown === "career" ? { title: t.career.menu, tagline: m.careerLine, decision: "" }
    : shown === "daily" ? { title: s.daily.open, tagline: m.dailyLine, decision: "" } : s.modes[shown];
  const minutes = (entry?: ModeCatalogEntry | null) => (entry?.real_seconds_1x ? s.catalog.duration(Math.round(entry.real_seconds_1x / 60)) : null);
  const bestOf = (entry: ModeCatalogEntry, d: SupportDifficulty) => {
    const best = entry.best?.[d];
    if (!best) return null;
    if (best.score == null) return s.catalog.best(best.outcome, best.closed);
    return [s.time.points(best.score), entry.mode_id === "survival" ? (best.outcome === "victory" ? s.result.victory : s.result.defeat) : null,
      entry.mode_id !== "crisis_room" ? s.history.seed(best.seed) : null].filter(Boolean).join(", ");
  };
  const bestShown = shownEntry ? [...DIFFICULTIES].reverse().map((d) => [d, bestOf(shownEntry, d)] as const).find(([, v]) => v) : undefined;
  const stepIndex = step === "mode" ? 1 : step === "difficulty" ? 2 : 3;

  const wall = step === "mode" ? (
    <>
      {!catalog && !error && <p role="status" className="m-note">{s.catalog.loading}</p>}
      {error && (
        <div role="alert" className="m-note">
          <p>{s.catalog.unavailable}</p>
          <Key onClick={() => setRetry((n) => n + 1)} className="mt-3">{s.catalog.retry}</Key>
        </div>
      )}
      {catalog && (
        <CableNav label={s.catalog.title} className="m-list" onCurrent={preview}>
          {grouped.map(([group, entries]) => (
            <section key={group} aria-labelledby={`catalog-group-${group}`}>
              <h3 id={`catalog-group-${group}`} className={entries.length === 1 && s.modes[entries[0].mode_id]?.title === s.groups[group] ? "sr-only" : "m-group"}>{s.groups[group]}</h3>
              {entries.map((entry) => (
                <CableOption
                  key={entry.mode_id}
                  itemKey={entry.mode_id}
                  innerRef={entry.mode_id === (modeId ?? firstMode) ? firstRef : undefined}
                  preselected={entry.mode_id === (modeId ?? firstMode)}
                  data-catalog-item
                  testId={`mode-${entry.mode_id}`}
                  label={shortTitle(s.modes[entry.mode_id]?.title ?? entry.mode_id)}
                  onPointerDown={(e) => { touched.current = e.pointerType === "touch" ? entry.mode_id : null; }}
                  onClick={() => pick(entry.mode_id)}
                />
              ))}
              {group === "progression" && (["career", "daily"] as const).map((id) => (
                <CableOption key={id} itemKey={id} testId={`catalog-${id}`}
                  label={id === "career" ? t.career.menu : s.daily.open}
                  onPointerDown={(e) => { touched.current = e.pointerType === "touch" ? id : null; }}
                  onClick={() => pick(id)} />
              ))}
            </section>
          ))}
        </CableNav>
      )}
    </>
  ) : copy && mode && (
    <div className="m-brief">
      <p>{copy.description}</p>
      {step === "difficulty" ? (
        <dl>
          <div><dt>{s.catalog.decisionLabel}</dt><dd>{copy.decision}</dd></div>
          {table && table.shared > 0 && <div><dd className="!font-medium">{m.sameForAll}</dd></div>}
          {bestOf(mode, difficulty) && <div><dt>{m.record}</dt><dd>{bestOf(mode, difficulty)}</dd></div>}
        </dl>
      ) : (
        <dl>
          <div><dt>{s.catalog.chooseDifficulty}</dt><dd>{s.difficulty[difficulty].name}</dd></div>
          {facts?.staff && <div><dt>{m.team}</dt><dd>{staffSummary(facts.staff)}</dd></div>}
          {mode.duration_ticks && <div><dt>{m.length}</dt><dd>{m.shiftHours(mode.duration_ticks)}<br />{minutes(mode)}</dd></div>}
        </dl>
      )}
    </div>
  );

  const board = step === "mode" ? shownCopy && catalog && (
    <div className="m-ledge" key={shown}>
      <div className="min-w-0 flex-1">
        <h3 className="m-ledge-title">{shownCopy.title}</h3>
        <p className="m-ledge-text">{shownCopy.tagline}</p>
      </div>
      <div className="m-ledge-side">
        {minutes(shownEntry) && <span><Clock3 size={16} aria-hidden />{minutes(shownEntry)}</span>}
        {bestShown && <span>{m.record}: {s.difficulty[bestShown[0]].name}, {bestShown[1]}</span>}
        <Key tone="go" size="lg" tabIndex={-1} onClick={() => { playUiConfirmSound(); enter(shown); }}>{shown === "career" || shown === "daily" || shown === "classic" ? m.open : s.catalog.next}<ChevronRight size={20} aria-hidden /></Key>
      </div>
    </div>
  ) : step === "difficulty" && mode && table && (
    <div className="m-levels" role="group" aria-label={s.catalog.chooseDifficulty} onKeyDown={levelKeys} data-count={levels.length}
      style={{ "--n": levels.length, "--rows": table.rows.length } as React.CSSProperties}>
      {levels.map((d, i) => (
        <button
          key={d}
          ref={d === difficulty ? firstRef : undefined}
          type="button"
          data-catalog-item
          data-level={d}
          data-testid={`mode-difficulty-${d}`}
          aria-pressed={difficulty === d}
          onClick={() => choose(d)}
          onDoubleClick={() => setStep("briefing")}
          className="m-level"
        >
          <strong>
            <svg viewBox="0 0 30 24" className="m-level-rank" aria-hidden="true">
              {[0, 1, 2].map((j) => (
                <path key={j} d={`M${2 + j * 9} 22h7V${14 - j * 6}h-7Z`} fill="currentColor"
                  opacity={j <= DIFFICULTIES.indexOf(d) ? 1 : 0.25} />
              ))}
            </svg>
            {s.difficulty[d].name}
            {difficulty === d && <Check aria-hidden className="m-level-check" strokeWidth={3} />}
          </strong>
          <span className="m-level-blurb">{s.difficulty[d].blurb}</span>
          {table.rows.map((key) => <span key={key} className="m-level-fact" data-empty={!table.text(i, key) || undefined}>{table.text(i, key)}</span>)}
        </button>
      ))}
      {/* On a phone, keep all three choices in view and give the selected facts the full width. */}
      <div className="m-level-summary" aria-live="polite" aria-atomic="true">
        <p>{s.difficulty[difficulty].blurb}</p>
        {table.rows.map((key) => {
          const text = table.text(levels.indexOf(difficulty), key);
          return text && <span key={key}>{text}</span>;
        })}
      </div>
      <Key tone="go" size="lg" data-testid="catalog-next" className="m-levels-go" onClick={() => { playUiConfirmSound(); setStep("briefing"); }}>{s.catalog.next}<ChevronRight size={20} aria-hidden /></Key>
    </div>
  );

  const sheet = step === "briefing" && mode && copy && (
    <article className="m-paper m-clip m-order" data-testid="mode-briefing">
      <h3>{s.catalog.decisionLabel}</h3>
      <p className="m-order-lead">{copy.decision}</p>
      <h3>{s.catalog.objectivesLabel}</h3>
      <ul className="m-checks">{winConditions(mode, difficulty, s).map((w) => <li key={w}>{w}</li>)}</ul>
      <h3 className="m-order-risk">{s.catalog.defeatLabel}</h3>
      <p>{copy.defeat}</p>
      {mode.capabilities.includes("events") && (
        <label className="m-order-extra">
          <input type="checkbox" checked={events} disabled={busy || Boolean(conflict)}
            onChange={(e) => { resetLaunch(); setEvents(e.target.checked); }} data-testid="catalog-events" />
          <span><b>{s.deck.toggle}</b><small>{s.deck.modeHints[mode.mode_id] ?? s.deck.toggleHint}</small></span>
        </label>
      )}
      {!conflict && launchError && <p role="alert" className="m-order-error">{launchError}</p>}
      <Key ref={firstRef} tone="go" size="lg" data-testid="catalog-start" className="w-full" disabled={busy || Boolean(conflict)} onClick={() => { playUiConfirmSound(); void start(); }}>
        {busy ? s.catalog.starting : s.catalog.start}
      </Key>
    </article>
  );

  return (
    <Stage
      open={open}
      // Escape walks back one step at a time, like the key at the top of the wall
      onClose={back}
      labelledBy="mode-catalog-title"
      initialFocusRef={firstRef}
      testId="mode-catalog"
      className={`m-step-${step}`}
      back={{ label: step === "mode" ? t.common.close : s.catalog.back, onClick: back }}
      heading={
        <>
          <h2 id="mode-catalog-title" className="m-stage-title">{copy && step !== "mode" ? copy.title : s.catalog.title}</h2>
          <span className="m-progress" data-testid="catalog-step">
            <span className="sr-only">{s.catalog.stepOf(stepIndex, 3)}</span>
            {[1, 2, 3].map((n) => <i aria-hidden key={n} data-done={n <= stepIndex || undefined} />)}
          </span>
        </>
      }
      wall={wall}
      view={
        <>
          <ModeScene key={shown} modeId={shown} level={step === "mode" ? undefined : difficulty} shift={step === "briefing" ? 72 : 0} label={shownCopy && "scene" in shownCopy ? shownCopy.scene : shownCopy?.title} />
          <span key={`lights-${shown}`} className="m-lights" aria-hidden="true" />
        </>
      }
      sheet={sheet && (
        <>
          {sheet}
          {open && conflict && (
            <LockoutTag
              titleId="replace-title"
              testId="replace-confirm"
              title={s.catalog.replaceTitle}
              body={s.catalog.replaceBody(conflict.label, conflict.tick)}
              keep={{ label: s.catalog.keepPlaying, onClick: resetLaunch }}
              go={{ label: s.catalog.replaceConfirm, onClick: () => void start(conflict.runId), testId: "replace-confirm-btn", disabled: busy }}
            >
              <OfficialAttemptWarning runId={conflict.runId} />
              {launchError && <p role="alert">{launchError}</p>}
            </LockoutTag>
          )}
        </>
      )}
      board={board || undefined}
    />
  );
}
