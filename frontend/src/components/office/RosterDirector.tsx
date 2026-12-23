import { useEffect } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useGameStore } from "../../store/useGameStore";
import { workedServiceIds } from "./rosterPlan";
import { isRedAlertLevel, selectDefconLevel } from "../../utils/defcon";
import { setRosterUrgency } from "./rosterStage";
import { FRESH_HIRE_TICKS, officeLife, readWorld } from "./behaviour/officeLife";
import { officeStaff } from "./coverCast";
import { supportEngineerInputs } from "./supportRoster";

export { FRESH_HIRE_TICKS };

// FEEDS THE LIVING OFFICE FROM TELEMETRY. Renders nothing. The behaviour system (behaviour/) ticks on
// its own timer, so people keep living while the simulation is paused; on top of that it steps at
// once whenever who-is-where could change (roster membership, duty status, which services have a
// picked-up incident, a new alarm), so the roster reacts in the same frame as before. Reduced
// motion places everyone straight at their post and stops the wandering.
export default function RosterDirector() {
  const rosterKey = useGameStore((s) =>
    officeStaff(s).map((e) => `${e.id}:${e.assigned_service_id ?? "-"}:${e.on_call_status}:${e.hired_at_tick}`).join("|")
  );
  const workedKey = useGameStore((s) => workedServiceIds(s.telemetry.active_incidents).join(","));
  // support games: who holds what, who is on a break, and every confirmed change of work
  const supportKey = useGameStore((s) => {
    const support = s.telemetry.support;
    if (!support) return "";
    const fast = s.telemetry.is_running && s.telemetry.tick_rate_seconds <= 0.25;
    return supportEngineerInputs(support, fast).map((e) => `${e.id}:${e.baseline.nodeId}:${e.duty?.key ?? "-"}:${e.duty?.hurry ? 1 : 0}`).join("|");
  });
  const incidentKey = useGameStore((s) => s.telemetry.active_incidents.map((i) => `${i.service_id}:${i.severity}`).sort().join(","));
  const reduced = useReducedMotion();
  // on red alert (DEFCON 2 or worse) only engineers dispatched to a failing rack hurry
  const urgent = useGameStore((s) => isRedAlertLevel(selectDefconLevel(s)));
  useEffect(() => {
    setRosterUrgency(urgent);
    return () => setRosterUrgency(false);
  }, [urgent]);

  useEffect(() => {
    officeLife.start(() => readWorld(useGameStore.getState(), { reduced }));
    officeLife.step();
  }, [rosterKey, workedKey, incidentKey, supportKey, urgent, reduced]);

  useEffect(() => () => officeLife.stop(), []);

  return null;
}
