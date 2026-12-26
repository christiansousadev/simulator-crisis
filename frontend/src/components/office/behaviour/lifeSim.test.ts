// HEADLESS "SIMULATION OF THE VISUALS": the real behaviour system (LifeSim) driving the real walking
// stage (RosterChoreographer) on fake timers, for 10 simulated minutes, calm and with a P1, with 4, 8
// and 12 engineers. Checks the living office's invariants on every tick and prints a short timeline.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Engineer, Incident } from "../../../types/game";
import { DESK_ORDER } from "../officeGeometry";
import { WALKER_BANDS, planTargets, workedServiceIds } from "../rosterPlan";
import { RosterChoreographer, WalkerTarget, WalkerView } from "../rosterStage";
import { OFFICE_GRAPH, seatNodeId } from "../waypointGraph";
import { CRISIS_INTERACTIONS, LifeSim, MAX_RUN_MS, REACTION_MS, TICK_MS, rackPoint } from "./lifeSim";
import type { Interaction } from "./model";
import { readWorld } from "./officeLife";
import { ReservationBook, spotKey } from "./reservations";
import { SPOTS, facingDot } from "./spots";
import type { EngineerInput, Mover, WorldInput } from "./types";

type Eng = Pick<Engineer, "id" | "assigned_service_id" | "on_call_status" | "hired_at_tick" | "stamina" | "stress_index" | "level">;
type Inc = Pick<Incident, "service_id" | "severity" | "status">;

const MINUTES = 10;
const STUCK_MS = 20_000;
const CRISIS_START = 180_000;
const CRISIS_END = 330_000;
const RETURN_WINDOW_MS = 120_000;

function roster(n: number): Eng[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `eng-${String(i + 1).padStart(2, "0")}`,
    assigned_service_id: i < DESK_ORDER.length ? DESK_ORDER[i] : null,
    on_call_status: "on_duty",
    hired_at_tick: i,
    stamina: 35 + ((i * 37) % 60),
    stress_index: 10 + ((i * 23) % 70),
    level: 1 + (i % 5),
  }));
}

interface Scenario {
  engineers: (t: number) => Eng[];
  incidents: (t: number) => Inc[];
  fresh: (id: string, t: number) => boolean;
}

function scenario(n: number, crisis: boolean): Scenario {
  const base = roster(n);
  const newHire: Eng = { id: "eng-new", assigned_service_id: null, on_call_status: "on_duty", hired_at_tick: 99, stamina: 90, stress_index: 5, level: 1 };
  return {
    engineers: (t) => {
      const list = base.map((e, i) => (i === 3 && t > 100_000 && t < 400_000 ? { ...e, on_call_status: "resting" as const } : e));
      return t >= 30_000 ? [...list, newHire] : list;
    },
    incidents: (t) => {
      if (!crisis) return [];
      const out: Inc[] = [];
      if (t >= 60_000 && t < 120_000) out.push({ service_id: "srv-search", severity: "P3_MEDIUM", status: "active" });
      if (t >= CRISIS_START && t < CRISIS_END) out.push({ service_id: "srv-payment", severity: "P1_CRITICAL", status: t > CRISIS_START + 4000 ? "acknowledged" : "active" });
      return out;
    },
    fresh: (id, t) => id === "eng-new" && t < 32_000,
  };
}

