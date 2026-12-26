// THE LIVING-OFFICE SIMULATION (visual only). Pure and deterministic for a seed: it is handed the
// clock, a snapshot of the world (from telemetry) and the walking stage's status, and answers with
// one walking target and one pose per person. It never writes to the game store.
//
//   per person   Routine (from telemetry: working / pinned / responding / resting / ambient)
//                  -> Task run chosen by a small utility selector over the task library (tasks.ts)
//                    -> Steps (go / do / meet / leave), each with a deadline
//   shared       ReservationBook (seats, spots, objects), Interactions (participants, slots,
//                orientation, turn-taking, natural ending), CrisisTracker (calm/attentive/critical/relief)
import { GridPoint, RACK_ORDER, rackOrigin } from "../officeGeometry";
import type { WalkerPlace } from "../rosterPlan";
import type { StagePlace, WalkerTarget } from "../rosterStage";
import { Heading, NODE, OFFICE_GRAPH, WALK_SPEED_TILES_PER_S, WaypointGraph, findPath } from "../waypointGraph";
import { AMBIENT_CAP, CastMember, capCast, residentCast } from "./cast";
import { CrisisPhase, CrisisTracker } from "./crisis";
import type { Actor, Interaction, InteractionKind, Member, Run, Step } from "./model";
import { Rng, hashString } from "./random";
import { ReservationBook, objectKey, spotKey } from "./reservations";
import { SPOTS, Spot, headingToward, spotAvailable } from "./spots";
import { DIRECTOR_TASKS, TASKS, TaskDef, defaultRun } from "./tasks";
import { deriveTraits } from "./traits";
import type { BehaviourEntry, Carry, EngineerInput, Mover, Pose, TimelineEvent, WorldInput } from "./types";

// how often the simulation decides (the walking itself runs on the stage's own timers)
export const TICK_MS = 200;
// a run never lasts longer than this, whatever it is
export const MAX_RUN_MS = 240_000;
// the hesitation before a person reacts to the alarm: 0.3 s (jumpy) .. 2.5 s (calm)
export const REACTION_MS: [number, number] = [300, 2500];
export const PRIORITY = { normal: 0, crisis: 5, responder: 10 } as const;

export interface LifeSimOptions {
  graph?: WaypointGraph;
  book?: ReservationBook;
  seed?: number;
  spots?: ReadonlyMap<string, Spot>;
  // record a human-readable timeline (tests, debugging)
  timeline?: boolean;
}

export interface TickResult {
  targets: WalkerTarget[];
  entries: Map<string, BehaviourEntry>;
  targetsChanged: boolean;
  entriesChanged: boolean;
  phase: CrisisPhase;
}

export class LifeSim {
  readonly graph: WaypointGraph;
  readonly book: ReservationBook;
  readonly spots: ReadonlyMap<string, Spot>;
  readonly crisis = new CrisisTracker();
  readonly interactions = new Map<string, Interaction>();
  readonly events: TimelineEvent[] = [];
  now = 0;
  world!: WorldInput;
  mover!: Mover;
  // director-level timers (war room, celebration, visitors, technicians)
  readonly clocks = new Map<string, number>();
  readonly lastResponders = new Set<string>();
  private readonly actorMap = new Map<string, Actor>();
  private readonly rng: Rng;
  private readonly seed: number;
  private readonly recordTimeline: boolean;
  private startedAt: number | null = null;
  private lastTargetsKey = "";
  private lastEntriesKey = "";
  private pathCache = new Map<string, number>();
  private interactionSeq = 0;

  constructor(opts: LifeSimOptions = {}) {
    this.graph = opts.graph ?? OFFICE_GRAPH;
    this.book = opts.book ?? new ReservationBook();
    this.spots = opts.spots ?? SPOTS;
    this.seed = opts.seed ?? 1;
    this.rng = new Rng(this.seed);
    this.recordTimeline = opts.timeline ?? false;
  }

  // ---- queries used by the task library ----

  get phase(): CrisisPhase {
    return this.crisis.phase;
  }

  // ms since this simulation started (ids and schedules use it, so a seed replays identically)
  get elapsed(): number {
    return this.now - (this.startedAt ?? this.now);
  }

  actors(): Actor[] {
    return [...this.actorMap.values()].filter((a) => a.present);
  }

  actor(id: string): Actor | undefined {
    return this.actorMap.get(id);
  }

  random(): Rng {
    return this.rng;
  }

  pos(nodeId: string): GridPoint {
    const n = this.graph.nodes.get(nodeId);
    return n ? { x: n.x, y: n.y } : { x: 0, y: 0 };
  }

  spot(id: string): Spot | undefined {
    return this.spots.get(id);
  }

