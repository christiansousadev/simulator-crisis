import { describe, expect, it } from "vitest";
import { nocStage } from "../NocRoom";
import { DESK_ORDER } from "../officeGeometry";
import { WALKER_BANDS, planTargets } from "../rosterPlan";
import type { WalkerTarget } from "../rosterStage";
import { LIVE, NODE, OFFICE_GRAPH } from "../waypointGraph";
import { AMBIENT_CAP, capCast, residentCast } from "./cast";
import { CrisisTracker, RELIEF_MS } from "./crisis";
import { LifeSim, MAX_RUN_MS, REACTION_MS, TICK_MS } from "./lifeSim";
import { nocStageOf } from "./officeLife";
import { OBJECT, ReservationBook, spotKey } from "./reservations";
import { HEADING_VEC, SPOTS, headingToward, spotAvailable } from "./spots";
import { TASKS } from "./tasks";
import { deriveTraits } from "./traits";
import type { EngineerInput, Mover, WorldInput } from "./types";

describe("reservation book", () => {
  it("claims all keys or none, one holder per key", () => {
    const book = new ReservationBook();
    expect(book.claimAll(["a", "b"], "p1")).toBe(true);
    expect(book.claimAll(["b", "c"], "p2")).toBe(false);
    expect(book.holder("c")).toBeUndefined();
    expect(book.claim("a", "p1")).toBe(true);
    expect(book.releaseAll("p1").sort()).toEqual(["a", "b"]);
    expect(book.claimAll(["b", "c"], "p2")).toBe(true);
  });

  it("lets a higher priority take a key and reports who lost it", () => {
    const book = new ReservationBook();
    book.claim("rack", "technician", 0);
    expect(book.preempt("rack", "responder", 10)).toBe("technician");
    expect(book.holder("rack")).toBe("responder");
    expect(book.preempt("rack", "someone", 5)).toBe(false);
  });
});

describe("crisis phases", () => {
  it("goes calm -> attentive -> critical -> relief -> calm, from telemetry only", () => {
    const c = new CrisisTracker();
    expect(c.update({ p1: 0, p2: 0, p3: 0, redAlert: false }, 0).phase).toBe("calm");
    expect(c.update({ p1: 0, p2: 0, p3: 1, redAlert: false }, 1000).phase).toBe("attentive");
    expect(c.update({ p1: 1, p2: 0, p3: 1, redAlert: false }, 2000).phase).toBe("critical");
    expect(c.update({ p1: 0, p2: 0, p3: 1, redAlert: false }, 3000).phase).toBe("relief");
    expect(c.update({ p1: 0, p2: 0, p3: 1, redAlert: false }, 3000 + RELIEF_MS - 1).phase).toBe("relief");
    expect(c.update({ p1: 0, p2: 0, p3: 1, redAlert: false }, 3000 + RELIEF_MS + 1).phase).toBe("attentive");
    expect(c.update({ p1: 0, p2: 0, p3: 0, redAlert: true }, 9e9).phase).toBe("critical");
  });
});