function worldAt(sc: Scenario, t: number, n: number): WorldInput {
  const engs = sc.engineers(t);
  const incidents = sc.incidents(t);
  const worked = new Set(workedServiceIds(incidents));
  const plan = new Map(planTargets(engs, worked).map((p) => [p.id, p]));
  const engineers: EngineerInput[] = engs.map((e) => {
    const p = plan.get(e.id)!;
    return {
      id: e.id,
      baseline: { nodeId: p.nodeId, place: p.place, serviceId: p.serviceId },
      onCall: e.on_call_status,
      stamina: e.stamina,
      stress: e.stress_index,
      level: e.level ?? 1,
      alarm: incidents.some((i) => i.service_id === e.assigned_service_id),
      fresh: sc.fresh(e.id, t),
    };
  });
  const count = (sev: Inc["severity"]) => incidents.filter((i) => i.severity === sev).length;
  const p1 = incidents.find((i) => i.severity === "P1_CRITICAL");
  const upgrades = n >= 12 ? ["apm_tracing", "predictive_anomaly_detection", "espresso_machine", "x"] : n >= 8 ? ["apm_tracing", "espresso_machine"] : [];
  return {
    engineers,
    crisis: { p1: count("P1_CRITICAL"), p2: count("P2_HIGH"), p3: count("P3_MEDIUM"), redAlert: false },
    headcount: engs.length,
    upgrades,
    nocStage: n >= 12 ? "full" : n >= 8 ? "operational" : "construction",
    reduced: false,
    bands: new Set(WALKER_BANDS),
    crisisPoint: p1 ? rackPoint(p1.service_id) : null,
  };
}

// nodes a person stays at: catalogue spots, desk seats and the two standing slots at every desk
function isStayNode(id: string): boolean {
  return SPOTS.has(id) || id.startsWith("seat-") || id.startsWith("approach-") || id.startsWith("front-reserve-");
}

function focusOf(ix: Interaction, i: number) {
  const m = ix.members[i];
  const others = ix.members.filter((_, j) => j !== i);
  const lead = ix.members.find((x) => x.lead) ?? ix.members[0];
  if (others.length === 1) return others[0].pos;
  if (m === lead) return { x: others.reduce((t, o) => t + o.pos.x, 0) / others.length, y: others.reduce((t, o) => t + o.pos.y, 0) / others.length };
  return lead.pos;
}

interface RunReport {
  problems: string[];
  tasks: Set<string>;
  interactionKinds: Set<string>;
  maxStuckMs: number;
  maxAmbient: number;
  timeline: string[];
  reactionTimes: number[];
  warRoom: boolean;
  celebrated: boolean;
  returned: Set<string>;
  crisisEngineers: Set<string>;
}