  spotUsable(id: string, owner?: string): boolean {
    const spot = this.spots.get(id);
    if (spot && !spotAvailable(spot, this.world)) return false;
    if (!spot && !this.graph.nodes.has(id)) return false;
    return this.book.isFree(spotKey(id), owner) && (!spot?.object || this.book.isFree(spot.object, owner));
  }

  freeSpots(use: Spot["uses"][number], owner?: string): Spot[] {
    return [...this.spots.values()].filter((s) => s.uses.includes(use) && !s.isStatic && this.spotUsable(s.id, owner));
  }

  // AVAILABLE TO BE ASKED INTO SOMETHING: present, at rest in a plain routine, not pinned by an alarm
  isFree(a: Actor, minRunMs = 6000): boolean {
    if (!a.present || a.reactAt !== null || a.fresh || !a.arrived) return false;
    if (a.routine === "pinned" || a.routine === "responding" || a.routine === "arriving") return false;
    const run = a.run;
    if (!run) return true;
    if (!run.task.startsWith("default")) return false;
    return this.now - run.startedAt >= minRunMs && this.settledAt(a, a.nodeId);
  }

  settledAt(a: Actor, nodeId: string): boolean {
    const st = this.mover?.status(a.id);
    return Boolean(st && st.settled && st.nodeId === nodeId);
  }

  log(text: string): void {
    if (!this.recordTimeline) return;
    const t = Math.max(0, this.now - (this.startedAt ?? this.now));
    const mm = String(Math.floor(t / 60000)).padStart(2, "0");
    const ss = String(Math.floor((t % 60000) / 1000)).padStart(2, "0");
    this.events.push({ t, text: `${mm}:${ss}  ${text}` });
  }

  pathLength(from: string, to: string): number {
    const key = `${from}>${to}`;
    let len = this.pathCache.get(key);
    if (len === undefined) {
      const path = findPath(this.graph, from, to);
      len = path.length < 2 ? (from === to ? 0 : Infinity) : 0;
      for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
      this.pathCache.set(key, len);
    }
    return len;
  }

  // ---- building runs and interactions (the task library calls these) ----

  newRun(task: string, steps: Step[], opts: { secondary?: boolean; crisis?: boolean; claims?: string[]; carry?: Carry; carryFrom?: number; hurry?: boolean; priority?: number } = {}): Run {
    return {
      task,
      secondary: opts.secondary ?? !task.startsWith("default"),
      crisis: opts.crisis ?? false,
      steps,
      index: -1,
      startedAt: this.now,
      stepStartedAt: this.now,
      deadline: this.now + MAX_RUN_MS,
      goBudget: 0,
      claims: opts.claims ?? [],
      carry: opts.carry ?? {},
      carryFrom: opts.carryFrom ?? 0,
      hurry: opts.hurry ?? false,
      priority: opts.priority ?? PRIORITY.normal,
    };
  }

  // claim keys for the spots a run walks to (seats, standing spots and their objects)
  claimsFor(steps: Step[]): string[] {
    const keys: string[] = [];
    for (const step of steps) {
      if (step.kind !== "go") continue;
      const spot = this.spots.get(step.nodeId);
      if (!spot) continue;
      keys.push(spotKey(spot.id));
      if (spot.object) keys.push(spot.object);
    }
    return keys;
  }

  // START RUNS FOR SEVERAL PEOPLE AT ONCE (an interaction): all claims succeed or nothing starts
  startRuns(assignments: Array<[Actor, Run]>, interaction?: Interaction): boolean {
    const wanted = new Map<string, string>();
    for (const [actor, run] of assignments) {
      const keys = [...new Set([...run.claims, ...this.claimsFor(run.steps)])];
      // a key someone else holds, or one two participants both want, blocks the whole start
      if (keys.some((k) => !this.book.isFree(k, actor.id) || (wanted.has(k) && wanted.get(k) !== actor.id))) return false;
      keys.forEach((k) => wanted.set(k, actor.id));
      run.claims = keys;
    }
    for (const [actor, run] of assignments) {
      this.endRun(actor, "replaced");
      this.book.claimAll(run.claims, actor.id, run.priority);
      // walking off: the spot they were parked on is free again (unless the new run keeps it)
      for (const key of actor.parked) if (!run.claims.includes(key) && !actor.homeClaims.includes(key)) this.book.release(key, actor.id);
      actor.parked = [];
      actor.run = run;
      this.advanceStep(actor);
    }
    if (interaction) {
      this.interactions.set(interaction.id, interaction);
      this.log(`${interaction.kind} starts: ${interaction.members.map((m) => m.actorId).join(" + ")}`);
    }
    return true;
  }

