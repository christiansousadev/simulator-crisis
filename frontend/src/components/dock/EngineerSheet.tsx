import {
  Activity,
  BatteryMedium,
  Briefcase,
  CalendarClock,
  Crosshair,
  Flame,
  History,
  Contact,
  MapPin,
  ScrollText,
  Smile,
  Sparkles,
  Video,
  VideoOff,
} from "lucide-react";
import { ReactNode, useId, useSyncExternalStore } from "react";
import { characterSheetStrings, CharacterSheetStrings } from "../../i18n/characterSheetStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { Engineer } from "../../types/game";
import { HIGH_STRESS_THRESHOLD } from "../../utils/kpiBands";
import { getDayNumber, getHourOfDay } from "../../utils/officeClock";
import CharacterPortrait from "../common/CharacterPortrait";
import Modal, { ModalBody, ModalHeader } from "../common/Modal";
import SeverityBadge from "../common/SeverityBadge";
import { UiTone } from "../common/tone";
import { ProgressBar, SectionLabel } from "../common/ui";
import {
  getActor,
  getFollowedActor,
  requestFocusActor,
  requestLocateActor,
  requestStopFollow,
  subscribeActors,
  subscribeFollowedActor,
} from "../office/characters/actorRegistry";
import type { WalkerPlace } from "../office/rosterPlan";
import { useRosterStage } from "../office/rosterStage";
import {
  activityOf,
  incidentHistoryOf,
  locationOf,
  moodOf,
  progressOf,
  recordOf,
  SheetActivity,
  SheetLocation,
  SheetPlace,
  specialistOf,
} from "./engineerSheetModel";

// ENGINEER CHARACTER SHEET. A side sheet over the office (light scrim, so the camera moving to the
// person stays visible), opened from a roster card. Read-only: it shows what telemetry and the office
// plan already know, and the two camera buttons only dispatch the actor-registry events.

// the camera's "who am I following" channel, as React state
export function useFollowedActorId(): string | null {
  return useSyncExternalStore(subscribeFollowedActor, getFollowedActor, getFollowedActor);
}

// whether this person currently has a sprite on the office floor (the office view is mounted)
function useActorOnFloor(id: string): boolean {
  const get = () => getActor(id) !== undefined;
  return useSyncExternalStore(subscribeActors, get, get);
}

// a 0-100 stat's tone; invert for stats where low is bad (energy)
function statTone(value: number, invert: boolean): UiTone {
  const effective = invert ? 100 - value : value;
  if (effective < 50) return "ok";
  if (effective < 75) return "warn";
  return "crit";
}

const MOOD_TONE: Record<string, string> = {
  idle: "text-ok-300",
  happy: "text-ok-300",
  recovering: "text-info-300",
  running: "text-warn-300",
  tired: "text-warn-300",
  panic: "text-crit-300",
};

const STATUS_DOT: Record<Engineer["on_call_status"], string> = {
  on_duty: "bg-ok-400",
  resting: "bg-info-400",
  off_duty: "bg-ink-400",
};

function activityText(a: SheetActivity, s: CharacterSheetStrings, service: (id: string) => string): string {
  switch (a.kind) {
    case "off_shift":
      return s.activities.offShift;
    case "resting":
      return s.activities.resting;
    case "working":
      return s.activities.working(a.incidentTitle);
    case "alarm":
      return s.activities.alarm(service(a.serviceId));
    case "monitoring":
      return s.activities.monitoring(service(a.serviceId));
    case "standby":
      return s.activities.standby;
  }
}

function placeText(place: SheetPlace, serviceId: string | null, s: CharacterSheetStrings, service: (id: string) => string): string {
  switch (place) {
    case "desk":
      return serviceId ? s.places.desk(service(serviceId)) : s.places.deskPlain;
    case "reserve":
      return s.places.reserve;
    case "server":
      return serviceId ? s.places.server(service(serviceId)) : s.places.serverPlain;
    case "lounge":
      return s.places.lounge;
    case "entering":
      return s.places.entering;
  }
}

function locationText(loc: SheetLocation | null, s: CharacterSheetStrings, service: (id: string) => string): string {
  if (!loc) return s.locationUnknown;
  const here = placeText(loc.place, loc.serviceId, s, service);
  return loc.heading ? `${here} · ${s.places.heading(placeText(loc.heading, null, s, service))}` : here;
}

const hh = (tick: number) => `${String(getHourOfDay(tick)).padStart(2, "0")}:00`;