describe("visual-only traits", () => {
  it("are stable per id, bounded, and only nudged by telemetry", () => {
    const a = deriveTraits("eng-1", { stamina: 90, stress: 10, level: 3 });
    expect(deriveTraits("eng-1", { stamina: 90, stress: 10, level: 3 })).toEqual(a);
    expect(deriveTraits("eng-2")).not.toEqual(deriveTraits("eng-1"));
    for (const v of [a.sociability, a.organisation, a.patience, a.energy, a.focus, a.stressReaction]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(a.walkSpeed).toBeGreaterThanOrEqual(0.9);
    expect(a.walkSpeed).toBeLessThanOrEqual(1.1);
    expect(deriveTraits("eng-1", { stamina: 10 }).energy).toBeLessThan(deriveTraits("eng-1", { stamina: 100 }).energy);
    expect(deriveTraits("eng-1", { stress: 95 }).stressReaction).toBeGreaterThan(deriveTraits("eng-1", { stress: 0 }).stressReaction);
  });
});

describe("spot catalogue", () => {
  it("puts every spot on a graph node, seats on seat nodes", () => {
    expect(SPOTS.size).toBeGreaterThan(40);
    for (const spot of SPOTS.values()) {
      const node = OFFICE_GRAPH.nodes.get(spot.id);
      expect(node, spot.id).toBeDefined();
      expect(Boolean(node!.seat)).toBe(spot.seat);
    }
    expect(SPOTS.get(NODE.loungeCoffee)?.object).toBe(OBJECT.espresso);
    expect(SPOTS.get(LIVE.pingpongEast)?.object).toBe(OBJECT.pingpong);
  });

  it("only offers what exists today: NOC fit-out, team size, painted bands", () => {
    const all = new Set(WALKER_BANDS);
    const seat = SPOTS.get(LIVE.nocSeat1)!;
    expect(spotAvailable(seat, { nocStage: "construction", headcount: 9, bands: all })).toBe(false);
    expect(spotAvailable(seat, { nocStage: "operational", headcount: 9, bands: all })).toBe(true);
    expect(spotAvailable(SPOTS.get(LIVE.nocTableA)!, { nocStage: "operational", headcount: 9, bands: all })).toBe(false);
    expect(spotAvailable(SPOTS.get(LIVE.cafeBeanbagA)!, { nocStage: "full", headcount: 2, bands: all })).toBe(false);
    expect(spotAvailable(SPOTS.get(LIVE.cafeStool0)!, { nocStage: "full", headcount: 9, bands: new Set(["w0", "w1", "w2", "lounge"]) })).toBe(false);
  });

  it("picks the heading that faces a point", () => {
    expect(headingToward({ x: 0, y: 0 }, { x: 1, y: 0.2 })).toBe("se");
    expect(headingToward({ x: 0, y: 0 }, { x: -1, y: 0 })).toBe("nw");
    expect(headingToward({ x: 0, y: 0 }, { x: 0, y: -1 })).toBe("ne");
    expect(HEADING_VEC.sw).toEqual({ x: 0, y: 1 });
  });

  it("follows NocRoom's own NOC stages", () => {
    for (const upgrades of [[], ["apm_tracing"], ["apm_tracing", "predictive_anomaly_detection"], ["predictive_anomaly_detection"]]) {
      expect(nocStageOf(upgrades)).toBe(nocStage(upgrades));
    }
  });
});

describe("ambient cast", () => {
  it("grows with the company, stays under the cap, and is never staff", () => {
    const small = residentCast({ headcount: 1, upgrades: [], nocStage: "construction" });
    const big = residentCast({ headcount: 20, upgrades: ["a", "b", "c", "d"], nocStage: "full" });
    expect(small.map((m) => m.role)).toEqual(["executive"]);
    expect(big.length).toBeGreaterThan(small.length);
    expect(capCast(big).length).toBeLessThanOrEqual(AMBIENT_CAP);
    for (const m of big) expect(m.id.startsWith("ambient-")).toBe(true);
  });
});

// ---- whole-system guarantees with a scripted stage -----------------------------------------------

// a stage that walks everybody to their target instantly (settled = at the last target sent), or never
class ScriptedMover implements Mover {
  private at = new Map<string, string>();
  constructor(private readonly arrive: boolean) {}
  apply(targets: WalkerTarget[]): void {
    for (const t of targets) if (this.arrive || !this.at.has(t.id)) this.at.set(t.id, this.arrive ? t.nodeId : NODE.entrance);
  }
  status(id: string) {
    const nodeId = this.at.get(id);
    if (!nodeId) return undefined;
    const n = OFFICE_GRAPH.nodes.get(nodeId)!;
    return { nodeId, x: n.x, y: n.y, seated: Boolean(n.seat), settled: this.arrive };
  }
}

function calmWorld(n: number, crisis = { p1: 0, p2: 0, p3: 0, redAlert: false }): WorldInput {
  const engs = Array.from({ length: n }, (_, i) => ({
    id: `e${i}`,
    assigned_service_id: i < DESK_ORDER.length ? DESK_ORDER[i] : null,
    on_call_status: "on_duty" as const,
    hired_at_tick: i,
  }));
  const plan = planTargets(engs, new Set());
  const engineers: EngineerInput[] = plan.map((p) => ({
    id: p.id,
    baseline: { nodeId: p.nodeId, place: p.place, serviceId: p.serviceId },
    onCall: "on_duty",
    stamina: 60,
    stress: 30,
    level: 2,
    alarm: false,
    fresh: false,
  }));
  return { engineers, crisis, headcount: n, upgrades: ["apm_tracing"], nocStage: "operational", reduced: false, bands: new Set(WALKER_BANDS), crisisPoint: { x: 2, y: 3 } };
}

describe("every task ends", () => {
  it("abandons a walk that never arrives and leaks no reservation", () => {
    const book = new ReservationBook();
    const sim = new LifeSim({ book, seed: 5 });
    const mover = new ScriptedMover(false);
    let now = 1_000_000;
    let aborted = 0;
    for (let t = 0; t < 300_000; t += TICK_MS) {
      now += TICK_MS;
      const out = sim.tick(now, calmWorld(6), mover);
      mover.apply(out.targets);
      for (const a of sim.allActors()) {
        if (a.run) expect(now - a.run.startedAt).toBeLessThanOrEqual(MAX_RUN_MS);
      }
      aborted = Math.max(aborted, sim.allActors().filter((a) => a.run && a.run.index === 0).length);
      // every held key belongs to a person's post or to the run they are on
      for (const [key, owner] of book.entries()) {
        const a = sim.actor(owner);
        expect(a, `${key} held by a ghost`).toBeDefined();
        expect([...a!.homeClaims, ...(a!.run?.claims ?? []), ...a!.parked]).toContain(key);
      }
    }
    expect(aborted).toBeGreaterThan(0);
  });

  it("gives every planned run a deadline, every hold a duration, every meeting a gathering deadline", () => {
    const sim = new LifeSim({ seed: 9 });
    const mover = new ScriptedMover(true);
    let now = 5_000;
    const seen = new Set<string>();
    for (let t = 0; t < 240_000; t += TICK_MS) {
      now += TICK_MS;
      const out = sim.tick(now, calmWorld(8), mover);
      mover.apply(out.targets);
      for (const a of sim.allActors()) {
        const run = a.run;
        if (!run || seen.has(`${a.id}:${run.startedAt}`)) continue;
        seen.add(`${a.id}:${run.startedAt}`);
        expect(run.deadline - run.startedAt).toBeLessThanOrEqual(MAX_RUN_MS);
        for (const step of run.steps) {
          if (step.kind === "do") expect(Number.isFinite(step.ms) && step.ms > 0).toBe(true);
          if (step.kind === "meet") {
            const ix = sim.interactions.get(step.interactionId);
            if (ix) expect(Number.isFinite(ix.gatherDeadline) && ix.durationMs > 0).toBe(true);
          }
        }
      }
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(TASKS.every((task) => task.cooldownMs[0] > 0)).toBe(true);
  });

  it("releases the coffee machine and the chat spot when the alarm interrupts a coffee chat", () => {
    const book = new ReservationBook();
    const sim = new LifeSim({ book, seed: 11 });
    const mover = new ScriptedMover(true);
    let now = 10_000;
    const step = (world: WorldInput) => {
      now += TICK_MS;
      const out = sim.tick(now, world, mover);
      mover.apply(out.targets);
    };
    for (let i = 0; i < 60; i++) step(calmWorld(4));
    const coffeeChat = TASKS.find((t) => t.id === "coffee-chat")!;
    const host = sim.actors().find((a) => a.kind === "engineer" && sim.isFree(a))!;
    expect(coffeeChat.plan(sim, host)).toBe(true);
    for (let i = 0; i < 20; i++) step(calmWorld(4));
    const ix = [...sim.interactions.values()].find((x) => x.kind === "chat")!;
    expect(ix.phase).toBe("active");
    expect(book.holder(spotKey(NODE.loungeCoffee))).toBe(host.id);
    expect(book.holder(OBJECT.espresso)).toBe(host.id);
    const p1 = calmWorld(4, { p1: 1, p2: 0, p3: 0, redAlert: false });
    for (let t = 0; t < REACTION_MS[1] + 2600 + 3 * TICK_MS; t += TICK_MS) step(p1);
    expect(ix.phase).toBe("ended");
    expect(book.holder(spotKey(NODE.loungeCoffee))).toBeUndefined();
    expect(book.holder(spotKey(LIVE.loungeChat))).toBeUndefined();
    expect(book.holder(OBJECT.espresso)).toBeUndefined();
    for (const a of sim.actors()) expect(a.run?.secondary ?? false).toBe(false);
  });

  it("keeps everybody at their post under reduced motion", () => {
    const sim = new LifeSim({ seed: 2 });
    const mover = new ScriptedMover(true);
    const world = { ...calmWorld(5), reduced: true };
    let now = 0;
    const first = new Map<string, string>();
    for (let t = 0; t < 120_000; t += TICK_MS) {
      now += TICK_MS;
      const out = sim.tick(now, world, mover);
      mover.apply(out.targets);
      for (const target of out.targets) {
        const a = sim.actor(target.id)!;
        if (!first.has(a.id)) first.set(a.id, target.nodeId);
        // engineers at their planned post, residents at their post (a cafe guest on their seat), nobody moving
        expect(target.nodeId).toBe(a.kind === "engineer" ? a.eng!.baseline.nodeId : (a.home ?? first.get(a.id)));
        expect(target.nodeId).toBe(first.get(a.id));
        expect(a.run).toBeNull();
        expect(a.transient).toBe(false);
      }
    }
  });
});