  makeInteraction(kind: InteractionKind, slots: Array<{ actor: Actor; nodeId: string; lead?: boolean; screen?: GridPoint }>, durationMs: number, gatherMs = 60_000): Interaction {
    const members: Member[] = slots.map((s) => {
      const spot = this.spots.get(s.nodeId);
      return {
        actorId: s.actor.id,
        nodeId: s.nodeId,
        lead: Boolean(s.lead),
        pos: this.pos(s.nodeId),
        heading: spot?.heading ?? "se",
        seat: Boolean(spot?.seat ?? this.graph.nodes.get(s.nodeId)?.seat),
        lounging: Boolean(spot?.lounging),
        focus: { x: 0, y: 0 },
        screen: s.screen,
      };
    });
    // ORIENTATION: in a pair everyone faces the other; in a group the lead faces the group and the
    // group faces the lead. Seated people keep the seat's heading and turn their head instead.
    const centroid = (list: Member[]) => ({
      x: list.reduce((t, m) => t + m.pos.x, 0) / list.length,
      y: list.reduce((t, m) => t + m.pos.y, 0) / list.length,
    });
    const lead = members.find((m) => m.lead) ?? members[0];
    for (const m of members) {
      const others = members.filter((o) => o !== m);
      m.focus = members.length === 2 ? others[0].pos : m === lead ? centroid(others) : lead.pos;
      if (kind === "pingpong" || m.seat) continue;
      m.heading = headingToward(m.pos, m.focus, m.heading);
    }
    return {
      id: `ix-${++this.interactionSeq}`,
      kind,
      members,
      phase: "gathering",
      createdAt: this.now,
      gatherDeadline: this.now + gatherMs,
      durationMs,
      activeAt: 0,
      endsAt: 0,
      closingUntil: 0,
      speaker: Math.max(0, members.indexOf(lead)),
      nextTurnAt: 0,
    };
  }

  // ---- the tick ----

  tick(now: number, world: WorldInput, mover: Mover): TickResult {
    this.now = now;
    this.world = world;
    this.mover = mover;
    if (this.startedAt === null) this.startedAt = now;

    const change = this.crisis.update(world.crisis, now);
    if (change.changed) this.onPhaseChange(change.previous, change.phase);

    this.syncEngineers(world.engineers);
    this.syncCast();

    const actors = [...this.actorMap.values()].sort((a, b) => a.id.localeCompare(b.id));
    for (const a of actors) this.updateActor(a);
    this.updateInteractions();
    if (!world.reduced) for (const task of DIRECTOR_TASKS) task(this);
    // anybody left without a run (a recruit whose interaction fell through) gets their default
    for (const a of actors) if (a.present && !a.run && !world.reduced) this.startDefault(a);

    return this.output();
  }

  reset(): void {
    for (const a of this.actorMap.values()) this.book.releaseAll(a.id);
    this.actorMap.clear();
    this.interactions.clear();
    this.crisis.reset();
    this.clocks.clear();
    this.lastResponders.clear();
    this.lastTargetsKey = "";
    this.lastEntriesKey = "";
    this.startedAt = null;
    this.interactionSeq = 0;
    this.pathCache.clear();
  }

  // ---- roster and cast ----

  private makeActor(id: string, kind: Actor["kind"], role: Actor["role"], nodeId: string, place: StagePlace, opts: Partial<Actor> = {}): Actor {
    return {
      id,
      kind,
      role,
      traits: deriveTraits(id),
      rng: new Rng(hashString(id) ^ this.seed),
      present: true,
      routine: kind === "engineer" ? "working" : "ambient",
      home: nodeId,
      nodeId,
      place,
      run: null,
      // people already in the office do their own thing a little later, not all at the same tick
      nextDecisionAt: this.now + 3000 + (hashString(`${id}:first`) % 9000),
      cooldowns: new Map(),
      reactAt: null,
      reactKind: "alarm",
      fresh: false,
      arrived: true,
      transient: false,
      spawnedAt: this.now,
      homeClaims: [],
      parked: [],
      ...opts,
    };
  }

