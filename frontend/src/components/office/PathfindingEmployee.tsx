import { memo, useCallback, useEffect } from "react";
import { useAlarmNotice } from "./alarmNotice";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { isRedAlertLevel, selectDefconLevel } from "../../utils/defcon";
import { useBehaviourStage } from "./behaviour/officeLife";
import { setDeskSipping } from "./deskLife";
import { deriveWorkerMood } from "./engineerMood";
import OfficeWorker, { WorkerMood } from "./OfficeWorker";
import { deskScreenColor } from "./officeLifeUtils";
import { appearanceFor } from "./rosterPlan";
import type { WalkerView } from "./rosterStage";
import type { IdleGesture } from "./workerRig";
import { NODE } from "./waypointGraph";
import { officeStaff } from "./coverCast";
import { supportEngineerView } from "./supportRoster";
import { RACK_ORDER, rackOrigin } from "./officeGeometry";

const DESK_GESTURES: IdleGesture[] = ["look", "watch", "sip"];
const SEATED_ACTIVITIES: ReadonlySet<string> = new Set(["phone", "listen", "relieved", "talk"]);
const DESK_GESTURES_BUSY: IdleGesture[] = ["look"];

interface PathfindingEmployeeProps {
  view: WalkerView;
  /** clicking a seated engineer selects the service they work on, like clicking the desk would */
  onSelect?: (serviceId: string) => void;
}

