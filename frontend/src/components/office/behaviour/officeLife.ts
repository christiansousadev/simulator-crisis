import { TIER_BUDGETS, useGraphicsStore } from "../../../store/useGraphicsStore";
// THE RUNTIME DRIVER of the living office: reads the world from the game store, ticks the pure
// LifeSim on a timer (it keeps living while the simulation is paused, like the walking stage), and
// hands the result to the walking stage (targets) and to the behaviour store (poses). React only
// mounts it (RosterDirector) and renders what the two stores say.
import { create } from "zustand";
import type { TelemetryState } from "../../../types/game";
import { isRedAlertLevel, selectDefconLevel } from "../../../utils/defcon";
import { pickCrisisServiceId } from "../officeGeometry";
import { WalkerBand, planTargets, workedServiceIds } from "../rosterPlan";
import { RosterChoreographer, rosterChoreographer } from "../rosterStage";
import { LifeSim, TICK_MS, rackPoint } from "./lifeSim";
import { officeReservations } from "./reservations";
import type { BehaviourEntry, EngineerInput, NocStageName, WorldInput } from "./types";
import { coverCast } from "../coverCast";
import { supportCrisis, supportCrisisService, supportEngineerInputs } from "../supportRoster";

// a hire this young (in ticks) walks in through reception; anyone older was already on the books
export const FRESH_HIRE_TICKS = 2;

interface BehaviourStageState {
  entries: Record<string, BehaviourEntry>;
}

// what each person is doing (pose + carried props), keyed by actor id
export const useBehaviourStage = create<BehaviourStageState>(() => ({ entries: {} }));

// ---- painter bands actually mounted (a spot in a band nobody paints is never used) ----
const bandCounts = new Map<WalkerBand, number>();
export function mountBand(band: WalkerBand): () => void {
  bandCounts.set(band, (bandCounts.get(band) ?? 0) + 1);
  return () => bandCounts.set(band, Math.max(0, (bandCounts.get(band) ?? 1) - 1));
}
export function mountedBands(): Set<WalkerBand> {
  return new Set([...bandCounts].filter(([, n]) => n > 0).map(([b]) => b));
}

// mirrors NocRoom.nocStage (kept here so the behaviour layer does not import a room component)
export function nocStageOf(upgrades: readonly string[]): NocStageName {
  if (upgrades.includes("predictive_anomaly_detection")) return "full";
  if (upgrades.includes("apm_tracing")) return "operational";
  return "construction";
}

type StoreView = { telemetry: TelemetryState; titleScreenVisible?: boolean };

// THE WORLD AS THE BEHAVIOUR SYSTEM SEES IT: everything comes from telemetry, nothing is written back
export function readWorld(state: StoreView, opts: { reduced: boolean; bands?: ReadonlySet<WalkerBand> }): WorldInput {
  const t = state.telemetry;
  if (t.support) {
    // support games: the support team is the cast; the server room stays ready and untouched
    const crisisService = supportCrisisService(t.support);
    return {
      engineers: supportEngineerInputs(t.support, t.is_running && t.tick_rate_seconds <= 0.25),
      crisis: supportCrisis(t.support),
      headcount: t.support.agents.filter((a) => !a.remote).length,
      upgrades: t.purchased_upgrades,
      nocStage: nocStageOf(t.purchased_upgrades),
      reduced: opts.reduced,
      bands: opts.bands ?? mountedBands(),
      crisisPoint: crisisService ? rackPoint(crisisService) : null,
      ambientCap: TIER_BUDGETS[useGraphicsStore.getState().tier].ambientPeople,
    };
  }
  const cover = coverCast(state);
  const staff = cover.length ? [...cover] : t.engineers;
  const worked = new Set(workedServiceIds(t.active_incidents));
  const plan = new Map(planTargets(staff, worked).map((p) => [p.id, p]));
  const alarmed = new Set<string>();
  for (const svc of t.services) if (svc.status !== "healthy") alarmed.add(svc.id);
  for (const inc of t.active_incidents) alarmed.add(inc.service_id);
  const engineers: EngineerInput[] = [];
  for (const e of staff) {
    const p = plan.get(e.id);
    if (!p) continue;
    engineers.push({
      id: e.id,
      baseline: { nodeId: p.nodeId, place: p.place, serviceId: p.serviceId },
      onCall: e.on_call_status,
      stamina: e.stamina,
      stress: e.stress_index,
      level: e.level ?? 1,
      alarm: e.assigned_service_id ? alarmed.has(e.assigned_service_id) : false,
      fresh: t.tick - e.hired_at_tick <= FRESH_HIRE_TICKS,
    });
  }
  const count = (sev: string) => t.active_incidents.filter((i) => i.severity === sev).length;
  const crisisService = pickCrisisServiceId(t.services, t.active_incidents);
  return {
    engineers,
    crisis: { p1: count("P1_CRITICAL"), p2: count("P2_HIGH"), p3: count("P3_MEDIUM"), redAlert: isRedAlertLevel(selectDefconLevel(state)) },
    headcount: staff.length,
    upgrades: t.purchased_upgrades,
    nocStage: nocStageOf(t.purchased_upgrades),
    reduced: opts.reduced,
    bands: opts.bands ?? mountedBands(),
    crisisPoint: crisisService ? rackPoint(crisisService) : null,
    ambientCap: TIER_BUDGETS[useGraphicsStore.getState().tier].ambientPeople,
  };
}

export class OfficeLifeDriver {
  readonly sim: LifeSim;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastReduced: boolean | null = null;
  private source: (() => WorldInput) | null = null;

  constructor(
    private readonly stage: RosterChoreographer = rosterChoreographer,
    sim?: LifeSim,
    private readonly publish: (entries: Record<string, BehaviourEntry>) => void = (entries) => useBehaviourStage.setState({ entries })
  ) {
    this.sim = sim ?? new LifeSim({ book: officeReservations, seed: 20261214 });
  }

  start(source: () => WorldInput): void {
    this.source = source;
    if (this.timer) return;
    this.timer = setInterval(() => this.step(), TICK_MS);
  }

  // ONE DECISION STEP (also called straight away when the roster or the incidents change)
  step(): void {
    if (!this.source) return;
    const world = this.source();
    const out = this.sim.tick(Date.now(), world, this.stage);
    const reducedFlip = this.lastReduced !== world.reduced;
    this.lastReduced = world.reduced;
    if (out.targetsChanged || reducedFlip) this.stage.sync(out.targets, { instant: world.reduced });
    if (out.entriesChanged) {
      // keep the old object for an unchanged person so their sprite does not re-render
      const prev = useBehaviourStage.getState().entries;
      const next: Record<string, BehaviourEntry> = {};
      for (const [id, entry] of out.entries) {
        const old = prev[id];
        next[id] = old && JSON.stringify(old) === JSON.stringify(entry) ? old : entry;
      }
      this.publish(next);
    }
  }

  // M11: a short applause at the huddle space after a career promotion (skipped in a crisis)
  celebratePromotion(): void {
    this.sim.clocks.set("promotion-due", this.sim.now);
    this.step();
  }

  // M08: a new crisis lead briefs the team at the huddle board
  briefTeam(leadId: string): void {
    this.sim.clocks.set(`brief:${leadId}`, this.sim.now);
    this.step();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.source = null;
    this.lastReduced = null;
    this.sim.reset();
    this.publish({});
  }
}

// the app-wide driver, mounted by RosterDirector
export const officeLife = new OfficeLifeDriver();