  private syncEngineers(engineers: readonly EngineerInput[]): void {
    const wanted = new Set(engineers.map((e) => e.id));
    for (const a of this.actorMap.values()) {
      if (a.kind === "engineer" && !wanted.has(a.id)) this.removeActor(a, "left the roster");
    }
    for (const eng of engineers) {
      let a = this.actorMap.get(eng.id);
      if (!a) {
        a = this.makeActor(eng.id, "engineer", "engineer", eng.baseline.nodeId, eng.baseline.place, {
          fresh: eng.fresh,
          arrived: !eng.fresh,
        });
        this.actorMap.set(eng.id, a);
        a.routine = this.routineOf(a, eng);
        this.refreshHomeClaims(a);
        if (eng.fresh) this.log(`${eng.id} walks in through reception (new hire)`);
      }
      const dutyChanged = (a.eng?.duty?.key ?? null) !== (eng.duty?.key ?? null);
      a.eng = eng;
      a.traits = deriveTraits(eng.id, { stamina: eng.stamina, stress: eng.stress, level: eng.level });
      // confirmed support work changed: drop the current desk pose (never a walk already under way)
      if (dutyChanged && a.run && (a.run.task === "default-work" || a.run.task === "support-duty")) {
        this.endRun(a, "support duty changed");
      }
      const routine = this.routineOf(a, eng);
      // a resting engineer picks their own spot: the plan's lounge slot does not move them
      const baselineMoved = a.home !== eng.baseline.nodeId && routine !== "resting";
      if (routine === "resting") a.home = eng.baseline.nodeId;
      if (routine !== a.routine || baselineMoved) {
        const was = a.routine;
        a.routine = routine;
        a.home = eng.baseline.nodeId;
        this.refreshHomeClaims(a);
        if (routine === "responding") this.lastResponders.add(a.id);
        // a change of duty always wins over whatever the person was doing
        if (a.run && !(routine === "pinned" && a.run.task === "default-work") && !(was === "arriving")) {
          this.endRun(a, `duty: ${was} -> ${routine}`);
        }
        if (was !== routine && was !== "arriving") this.log(`${a.id} ${routine === "responding" ? "is dispatched to the rack" : `is now ${routine}`}`);
      }
    }
  }

  private routineOf(a: Actor, eng: EngineerInput): Actor["routine"] {
    if (!a.arrived) return "arriving";
    if (eng.baseline.place === "server") return "responding";
    if (eng.baseline.place === "lounge") return "resting";
    if (eng.alarm) return "pinned";
    return "working";
  }

  // PERMANENT CLAIMS: an engineer's own seat; a responder takes the rack stand (pre-empting anyone)
  private refreshHomeClaims(a: Actor): void {
    for (const key of a.homeClaims) this.book.release(key, a.id);
    a.homeClaims = [];
    if (!a.home) return;
    const key = spotKey(a.home);
    if (a.routine === "responding") {
      const evicted = this.book.preempt(key, a.id, PRIORITY.responder);
      if (evicted) {
        const other = this.actorMap.get(evicted);
        if (other) {
          this.log(`${evicted} yields ${a.home} to ${a.id}`);
          this.endRun(other, "yielded to a responder");
        }
      }
      a.homeClaims = [key];
    } else if (a.kind === "ambient" || a.routine === "working" || a.routine === "pinned") {
      if (this.book.claim(key, a.id, a.kind === "engineer" ? PRIORITY.crisis : PRIORITY.normal)) a.homeClaims = [key];
    }
  }

  private syncCast(): void {
    const w = this.world;
    const input = { headcount: w.headcount, upgrades: w.upgrades, nocStage: w.nocStage };
    const transients = [...this.actorMap.values()].filter((a) => a.kind === "ambient" && a.transient && a.present);
    const resident = capCast(residentCast(input), Math.max(0, (w.ambientCap ?? AMBIENT_CAP) - transients.length));
    const wanted = new Map(resident.map((m) => [m.id, m]));
    for (const a of this.actorMap.values()) {
      if (a.kind !== "ambient" || a.transient) continue;
      if (!wanted.has(a.id) && a.present && a.run?.task !== "leave") this.sendAway(a);
    }
    const settledOnce = this.startedAt !== null && this.now - this.startedAt > 1000;
    for (const m of resident) {
      const existing = this.actorMap.get(m.id);
      if (existing?.present) continue;
      this.spawnAmbient(m, settledOnce && !w.reduced);
    }
  }

  spawnAmbient(m: CastMember, walkIn: boolean, startNode?: string): Actor | null {
    const home = startNode ?? m.home ?? this.pickPatronSpot(m.id);
    if (!home) return null;
    const homeSpot = this.spots.get(home);
    // the barista's post has no walkway: they are simply at work when the cafe opens
    const fresh = walkIn && !homeSpot?.isStatic;
    const a = this.makeActor(m.id, "ambient", m.role, home, "ambient", { transient: m.transient, fresh, arrived: !fresh });
    a.home = m.home;
    this.actorMap.set(m.id, a);
    if (m.home) this.refreshHomeClaims(a);
    this.log(`${m.id} (${m.role}) ${fresh ? "arrives through reception" : "is in"} ${homeSpot ? homeSpot.zone : ""}`.trim());
    return a;
  }

  pickPatronSpot(owner: string): string | null {
    const options = [...this.freeSpots("stool", owner), ...this.freeSpots("sofa", owner), ...this.freeSpots("beanbag", owner)];
    return options.length ? options[hashString(`${owner}:${Math.floor(this.elapsed / 1000)}`) % options.length].id : null;
  }

  sendAway(a: Actor): void {
    if (a.home && this.spots.get(a.home)?.isStatic) {
      this.removeActor(a, "closes up");
      return;
    }
    const steps: Step[] = [{ kind: "go", nodeId: NODE.entrance, place: "ambient" }, { kind: "leave" }];
    const run = this.newRun("leave", steps, { secondary: false });
    this.endRun(a, "leaving");
    for (const key of a.homeClaims) this.book.release(key, a.id);
    a.homeClaims = [];
    a.run = run;
    this.advanceStep(a);
    this.log(`${a.id} heads out`);
  }

