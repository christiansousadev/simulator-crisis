import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { isRedAlertLevel, selectDefconLevel } from "../../utils/defcon";
import { setDeskSipping } from "./deskLife";
import { deriveWorkerMood } from "./engineerMood";
import OfficeWorker, { WorkerMood } from "./OfficeWorker";
import { deskScreenColor } from "./officeLifeUtils";
import { appearanceFor } from "./rosterPlan";
import type { WalkerView } from "./rosterStage";
import type { IdleGesture } from "./workerRig";
import { NODE } from "./waypointGraph";
import { RACK_ORDER, rackOrigin } from "./officeGeometry";

// how long an engineer stops and stares at the failing rack when an alarm first hits
const NOTICE_MS = 2600;

const DESK_GESTURES: IdleGesture[] = ["look", "watch", "sip"];
const DESK_GESTURES_BUSY: IdleGesture[] = ["look"];

interface PathfindingEmployeeProps {
  view: WalkerView;
  /** clicking a seated engineer selects the service they work on, like clicking the desk would */
  onSelect?: (serviceId: string) => void;
}

// A HIRED ENGINEER'S SPRITE. rosterStage walks `view` hop by hop along the waypoint graph; this
// component only turns that position into a sprite whose mood, glow and pose follow the engineer's
// live telemetry (stress, stamina, the incident on their service, an acknowledge or mitigation in flight).
function PathfindingEmployee({ view, onSelect }: PathfindingEmployeeProps) {
  const t = useTranslation();
  const engineer = useGameStore((s) => s.telemetry.engineers.find((e) => e.id === view.id));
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
  const [noticing, setNoticing] = useState(false);
  const prevAlarm = useRef(hasAlarmNow);
  useEffect(() => {
    const was = prevAlarm.current;
    prevAlarm.current = hasAlarmNow;
    if (!hasAlarmNow || was) return;
    setNoticing(true);
    const timer = setTimeout(() => setNoticing(false), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [hasAlarmNow]);
  const rackIndex = serviceId ? (RACK_ORDER as readonly string[]).indexOf(serviceId) : -1;
  const rackPoint = rackIndex >= 0 ? rackOrigin(rackIndex) : null;

  if (!engineer) return null;

  const look = appearanceFor(view.id);
  const atDesk = view.place === "desk" || view.place === "reserve";
  const hasAlarm = serviceStatus !== "healthy" || hasIncident;

  let mood: WorkerMood;
  if (view.place === "lounge") {
    mood = engineer.stamina < 30 ? "tired" : engineer.on_call_status === "resting" ? "recovering" : "happy";
  } else if (view.place === "entering") {
    mood = "idle";
  } else {
    mood = deriveWorkerMood(engineer, hasAlarm, investigating, mitigating);
  }

  // red alert: whoever is on their feet and heading for (or standing at) a failing rack hurries with a laptop
  const rushing = redAlert && hasAlarm && !view.seated && (view.destination === "server" || view.place === "server") && engineer.on_call_status === "on_duty";
  if (rushing && mood === "idle") mood = "running";

  // an acknowledged alert makes the engineer stand and lean in at their own desk; the desk stays put
  const leaning = acknowledging && atDesk && view.seated;

  // at the desk (sitting down, seated, getting up) the person faces the monitors (grid -y);
  // at a rack they work on it: inspect, crouch, laptop
  const atSeat = view.nodeId.startsWith("seat-") || view.nodeId.startsWith("front-reserve-");
  const heading = atSeat ? "ne" : view.heading;
  const atRack = view.place === "server" && view.nodeId.startsWith("rack-front-") && view.hopMs === 0;
  const activity = atRack ? "inspect" : undefined;
  const screen = view.seated && atDesk ? deskScreenColor({ status: serviceStatus, investigating, mitigating, engineerPresent: true }) : null;

  // nobody stops for coffee while their own service is burning
  const deskGestures = view.seated && atDesk ? (hasAlarm ? DESK_GESTURES_BUSY : DESK_GESTURES) : undefined;

  const statusText = `${t.staff.competencies[engineer.core_competency]} · ${t.staff.onCallStatus[engineer.on_call_status]} · ${t.officeLife.places[view.place]}`.toUpperCase();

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
      typing={view.seated && atDesk && !leaning && !noticing}
      badge
      holdsMug={view.mug}
      facing={view.facing}
      heading={heading}
      activity={activity}
      lookAt={noticing && rackPoint ? { x: rackPoint.x + 0.27, y: rackPoint.y + 0.27 } : undefined}
      glowColor={screen ?? undefined}
      transitionMs={view.hopMs || (view.seated ? 220 : 0)}
      transitionEasing={view.easing}
      actor="engineer"
      fadeIn={view.nodeId === NODE.entrance}
      carriesLaptop={rushing}
      seedKey={view.id}
      alarmed={hasAlarm && view.place !== "lounge" && view.place !== "entering"}
      cheering={restored && !hasAlarm}
      lounging={view.place === "lounge" && view.seated}
      gestures={deskGestures}
      onGestureChange={handleGesture}
      name={engineer.name}
      workerStatusText={statusText}
      onActivate={serviceId && atDesk && onSelect ? () => onSelect(serviceId) : undefined}
    />
  );
}

export default memo(PathfindingEmployee);