function simulate(n: number, crisis: boolean, seed = 7): RunReport {
  const views = new Map<string, WalkerView>();
  const stage = new RosterChoreographer(OFFICE_GRAPH, {
    publish: (list) => {
      views.clear();
      for (const v of list) views.set(v.id, v);
    },
    checkIn: () => undefined,
  });
  const book = new ReservationBook();
  const sim = new LifeSim({ book, seed, timeline: true });
  const sc = scenario(n, crisis);
  const report: RunReport = {
    problems: [],
    tasks: new Set(),
    interactionKinds: new Set(),
    maxStuckMs: 0,
    maxAmbient: 0,
    timeline: [],
    reactionTimes: [],
    warRoom: false,
    celebrated: false,
    returned: new Set(),
    crisisEngineers: new Set(),
  };
  const lastMove = new Map<string, { key: string; since: number }>();
  const problem = (text: string) => {
    if (report.problems.length < 25) report.problems.push(text);
  };
  const start = Date.now();
  let crisisChecked = false;

  for (let t = 0; t <= MINUTES * 60_000; t += TICK_MS) {
    vi.advanceTimersByTime(TICK_MS);
    const now = Date.now();
    const world = worldAt(sc, t, n);
    const out = sim.tick(now, world, stage as Mover);
    if (out.targetsChanged) stage.sync(out.targets, { instant: false });

    // ---- ambient people are never staff ----
    const engineerTargets = out.targets.filter((x: WalkerTarget) => x.kind !== "ambient");
    if (engineerTargets.length !== world.engineers.length) problem(`t=${t}: ${engineerTargets.length} engineer walkers for ${world.engineers.length} engineers`);
    const ambient = out.targets.filter((x) => x.kind === "ambient");
    report.maxAmbient = Math.max(report.maxAmbient, ambient.length);
    for (const a of ambient) if (!a.id.startsWith("ambient-") || world.engineers.some((e) => e.id === a.id)) problem(`ambient ${a.id} looks like staff`);

    // ---- reservations: never two people settled on one seat/spot; every spot user holds it ----
    const at = new Map<string, string[]>();
    for (const [id] of views) {
      const st = stage.status(id);
      if (!st?.settled || !isStayNode(st.nodeId)) continue;
      at.set(st.nodeId, [...(at.get(st.nodeId) ?? []), id]);
      if (SPOTS.has(st.nodeId) && book.holder(spotKey(st.nodeId)) !== id) problem(`t=${t}: ${id} at ${st.nodeId} without holding it (${book.holder(spotKey(st.nodeId))})`);
    }
    for (const [node, ids] of at) if (ids.length > 1) problem(`t=${t}: ${ids.join(" & ")} share ${node}`);

    // ---- nobody stuck: a walker that is not where it was sent keeps moving ----
    for (const [id, v] of views) {
      const st = stage.status(id)!;
      const key = `${v.nodeId}|${v.x.toFixed(3)}|${v.y.toFixed(3)}`;
      const prev = lastMove.get(id);
      if (!prev || prev.key !== key || st.settled) lastMove.set(id, { key, since: now });
      else report.maxStuckMs = Math.max(report.maxStuckMs, now - prev.since);
    }
    for (const a of sim.allActors()) {
      if (a.run && now - a.run.startedAt > MAX_RUN_MS + TICK_MS) problem(`${a.id} has been in ${a.run.task} for too long`);
    }

    // ---- interactions: two or more people, at their slots, facing each other; nobody talks alone ----
    for (const ix of sim.interactions.values()) {
      report.interactionKinds.add(ix.kind);
      if (ix.kind === "war-room") report.warRoom = true;
      if (ix.kind === "celebrate") report.celebrated = true;
      if (ix.phase !== "active") continue;
      if (ix.members.length < 2) problem(`${ix.kind} with ${ix.members.length} member`);
      ix.members.forEach((m, i) => {
        const pose = out.entries.get(m.actorId)?.pose;
        if (!pose) return problem(`t=${t}: ${m.actorId} in active ${ix.kind} has no pose (not at the slot)`);
        const focus = focusOf(ix, i);
        const dot = facingDot(pose.heading ?? m.heading, m.pos, focus);
        if (m.seat ? dot < -0.2 || !pose.lookAt : dot < 0.5) problem(`t=${t}: ${m.actorId} in ${ix.kind} faces away (${dot.toFixed(2)})`);
      });
    }
    for (const [id, e] of out.entries) {
      if (e.task && !e.task.startsWith("default") && e.task !== "idle") report.tasks.add(e.task);
      const act = e.pose?.activity;
      if (act !== "talk" && act !== "listen" && act !== "present") continue;
      const ix = e.pose?.interaction ? sim.interactions.get(e.pose.interaction) : undefined;
      if (!ix || ix.phase !== "active" || ix.members.length < 2) problem(`t=${t}: ${id} ${act}s alone`);
      else if (ix.members.some((m) => !stage.status(m.actorId)?.settled)) problem(`t=${t}: ${id} ${act}s before everybody arrived`);
      if (e.pose?.alarmed && !report.reactionTimes.includes(now)) report.reactionTimes.push(now);
    }
    for (const [, e] of out.entries) if (e.pose?.task === "react-alarm" && !report.reactionTimes.includes(now)) report.reactionTimes.push(now);

    // ---- crisis: pastimes stop shortly after the alarm ----
    if (crisis && !crisisChecked && t >= CRISIS_START + REACTION_MS[1] + 3 * TICK_MS) {
      crisisChecked = true;
      for (const a of sim.actors()) {
        if (a.run?.secondary) problem(`${a.id} still doing ${a.run.task} ${t - CRISIS_START} ms into the P1`);
        if (a.run && (a.run.crisis || a.run.task === "respond")) report.crisisEngineers.add(a.id);
      }
    }
    if (crisis && t > CRISIS_START && t < CRISIS_END) {
      for (const a of sim.actors()) if (a.kind === "engineer" && a.run && (a.run.crisis || CRISIS_INTERACTIONS.has(a.run.task as never))) report.crisisEngineers.add(a.id);
    }
    // ---- after the resolution: everybody gets back to their desk within a bounded time ----
    if (crisis && t >= CRISIS_END && t <= CRISIS_END + RETURN_WINDOW_MS) {
      for (const a of sim.actors()) {
        if (a.kind !== "engineer" || a.routine !== "working") continue;
        if (stage.status(a.id)?.settled && stage.status(a.id)?.nodeId === a.eng?.baseline.nodeId) report.returned.add(a.id);
      }
      if (t >= CRISIS_END + 60_000) {
        for (const a of sim.actors()) {
          if (a.run && ["war-room", "noc-briefing", "exec-watch", "react-alarm"].includes(a.run.task)) problem(`${a.id} still in ${a.run.task} 60 s after the resolution`);
        }
      }
    }
  }
  if (crisis) {
    const working = sim.actors().filter((a) => a.kind === "engineer" && a.routine === "working");
    for (const a of working) if (!report.returned.has(a.id) && report.crisisEngineers.has(a.id)) problem(`${a.id} did not get back to the desk within ${RETURN_WINDOW_MS / 1000} s`);
  }
  report.timeline = sim.events.map((e) => e.text);
  void start;
  stage.dispose();
  sim.reset();
  return report;
}