  private removeActor(a: Actor, why: string): void {
    this.endRun(a, why);
    this.book.releaseAll(a.id);
    a.homeClaims = [];
    a.present = false;
    this.actorMap.delete(a.id);
    this.log(`${a.id} ${why}`);
  }

  // ---- per-person update ----

  private updateActor(a: Actor): void {
    if (!a.present) return;
    const w = this.world;
    if (w.reduced) {
      // reduced motion: nobody wanders; everyone is at their post and transient visitors stay away
      if (a.run) this.endRun(a, "reduced motion");
      if (a.transient) {
        this.removeActor(a, "left (reduced motion)");
        return;
      }
      a.nodeId = a.kind === "engineer" ? (a.eng?.baseline.nodeId ?? a.nodeId) : (a.home ?? a.nodeId);
      a.place = a.kind === "engineer" ? (a.eng?.baseline.place ?? "desk") : "ambient";
      a.fresh = false;
      a.arrived = true;
      return;
    }

    // a new hire walks in to their desk before anything else
    if (a.kind === "engineer" && !a.arrived) {
      a.nodeId = a.eng!.baseline.nodeId;
      a.place = a.eng!.baseline.place;
      if (this.settledAt(a, a.nodeId)) {
        a.arrived = true;
        a.fresh = false;
        a.routine = this.routineOf(a, a.eng!);
        this.refreshHomeClaims(a);
        this.clocks.set(`welcome:${a.id}`, this.now);
        this.log(`${a.id} reaches ${a.routine === "resting" ? "the lounge (no free desk yet)" : "their desk"}`);
      }
      return;
    }
    if (a.kind === "ambient" && a.fresh) {
      if (this.settledAt(a, a.nodeId)) {
        a.fresh = false;
        a.arrived = true;
      } else if (!a.run) {
        return;
      }
    }

    // the alarm (or the relief) reaches this person
    if (a.reactAt !== null && this.now >= a.reactAt) {
      a.reactAt = null;
      if (!a.run || !a.run.crisis) this.startReaction(a);
    }

    if (a.run) this.advance(a);
    if (!a.present) return;
    if (!a.run && this.now >= a.nextDecisionAt) this.decide(a);
    if (!a.run) this.startDefault(a);
  }

  private startReaction(a: Actor): void {
    const alarm = a.reactKind === "alarm";
    if (a.routine === "responding" || a.routine === "pinned") return;
    const look = this.world.crisisPoint ?? undefined;
    const pose: Pose = alarm
      ? { task: "react-alarm", activity: "think", alarmed: true, lookAt: look, typing: false }
      : { task: "react-relief", activity: "relieved" };
    const ms = alarm ? 1200 + a.rng.range(0, 900) : 2000 + a.rng.range(0, 1500);
    const run = this.newRun(alarm ? "react-alarm" : "react-relief", [{ kind: "do", ms, pose }], { secondary: false, crisis: alarm, priority: PRIORITY.crisis });
    // somebody on the way to a spot keeps going there while reacting: it stays theirs
    const dest = this.spots.get(a.nodeId);
    const keys = dest ? [spotKey(dest.id), ...(dest.object ? [dest.object] : [])] : [];
    this.endRun(a, alarm ? "the alarm" : "relief");
    if (keys.length && this.book.claimAll(keys, a.id, PRIORITY.crisis)) run.claims = keys;
    a.run = run;
    this.advanceStep(a);
  }

  private decide(a: Actor): void {
    const candidates: Array<{ def: TaskDef; score: number }> = [];
    // a confirmed support coffee break is exactly that: no other pastime replaces it
    const confirmedBreak = Boolean(a.eng?.duty?.breakCoffee);
    for (const def of TASKS) {
      if (confirmedBreak) break;
      if (!def.roles.includes(a.role)) continue;
      if (!def.routines.includes(a.routine)) continue;
      if (!def.phases.includes(this.phase)) continue;
      if ((a.cooldowns.get(def.id) ?? 0) > this.now) continue;
      const u = def.utility(this, a);
      if (u <= 0) continue;
      candidates.push({ def, score: u * (0.7 + a.rng.next() * 0.6) });
    }
    candidates.sort((x, y) => y.score - x.score);
    for (const { def } of candidates.slice(0, 3)) {
      if (def.plan(this, a)) {
        a.cooldowns.set(def.id, this.now + a.rng.range(def.cooldownMs[0], def.cooldownMs[1]));
        return;
      }
    }
    // nothing appealing: keep at the routine and look again a bit later
    a.nextDecisionAt = this.now + 4000 + a.rng.range(0, 6000);
  }

