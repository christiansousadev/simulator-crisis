import type { Engineer, TelemetryState } from "../../types/game";

// THE DAY TEAM ON THE COVER. A company that has not hired anyone yet would leave the title screen
// with empty desks, so while the title is up (and only then) the living office borrows these people.
// They are scenery: they never enter telemetry, are never saved, are never counted by the HUD and
// leave with the title screen. A company that already has a team, or a support game in progress,
// always shows its own people instead.

type CoverView = { titleScreenVisible?: boolean; telemetry: Pick<TelemetryState, "engineers" | "support" | "services"> };

const seat = (id: string, name: string, service: string | null, over: Partial<Engineer> = {}): Engineer => ({
  id: `cover-${id}`,
  session_id: "cover",
  name,
  assigned_service_id: service,
  core_competency: "gateway",
  stress_index: 12,
  stamina: 92,
  on_call_status: "on_duty",
  hired_at_tick: -99,
  level: 2,
  ...over,
});

const CAST: readonly Engineer[] = [
  seat("ana", "Ana", "srv-auth"),
  seat("bento", "Bento", "srv-payment"),
  seat("clara", "Clara", "srv-api-gw", { level: 3 }),
  seat("davi", "Davi", "srv-search"),
  seat("iara", "Iara", null),
  seat("joana", "Joana", null, { level: 1 }),
  seat("otto", "Otto", null, { on_call_status: "resting", stamina: 58 }),
  seat("rui", "Rui", null, { on_call_status: "resting", stamina: 64 }),
];
// the team desks arrive with the services: until the server answers, only people with a fixed place show
const CAST_WITHOUT_DESKS = CAST.filter((e) => !e.assigned_service_id);
const NOBODY: readonly Engineer[] = [];

export function coverCast(state: CoverView): readonly Engineer[] {
  if (!state.titleScreenVisible || state.telemetry.support || state.telemetry.engineers.length > 0) return NOBODY;
  return state.telemetry.services.length > 0 ? CAST : CAST_WITHOUT_DESKS;
}

// everyone the classic roster should seat right now: the company's own team, or the cover's
export function officeStaff(state: CoverView): readonly Engineer[] {
  const cover = coverCast(state);
  return cover.length ? cover : state.telemetry.engineers;
}
