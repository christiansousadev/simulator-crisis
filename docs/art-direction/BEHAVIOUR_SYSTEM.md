# Living Office — Behaviour System

Source: `frontend/src/components/office/behaviour/`. Tests: `behaviour/lifeSim.test.ts` (headless
10-minute simulations), `behaviour/behaviour.test.ts`, `behaviour/livingOfficeView.test.tsx`,
`rosterStage.test.ts`, `waypointGraph.test.ts`. Sample timeline:
`audits/reports/visual-polish-and-living-office/behaviour-timeline.txt`.

The behaviour system makes the office worth watching: people take coffee, chat, help each other at
their desks, hold standups, play ping-pong and board games, executives discuss metrics and receive
visitors, operators watch the NOC wall, a technician services the racks — and all of it reacts to the
real incidents. **It is visual only.** It reads telemetry and never writes to the store, the economy
or the simulation; nothing it decides has a cost, a bonus or a penalty.

## 1. Architecture

```
useGameStore (telemetry, authoritative)
  └─ RosterDirector (React, renders nothing)          mounts the driver, steps it on roster/incident changes
       └─ behaviour/officeLife.ts  OfficeLifeDriver   ticks every 200 ms on a JS timer (keeps living when paused)
            readWorld()        telemetry -> WorldInput (roster plan, alarms, crisis signal, company size)
            LifeSim.tick()     pure + deterministic for a seed -> one WalkerTarget + one BehaviourEntry per person
            ├─ rosterChoreographer.sync(targets)      walking: graph hops, painter bands, doors, avoidance
            └─ useBehaviourStage {entries}            what each person does at the spot (pose, carried props)
RosterWalkers(band) -> PathfindingEmployee (engineers) | AmbientPerson (ambient cast) -> OfficeWorker -> animator
```

* `LifeSim` gets the clock, the world and the stage's status (`Mover.status(id)`: node, settled) and
  returns targets and poses. No React, no timers, no randomness outside its seeded `Rng`.
* The **walking stage** (`rosterStage.ts`) is shared by engineers and the ambient cast, so doorway
  gaps, right of way and personal space work between everybody.
* **Reduced motion:** nobody wanders; everybody is placed at their post; visitors and technicians
  do not come.

## 2. Hierarchical state per person

| Level | What | Source |
| --- | --- | --- |
| Routine | `arriving`, `working`, `pinned` (own service alarmed), `responding` (sent to the rack), `resting`, `ambient` | telemetry via `rosterPlan.planTargets` (authoritative) |
| Task (run) | one task from the library, or the routine's default (work at the desk, rest, the post) | utility selector |
| Step | `go` (walk to a node), `do` (hold a pose for N ms), `meet` (take part in an interaction), `leave` | the task's plan |

A change of routine always wins (a responder drops whatever they were doing; an engineer whose
service is alarmed is pinned to the desk and never recruited). Every run has a hard deadline
(`MAX_RUN_MS`, 4 min), every walk a budget (path length / pace + slack), every hold a duration and
every meeting a gathering deadline, so **nobody can get stuck in a task or an animation**.

## 3. Visual traits (`traits.ts`)

Derived from the person's id (stable for life) and nudged by telemetry: sociability, organisation,
patience, energy (stamina), focus (level), stress reaction (stress index), break preference (coffee,
cafe, sofa, window, ping-pong) and walk speed (0.9–1.1). They only choose what a person is *seen*
doing and how fast they react; they are never sent anywhere.

## 4. Task library (`tasks.ts`)

Selection: each eligible task (role, routine, crisis phase, cooldown) scores `utility × jitter`; the
best three are tried in order (a plan can fail on reservations); otherwise the routine's default.

| Task | Who | Phases | What |
| --- | --- | --- | --- |
| coffee | engineer | calm/attentive/relief | brew at the breakroom machine, drink, carry the mug back |
| coffee-chat | engineer | calm/relief | one brews, a colleague joins, they chat |
| desk-help / manager-check-in | engineer, executive | calm/attentive/relief | host stands up at their desk and points at the screen, visitor listens |
| standup | engineer | calm/attentive | lead presents at the huddle whiteboard, 1–3 listen |
| pingpong | engineer | calm/relief | both ends of the table, `action="paddle"` |
| window-call | engineer | day | phone call at the east window |
| cafe-visit | engineer, operator | calm/relief | a stool at the cafe bar (chat with the barista when free) |
| noc-visit | engineer, executive | calm/attentive | watch the NOC video wall |
| lounge-chat | resting engineer, cafe guest | day | side by side on a sofa, face to face on the bean bags |
| board-game | cafe guest, resting engineer | calm/relief | the cafe game table |
| exec-metrics | executives | day | standing discussion in the executive suite |
| operator-wall | operator | calm/attentive | points at the video wall |
| exec-watch | executive | critical | watches the NOC wall / takes calls |

Director triggers (the office decides): **war room** (critical: the most senior free engineers
meet at the huddle space, re-convening with breaks), **NOC briefing** (critical, full NOC: operator
briefs executives at the crisis table), **celebration** (relief: led by a responder), **welcome**
(a new hire is greeted at their desk, or in the lounge when they start without one), **visitors**
(walk in, check in, wait; an executive greets them and takes them to the suite; they leave),
**technician** (checks a healthy rack and the vault panel, yields to responders, leaves).

### Adding a task
1. Add the places it needs to `officeGeometry.LIVING_POINTS` (leaf nodes only) and link them in
   `waypointGraph.addLivingOffice`; describe them in `spots.ts` (zone, use, heading, look-at, object).