  startDefault(a: Actor): void {
    const run = defaultRun(this, a);
    if (!run) {
      a.nextDecisionAt = this.now + 3000;
      return;
    }
    if (!this.startRuns([[a, run]])) {
      // somebody holds the spot: try again shortly (never wait forever, never double-book)
      a.nextDecisionAt = this.now + 2000;
      return;
    }
  }

  private advance(a: Actor): void {
    for (let guard = 0; guard < 6 && a.run; guard++) {
      const run = a.run;
      if (this.now > run.deadline) {
        this.log(`${a.id} gives up on ${run.task} (timeout)`);
        this.endRun(a, "timeout");
        return;
      }
      const step = run.steps[run.index];
      if (!step) {
        this.finishRun(a);
        return;
      }
      if (step.kind === "go") {
        a.nodeId = step.nodeId;
        a.place = step.place;
        if (this.settledAt(a, step.nodeId)) {
          this.nextStep(a);
          continue;
        }
        if (this.now - run.stepStartedAt > run.goBudget) {
          this.log(`${a.id} could not reach ${step.nodeId} in time: re-planning`);
          this.endRun(a, "stuck");
        }
        return;
      }
      if (step.kind === "do") {
        if (this.now - run.stepStartedAt >= step.ms) {
          this.nextStep(a);
          continue;
        }
        return;
      }
      if (step.kind === "meet") {
        const ix = this.interactions.get(step.interactionId);
        if (!ix || ix.phase === "ended") {
          this.nextStep(a);
          continue;
        }
        return;
      }
      // leave
      this.removeActor(a, "left the building");
      return;
    }
  }

  private nextStep(a: Actor): void {
    a.run!.index++;
    this.advanceStep(a, false);
  }

  // ENTER THE CURRENT STEP (index -1 = the run is new)
  private advanceStep(a: Actor, fromStart = true): void {
    const run = a.run!;
    if (fromStart && run.index < 0) run.index = 0;
    run.stepStartedAt = this.now;
    const step = run.steps[run.index];
    if (step?.kind === "go") {
      // somebody not on stage yet walks in from the entrance (or appears at the spot)
      const from = this.mover?.status(a.id)?.nodeId ?? (a.fresh ? NODE.entrance : a.nodeId);
      const len = this.pathLength(from, step.nodeId);
      const speed = WALK_SPEED_TILES_PER_S * 0.85 * a.traits.walkSpeed;
      // walk time + doorway/queue slack + a check-in at reception for anyone walking in
      run.goBudget = (Number.isFinite(len) ? (len / speed) * 1000 : 0) + 9000 + (a.fresh ? 6000 : 0);
      a.nodeId = step.nodeId;
      a.place = step.place;
    }
  }

  private finishRun(a: Actor): void {
    const run = a.run!;
    this.releaseRun(a, run);
    a.run = null;
    if (!run.task.startsWith("default") && run.task !== "respond") a.nextDecisionAt = this.now + 1500 + a.rng.range(0, 2500);
  }

  endRun(a: Actor, why: string): void {
    const run = a.run;
    if (!run) return;
    this.releaseRun(a, run);
    a.run = null;
    a.nextDecisionAt = Math.min(a.nextDecisionAt, this.now + 1000);
    // an interrupted interaction ends for everybody (handled in updateInteractions)
    if (why !== "replaced" && why !== "duty" && !run.task.startsWith("default") && run.task !== "respond") this.log(`${a.id} stops ${run.task} (${why})`);
  }

  private releaseRun(a: Actor, run: Run): void {
    // the spot (and its object) under a person who stays put remains theirs until they walk off
    const st = this.mover?.status(a.id);
    const here = st?.settled ? this.spots.get(st.nodeId) : undefined;
    const keep = here ? [spotKey(here.id), ...(here.object ? [here.object] : [])] : [];
    for (const key of run.claims) {
      if (a.homeClaims.includes(key)) continue;
      if (keep.includes(key)) {
        if (!a.parked.includes(key)) a.parked.push(key);
        continue;
      }
      this.book.release(key, a.id);
    }
  }

  // ---- interactions ----

  private memberActive(ix: Interaction, m: Member): boolean {
    const a = this.actorMap.get(m.actorId);
    if (!a?.present || !a.run) return false;
    return a.run.steps.some((s, i) => i >= a.run!.index && s.kind === "meet" && s.interactionId === ix.id);
  }

  private memberPresent(ix: Interaction, m: Member): boolean {
    const a = this.actorMap.get(m.actorId);
    if (!a?.present || !a.run) return false;
    const step = a.run.steps[a.run.index];
    return step?.kind === "meet" && step.interactionId === ix.id && this.settledAt(a, m.nodeId);
  }