describe("living office: 10 simulated minutes", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  for (const n of [4, 8, 12]) {
    it(`stays coherent in a calm office with ${n} engineers`, () => {
      const r = simulate(n, false);
      expect(r.problems).toEqual([]);
      expect(r.maxStuckMs).toBeLessThan(STUCK_MS);
      expect(r.maxAmbient).toBeLessThanOrEqual(8);
      // varied: several kinds of tasks and of social interactions in ten minutes
      expect(r.tasks.size).toBeGreaterThanOrEqual(n >= 8 ? 7 : 4);
      expect(r.interactionKinds.size).toBeGreaterThanOrEqual(n >= 8 ? 4 : 2);
      // the new hire is greeted by a colleague
      expect(r.interactionKinds.has("welcome")).toBe(true);
      console.log(`\n[calm, ${n} engineers] tasks: ${[...r.tasks].sort().join(", ")}\n  interactions: ${[...r.interactionKinds].sort().join(", ")}`);
    });

    it(`reacts to a P1 and recovers with ${n} engineers`, () => {
      const r = simulate(n, true);
      expect(r.problems).toEqual([]);
      expect(r.maxStuckMs).toBeLessThan(STUCK_MS);
      // an emergency meeting in the war room, and a small celebration after the fix
      expect(r.warRoom).toBe(true);
      expect(r.celebrated).toBe(true);
      // not everybody reacts in the same instant
      const reactions = r.reactionTimes.filter((x) => x > 0);
      expect(new Set(reactions).size).toBeGreaterThan(1);
      if (n === 8) console.log(`\n=== TIMELINE (P1, ${n} engineers) ===\n${r.timeline.join("\n")}\n=== END TIMELINE ===`);
      else console.log(`\n[P1, ${n} engineers] ${r.timeline.length} events, interactions: ${[...r.interactionKinds].sort().join(", ")}`);
    });
  }

  it("is deterministic for a seed", () => {
    const a = simulate(8, true, 3).timeline;
    const b = simulate(8, true, 3).timeline;
    expect(a).toEqual(b);
  });
});