// A HIRED ENGINEER'S SPRITE. rosterStage walks `view` hop by hop along the waypoint graph and the
// behaviour system (behaviour/) says what the person does once they stand at a spot (a chat, a
// coffee, a standup...); this component turns both into a sprite whose mood, glow and pose also
// follow the engineer's live telemetry (stress, stamina, the incident on their service, an
// acknowledge or mitigation in flight). Telemetry always wins: an alarm on their own service, an
// acknowledge or a mitigation override whatever pastime the behaviour layer picked.
function PathfindingEmployee({ view, onSelect }: PathfindingEmployeeProps) {
  const t = useTranslation();
  const supportAgent = useGameStore((s) => s.telemetry.support?.agents.find((a) => a.agent_id === view.id));
  const engineer = useGameStore((s) => officeStaff(s).find((e) => e.id === view.id) ?? supportEngineerView(s.telemetry.support, view.id));
  const behaviour = useBehaviourStage((s) => s.entries[view.id]);
  const serviceId = engineer?.assigned_service_id ?? null;
  const serviceStatus = useGameStore((s) =>
    serviceId ? (s.telemetry.services.find((svc) => svc.id === serviceId)?.status ?? "healthy") : "healthy"
  );
  const hasIncident = useGameStore((s) => (serviceId ? s.telemetry.active_incidents.some((i) => i.service_id === serviceId) : false));
  const investigating = useGameStore((s) =>
    serviceId ? s.telemetry.active_incidents.some((i) => i.id === s.triageIncidentId && i.service_id === serviceId) : false
  );
  const acknowledging = useGameStore((s) =>
    serviceId ? s.runAnimations.some((a) => a.serviceId === serviceId && a.kind === "acknowledge") : false
  );
  const mitigating = useGameStore((s) =>
    serviceId ? s.runAnimations.some((a) => a.serviceId === serviceId && a.kind === "mitigate") : false
  );
  // the service this engineer looks after just came back: arms up
  const restored = useGameStore((s) =>
    serviceId ? s.runAnimations.some((a) => a.serviceId === serviceId && a.kind === "recover") : false
  );

  const redAlert = useGameStore((s) => isRedAlertLevel(selectDefconLevel(s)));

  // while this engineer sips at their desk, the desk's own mug leaves the desk
  const handleGesture = useCallback(
    (gesture: IdleGesture | null) => {
      if (serviceId) setDeskSipping(serviceId, gesture === "sip");
    },
    [serviceId]
  );
  // a sprite leaving mid-sip (reassigned, fired) puts the mug back
  useEffect(() => {
    if (!serviceId) return;
    return () => setDeskSipping(serviceId, false);
  }, [serviceId]);

  // the beat between "the alert fired" and "I'm on it": stop typing, turn to the vault, worry
  const hasAlarmNow = serviceStatus !== "healthy" || hasIncident;
  const noticing = useAlarmNotice(hasAlarmNow);
  const rackIndex = serviceId ? (RACK_ORDER as readonly string[]).indexOf(serviceId) : -1;
  const rackPoint = rackIndex >= 0 ? rackOrigin(rackIndex) : null;

  if (!engineer) return null;

  const look = appearanceFor(view.id);
  const place = view.place === "ambient" ? "desk" : view.place;
  const atDesk = place === "desk" || place === "reserve";
  const hasAlarm = serviceStatus !== "healthy" || hasIncident;
  // what the behaviour layer has this person doing (only once they stand still at the spot)
  const still = view.hopMs === 0;
  const pose = still ? behaviour?.pose ?? null : null;
  const carry = behaviour?.carry ?? {};

  // at the desk (sitting down, seated, getting up) the person faces the monitors (grid -y)
  const atSeat = view.nodeId.startsWith("seat-") || view.nodeId.startsWith("front-reserve-");
  const atOwnSeat = view.seated && atDesk;

  let mood: WorkerMood;
  if (place === "lounge") {
    mood = engineer.stamina < 30 ? "tired" : engineer.on_call_status === "resting" ? "recovering" : "happy";
  } else if (place === "entering") {
    mood = "idle";
  } else {
    mood = deriveWorkerMood(engineer, hasAlarm, investigating, mitigating);
  }
  if ((pose?.activity === "relieved" || pose?.cheering || pose?.activity === "clap") && mood !== "panic") mood = "happy";

  // red alert: whoever is on their feet and heading for (or standing at) a failing rack hurries with a laptop
  const rushing = redAlert && hasAlarm && !view.seated && (view.destination === "server" || place === "server") && engineer.on_call_status === "on_duty";
  if (rushing && mood === "idle") mood = "running";

  // an acknowledged alert makes the engineer stand and lean in at their own desk; the desk stays put
  const leaning = acknowledging && atOwnSeat;

  // at a rack they work on it: inspect, crouch, laptop (the behaviour layer alternates with diagnose)
  const atRack = place === "server" && view.nodeId.startsWith("rack-front-") && still;
  const heading = pose?.heading ?? (atSeat ? "ne" : view.heading);
  // seated people can still be on a call, listening, relieved or calling a colleague (support desk)
  const seatedActivity = pose?.activity && SEATED_ACTIVITIES.has(pose.activity) ? pose.activity : undefined;
  const activity = view.seated ? seatedActivity : atRack ? (pose?.activity ?? "inspect") : pose?.activity;
  const screen = atOwnSeat ? deskScreenColor({ status: serviceStatus, investigating, mitigating, engineerPresent: true }) : null;

  // nobody stops for coffee while their own service is burning
  const deskGestures = atOwnSeat ? (hasAlarm ? DESK_GESTURES_BUSY : ((pose?.gestures as IdleGesture[] | undefined) ?? DESK_GESTURES)) : (pose?.gestures as IdleGesture[] | undefined);
  const typing = atOwnSeat && !leaning && !noticing && pose?.typing !== false;
  const lookAt = noticing && rackPoint ? { x: rackPoint.x + 0.27, y: rackPoint.y + 0.27 } : pose?.lookAt;

  const placeLabel = t.officeLife.places[place];
  const statusText = (supportAgent
    ? `${t.support.tier[supportAgent.tier]} · ${supportAgent.busy_reason ? (t.support.agent.busy[supportAgent.busy_reason] ?? supportAgent.busy_reason) : t.support.agent.free} · ${placeLabel}`
    : `${t.staff.competencies[engineer.core_competency]} · ${t.staff.onCallStatus[engineer.on_call_status]} · ${placeLabel}`).toUpperCase();

  return (
    <OfficeWorker
      x={view.x}
      y={view.y}
      z={leaning ? 0 : view.z}
      shirtColor={look.shirtColor}
      hairColor={look.hairColor}
      skinTone={look.skinTone}
      glasses={look.glasses}
      mood={mood}
      role="engineer"
      seated={view.seated && !leaning}
      leaning={leaning}
      typing={typing}
      badge
      holdsMug={(view.mug || Boolean(carry.mug)) && !pose?.brewing}
      facing={view.facing}
      heading={heading}
      activity={activity}
      action={view.seated ? undefined : pose?.action}
      brewing={Boolean(pose?.brewing)}
      lookAt={lookAt}
      glowColor={screen ?? undefined}
      transitionMs={view.hopMs || (view.seated ? 220 : 0)}
      transitionEasing={view.easing}
      actor="engineer"
      task={behaviour?.task}
      fadeIn={view.nodeId === NODE.entrance}
      carriesLaptop={rushing || Boolean(carry.laptop)}
      seedKey={view.id}
      alarmed={(hasAlarm && place !== "lounge" && place !== "entering") || Boolean(pose?.alarmed)}
      cheering={(restored && !hasAlarm) || Boolean(pose?.cheering)}
      lounging={view.seated && (pose?.lounging ?? place === "lounge")}
      gestures={deskGestures}
      onGestureChange={handleGesture}
      name={engineer.name}
      workerStatusText={statusText}
      onActivate={serviceId && atDesk && onSelect ? () => onSelect(serviceId) : undefined}
    />
  );
}

export default memo(PathfindingEmployee);