  private updateInteractions(): void {
    for (const ix of this.interactions.values()) {
      if (ix.phase === "ended") {
        this.interactions.delete(ix.id);
        continue;
      }
      const alive = ix.members.filter((m) => this.memberActive(ix, m));
      if (alive.length < 2) {
        this.endInteraction(ix, ix.phase === "gathering" ? "a participant was called away" : "a participant left");
        continue;
      }
      if (ix.phase === "gathering") {
        if (ix.members.every((m) => this.memberPresent(ix, m))) {
          ix.phase = "active";
          ix.activeAt = this.now;
          ix.endsAt = this.now + ix.durationMs;
          ix.nextTurnAt = this.now + 2500 + this.rng.range(0, 1500);
        } else if (this.now > ix.gatherDeadline) {
          this.endInteraction(ix, "not everybody made it");
        }
        continue;
      }
      if (ix.phase === "active") {
        if (this.now >= ix.endsAt) {
          ix.phase = "closing";
          ix.closingUntil = this.now + 1200;
        } else if (this.now >= ix.nextTurnAt) {
          this.nextSpeaker(ix);
        }
        continue;
      }
      if (ix.phase === "closing" && this.now >= ix.closingUntil) this.endInteraction(ix, "done");
    }
  }

  // TURN-TAKING: the lead talks a little more; nobody gets two turns in a row in a group
  private nextSpeaker(ix: Interaction): void {
    const n = ix.members.length;
    const lead = Math.max(0, ix.members.findIndex((m) => m.lead));
    let next = ix.speaker;
    if (n === 2) next = this.rng.chance(0.75) ? 1 - ix.speaker : ix.speaker;
    else if (ix.speaker !== lead && this.rng.chance(0.45)) next = lead;
    else {
      const others = ix.members.map((_, i) => i).filter((i) => i !== ix.speaker);
      next = others[this.rng.int(others.length)];
    }
    ix.speaker = next;
    ix.nextTurnAt = this.now + this.rng.range(2200, 4800) * (ix.members[next].lead ? 1.2 : 1);
  }

  endInteraction(ix: Interaction, reason: string): void {
    if (ix.phase === "ended") return;
    ix.phase = "ended";
    ix.endReason = reason;
    this.log(`${ix.kind} ends (${reason})`);
  }

  // ---- crisis phases ----

  private onPhaseChange(previous: CrisisPhase, phase: CrisisPhase): void {
    this.log(`office goes ${phase}${previous ? ` (was ${previous})` : ""}`);
    if (phase === "critical") {
      this.lastResponders.clear();
      // not everybody at once: each person reacts after their own hesitation
      for (const a of this.actorMap.values()) {
        if (!a.present) continue;
        const k = 1 - a.traits.stressReaction;
        a.reactAt = this.now + REACTION_MS[0] + k * (REACTION_MS[1] - REACTION_MS[0]);
        a.reactKind = "alarm";
      }
      for (const ix of this.interactions.values()) {
        if (!CRISIS_INTERACTIONS.has(ix.kind) && ix.phase !== "ended") ix.durationMs = Math.min(ix.durationMs, 1);
      }
    } else if (phase === "relief") {
      this.clocks.set("celebrate-due", this.now + 2500);
      for (const ix of this.interactions.values()) {
        if (ix.kind === "war-room" || ix.kind === "noc-briefing") this.endInteraction(ix, "the crisis is over");
      }
      for (const a of this.actorMap.values()) {
        if (!a.present || !a.rng.chance(0.55)) continue;
        a.reactAt = this.now + 400 + a.rng.range(0, 3500);
        a.reactKind = "relief";
      }
    }
  }

  // ---- output ----

  private output(): TickResult {
    const targets: WalkerTarget[] = [];
    const entries = new Map<string, BehaviourEntry>();
    const phase = this.phase;
    for (const a of [...this.actorMap.values()].sort((x, y) => x.id.localeCompare(y.id))) {
      if (!a.present) continue;
      const run = a.run;
      const crisisPace = phase === "critical" ? 1.25 : phase === "attentive" ? 1.12 : 1;
      targets.push({
        id: a.id,
        nodeId: a.nodeId,
        place: a.place,
        mug: false,
        fresh: a.fresh,
        kind: a.kind,
        role: a.kind === "ambient" ? a.role : undefined,
        speed: Math.round(a.traits.walkSpeed * crisisPace * 100) / 100,
        hurry: Boolean(run?.hurry),
        priority: a.routine === "responding" ? PRIORITY.responder : (run?.priority ?? PRIORITY.normal),
      });
      entries.set(a.id, { task: run?.task ?? "idle", pose: this.poseFor(a), carry: run && run.index >= run.carryFrom ? run.carry : {} });
    }
    const targetsKey = JSON.stringify(targets);
    const entriesKey = JSON.stringify([...entries]);
    const targetsChanged = targetsKey !== this.lastTargetsKey;
    const entriesChanged = entriesKey !== this.lastEntriesKey;
    this.lastTargetsKey = targetsKey;
    this.lastEntriesKey = entriesKey;
    return { targets, entries, targetsChanged, entriesChanged, phase };
  }

