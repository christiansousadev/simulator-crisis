import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useRedAlert } from "../../hooks/useRedAlert";
import { useGameStore } from "../../store/useGameStore";
import OfficeWorker, { WorkerMood } from "./OfficeWorker";

// how long a brew at the espresso machine lasts before the mug is in hand
const BREW_MS = 1400;
import { hopDurationMs } from "./waypointGraph";
import { seedOf, travelProgress } from "./workerRig";
import { FACE_VAULT } from "./officeLifeUtils";
import { OBJECT, officeReservations } from "./behaviour/reservations";

// the shared prop a waypoint uses: the wanderer holds it in the living office's reservation book
// while walking to it and using it, so nobody from the behaviour system uses it at the same time
function propOf(action: WaypointAction): string | null {
  return action === "coffee" ? OBJECT.espresso : action === "pingpong" ? OBJECT.pingpong : null;
}

type WaypointAction = "walk" | "coffee" | "sofa" | "pingpong";

interface Waypoint {
  x: number;
  y: number;
  action: WaypointAction;
  requiresMoraleAbove?: number;
}

interface WanderingEmployeeProps {
  waypoints: Waypoint[];
  shirtColor: string;
  hairColor: string;
  dwellMs?: number;
  // Report a prop interaction only during a visit, never during the approach or departure.
  onActionChange?: (action: WaypointAction) => void;
  // true while this employee is pulling a shot at the espresso machine (lets the machine vent steam)
  onBrewingChange?: (brewing: boolean) => void;
  // true while this employee is lounging on the sofa (lets the cushion sink under them)
  onSeatedChange?: (seated: boolean) => void;
}

interface Visit {
  index: number;
  from: { x: number; y: number };
  started: number;
  duration: number;
  arrived: boolean;
  count: number;
  mug: boolean;
}

// the hesitant step back on red alert: a fraction of a tile, away from the vault, over one stride
const RECOIL_TILES = { x: 0.12, y: -0.06 };
const RECOIL_MS = 500;
// seat height of the lounge sofa
const SOFA_SEAT_Z = 0.2;