2. Append a `TaskDef` to `TASKS` (or a trigger to `DIRECTOR_TASKS`): eligibility, cooldown, utility,
   and a plan built with `sim.newRun` / `sim.startRuns` or `startInteraction`.
3. Run `behaviour/lifeSim.test.ts` and `waypointGraph.test.ts` (clearance, leaf rule, reachability).

## 5. Interactions (`lifeSim.ts`, `model.ts`)

An interaction has defined participants, one slot (node) each, a lead, a duration and phases:
`gathering` (arrived members wait, turned toward the meeting) → `active` → `closing` (a short wave)
→ `ended`. Orientation is computed once: in a pair each faces the other; in a group the lead faces
the group and the group faces the lead; seated members keep the seat's heading and turn their head
(`lookAt`). **Turn-taking**: one speaker at a time (`talk`, or `present` / `point-screen` for leads
and desk hosts); everybody else `listen`s (or `think`s in the war room) looking at the speaker;
the lead speaks a little more. It ends naturally after its duration, or for everybody as soon as
fewer than two participants remain (an emergency, a duty change). Talking only exists inside an
active interaction whose members all stand at their slots — never alone.

## 6. Reservations and traffic

* `ReservationBook` (`reservations.ts`): one holder per seat, spot, shared object (espresso machine,
  ping-pong table) and interaction slot; all-or-nothing claims; priorities (a responder pre-empts a
  technician's rack stand). Claims are released when a run ends for any reason; the spot a person
  stands on stays theirs until they walk off. The breakroom wanderers (`WanderingEmployee`) use the
  same book for the machine and the table.
* `rosterStage.ts`: time-slot reservation of corridor points (a gap behind whoever entered a point),
  right of way (responders > crisis movers > others), **no wait longer than `MAX_YIELD_MS`** (they
  squeeze past), **personal space** (a walker passing a corridor point next to somebody standing, or
  meeting somebody head-on, sidesteps up to 0.3 tile, never into furniture), doors and band
  hand-offs as before. Walking routes never cross furniture (`waypointGraph.test.ts`), places people
  stay at are off the corridors, and every spot is reachable from the entrance.

## 7. Crisis states (`crisis.ts`)

| Phase | Trigger (telemetry) | What you see |
| --- | --- | --- |
| calm | nothing open | routines, breaks, chats, games, visitors |
| attentive | a P2/P3 open | fewer, shorter breaks; glances at monitors; faster walking; more desk help |
| critical | a P1 open or red alert | each person reacts after their own delay (0.3–2.5 s: startle, look toward the failing rack), pastimes stop, responders run to the racks, the war room convenes, executives watch the NOC, visitors and the technician leave |
| relief | 45 s after the critical period | some people show relief, a small celebration, gradual return to routines |

## 8. East wing and the ambient cast (`cast.ts`)

The hall continues east through the partition doorway; a corridor along the wing's west side reaches
the executive suite, the NOC (operators' arc, watch spots, crisis table) and the cafe (bar stools,
sofa, bean bags, game table, the barista's post). People there are painted by
`<RosterWalkers band="east" />`, mounted right after `CafeLounge` in `IsometricOffice`.

Ambient people (`data-actor="ambient-<role>"`, ids `ambient-*`) are a separate actor kind: never in
the roster, HR or staff counts, never in the store. Occupancy follows the company: CEO always; a NOC
operator with `apm_tracing`, a second with the full NOC; a cafe guest from 2 hires, the barista from
3, a CFO from 5 hires (or 4 upgrades), a second guest from 6; one visitor and one technician at a
time. Hard cap: `AMBIENT_CAP = 8`.

## 8b. Support games (`../../frontend/src/components/office/supportRoster.ts`)

During an IT support game the cast's staff are the server's support agents (`telemetry.support.agents`), one actor per agent id, seated at the engineering desks by `seat`. `readWorld()` builds `EngineerInput`s from them; each carries an optional `duty` derived only from confirmed server state:

| Confirmed state | Duty | What the person does |
| --- | --- | --- |
| Holding a ticket in `assigned` | `phone` | Seated call: hand on the headset cup, head tilted, irregular nods, free hand noting on the keyboard |
| Holding a ticket being worked (`in_progress`, `waiting_user`) | `listen` | Same seated call posture without the hand at the ear |
| A `solution` task running | typing | Typing the fix at the desk |
| `confirmation_accepted` in the last tick | `relieved` | Leans back, hands behind the head (2.6–3.6 s) |
| `escalated` in the last tick | `talk` | Turns and raises a hand to call a colleague over |
| A `break` task | `breakCoffee` | Walks to the coffee machine first (rest spot preference), drinks, returns |

Holding any work sets `alarm`, so the routine is `pinned` and a pastime in progress is ended. A change of duty key ends a desk pose (`default-work`/`support-duty`) at once but never interrupts a walk already under way. The animation decides nothing: deadlines, energy and results come from the server.

## 9. Known limits

* The boardroom has no walker band (its people are drawn by `BoardRoom`), so meetings use the huddle
  space and the NOC; adding `<RosterWalkers band=…>` inside `BoardRoom` plus spots would enable it.
* The east band is painted after all east-wing furniture: spots there are chosen in front of the
  furniture; a seated NOC operator covers their own chair back.
* `BreakRoom` sinks its sofa cushion for any seated engineer with `place === "lounge"` (also one
  sitting in the cafe).