  // WHAT THE PERSON LOOKS LIKE THEY ARE DOING (only once they stand at the step's spot)
  poseFor(a: Actor): Pose | null {
    const run = a.run;
    if (!run) return null;
    const step = run.steps[run.index];
    if (!step) return null;
    if (step.kind === "do") {
      const prev = run.steps.slice(0, run.index).reverse().find((s) => s.kind === "go");
      if (prev && prev.kind === "go" && !this.settledAt(a, prev.nodeId)) return null;
      return step.pose;
    }
    if (step.kind !== "meet") return null;
    const ix = this.interactions.get(step.interactionId);
    if (!ix || ix.phase === "ended") return null;
    const me = ix.members.find((m) => m.actorId === a.id);
    if (!me || !this.settledAt(a, me.nodeId)) return null;
    return interactionPose(ix, me, this.now);
  }

  // ---- helpers for tests ----

  allActors(): Actor[] {
    return [...this.actorMap.values()];
  }
}

// kinds that belong to the crisis response (the alarm does not cut them short)
export const CRISIS_INTERACTIONS: ReadonlySet<InteractionKind> = new Set<InteractionKind>(["war-room", "noc-briefing"]);
// kinds where people talk in turns
const TALKING: ReadonlySet<InteractionKind> = new Set<InteractionKind>([
  "chat", "lounge-chat", "desk-help", "standup", "war-room", "greet", "welcome", "exec-metrics", "visitor-meeting", "noc-briefing", "barista-chat",
]);

// THE POSE OF ONE MEMBER OF AN INTERACTION RIGHT NOW: gathering = waiting turned toward the meeting;
// active = the speaker talks (or presents / points at the screen), the others listen and look at the
// speaker; closing = a short wave goodbye. Seated members keep the seat's heading and turn their head.
export function interactionPose(ix: Interaction, me: Member, now: number): Pose {
  const task = `ix:${ix.kind}`;
  const base: Pose = { task, interaction: ix.id, heading: me.heading, lounging: me.seat ? me.lounging : undefined, typing: me.seat ? false : undefined };
  const free = !me.seat;
  if (ix.phase === "gathering") return { ...base, activity: free ? "wait" : undefined, lookAt: me.focus };
  const others = ix.members.filter((m) => m !== me);
  const speaker = ix.members[ix.speaker] ?? ix.members[0];
  const speaking = speaker === me;
  const lookAtSpeaker = speaking ? (others[0] ? (others.length === 1 ? others[0].pos : me.focus) : me.focus) : speaker.pos;
  if (ix.phase === "closing") {
    if (!TALKING.has(ix.kind)) return { ...base, lookAt: me.focus };
    return { ...base, activity: free ? "greet" : undefined, lookAt: me.focus };
  }
  const elapsed = now - ix.activeAt;
  switch (ix.kind) {
    case "pingpong":
      return { ...base, action: "paddle", lookAt: me.focus };
    case "celebrate":
      return elapsed < ix.durationMs * 0.55
        ? { ...base, activity: "clap", lookAt: me.focus }
        : { ...base, cheering: me.lead || elapsed % 2000 < 1000, activity: "relieved", lookAt: me.focus };
    case "board-game":
      return { ...base, lookAt: speaking ? me.focus : speaker.pos, gestures: ["look", "scratch"] };
    default:
      break;
  }
  if ((ix.kind === "greet" || ix.kind === "welcome") && elapsed < 2500) return { ...base, activity: free ? "greet" : undefined, lookAt: me.focus };
  if (!free) return { ...base, lookAt: lookAtSpeaker };
  if (speaking) {
    if (me.screen && (ix.kind === "desk-help" || ix.kind === "noc-briefing" || ix.kind === "war-room")) {
      return { ...base, activity: "point-screen", lookAt: me.screen };
    }
    const lead = me.lead && (ix.kind === "standup" || ix.kind === "war-room");
    return { ...base, activity: lead ? "present" : "talk", lookAt: lookAtSpeaker };
  }
  const thinking = ix.kind === "war-room" && (now - ix.activeAt + me.pos.x * 1000) % 9000 < 2500;
  return { ...base, activity: thinking ? "think" : "listen", lookAt: lookAtSpeaker };
}

// the world point of a rack (for the alarm look) -- exported for the driver
export function rackPoint(serviceId: string): GridPoint | null {
  const i = (RACK_ORDER as readonly string[]).indexOf(serviceId);
  if (i < 0) return null;
  const o = rackOrigin(i);
  return { x: o.x + 0.27, y: o.y + 0.27 };
}

export type { WalkerPlace, Heading };
export { objectKey };