function Fact({ icon: Icon, label, children, testId }: { icon: typeof Activity; label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="iz-icon-tile iz-icon-tile-sm text-ink-300" aria-hidden>
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="iz-label !leading-4">{label}</dt>
        <dd className="break-words text-xs font-semibold leading-snug text-ink-100" data-testid={testId}>
          {children}
        </dd>
      </div>
    </div>
  );
}

function VitalMeter({ icon: Icon, label, value, tone, testId }: { icon: typeof Activity; label: string; value: number; tone: UiTone; testId: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="iz-well min-w-0 p-2.5" data-testid={testId}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="iz-label flex min-w-0 items-center gap-1.5">
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">{label}</span>
        </span>
        <span className="iz-num text-sm text-ink-50">{v}</span>
      </div>
      <ProgressBar value={v} tone={tone} size="md" label={label} />
    </div>
  );
}

export default function EngineerSheet({ engineerId, onClose }: { engineerId: string | null; onClose: () => void }) {
  const t = useTranslation();
  const language = useGameStore((st) => st.language);
  const s = characterSheetStrings(language);
  const engineers = useGameStore((st) => st.telemetry.engineers);
  const incidents = useGameStore((st) => st.telemetry.active_incidents);
  const audits = useGameStore((st) => st.telemetry.recent_audits);
  const resolved = useGameStore((st) => st.resolvedHistory);
  const tick = useGameStore((st) => st.telemetry.tick);
  const id = engineerId ?? "";
  const eng = engineers.find((e) => e.id === id) ?? null;
  // a stable string, so walker hops that do not change the place never re-render the sheet
  const liveKey = useRosterStage((st) => {
    const w = st.walkers.find((v) => v.id === id);
    return w ? `${w.place}|${w.destination ?? ""}` : null;
  });
  const followed = useFollowedActorId();
  const onFloor = useActorOnFloor(id);
  const titleId = useId();
  const reasonId = useId();
  const serviceName = (sid: string) => t.flow.serviceNames[sid] ?? sid;

  const open = engineerId !== null;
  const following = followed !== null && followed === id;

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      size="md"
      backdropClass="iz-scrim-side !items-stretch !justify-end sm:!p-4"
      panelClass="iz-sheet !max-h-none sm:max-w-md"
    >
      <ModalHeader
        id={titleId}
        title={eng ? `${s.title}: ${eng.name}` : s.title}
        onClose={onClose}
        closeLabel={s.close}
        icon={<span className="iz-icon-tile text-brand-400" aria-hidden><Contact className="h-4 w-4" /></span>}
      />
      <ModalBody className="p-4" data-testid="engineer-sheet">
        {!eng ? (
          <p role="status" className="py-8 text-center text-sm text-ink-300">{s.gone}</p>
        ) : (
          <SheetContent
            eng={eng}
            s={s}
            t={t}
            engineers={engineers}
            incidents={incidents}
            audits={audits}
            resolved={resolved}
            tick={tick}
            liveKey={liveKey}
            onFloor={onFloor}
            following={following}
            reasonId={reasonId}
            serviceName={serviceName}
          />
        )}
      </ModalBody>
    </Modal>
  );
}

interface ContentProps {
  eng: Engineer;
  s: CharacterSheetStrings;
  t: ReturnType<typeof useTranslation>;
  engineers: Engineer[];
  incidents: ReturnType<typeof useGameStore.getState>["telemetry"]["active_incidents"];
  audits: ReturnType<typeof useGameStore.getState>["telemetry"]["recent_audits"];
  resolved: ReturnType<typeof useGameStore.getState>["resolvedHistory"];
  tick: number;
  liveKey: string | null;
  onFloor: boolean;
  following: boolean;
  reasonId: string;
  serviceName: (id: string) => string;
}