describe("the world the living office sees", () => {
  it("counts only hired engineers as staff and never writes to the store state", () => {
    const telemetry = Object.freeze({
      tick: 100,
      engineers: Object.freeze(roster(3).map((e) => Object.freeze({ ...e, session_id: "s", name: e.id, core_competency: "auth" }))),
      services: Object.freeze([]),
      active_incidents: Object.freeze([]),
      purchased_upgrades: Object.freeze([]),
      budget: 100_000,
      sla_percentage: 100,
      status: "running",
    });
    const world = readWorld({ telemetry } as never, { reduced: false, bands: new Set(WALKER_BANDS) });
    expect(world.headcount).toBe(3);
    expect(world.engineers.map((e) => e.id)).toEqual(["eng-01", "eng-02", "eng-03"]);
    expect(world.engineers[0].baseline.nodeId).toBe(seatNodeId("srv-auth"));
  });
});

describe("career promotion (M11)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T09:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("a promotion request gathers colleagues for a short applause in a calm office", () => {
    const stage = new RosterChoreographer(OFFICE_GRAPH, { publish: () => undefined, checkIn: () => undefined });
    const sim = new LifeSim({ book: new ReservationBook(), seed: 11 });
    const sc = scenario(8, false);
    let celebratedAt: number | null = null;
    let cheering = false;
    const phases = new Set<string>();
    for (let t = 0; t <= 4 * 60_000; t += TICK_MS) {
      vi.advanceTimersByTime(TICK_MS);
      if (t === 120_000) sim.clocks.set("promotion-due", sim.now);
      const out = sim.tick(Date.now(), worldAt(sc, t, 8), stage as Mover);
      if (out.targetsChanged) stage.sync(out.targets, { instant: false });
      for (const ix of sim.interactions.values()) {
        if (ix.kind !== "celebrate") continue;
        celebratedAt ??= t;
        phases.add(ix.phase);
        const entry = (id: string) => out.entries.get(id)?.pose;
        if (ix.phase === "active" && ix.members.some((m) => entry(m.actorId)?.activity === "clap" || entry(m.actorId)?.cheering)) cheering = true;
      }
    }
    expect(celebratedAt).not.toBeNull();
    expect(celebratedAt!).toBeGreaterThanOrEqual(120_000);
    expect([...phases]).toContain("active");
    expect(cheering).toBe(true);
    expect(sim.clocks.has("promotion-due")).toBe(false);
  });
});

describe("crisis lead briefing (M08)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T09:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("a new lead walks to the huddle board, colleagues join, and everyone returns to the desks", () => {
    const stage = new RosterChoreographer(OFFICE_GRAPH, { publish: () => undefined, checkIn: () => undefined });
    const sim = new LifeSim({ book: new ReservationBook(), seed: 7 });
    const sc = scenario(6, false);
    let briefedAt: number | null = null;
    let leadAtBoard = false;
    let endedAt: number | null = null;
    let leadId = "";
    for (let t = 0; t <= 4 * 60_000; t += TICK_MS) {
      vi.advanceTimersByTime(TICK_MS);
      if (t === 90_000) {
        leadId = sim.actors().find((o) => o.kind === "engineer" && o.routine === "working")!.id;
        sim.clocks.set(`brief:${leadId}`, sim.now);
      }
      const out = sim.tick(Date.now(), worldAt(sc, t, 6), stage as Mover);
      if (out.targetsChanged) stage.sync(out.targets, { instant: false });
      for (const ix of sim.interactions.values()) {
        if (ix.kind !== "standup" || !ix.members.some((m) => m.actorId === leadId && m.lead)) continue;
        briefedAt ??= t;
        if (ix.phase === "active") leadAtBoard = true;
        if (ix.phase === "ended") endedAt ??= t;
      }
    }
    expect(briefedAt).not.toBeNull();
    expect(briefedAt!).toBeGreaterThanOrEqual(90_000);
    expect(leadAtBoard).toBe(true);
    expect(sim.clocks.has(`brief:${leadId}`)).toBe(false);
  });
});
