import { AlertTriangle, BatteryMedium, Flame, Moon, UserPlus, Users, Video, X, Zap } from "lucide-react";
import { memo, useCallback, useId, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { Engineer } from "../../types/game";
import { HIGH_STRESS_THRESHOLD } from "../../utils/kpiBands";
import { claimLocalSpend } from "../../utils/localSpendClaims";
import {
  coveredServiceId,
  defaultHireTarget,
  HIRE_COMPETENCIES,
  HireCompetency,
  isSpecialistMatch,
  MISMATCH_QUALITY,
  targetForService,
  uncoveredServiceIds,
} from "../../utils/staffCoverage";
import { SERVICE_IDS } from "../../utils/scenarioConfig";
import { playCashSound, playClickSound, playErrorSound } from "../../utils/sound";
import { runExclusive, usePendingAction } from "../../hooks/useAsyncAction";
import CharacterPortrait from "../common/CharacterPortrait";
import EmptyState from "../common/EmptyState";
import { UiTone } from "../common/tone";
import { StatMeter } from "../common/ui";
import Spinner from "../common/Spinner";
import TransitionList from "../common/TransitionList";
import { characterSheetStrings } from "../../i18n/characterSheetStrings";
import EngineerSheet, { useFollowedActorId } from "./EngineerSheet";

const HIRING_COST = 15000;
const HIRE_KEY = "hire-engineer";
// stress at or above this reads as "this engineer needs a break" (also drives the dock badge)
export const HIGH_STRESS = 75;
// mirrors SimulationEngine.rotate_shift: a resting / off-duty engineer needs this much stamina to
// come back on duty (the server refuses below it), so the button explains it instead of failing
export const RETURN_TO_DUTY_STAMINA = 40;

// tone for a 0-100 stat, shared between stress (high = bad) and stamina (low = bad)
function barTone(value: number, invert: boolean): UiTone {
  const effective = invert ? 100 - value : value;
  if (effective < 50) return "ok";
  if (effective < 75) return "warn";
  return "crit";
}

const EngineerRow = memo(function EngineerRow({
  eng,
  onRotate,
  onOpenSheet,
  followed,
}: {
  eng: Engineer;
  onRotate: (id: string) => void;
  onOpenSheet: (id: string) => void;
  followed: boolean;
}) {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const sheet = characterSheetStrings(language);
  const covered = coveredServiceId(eng);
  const stressed = eng.stress_index >= HIGH_STRESS_THRESHOLD;
  const onDuty = eng.on_call_status === "on_duty";
  // coming back on duty needs stamina; say why instead of letting the server refuse
  const rotateReason = !onDuty && eng.stamina < RETURN_TO_DUTY_STAMINA ? t.staff.insufficientStamina : null;
  const rotateReasonId = useId();
  const openLabel = sheet.openSheet(eng.name);
  return (
    <div
      className={`iz-card flex items-center gap-2.5 p-2 transition-colors duration-slow ${
        stressed ? "!border-crit-500/50 !bg-crit-950/30" : followed ? "!border-info-400/50" : ""
      }`}
      data-engineer-id={eng.id}
    >
      {/* character card: a deterministic portrait per engineer, with a status pip. The portrait
          opens the character sheet */}
      <button
        type="button"
        onClick={() => onOpenSheet(eng.id)}
        aria-label={openLabel}
        title={openLabel}
        data-testid="open-engineer-sheet"
        className="iz-portrait-btn relative shrink-0 rounded-full"
      >
        <CharacterPortrait seed={eng.id} role={eng.core_competency} size={44} ring={stressed ? "crit" : onDuty ? "ok" : followed ? "info" : "none"} />
        <span
          aria-hidden
          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-ink-800 ${
            onDuty ? "bg-ok-400" : eng.on_call_status === "resting" ? "bg-info-400" : "bg-ink-400"
          }`}
        />
      </button>
      <div className="min-w-0 flex-1">
        {/* name first, then chips that wrap under it when the card is narrow; the specialty gets its own
            line (it used to sit beside the chips and squeeze the name to one letter) */}
        <div className="flex min-w-0 flex-col">
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            {/* the name is a second, pointer-only way into the sheet (the portrait is the focusable one) */}
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              onClick={() => onOpenSheet(eng.id)}
              className="min-w-[6ch] max-w-full truncate text-left text-[13px] font-extrabold text-ink-50 decoration-brand-300/70 underline-offset-2 hover:underline"
            >
              {eng.name}
            </button>
            {followed && (
              <span className="iz-chip shrink-0 !gap-0.5 !px-1.5 !py-0 !text-micro text-info-300" data-testid="engineer-following">
                <Video className="h-2.5 w-2.5" aria-hidden />
                {sheet.following}
              </span>
            )}
            {eng.level !== undefined && (
              <span
                className="iz-chip shrink-0 !px-1.5 !py-0 !text-micro text-brand-300"
                title={t.evolution.engineer.xp(eng.xp ?? 0, eng.xp_to_next ?? null)}
              >
                {t.evolution.engineer.level(eng.level)}
              </span>
            )}
            {stressed && (
              <span className="iz-chip shrink-0 !gap-0.5 !px-1.5 !py-0 !text-micro text-crit-300">
                <AlertTriangle className="h-2.5 w-2.5" aria-hidden />
                {t.hud.roster.stressAlert}
              </span>
            )}
          </span>
          <span className="iz-label !text-micro leading-tight">
            {t.staff.competencies[eng.core_competency]}
          </span>
        </div>
        <p className={`line-clamp-2 text-caption ${covered ? "text-ink-300" : "text-ink-400"}`} data-testid="engineer-coverage">
          {covered ? t.uiGaps.hire.covers(t.flow.serviceNames[covered] ?? covered) : t.uiGaps.hire.reserve}
        </p>
        <div className="mt-1 grid grid-cols-2 gap-x-3" title={t.flow.teamMood(Math.round(eng.stamina), Math.round(eng.stress_index))}>
          <StatMeter icon={BatteryMedium} label={t.staff.stamina} value={eng.stamina} tone={barTone(eng.stamina, true)} />
          <StatMeter icon={Flame} label={t.staff.stress} value={eng.stress_index} tone={barTone(eng.stress_index, false)} />
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <button
          type="button"
          onClick={() => onRotate(eng.id)}
          disabled={rotateReason !== null}
          aria-describedby={rotateReason ? rotateReasonId : undefined}
          className="iz-btn iz-btn-secondary shrink-0 !gap-1 !px-2 !py-1 !text-caption"
          title={rotateReason ?? t.staff.rotateShift}
        >
          {eng.on_call_status === "on_duty" ? <Moon className="h-3 w-3" aria-hidden /> : <Zap className="h-3 w-3" aria-hidden />}
          {t.staff.onCallStatus[eng.on_call_status]}
        </button>
        {rotateReason && (
          <span id={rotateReasonId} className="iz-reason max-w-[9rem] text-right !text-micro" data-testid="rotate-reason">
            {rotateReason}
          </span>
        )}
      </div>
    </div>
  );
});

// on-call staff roster: hiring (specialty + the service the hire covers), per-engineer
// stress/stamina and shift rotation
export default function EngineerRosterPanel() {
  const t = useTranslation();
  const engineers = useGameStore((s) => s.telemetry.engineers);
  const budget = useGameStore((s) => s.telemetry.budget);
  const pushFloatingText = useGameStore((s) => s.pushFloatingText);
  const pushKpiEvent = useGameStore((s) => s.pushKpiEvent);
  const [hiring, setHiring] = useState(false);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const followedId = useFollowedActorId();
  const openSheet = useCallback((id: string) => setSheetId(id), []);
  const [target, setTarget] = useState(() => defaultHireTarget(engineers));
  const hirePending = usePendingAction(HIRE_KEY);
  const serviceSelectId = useId();
  const reasonId = useId();

  const serviceName = (id: string) => t.flow.serviceNames[id] ?? id;
  const uncovered = uncoveredServiceIds(engineers);
  const canAfford = budget >= HIRING_COST;
  const matches = isSpecialistMatch(target.competency, target.serviceId);
  const money = (n: number) => `$${n.toLocaleString()}`;
  const cashReason = canAfford ? null : t.uiGaps.hire.needCash(money(HIRING_COST), money(HIRING_COST - budget));

  const openHiring = () => {
    // re-seed from the current roster each time, so the pre-selected service is a real vacancy
    setTarget(defaultHireTarget(engineers));
    setHiring(true);
  };

  const handleHire = () => {
    if (!canAfford) return;
    playClickSound();
    const before = useGameStore.getState().telemetry.engineers.length;
    void runExclusive(HIRE_KEY, () => api.hireEngineer(target.competency, target.serviceId), {
      // pending until the new engineer is actually in the roster, so a second click cannot double-hire
      confirmed: (s) => s.telemetry.engineers.length > before,
      onSuccess: () => {
        pushFloatingText(`-$${HIRING_COST.toLocaleString()} :: ${t.staff.hireEngineer}`, "info");
        claimLocalSpend("ENGINEER_HIRED");
        pushKpiEvent("budget", -HIRING_COST, t.hud.chip.hire);
        playCashSound();
        setHiring(false);
      },
      onError: (err) => {
        playErrorSound();
        pushFloatingText(err instanceof Error && err.message ? err.message : t.upgrades.insufficientBudget, "danger");
      },
    });
  };

  const handleRotate = async (engineerId: string) => {
    playClickSound();
    try {
      await api.rotateShift(engineerId);
    } catch (err) {
      playErrorSound();
      pushFloatingText(err instanceof Error && err.message ? err.message : t.staff.insufficientStamina, "danger");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto p-2">
        {engineers.length === 0 ? (
          <EmptyState icon={Users} title={t.hud.roster.emptyTitle} hint={t.hud.roster.emptyHint} />
        ) : (
          <TransitionList items={engineers} getKey={(e) => e.id} className="grid grid-cols-[repeat(auto-fit,minmax(19rem,1fr))] gap-1.5">
            {(eng) => <EngineerRow eng={eng} onRotate={handleRotate} onOpenSheet={openSheet} followed={followedId === eng.id} />}
          </TransitionList>
        )}
      </div>

      <div className="flex flex-col gap-1.5 border-t border-ink-700/60 bg-ink-950/25 p-2">
        {uncovered.length > 0 && (
          <p className="text-caption text-warn-300" data-testid="roster-vacancies">
            {t.uiGaps.hire.vacancies(uncovered.map(serviceName).join(", "))}
          </p>
        )}
        {!hiring ? (
          <>
            <button
              type="button"
              onClick={openHiring}
              disabled={!canAfford || hirePending}
              aria-describedby={cashReason ? reasonId : undefined}
              className="iz-btn iz-btn-primary w-full sm:w-auto sm:self-start"
            >
              {hirePending ? <Spinner size="sm" label={t.hud.roster.hiring} /> : <UserPlus className="h-3.5 w-3.5" aria-hidden />}
              {!hirePending && (
                <span>
                  {t.staff.hireEngineer} ({t.staff.hiringCost(money(HIRING_COST))})
                </span>
              )}
            </button>
            {cashReason && (
              <p id={reasonId} className="text-caption text-crit-300">
                {cashReason}
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-1.5" data-testid="hire-form">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {/* the candidate: a fresh face that changes with the chosen specialty */}
              <CharacterPortrait seed={`candidate-${engineers.length}-${target.competency}`} role={target.competency} size={34} ring="info" />
              <div className="flex items-center gap-1.5">
                <span className="iz-label shrink-0 text-ink-300">
                  {hirePending ? t.hud.roster.hiring : t.uiGaps.hire.specialty}
                </span>
                <div role="group" aria-label={t.uiGaps.hire.specialty} className="flex gap-1">
                  {HIRE_COMPETENCIES.map((c: HireCompetency) => (
                    <button
                      type="button"
                      key={c}
                      disabled={hirePending}
                      aria-pressed={target.competency === c}
                      onClick={() => setTarget((cur) => ({ ...cur, competency: c }))}
                      title={t.hud.roster.hireTitle(t.staff.competencies[c])}
                      className={`rounded-lg border px-2 py-1 text-caption font-bold transition-colors disabled:cursor-wait disabled:opacity-60 ${
                        target.competency === c
                          ? "border-info-300/80 bg-info-400/20 text-info-100"
                          : "border-ink-600/60 bg-ink-800/70 text-ink-300 hover:bg-ink-700"
                      }`}
                    >
                      {t.staff.competencies[c]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-1.5">
                <label htmlFor={serviceSelectId} className="iz-label shrink-0 text-ink-300">
                  {t.uiGaps.hire.service}
                </label>
                <select
                  id={serviceSelectId}
                  value={target.serviceId}
                  disabled={hirePending}
                  onChange={(e) => setTarget((cur) => targetForService(e.target.value, cur.competency))}
                  className="iz-well min-w-0 px-1.5 py-1 text-caption text-ink-100 disabled:opacity-60"
                >
                  {SERVICE_IDS.map((id) => {
                    const tags = [
                      isSpecialistMatch(target.competency, id) ? t.uiGaps.hire.recommended : null,
                      uncovered.includes(id) ? t.uiGaps.hire.vacant : null,
                    ].filter(Boolean);
                    return (
                      <option key={id} value={id}>
                        {serviceName(id)}
                        {tags.length > 0 ? ` (${tags.join(", ")})` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <p
                role="status"
                data-testid="hire-consequence"
                data-match={matches}
                className={`min-w-0 flex-1 text-caption font-semibold ${matches ? "text-ok-300" : "text-warn-300"}`}
              >
                {matches ? t.uiGaps.hire.matchLine : t.uiGaps.hire.mismatchLine(MISMATCH_QUALITY.toFixed(2))}
              </p>
              {hirePending && <Spinner size="sm" />}
              <button
                type="button"
                onClick={handleHire}
                disabled={!canAfford || hirePending}
                aria-describedby={cashReason ? reasonId : undefined}
                className="iz-btn iz-btn-primary shrink-0 !py-1"
              >
                <UserPlus className="h-3 w-3" aria-hidden />
                {t.uiGaps.hire.confirm(money(HIRING_COST))}
              </button>
              <button
                type="button"
                onClick={() => setHiring(false)}
                className="iz-btn iz-btn-ghost shrink-0 !py-1"
              >
                <X className="h-3 w-3" aria-hidden />
                {t.hud.roster.cancelHire}
              </button>
            </div>
            {cashReason && (
              <p id={reasonId} className="text-caption text-crit-300">
                {cashReason}
              </p>
            )}
          </div>
        )}
      </div>
      <EngineerSheet engineerId={sheetId} onClose={() => setSheetId(null)} />
    </div>
  );
}