function SheetContent({ eng, s, t, engineers, incidents, audits, resolved, tick, liveKey, onFloor, following, reasonId, serviceName }: ContentProps) {
  const progress = progressOf(eng);
  const mood = moodOf(eng, incidents);
  const activity = activityOf(eng, incidents);
  const [livePlace, liveDest] = liveKey ? liveKey.split("|") : [];
  const live = livePlace ? { place: livePlace as SheetPlace, destination: (liveDest || undefined) as WalkerPlace | undefined } : null;
  const location = locationOf(eng, engineers, incidents, live);
  const specialist = specialistOf(eng);
  const history = incidentHistoryOf(eng, incidents, resolved);
  const record = recordOf(eng.id, audits);
  const stressed = eng.stress_index >= HIGH_STRESS_THRESHOLD;
  const onDuty = eng.on_call_status === "on_duty";
  const tenure = Math.max(0, tick - eng.hired_at_tick);
  const cameraReason = onFloor ? null : s.notOnFloor;

  return (
    <div className="flex flex-col gap-4">
      {/* hero: portrait medallion, name, role, level and the XP bar */}
      <section className="iz-card relative overflow-hidden p-3.5" aria-label={eng.name}>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-brand-400/10 to-transparent" />
        <div className="relative flex items-center gap-3.5">
          <span className="relative shrink-0">
            <CharacterPortrait seed={eng.id} role={eng.core_competency} size={76} ring={stressed ? "crit" : onDuty ? "ok" : "none"} />
            {progress && (
              <span
                className="iz-num absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-brand-600/70 bg-gradient-to-b from-brand-300 to-brand-500 px-1.5 text-micro text-ink-950 shadow-lift"
                aria-hidden
              >
                {t.evolution.engineer.level(progress.level)}
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="iz-title break-words text-lg leading-tight" data-testid="sheet-name">{eng.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="iz-chip text-brand-300" data-testid="sheet-role">{t.staff.competencies[eng.core_competency]}</span>
              <span className="iz-chip text-ink-200" data-testid="sheet-shift">
                <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[eng.on_call_status]}`} />
                <span className="sr-only">{s.shift}: </span>
                {t.staff.onCallStatus[eng.on_call_status]}
              </span>
              {following && (
                <span className="iz-chip text-info-300" data-testid="sheet-following-chip">
                  <span aria-hidden className="motion-only h-1.5 w-1.5 animate-pulse rounded-full bg-info-300" />
                  {s.following}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="relative mt-3.5" data-testid="sheet-xp">
          {progress ? (
            <>
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="iz-label flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-brand-300" aria-hidden />
                  {s.xpLabel} · {s.level(progress.level)}
                </span>
                <span className="text-caption font-semibold tabular-nums text-ink-300">
                  {progress.toNext === null ? s.maxLevel : s.xpOf(progress.xp, progress.xp + progress.toNext)}
                </span>
              </div>
              <ProgressBar value={progress.ratio * 100} barClass="bg-gradient-to-r from-brand-500 to-brand-300" size="md" label={s.xpLabel} />
              {progress.toNext !== null && (
                <p className="mt-1 text-caption text-ink-300">{s.xpToNext(progress.toNext, progress.level + 1)}</p>
              )}
            </>
          ) : (
            <p className="text-caption text-ink-300">{s.progressUnavailable}</p>
          )}
        </div>
      </section>

      {/* camera actions */}
      <section className="flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="iz-btn iz-btn-secondary min-w-0 flex-1"
            onClick={() => requestLocateActor(eng.id)}
            disabled={!onFloor}
            title={cameraReason ?? s.locateHint}
            aria-describedby={cameraReason ? reasonId : undefined}
            data-testid="sheet-locate"
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">{s.locate}</span>
          </button>
          {following ? (
            <button
              type="button"
              className="iz-btn iz-btn-ghost min-w-0 flex-1 !border-info-400/40 !text-info-200"
              onClick={() => requestStopFollow()}
              data-testid="sheet-stop-follow"
            >
              <VideoOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{s.stopFollow}</span>
            </button>
          ) : (
            <button
              type="button"
              className="iz-btn iz-btn-primary min-w-0 flex-1"
              onClick={() => requestFocusActor(eng.id)}
              disabled={!onFloor}
              title={cameraReason ?? s.followHint}
              aria-describedby={cameraReason ? reasonId : undefined}
              data-testid="sheet-follow"
            >
              <Video className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{s.follow}</span>
            </button>
          )}
        </div>
        {cameraReason && (
          <p id={reasonId} className="iz-reason" data-testid="sheet-camera-reason">
            {cameraReason}
          </p>
        )}
      </section>

      {/* condition */}
      <section aria-labelledby={`${reasonId}-vitals`}>
        <SectionLabel id={`${reasonId}-vitals`} className="mb-1.5">{s.vitals}</SectionLabel>
        <div className="grid grid-cols-2 gap-2">
          <VitalMeter icon={BatteryMedium} label={s.energy} value={eng.stamina} tone={statTone(eng.stamina, true)} testId="sheet-energy" />
          <VitalMeter icon={Flame} label={s.stress} value={eng.stress_index} tone={statTone(eng.stress_index, false)} testId="sheet-stress" />
        </div>
        <div className="iz-well mt-2 flex items-center gap-2 px-2.5 py-2" data-testid="sheet-mood" data-mood={mood}>
          <Smile className={`h-4 w-4 shrink-0 ${MOOD_TONE[mood] ?? "text-ink-300"}`} aria-hidden />
          <span className="iz-label">{s.mood}</span>
          <span className={`ml-auto text-xs font-bold ${MOOD_TONE[mood] ?? "text-ink-100"}`}>{s.moods[mood]}</span>
        </div>
      </section>

      {/* right now */}
      <section aria-labelledby={`${reasonId}-now`}>
        <SectionLabel id={`${reasonId}-now`} className="mb-1.5">{s.now}</SectionLabel>
        <dl className="iz-card flex flex-col gap-2.5 p-3">
          <Fact icon={Activity} label={s.activity} testId="sheet-activity">{activityText(activity, s, serviceName)}</Fact>
          <Fact icon={MapPin} label={s.location} testId="sheet-location">{locationText(location, s, serviceName)}</Fact>
          <Fact icon={Briefcase} label={s.assignment} testId="sheet-assignment">
            {eng.assigned_service_id ? serviceName(eng.assigned_service_id) : s.reserveAssignment}
            {specialist !== null && (
              <span className={`ml-1.5 inline-block text-caption font-bold ${specialist ? "text-ok-300" : "text-warn-300"}`}>
                {specialist ? s.specialist : s.offSpecialty}
              </span>
            )}
          </Fact>
          <Fact icon={CalendarClock} label={s.joined} testId="sheet-joined">
            {s.joinedAt(getDayNumber(eng.hired_at_tick), hh(eng.hired_at_tick))}
            <span className="ml-1.5 text-caption font-semibold text-ink-300">{s.tenure(tenure)}</span>
          </Fact>
        </dl>
      </section>

      {/* incident history on their service */}
      <section aria-labelledby={`${reasonId}-history`}>
        <SectionLabel id={`${reasonId}-history`} className="mb-0.5 flex items-center gap-1.5">
          <History className="h-3.5 w-3.5" aria-hidden />
          {s.history}
        </SectionLabel>
        <p className="mb-1.5 text-caption text-ink-400">{s.historyHint}</p>
        {history.length === 0 ? (
          <p className="iz-well px-3 py-2.5 text-xs text-ink-300" data-testid="sheet-history-empty">
            {eng.assigned_service_id ? s.historyEmpty : s.historyUnassigned}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5" data-testid="sheet-history">
            {history.map((row) => (
              <li key={row.id} className="iz-card flex min-w-0 items-start gap-2 px-2.5 py-2">
                <SeverityBadge severity={row.severity} className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-xs font-bold text-ink-100">{row.title}</p>
                  <p className="text-caption tabular-nums text-ink-300">
                    {s.tick(row.createdTick)} · {s.mtta} {row.mttaSeconds}s · {s.mttr} {row.mttrSeconds}s
                  </p>
                </div>
                <span className={`iz-chip shrink-0 ${row.active ? "text-crit-300" : "text-ok-300"}`}>
                  {row.active ? s.active : s.resolved}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ledgered events for this engineer (hire, shift changes, level-ups) */}
      <section aria-labelledby={`${reasonId}-record`}>
        <SectionLabel id={`${reasonId}-record`} className="mb-1.5 flex items-center gap-1.5">
          <ScrollText className="h-3.5 w-3.5" aria-hidden />
          {s.record}
        </SectionLabel>
        {record.length === 0 ? (
          <p className="iz-well px-3 py-2.5 text-xs text-ink-300" data-testid="sheet-record-empty">{s.recordEmpty}</p>
        ) : (
          <ol className="flex flex-col gap-1" data-testid="sheet-record">
            {record.map((ev) => (
              <li key={ev.id} className="flex items-center gap-2 text-xs text-ink-200">
                <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${ev.kind === "leveled" ? "bg-brand-400" : ev.kind === "hired" ? "bg-ok-400" : "bg-info-400"}`} />
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {ev.kind === "hired" ? s.hired : ev.kind === "leveled" ? s.leveled(ev.level) : s.rotated(t.staff.onCallStatus[ev.status])}
                </span>
                <span className="shrink-0 text-caption tabular-nums text-ink-400">{s.tick(ev.tick)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