// AMBIENT NPC PATROLLING A LOOP OF WAYPOINTS: COFFEE MACHINE, SOFA, PING-PONG TABLE. it sits down for real
// on a sofa waypoint, stops and turns to watch the vault while the office is on red alert, and stays put
// under reduced motion instead of teleporting between waypoints every few seconds.
export default function WanderingEmployee({
  waypoints,
  shirtColor,
  hairColor,
  dwellMs = 4500,
  onActionChange,
  onBrewingChange,
  onSeatedChange,
}: WanderingEmployeeProps) {
  const happiness = useGameStore((s) => s.telemetry.user_happiness);
  const redAlert = useRedAlert();
  const reduced = useReducedMotion();
  const key = shirtColor + "|" + hairColor;
  const owner = `wanderer:${key}`;
  const seed = seedOf(key);
  const pace = 1.22 + (seed % 24) / 100;
  const [visit, setVisit] = useState<Visit>(() => ({
    index: 0, from: waypoints[0], started: 0, duration: 0, arrived: true, count: 0, mug: false,
  }));
  const { index, arrived } = visit;
  const current = waypoints[index];
  const seated = current.action === "sofa" && arrived;
  const [paused, setPaused] = useState<{ x: number; y: number } | null>(null);

  // Sample the current leg when an alarm interrupts it. Resume from that spot at the
  // original speed. Reusing the old destination here would sprint across an entire room.
  useLayoutEffect(() => {
    if (reduced) {
      if (paused) setPaused(null);
      if (!arrived) setVisit({ ...visit, arrived: true, duration: 0 });
      return;
    }
    if (redAlert && !paused && !arrived) {
      const u = travelProgress((performance.now() - visit.started) / visit.duration, "ease-in-out");
      setPaused({
        x: visit.from.x + (current.x - visit.from.x) * u,
        y: visit.from.y + (current.y - visit.from.y) * u,
      });
    } else if (!redAlert && paused) {
      setVisit({ ...visit, from: paused, started: performance.now(), duration: hopDurationMs(paused, current, pace) });
      setPaused(null);
    }
  }, [arrived, current, pace, paused, redAlert, reduced, visit]);

  // Sample morale on departure. Tick drift and rebuilt arrays never reset the timer.
  const waypointsRef = useRef(waypoints);
  waypointsRef.current = waypoints;
  useEffect(() => {
    if (reduced || redAlert || paused || waypointsRef.current.length < 2) return;
    const pause = current.action === "walk" ? dwellMs * (visit.count === 0 ? 0.9 : 0.34)
      : current.action === "coffee" ? 2550 : current.action === "pingpong" ? 3820 : 5100;
    const jitter = seedOf(key + visit.count) % 620;
    const timer = setTimeout(() => {
      if (!arrived) {
        setVisit({ ...visit, arrived: true });
        return;
      }
      const path = waypointsRef.current;
      const morale = useGameStore.getState().telemetry.user_happiness;
      let next = index;
      for (let i = 1; i < path.length; ++i) {
        const candidate = (index + i) % path.length;
        const prop = propOf(path[candidate].action);
        if (prop && !officeReservations.isFree(prop, owner)) continue;
        if ((path[candidate].requiresMoraleAbove ?? 0) <= morale) {
          next = candidate;
          break;
        }
      }
      const leaving = propOf(path[index].action);
      if (leaving && next !== index) officeReservations.release(leaving, owner);
      const heading = propOf(path[next].action);
      if (heading) officeReservations.claim(heading, owner);
      const from = path[index];
      setVisit({
        index: next, from, started: performance.now(), duration: hopDurationMs(from, path[next], pace),
        arrived: next === index, count: visit.count + 1, mug: from.action === "coffee",
      });
    }, arrived ? pause + jitter : visit.duration);
    return () => clearTimeout(timer);
  }, [arrived, current.action, dwellMs, index, key, owner, pace, paused, redAlert, reduced, visit]);
  // leaving the scene gives the machine / the table back
  useEffect(() => () => {
    officeReservations.release(OBJECT.espresso, owner);
    officeReservations.release(OBJECT.pingpong, owner);
  }, [owner]);

  const onActionChangeRef = useRef(onActionChange);
  onActionChangeRef.current = onActionChange;
  useEffect(() => {
    onActionChangeRef.current?.(arrived && !redAlert && !reduced ? current.action : "walk");
  }, [index, current.action, arrived, redAlert, reduced]);
  useEffect(() => () => onActionChangeRef.current?.("walk"), []);

  // at the coffee machine: reach for it and pull a shot first, only then walk off holding the mug
  const atMachine = current.action === "coffee" && arrived && !redAlert;
  const playing = current.action === "pingpong" && arrived && !redAlert && !reduced;
  const [brewDone, setBrewDone] = useState(false);
  useEffect(() => {
    setBrewDone(false);
    if (!atMachine) return;
    const timer = setTimeout(() => setBrewDone(true), BREW_MS);
    return () => clearTimeout(timer);
  }, [atMachine, index]);
  const brewing = atMachine && !brewDone && !reduced;
  const onBrewingChangeRef = useRef(onBrewingChange);
  onBrewingChangeRef.current = onBrewingChange;
  useEffect(() => {
    onBrewingChangeRef.current?.(brewing);
  }, [brewing]);
  // leaving the room mid-shot (morale drop) must not leave the machine venting forever
  useEffect(() => () => onBrewingChangeRef.current?.(false), []);

  const onSeatedChangeRef = useRef(onSeatedChange);
  onSeatedChangeRef.current = onSeatedChange;
  useEffect(() => {
    onSeatedChangeRef.current?.(seated);
  }, [seated]);
  useEffect(() => () => onSeatedChangeRef.current?.(false), []);

  // red alert: a standing bystander turns toward the vault, cranes their head and takes one hesitant
  // step back (someone on the sofa stays put). Reduced motion keeps them where they are.
  const recoil = redAlert && !seated && !reduced;
  const position = paused ?? current;

  let mood: WorkerMood = "idle";
  if (happiness < 40) mood = "tired";
  else if (!redAlert && (current.action === "coffee" || current.action === "pingpong")) mood = "happy";

  return (
    <OfficeWorker
      actor="patrol"
      x={position.x + (recoil ? RECOIL_TILES.x : 0)}
      y={position.y + (recoil ? RECOIL_TILES.y : 0)}
      z={seated ? SOFA_SEAT_Z : 0}
      shirtColor={shirtColor}
      hairColor={hairColor}
      mood={mood}
      holdsMug={(atMachine && !brewing) || visit.mug}
      brewing={brewing}
      seated={seated}
      lounging={seated}
      seedKey={key}
      facing={redAlert ? FACE_VAULT : undefined}
      heading={atMachine ? "ne" : playing ? "nw" : undefined}
      action={playing ? "paddle" : undefined}
      wary={redAlert && !seated}
      transitionMs={recoil || arrived ? RECOIL_MS : visit.duration}
    />
  );
}
