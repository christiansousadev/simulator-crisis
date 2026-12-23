# IncidentZero — IT Support & Operations Simulator

> [Game audits](./audits/reports/implementacoes/README.md) · [Screenshot gallery](./docs/screenshots/README.md) · The playable build includes all ten support and operations games — **Help Desk**, **Field Support**, **Technical Investigation**, **Night Shift**, **IT Management**, **Internet Provider**, **Support Company**, **Crisis Room**, **Against the Clock** and **Survival** — the IT career from intern to CTO, the daily challenge, the Support Academy lessons, the six-mission campaign, sandbox and custom scenarios.

![IncidentZero Logo](./frontend/public/shield-alert.svg)

[![CI](https://github.com/christiansousadev/simulator-crisis/actions/workflows/ci.yml/badge.svg)](https://github.com/christiansousadev/simulator-crisis/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Frontend](https://img.shields.io/badge/frontend-React%2018%20%7C%20TypeScript%20%7C%20Vite-3178c6.svg)](./frontend)
[![Backend](https://img.shields.io/badge/backend-FastAPI%20%7C%20Python%203.12-009688.svg)](./backend)

**Language:** 🇺🇸 **English** (default) · [🇧🇷 Português](./README.pt-BR.md)

> **"Silence the alarms. Defend the SLA. Survive the audit."**

You run infrastructure for a technology company in real time. When the first alert arrives, find the failing service, decide how to respond and explain the impact. Every hour of downtime affects your budget, reputation and team.

The server room comes equipped with five fixed racks. Select a rack to inspect telemetry, investigate logs and run a mitigation.

[How to play](#playing-this-build) · [Setup](#quickstart) · [Screenshots](#screenshots) · [Tests](#testing--quality-assurance)

![Isometric office with five server racks, on-call engineers and service metrics](./docs/screenshots/office-hud.png)

---

## Playing this build

**New Game** opens the game catalog. It lists the games by group: **Help Desk**, **Field Support**, **Technical Investigation** and **Night Shift** under *Service desk*, **IT Management**, **Internet Provider** and **Support Company** under *Operations*, **Crisis Room**, **Against the Clock** and **Survival** under *Crises & challenges*, and **Classic & Free**, which opens the six-mission campaign selector. In the classic selector the target marks the next available mission. Select a lock to inspect its requirements. Choose a difficulty before launching a mission, starting sandbox or designing a scenario with scheduled failures, cash and debt.

| Level | Initial cash | Risk factor |
| --- | ---: | ---: |
| Intern | $320,000 | 0.7× |
| Standard | $250,000 | 1.0× |
| Chaos | $180,000 | 1.4× |

To win in sandbox mode, survive at least 720 hours and reach an SLA of 99% or higher. Risk rises from 65% to 115% of the selected multiplier over the first 15 days. Earn $400 per hour plus $75 at 99.9% SLA or better. The dock shows progress, risk and gross income. Acknowledge your first alert, check the logs, run a mitigation and open the post-mortem in the ledger.

**Local play.** Use the company plate at the foot of the title menu to create or switch profiles. Your browser stores company names and IDs. All profiles on the local server share one active operation. Save before starting another.

**Invite-only play.** Enter the key from the server operator. Each account has its own company, active operation, career and reports. Signing in again ends the previous session for that account. Choose **Sign out** on the title screen to pause and end the session. Closing the tab can leave the clock running.

### Help Desk

One 08:00–16:00 shift (96 ticks of five virtual minutes; about 10 minutes at 1×). Calls, chats and e-mails arrive in the **Queue** at the bottom. Open a ticket to read who is affected and the two deadlines, then:

1. **Triage** — choose category and priority. Triage alone is not a response.
2. **Reply or ask** — a reply or a question counts as the first response. The requester answers five minutes later; the right question reveals the cause (in *Chaos*, also the reach).
3. **Assign and start** — pick someone with the required level (N1, N2, N3). Choose the fix from the category's options; a wrong fix is refused by the requester and the ticket returns with the original deadline. N1 can escalate to N2, N2 to N3.
4. **Watch the confirmation** — the requester confirms five minutes after the work ends.

The **Team** tab shows each person's energy (below 20 a new task takes five more minutes) and offers a 15-minute coffee break that someone else must cover. The **Indicators** tab shows SLA, satisfaction, first response, handling time, first-contact resolution, reopen rate and backlog, always with the sample. The people at the desks act out what the server confirms: a call at the ear, listening, typing the fix, relief after a confirmation, calling a colleague over, a walk to the coffee machine.

| Level | Tickets | Team | To win at 16:00 |
| --- | ---: | --- | --- |
| Intern | 10 | 2 N1 · 1 N2 · 1 N3 | ≥ 7 closed, SLA ≥ 70%, satisfaction ≥ 65, no open P1 (with hints) |
| Standard | 14 | 2 N1 · 1 N2 · 1 N3 | ≥ 11 closed, SLA ≥ 80%, satisfaction ≥ 75, no open P1 |
| Chaos | 18 | 1 N1 · 1 N2 · 1 N3 | ≥ 15 closed, SLA ≥ 85%, satisfaction ≥ 80, no open P1 (reach hidden until asked) |

The game opens paused on a briefing; the clock runs after **Begin shift**. Hiding the tab pauses it. **Esc** offers restart, a new game, abandoning the shift (recorded as abandoned) and the saved games. The result screen explains what happened, how it affected the outcome and what to try next, and can replay the same seed. **Match history** (clock icon) lists every finished support game of the profile.

### Field Support

The same 08:00–16:00 shift, with one N1 and one N2 who fix things in person. Reports are vague (“The reception counter stopped working”): ask what is on the screen to learn which part is needed. Assign a technician who is at base, then **Send with part** — one unit per trip from a small shared shelf. The trip runs on the server: the way there, an inspection on arrival, the repair, a test, the requester's confirmation and the way back. A wrong part comes back unused (the inspection records the clue) while the deadline keeps running. A technician still on the way can be called back. The **Field** tab shows the shelf, lets you order a used part and lists every trip. Racks are P2 and need the N2; at 16:00 every P2 must be closed.

| Level | Tickets | Parts per type | Restock | To win |
| --- | ---: | ---: | ---: | --- |
| Intern | 8 | 3 | 15 min | ≥ 6 closed, SLA ≥ 70%, no open P2 (recommended part shown) |
| Standard | 12 | 2 | 20 min | ≥ 10 closed, SLA ≥ 80%, no open P2 |
| Chaos | 16 | 1 | 30 min | ≥ 13 closed, SLA ≥ 85%, no open P2 |

### Technical Investigation

Waves of five look-alike complaints: four share a cause, one is a local problem. Ask whether it happens on another station, link the shared reports to the wave's investigation, have an N2 or N3 read the change history, metrics or logs, back a cause with one requester clue and one technical reading, and let the N3 run the matching procedure. Each linked person still confirms on their own.

### Night Shift

22:00 to 06:00 with one N1 and one N2 on site and the N3 on call from home. An inherited ticket, the midnight wave of look-alike complaints, a rack visit at 02:00, a sales warning before the 03:30 P1 and a vendor item that can only be handed over. Page the specialist from the **On call** tab (they answer after a wait and take new work for an hour); breaks and visits must leave someone at the desk. After 05:00 write the hand-off: for each pending item, the morning owner, the next action and when to follow up. The morning team walks in at 05:30.

| Level | Tickets | On-site energy | N3 answers in | Pages | SLA |
| --- | ---: | ---: | ---: | ---: | ---: |
| Intern | 10 | 60 | 5 min | 4 | 70% |
| Standard | 12 | 40 | 10 min | 3 | 80% |
| Chaos | 14 | 25 | 15 min | 2 | 85% |

### Against the Clock

08:00–12:00 in four fixed waves (08:00, 08:50, 09:50, 10:50), the same sequence every time you repeat. A wave's cases appear only when it arrives. The **Clock** tab shows the waves, the next one and the score so far; the queue can be sorted by deadline risk, known work time, level or priority. Win with the minimum closures, the minimum SLA and no P1 open. The server settles the score once: P1 120, P2 80, P3 50, P4 30 (half when late), −15 per reopening, plus 10 points per five minutes left when everything is closed.

| Level | Cases per wave | Team | To win |
| --- | ---: | --- | --- |
| Intern | 2 | 2 N1 · 1 N2 · 1 N3 | ≥ 6 closed, SLA ≥ 70% (suggested level shown) |
| Standard | 3 | 1 N1 · 1 N2 · 1 N3 | ≥ 10 closed, SLA ≥ 80% |
| Chaos | 4 | 1 N1 · 1 N2 · 1 N3 | ≥ 14 closed, SLA ≥ 85% |

### Crisis Room

Outages of authentication, payments, the API gateway and notifications arrive during one shift, each with reports from different areas. In the **Crisis** tab give each incident an N2 lead, link the reports to the right outage, read the evidence, back a cause and let the N3 run the fix. Publish *Investigating*, *Identified* and *Mitigating* in order — the panel offers each one only when the record supports it — and watch two healthy checks before the service counts as restored. Operation confidence drops for late first updates and late restores; at zero the crisis is lost.

| Level | Outages | Reports each | Leads | First update | Restore | Confidence |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Intern | 2 | 2 | 2 | 20 min | 150 min | 100 |
| Standard | 3 | 3 | 2 | 15 min | 120 min | 90 |
| Chaos | 4 | 4 | 3 | 10 min | 100 min | 80 |

### Survival

A 24-hour operation that only ends when you retire or collapse. Teams change at 08:00, 16:00 and 00:00; each shift brings four growing waves of desk tickets and one or two outages to coordinate like the Crisis Room. The **Operation** tab has the reserve N2 (one token, one hour of help), the night on-call N3, every stability change with its ticket or outage, and the hand-off to the next team. Between shifts a summary holds the clock: continue, save or retire with the record (500 per complete shift, 10 per ticket in SLA, 50 per crisis restored on time, plus the stability left). More open tickets than the limit (24/20/16) or stability at zero ends the run.

### IT Management

A month of 20 working days running the internal IT with one budget in BRL. The **Management** tab shows the team and its daily wages, training (an N1 or N2 goes to the whiteboard for an hour and is promoted), hiring for the next day, a relief for today, prevention for printers or the ERP, the dispatch policy, the projected cash and the ledger. Each day closes at 16:00 with payroll, morale and a summary; the month brings onboarding waves, the N2 away on day 6, an ERP failure after an update on day 12 and a sector move on day 19. On day 20 the board checks SLA, satisfaction, morale, the cash left, no P1/P2 open and 95% of the tickets closed.

### Support Company

Two months (40 working days) running a managed IT services provider. Start with an accounting office and a supermarket; sign new clients when reputation, team and cash allow (10% fee, starts the next day), deliver each contract's SLA and satisfaction, and offer one service credit when a contract is at risk. Two bad days in a row cancel a contract. Revenue and payroll are daily, all in BRL; the result compares revenue, spending, profit, portfolio and goals.

### Internet Provider

One shift in the operations centre of a fictitious provider: 600 subscribers in three areas behind a shared transit link. In the **Network** tab read a segment (N2/N3), declare the outage on an abnormal reading, link the area's reports, inform them, then send the field crew or choose between the N3 failover and waiting for the provider. Every subscriber-minute without service counts once; a subscriber with a second, local problem still refuses the area fix.

### Daily challenge

One short mission a day from the title menu or the catalog: the server's UTC date picks the game (Help Desk, Technical Investigation, Field Support or Against the Clock), the seed and an extra goal; difficulty is always Standard. The first start is the official attempt; later games are practice. **My results** keeps your attempts, points and winning streak. Daily challenges never change the career.

### Training with unexpected events

Enable **Unexpected events** when choosing a difficulty for a standalone game. In the Help Desk, select who receives a group update. In Field Support, combine two visits or reserve a part. At the Internet Provider, request a reading for the affected region. At the Support Company, offer credit or prioritize the next contact before starting the next day. The team tab shows closures per hour on duty and how many were on time without a reopening.

### Support Academy

Short practice lessons in the catalog's **Support Academy** group, one level each and no career XP: **Triage** (four tickets; the first triage must have the right category and real priority), **Diagnosis** (five complaints in other words — slow ERP, missing orders, payroll, empty reports, a stopped sales app — hide one database problem; in the second round one payroll complaint is a single person's permission) and **Visit** (two visits, each solved on its first trip). A lesson ends as soon as everything is closed.

**Esc → Saved games.** After the first hour, pause an ongoing operation and choose one of three slots per profile or account. Loading a checkpoint leaves the clock paused and keeps your career balance, achievements and cosmetics.

Use the button with three colored dots in the top bar to check tech debt, morale and reputation. At viewport widths of 2160 pixels and above, the top bar shows these values directly.

**Settings** controls graphics quality, panel text size, sparks, camera shake, reduced motion and sound. Characters match their footfalls to distance traveled, turn and gesture as they work. The camera moves to an incident and returns to its previous framing when you close the inspector.

## Screenshots

[Full English and Portuguese gallery](./docs/screenshots/README.md) · [December 22, 2026 validation](./audits/reports/implementacoes/Q01/README.md) · [Menu redesign](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md)

### Help Desk

| The game catalog | The first tickets of the shift |
| --- | --- |
| ![Game catalog with Help Desk and Classic & Free](./docs/screenshots/modos/catalog/catalog.png) | ![Queue with two tickets of different impact and the ticket panel](./docs/screenshots/modos/help_desk/queue.png) |
| **Escalation from N1 to N2** | **Shift result** |
| ![Ticket escalated to N2 keeping history and deadline](./docs/screenshots/modos/help_desk/escalation.png) | ![Shift result with goals, indicators and advice](./docs/screenshots/modos/help_desk/shift-result.png) |

### Field Support

| On the way with the toolkit | Repairing at the rack |
| --- | --- |
| ![Technician walking the corridor with the toolkit](./docs/screenshots/modos/field_support/route.png) | ![Technician crouched at the rack inside the server room](./docs/screenshots/modos/field_support/repair.png) |

### Technical Investigation

| Evidence and the requester's clue | Backed hypothesis, procedure running |
| --- | --- |
| ![Investigation card with a metrics reading and a requester clue selected](./docs/screenshots/modos/technical_investigation/evidence.png) | ![Backed hypothesis with the N3 running the procedure](./docs/screenshots/modos/technical_investigation/diagnosis.png) |

### Night Shift

| P1 at 03:30 with the N3 online remotely | Hand-off to the morning at 05:30 |
| --- | --- |
| ![Night office with the P1 ticket open and the on-call specialist card](./docs/screenshots/modos/night_shift/on-call.png) | ![Hand-off editor complete while the morning team walks in](./docs/screenshots/modos/night_shift/handoff.png) |

### Against the Clock

| The 08:50 wave | Score with the time bonus |
| --- | --- |
| ![Wave strip in the top bar and the sales P1 just arrived](./docs/screenshots/modos/time_attack/rush.png) | ![Score of 840 points with service, reopenings and time bonus](./docs/screenshots/modos/time_attack/score.png) |

### Crisis Room

| Two outages, the second without a lead | Debrief with the timeline |
| --- | --- |
| ![Crisis tab with confidence and two incident cards](./docs/screenshots/modos/crisis_room/parallel-incidents.png) | ![Crisis debrief with points and the timeline of three outages](./docs/screenshots/modos/crisis_room/debrief.png) |

### Survival

| The summary between shifts | Collapse by the queue limit |
| --- | --- |
| ![Shift summary with stability, tokens and the score at stake](./docs/screenshots/modos/survival/shift-summary.png) | ![Survival record ended by 20 open tickets above the limit of 16](./docs/screenshots/modos/survival/collapse.png) |

### IT Management and Support Company

| Planning the first day | The client portfolio |
| --- | --- |
| ![Management tab with the team, cash projection and ledger](./docs/screenshots/modos/it_management/shift-planning.png) | ![Portfolio with two clients and four opportunities](./docs/screenshots/modos/managed_services/client-portfolio.png) |

| Review before signing | End of the month |
| --- | --- |
| ![Clinic acquisition fee and remaining cash](./docs/screenshots/modos/managed_services/clinic-proposal.png) | ![Team results after twenty working days](./docs/screenshots/modos/it_management/monthly-review.png) |

### Internet Provider and Daily challenge

| North outage and the crew | Today's daily challenge |
| --- | --- |
| ![Network tab with the north reading and the outage declared](./docs/screenshots/modos/isp_support/north-outage.png) | ![Daily challenge panel with the edition, extra goal and my results](./docs/screenshots/modos/daily_challenge/daily-briefing.png) |

### IT career

Start as an intern and climb by winning real missions: the Help Desk, the Help Desk with five first-contact closures, Field Support with three visits solved on the first trip, the Technical Investigation with a hypothesis right on the first try, the Internet Provider restoring the northern fiber (Network Specialist), the Night Shift with a valid hand-off plus Against the Clock (IT Coordinator), IT Management with positive cash (IT Manager), the Support Company plus the Crisis Room (Technology Director) and Survival retiring after two complete shifts (CTO). XP and every promotion are decided by the server and count once; standalone games, lessons and daily challenges never change the career. The CTO panel shows a retrospective of the attempts, wins per game and promotions.

| Badge handover | Next mission and timeline |
| --- | --- |
| ![Promotion to Support Technician with the badge handover](./docs/screenshots/modos/career/promotion.png) | ![Career panel with XP, the Analyst N1 mission and the timeline](./docs/screenshots/modos/career/mission-progress.png) |

| CTO retrospective | Support Academy lesson |
| --- | --- |
| ![CTO career panel with attempts, wins per game and every promotion](./docs/screenshots/modos/career/cto-retrospective.png) | ![Diagnosis lesson with five different reports linked to one database cause](./docs/screenshots/modos/academy/diagnosis-lesson.png) |

### Getting started

| Sign in with an invitation key | The title screen |
| --- | --- |
| ![Sign in with an invitation key](./docs/screenshots/access.png) | ![Title screen with the menu beside the office](./docs/screenshots/title-screen.png) |
| **Choose a mission and difficulty** | **Save or resume a game** |
| ![Choose a mission and difficulty](./docs/screenshots/campaign.png) | ![Save or resume a game](./docs/screenshots/saved-games.png) |

### Training and upgrades

| Select an Academy module | Follow the in-office tutorial |
| --- | --- |
| ![Select an Academy module](./docs/screenshots/flight-academy.png) | ![Follow the in-office tutorial](./docs/screenshots/tutorial.png) |
| **Look up SRE terms** | **Invest in upgrades** |
| ![Look up SRE terms](./docs/screenshots/glossary.png) | ![Invest in upgrades](./docs/screenshots/upgrades-tree.png) |

### From alert to diagnosis

| Acknowledge an incident alert | Trace service dependencies |
| --- | --- |
| ![Acknowledge an incident alert](./docs/screenshots/active-incident.png) | ![Trace service dependencies](./docs/screenshots/service-map.png) |
| **Inspect the affected service** | **Investigate the logs** |
| ![Inspect the affected service](./docs/screenshots/incident-detail.png) | ![Investigate the logs](./docs/screenshots/log-triage.png) |

### Recovery and review

| Choose a recovery runbook | Share updates from the war room |
| --- | --- |
| ![Choose a recovery runbook](./docs/screenshots/mitigations-panel.png) | ![Share updates from the war room](./docs/screenshots/war-room.png) |
| **Review the chain of causes** | **Review mission results** |
| ![Review the chain of causes](./docs/screenshots/incident-causal-chain.png) | ![Review mission results](./docs/screenshots/post-match-debrief.png) |

### Gameplay videos

[Office tour](./audits/reports/visual-polish-and-living-office/evidence/video-office-calm-and-cinematic.webm) · [Character animation](./audits/reports/visual-polish-and-living-office/evidence/video-people-close-up.webm) · [Crisis response](./audits/reports/visual-polish-and-living-office/evidence/video-crisis.webm)

---

## Core Features & Mechanics

### 1. Operations & Cascade Simulation
- **Interdependent Microservices:** Core 5-microservice dependency graph with dynamic infrastructure nodes, where upstream service degradation cascades to downstream dependencies based on latency and failure thresholds.
- **Incident Lifecycle (P1 and P2):** Critical-tier services raise P1 incidents and standard-tier services raise P2. Severity drives incident surcharges, MTTA penalties, and customer satisfaction / team morale (`user_happiness`) erosion.
- **Root-Cause Investigation:** Root causes remain masked under operational fog-of-war until an operator conducts log triage or assigns engineering investigation.
- **Interactive Log Triage:** Retro CRT terminal drawer streaming timestamped logs with ERROR/WARN/INFO filters; selecting actionable log evidence confirms the root cause and unlocks high-confidence mitigations.
- **Context-Aware Runbooks:** Mitigations feature execution costs, deterministic mitigation effectiveness based on cause compatibility (`formulas.MITIGATION_EFFECTIVENESS` with a 0.70 threshold for full resolution), technical debt index (TDI) deltas, cooldown periods, and operational restrictions.

### 2. SRE Metrics & Governance
- **Rolling Window SLA:** Evaluated continuously over a sliding window of up to 720 samples (1 sample per in-game hour/tick). Targets a 99.90% SLO benchmark (`SLA_BENCHMARK`); dropping below the 99.00% regulatory breach threshold (`SLA_BREACH_THRESHOLD`) after the 24-tick grace period (`BREACH_GRACE_TICKS`) triggers an official regulatory sanction (`SLA_BREACH_EMERGENCY_SANCTION`), flagging non-compliance without immediately ending the run.
- **Error Budget & Feature Freeze:** Derived from the 99.90% SLO (total error budget of 0.10%). When the error budget is depleted (0%), an automated feature freeze engages, temporarily restricting operations to remediation runbooks until availability recovers.
- **Cash Runway & Bankruptcy:** Operational overhead (server compute, cloud bills, engineering salaries, and audit fines) drains cash reserves. Reaching zero cash ($0.00) triggers terminal financial liquidation (`BANKRUPTCY_LIQUIDATION`), ending the run immediately.
- **Technical Debt Index (TDI):** Hasty patches and emergency workarounds increase TDI, applying an ongoing interest penalty to MTTR and increasing future incident hazard rates.
- **Board Reputation & CAB Dilemmas:** Periodic Change Advisory Board trade-offs (budget vs. tech debt vs. morale vs. reputation) with persistent board standings that modulate incident frequencies.

### 3. Staffing & On-Call Management
- **Engineer Hiring:** Recruit engineers across 4 core competencies matching service specializations: Authentication (`auth`), Payments (`payments`), API Gateway & Messaging (`gateway`), and Databases (`db`).
- **On-Call Rotations & Fatigue:** Balance active shifts and rest cycles; sustained incident handling depletes stamina and elevates stress, causing operational mistakes and slower MTTR.

### 4. Infrastructure & Tech Tree Upgrades
- **Tech Tree Upgrades:** Six one-time purchases across three branches:
  - *Observability:* APM Distributed Tracing, Predictive Anomaly Detection (5-tick advance warning).
  - *Resilience:* Multi-AZ Compute Clusters, Automated CI/CD Pipelines.
  - *Facilities:* Commercial Espresso Machine (slower morale decline), Ergonomic Chairs (slower on-call fatigue).
- **Ready-to-play server room:** The racks and cooling units are all in place. Select a rack to inspect its service, review incidents and apply runbooks. The Upgrades tab offers reliability improvements.

### 5. Scripted Scenarios & Game Modes
- **Sandbox Mode:** Unconstrained freeform simulation with customizable difficulty presets (Intern / Standard / Chaos).
- **Black Friday Rush:** Extreme consumer traffic spikes under tight SLA constraints; keep the SLA above the mission floor.
- **Chaos Engineering Drill:** Random automated failure injections; win by finishing with zero regulatory breach flags.
- **Ransomware Infiltration:** Lateral movement from a compromised edge service; quarantine infected nodes before the master database falls.
- **DDoS Global Attack:** Multi-wave traffic flood; keep the API gateway above 80% uptime and payment incidents short.
- **Deployment Rollback Emergency:** A defective canary leaks memory on two services; triage both and restore them before time runs out.
- **Third-Party Provider Outage:** Payment and notification providers go dark and cannot be fixed internally; limit the blast radius until they recover.
- **Custom Chaos Scenarios:** Built-in scenario loader and editor supporting validated JSON configurations for custom hazard rates, failure rules, and scripted chaos events.

### 6. Post-Incident Dossier, Audit & AI Auditor
- **Unified Incident Dossier:** Comprehensive incident record aggregating forensic timelines, MTTA/MTTR metrics, financial damage, and remediation actions.
- **Compliance-Oriented Post-Mortems:** Generates structured post-mortems aligned with SOX-404 and SOC 2 style governance controls in Markdown and executive branded PDF formats, protected by SHA-256 **content checksums** for audit trail integrity verification.
- **AI Auditor Defense Interview:** Interactive post-incident compliance defense session where an AI compliance auditor interrogates the operator about response delays, runbook choices, and preventative measures. All financial penalties or waivers proposed by the AI are verified and enforced by the server backend with strict idempotency.

### 7. Career Progression & Replayability
- **Persistent Career Records:** Detailed historical records (`CareerRecord`) storing scenario outcomes, difficulty, SLA performance, days survived, and prestige points in SQLite.
- **Hall of Fame:** Career dashboard tracking personal bests, historical runs, and performance statistics across playthroughs.
- **Achievements & Operational Ranks:** 12 unlockable achievements and 5 tiered Operational Ranks earned through governance excellence.
- **Cosmetics & Dynamic Challenges:** Unlockable isometric office aesthetics and automated next-challenge recommendations derived from player progression, completed scenarios, difficulty history, and pending achievements.

---

## Tactical War Room & Game Feel

- **Living Isometric Office:** A 30×15-tile company in a city block: reception, data center, engineering benches and huddle space, boardroom, breakroom, and an east wing with the executive suite, a NOC that grows from construction site to full video wall, and a café. Furniture follows a real-world scale contract, chairs are layered so people sit *in* them, and upgrades and headcount visibly grow the office.
- **Light With a Job:** Seven smoothly blended phases (late night, dawn, morning, noon, afternoon, sunset, night) with sun-driven floor shafts, interior light pools and window reflections; a living skyline with lit windows, distant traffic, clouds and occasional rain. Incidents light only the affected equipment — a strong red pulse and beacon for P1, amber for P2, a subtle glow for P3/P4 — and fade back after resolution; there is no full-screen red tint.
- **Racks That React:** Healthy, degraded and down racks change tint, LED pattern and effects with staged transitions, a one-shot failure shake, and a recovery sequence (scan bar, LEDs turning green, a "RESTORED" chip, pixel confetti). Fans strain when degraded and wind down when a rack goes down, and value chips rise from where they were earned: `+SLA` off a restored rack, `-$` off a rack under a runbook, `+XP` off the engineer's desk.
- **A Real Team on the Floor:** Desks stay vacant until you hire. New engineers walk in from reception to their desk, run to the server room when their service has an incident, and head to the lounge when resting.
- **A Living Office:** A behaviour system (utility-scored tasks over per-person routines, with reservations for every seat, spot and shared object) fills quiet moments with coffee runs and coffee-machine chats, a colleague asking for help at a desk, stand-ups, ping-pong, phone calls by the window, café visits, executives discussing metrics and operators at the NOC wall. Visitors are greeted at reception and taken to the executive suite; a field technician checks equipment. Ambient people are a separate cast that never counts as staff. When a P1 hits, each person reacts after their own beat, pastimes stop, responders get right of way, executives watch the NOC and the team gathers in the war room; after the fix comes relief, a small celebration and a gradual return to the desks. See [`BEHAVIOUR_SYSTEM.md`](./docs/art-direction/BEHAVIOUR_SYSTEM.md).
- **Characters With Weight:** Every person is a procedurally animated, articulated 2.5D character: a 3D skeleton (two-bone IK arms and legs) projected through the office projection, so they turn continuously and face any direction. Feet are planted in world space (no sliding), the pelvis bob comes from leg reach, and walks and runs have anticipation, arm counter-swing, lean and braking. Looks are deterministic per person (height, build, skin, face, hair, facial hair, glasses, role wardrobe, accessories). They type on the real keyboard, glance between monitors, sip coffee, inspect racks (lean, crouch, laptop), talk and present, show expressions (brows, eyes, mouth, blinks), startle when an alarm fires, stop to look at their failing rack, rush there, and cheer when it recovers.
- **Camera Framed by People:** Strategic, operational (default, ~65 px people at 1600×1000) and detailed (~110 px) views computed from the window size; `Z` cycles them, `O` frames the whole office, `Shift+1…8` jump to a sector, `Backspace` returns to the previous framing, double-click a person (or use their character sheet) to follow them, and an optional cinematic tour (`V`) glides between people at work and the rooms. Any manual input — wheel, drag, keys, buttons, minimap, selecting a person or a rack, touch — takes back control; a new P1 can glide the idle camera to the failing rack (can be switched off in Settings → Camera). The minimap shows every person live.
- **Ambient Life:** The vault door slides open as people cross it, empty chairs are left pushed back, vacant desks run a screensaver, desk lamps flicker on at dusk, plants rustle as someone runs past, and the sofa cushion sinks under whoever lounges. Screen shake moves only the office scene, never the HUD.
- **Readable HUD:** Numbers count smoothly toward their new value, spends fly off the cash counter as labelled chips ("-$1,800 · Rollback"), the passive burn shows as a calm trend, meters flash when they cross a band, and runbook cooldowns sweep smoothly and flash when ready.
- **Lists With Memory:** Incidents sort by urgency and carry a New → Acknowledged → Investigated → Mitigating → Resolved track with the next action always visible; new ledger rows highlight; resolved cards stamp before they collapse.
- **Interactive Tutorial:** A coach-mark tour that spotlights the real rack, card, buttons and runbooks, waits for you to act, and spawns a guaranteed practice incident. Replay it any time from the help button or the pause menu.
- **One Place, Not a Stack of Menus:** The title is the reception wall of your company, with the real office alive behind it. A yellow patch cable plugs into the entry you choose. Each of the ten games, the three lessons, the classic operation, the career and the daily challenge has its own isometric scene. Levels are compared line by line with the numbers the server uses, the shift starts from a clipped work order and ends with the same sheet filled in. Pause keeps the shift in sight, saved games sit in drive bays and records stand on a trophy shelf. Everything works with arrows, Enter and Escape. See the [menu art direction](./docs/art-direction/MENU_ART_DIRECTION.md).
- **Procedural Audio:** One shared Web Audio graph with six buses (master, music, ambience, interface, alerts, effects) and a volume slider for each, saved between sessions; distinct P1–P4 alerts that duck the music, voice limits per category, spatial foley from the real motion (footsteps when a foot lands, chairs, typing, doors, coffee), an office room tone, server hum, murmured chatter, rain and city traffic. See [`docs/AUDIO.md`](./docs/AUDIO.md).
- **Accessibility:** A Motion setting (system, reduced, full) that turns decorative animation into static states without hiding any message, high-contrast and colorblind-safe modes, dialogs with focus traps and an Escape stack, live regions for toasts, and keyboard-reachable lists.

### Keyboard Shortcuts

| Key | Action |
|---|---|
| `Space` | Pause or resume |
| `1` `2` `5` | Game speed |
| `I` `M` `C` `U` `R` `A` `G` `W` | Dock tabs: incidents, directives, compliance, upgrades, roster, achievements, metrics, war room |
| `D` | Collapse or expand the dock |
| `[` `]` | Previous or next open incident |
| `?` `H` | Open the SRE Academy (help) |
| Arrows, `+` `-`, `Home` | Pan, zoom and reset the camera |
| `Z` / `O` / `F` | Cycle zoom level / frame the whole office / stop following a person |
| `Shift+1…8` | Jump to a sector (data center, engineering, war room, break room, reception, executive suite, NOC, café) |
| `Backspace` | Back to the previous camera framing |
| `V` | Start or stop the cinematic tour |
| `Esc` | Close the top-most dialog, or open the pause menu |

Shortcuts stay quiet while a dialog is open.

---

## Server-Authoritative Architecture & Resilience

FastAPI calculates SLA, applies financial events, manages incidents and evaluates mission objectives. The browser sends commands over HTTP and receives game state over WebSocket.

The engine saves progress to SQLite. After a server restart, the game restores the last snapshot with the clock paused. This includes incidents, upgrades, SLA history, action cooldowns, stakeholder messages and each incident’s status page stage. Hosted players must sign in again to continue.

---

## Architecture Overview

- **Frontend:** React 18, Vite 8, TypeScript, Tailwind CSS, Lucide Icons, Zustand state management, WebSocket client. Tested with Vitest 5 and Playwright.
- **Backend:** Python 3.12, FastAPI, deterministic tick loop engine (1 tick = 1 virtual hour), SQLAlchemy, SQLite, Pydantic v2. Tested via pytest.
- **Database Migrations:** [Alembic](https://alembic.sqlalchemy.org/) manages schema versions and runs automatic migrations on startup (`alembic upgrade head`).
- **Telemetry.** The WebSocket streams rack state, metrics, incidents and alerts. See the [API reference](#key-api-endpoints) for the paths in each mode.
- **Audit log.** SQLite records operational and governance events. Resetting an operation archives the previous ledger with a checksum.
- **Post-incident interview.** The rules-based auditor works without a key. Local installations can configure an OpenAI-compatible provider using `LLM_API_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL_ID`. Hosted Compose keeps the external integration disabled.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for complete technical blueprints, mathematical formulas, and database schemas.

---

## Quickstart

### Invite-only hosting

For a small group, run [`compose.hosted.yml`](./compose.hosted.yml) separately from the local Compose file. Caddy handles HTTPS and WSS. The backend keeps a separate SQLite database per account. The [deployment and recovery guide (Portuguese)](./docs/HOSPEDAGEM.md) covers domain setup, key provisioning and rotation, backups and recovery drills.

### Local setup

The options below start a game without sign-in on a trusted machine. Keep local ports private. For the launch scripts and manual setup, use Python 3.12 and Node.js 24.x starting at 24.15. Option B only requires Docker with Compose.

#### Option A — One-Shot Start Scripts

```bash
# Windows PowerShell
.\start.ps1

# macOS / Linux / Git Bash
bash start.sh
```

Both scripts verify prerequisites, set up the backend virtual environment, install Python and Node dependencies, and concurrently launch the FastAPI and Vite development servers. If port 8000 is busy the backend automatically moves to 8010 and the frontend is pointed at it; the scripts print the API and UI URLs on start (`bash start.sh <backend_port> <frontend_port>` / `.\start.ps1 -Port <n> -FrontendPort <n>` choose ports explicitly).

#### Option B — Docker Compose

```bash
docker compose up --build
```

The UI is served on `http://localhost:5173` and the API on `http://localhost:8000`. The SQLite save lives on the `backend-data` named volume (`/app/data/incidentzero.db`), so it survives `docker compose down` and container rebuilds (`docker compose down -v` wipes it). Post-mortem reports and interviews are written to the bind-mounted `./audits/` folder. The backend exposes a healthcheck on `/api/health` and the frontend container starts only once it is healthy.

#### Option C — Manual Setup (Two Terminals)

**Backend terminal.** Starting at the repository root, create the virtual environment and activate it using the command for your shell.

```sh
cd backend
python -m venv .venv
```

| Windows PowerShell | Linux / macOS (Bash) | Windows (Git Bash) |
| --- | --- | --- |
| `.\.venv\Scripts\Activate.ps1` | `source .venv/bin/activate` | `source .venv/Scripts/activate` |

```sh
python -m pip install -r requirements-dev.txt
python -m uvicorn app.main:app --reload --port 8000
```

*Database migrations run automatically on startup via Alembic.*

**Frontend Terminal**
```bash
cd frontend
npm ci
npm run dev
```

- Open `http://localhost:5173` to access the War Room.
- Interactive backend API documentation (Swagger UI) is available at `http://localhost:8000/docs`.
- The WebSocket updates the interface after actions such as acknowledging an incident, even when the clock is paused.

---

## Database Migrations

Schema evolution is fully automated via Alembic:
- On every backend boot, `app/main.py` executes `alembic upgrade head` before the simulation engine starts.
- When modifying SQLAlchemy models, generate a migration revision before restarting:
  ```bash
  cd backend
  alembic revision --autogenerate -m "describe schema change"
  ```
- On migration failure, keep the database and back it up before troubleshooting. Check the configured path, permissions and Alembic revision.

---

## Testing & Quality Assurance

The [December 22, 2026 integrated review](./audits/reports/implementacoes/Q01/README.md) covers ten support and operations games, three Academy lessons, career progression, the daily challenge and the classic game. The [menu redesign audit](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md) of December 23 repeated the local suites on the new menus. The [gallery](./docs/screenshots/README.md) shows 96 scenes in English and Brazilian Portuguese.

| Local check | Result |
| --- | --- |
| Backend | 449 tests passed on December 23. Ruff and dependency checks passed. Coverage was 90.76% on December 22, and the backend has not changed since |
| Frontend | 991 tests passed across 103 files on December 23, with 88.43% line coverage and 82.07% branch coverage. TypeScript, ESLint and production build passed |
| Playwright | On December 23, 56 of 58 browser tests passed in the complete run. The other two passed after [corrections to the tests](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#7-checks). The gallery recordings and two tests on the compiled PWA passed. The [December 22 record](./audits/reports/implementacoes/Q01/e2e.md) lists 112 cases |
| Hosting | Two invited accounts over HTTPS and WSS with separate games, career progress, reports and saves |
| Recovery | Restored into a second Docker project, verified both databases and resumed the classic and Help Desk games paused |

The five [CI jobs for commit `5711a57`](https://github.com/christiansousadev/simulator-crisis/actions/runs/50289944547) cover the [December 18 release](./audits/reports/HOSTED_RELEASE_2026-12-18.md). The December 22 review ran locally. Public DNS, TLS certificates and capacity under load still require validation on the target host.

### Running the tests

```bash
# Backend — from backend/ with active virtualenv
ruff check .                                        # Static linting
pytest tests/ -v                                     # Full unit & integration test suite
pytest tests/ --cov=app --cov-report=term-missing    # Test coverage analysis

# Frontend — from frontend/
npm run lint           # ESLint analysis
npx tsc --noEmit       # TypeScript type check
npm test               # Vitest unit test suite
npm run test:coverage  # Vitest test coverage
npm run build          # Production bundle build

# End-to-End Suite — from frontend/ with backend virtualenv available
npx playwright install chromium
npm run test:production
npm run test:e2e       # Playwright E2E suite driving live servers and WebSocket

# From the repository root with GNU Make and a POSIX shell
make check             # lint, types, coverage, build, E2E and PWA
```

The [CI workflow](./.github/workflows/ci.yml) runs on pull requests and pushes to `main`, `master` and `feature/**`. The hosted check uses two disposable accounts. Visual evidence capture is opt-in via `CAPTURE_EVIDENCE=1`. See the [testing guide](./docs/TESTING.md) for details.

### Performance benchmarks

```bash
cd frontend
npm run bench                                   # 18 scenarios × 2 runs, real GPU, production bundle, auto tier
npm run bench -- --scenarios staff-8,night --runs 3 --tier low
npm run bench:software                          # SwiftShader (no GPU) for comparison
npm run bench -- --scenarios staff-8 --runs 1 --profile   # + CPU profile hot spots (unminified build)
```

The script starts its own disposable backend and production preview on random ports and writes JSON + Markdown
to `audits/reports/visual-polish-and-living-office/bench/`. See [`docs/PERFORMANCE.md`](./docs/PERFORMANCE.md).

Playwright uses disposable SQLite databases and reports on ports 25179 and 28031. `capture-screenshots` covers the classic root gallery. See the [capture guide](./docs/TESTING.md) for support games and invitation access before enabling `UPDATE_SCREENSHOTS=1`.

---

## Key API Endpoints

**Local mode.** The `app.main` OpenAPI schema lists **44 REST operations across 43 paths** in 16 domain routers. These comprise 22 GET, 21 POST and one PUT. Telemetry uses a separate WebSocket. Open Swagger at `http://localhost:8000/docs`.

**Hosted mode.** The browser uses `POST /auth/login`, `GET /auth/session` and `POST /auth/logout`. The authenticated session supplies a `binding` identifier. The paths below take the prefix `/play/{binding}`, including `/play/{binding}/ws/telemetry`. The proxy keeps Swagger and the direct game routes private.

| Router | Base Path | Description |
|---|---|---|
| Sessions | `/api/session/*`, `/api/health`, `/api/difficulty/presets` | Simulation lifecycle (start/pause/reset), speed control, state snapshots |
| Checkpoints | `/api/saves`, `/api/saves/{slot}`, `/api/saves/{slot}/load` | List, save and load checkpoints |
| Services | `/api/services`, `/api/services/{service_id}/throttle` | Service mesh topology and health status; emergency traffic throttling |
| Incidents | `/api/incidents/*` | Incident streams, acknowledgment, investigation, log triage, public status-page updates |
| Mitigations | `/api/mitigations/*` | Runbook mitigation catalog and execution |
| Audits | `/api/audits/*` | Audit log, Markdown and PDF reports, and auditor interviews |
| Upgrades | `/api/upgrades/*` | Tech tree upgrades across Observability, Resilience, and Facilities |
| Dilemmas | `/api/dilemmas/*` | Change Advisory Board (CAB) dilemma options and resolution |
| Staff | `/api/staff/*` | Engineer hiring, competency management, shift rotations |
| Scenarios | `/api/scenarios/*` | Scripted scenario catalog, active scenario state, custom scenario builder |
| Legacy hardware | `GET /api/infrastructure/catalog` | Read-only module catalog for older saves |
| Achievements | `/api/achievements/*` | Achievement catalog, unlock evaluations |
| Cosmetics | `/api/cosmetics/*` | Office cosmetic catalog and prestige-point purchases |
| Career | `/api/career/*` | Hall of Fame records, career summary, personal bests, next challenges |
| Tutorial | `/api/tutorial/incident` | Spawns a deterministic practice incident for the interactive tutorial |
| Support games | `GET /api/modes`, `POST /api/modes/start`, `POST /api/support/commands`, `GET /api/support/records` | Game catalog, idempotent start (paused), every support decision with receipt and revision, finished-game history |
| Telemetry | `/ws/telemetry` | Real-time WebSocket stream for simulation ticks and telemetry |

---

## Technical Documentation & Reference

- [Integrated review, December 22](./audits/reports/implementacoes/Q01/README.md) · [Deployment and recovery](./docs/HOSPEDAGEM.md) · [December 18, 2026 audit](./audits/reports/HOSTED_RELEASE_2026-12-18.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System architecture, mathematical models, and database schema.
- [`docs/art-direction/`](./docs/art-direction/) — Art direction and world scale contract, graphics architecture ADR, character animation system, asset origins.
- [`audits/reports/VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md`](./audits/reports/VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md) — Second visual evolution: living office, organic animation, camera and HUD fixes, performance and benchmarks.
- [`audits/reports/VISUAL_REBUILD_2026-12_AUDIT.md`](./audits/reports/VISUAL_REBUILD_2026-12_AUDIT.md) — Visual rebuild audit: diagnosis, decisions, before/after, performance measurements, tests, limitations.
- [`docs/PERFORMANCE.md`](./docs/PERFORMANCE.md), [`docs/AUDIO.md`](./docs/AUDIO.md), [`docs/TESTING.md`](./docs/TESTING.md) — Benchmarks and graphics tiers, audio buses and API, test suites and contracts.
- [`audits/docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md`](./audits/docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md) — Core engine data flows and WebSocket protocol.
- [`audits/docs/02_MATHEMATICAL_ENGINE_AND_SLA_SPECIFICATION.md`](./audits/docs/02_MATHEMATICAL_ENGINE_AND_SLA_SPECIFICATION.md) — Rolling SLA window, MTTA/MTTR, and financial formulas.
- [`audits/docs/03_GOVERNANCE_AND_COMPLIANCE_CONTROLS.md`](./audits/docs/03_GOVERNANCE_AND_COMPLIANCE_CONTROLS.md) — Audit logging, SOX-404 / SOC2 controls, and AI interview safety.
- [`audits/docs/04_RUNBOOK_CATALOG_AND_MITIGATION_MATRIX.md`](./audits/docs/04_RUNBOOK_CATALOG_AND_MITIGATION_MATRIX.md) — SRE runbook mitigation catalog and effect matrix.
- [`audits/docs/05_POST_MORTEM_STANDARD_OPERATING_PROCEDURE.md`](./audits/docs/05_POST_MORTEM_STANDARD_OPERATING_PROCEDURE.md) — Post-mortem generation SOP, dossiers, and PDF checksums.
- [`audits/docs/implementations/10_UX_INTERACTION_AND_MOTION_LAYER_SPEC.md`](./audits/docs/implementations/10_UX_INTERACTION_AND_MOTION_LAYER_SPEC.md) — UX interaction and motion layer: tokens, reduced motion, dialog/focus rules, HUD, tutorial, audio, i18n loading, test contracts, known limitations.

---

## Project Structure

```
simulator-crisis/
├── backend/            FastAPI server: engine, models, schemas, api/v1 routers, alembic migrations, tests
├── frontend/           React + Vite + TypeScript dashboard, i18n (en/pt-BR/es), Vitest and Playwright e2e suites
├── audits/             Post-mortem templates, generated reports, and detailed technical specifications (audits/docs/)
├── docs/               Guides, hosting and bilingual gallery under screenshots/
├── deploy/Caddyfile    HTTPS and WSS proxy
├── docker-compose.yml  Local installation
├── compose.hosted.yml  Invite-only hosting
├── .github/            GitHub Actions, Dependabot and issue templates
├── LICENSE             MIT License
├── SECURITY.md         Security policy and vulnerability reporting
├── CHANGELOG.md        Version history and feature release notes
├── ARCHITECTURE.md     Complete system blueprint and design specification
└── README.md           Project overview (English) / README.pt-BR.md (Português)
```

---

## Systemic Evolution Pass

- **Circadian load:** simulated hours drive a traffic factor (1.5x at lunch and evening peaks, 0.4x overnight) that scales SLA impact, failure hazard and incident surcharge.
- **War room:** a stakeholder feed (CEO, support, legal, board) pages you during serious incidents; publish honest status-page updates to soothe customers, or lose reputation for announcing progress that has not happened.
- **Engineer levels:** specialists gain XP from clean, matched resolutions and become better and calmer.
- **Tactical shortcuts:** the rack radial menu offers an immediate acknowledge and an emergency traffic throttle.
- **Views and layout:** a service dependency graph view, a pinnable split dock and a dockable log terminal; the top bar keeps every critical meter visible down to 1280 px.
- **SRE Flight Academy:** four independent tutorial modules (detect, investigate, govern, harden), a searchable glossary and a causal "why it failed" view in the post-mortem.
- **Audit gaps closed:** a session reset now archives and checksums the purged ledger and records `SESSION_ARCHIVED_AND_PURGED`; the AI auditor has a deterministic offline mode.
- **Feel:** red-alert floor sweep, running engineers with laptops, panicking executives, cable data pulses, rack sparks and smoke, a compressed/EQ'd master bus with a datacenter ambience bed, and pinch/pan touch gestures on the office.

## Current Known Limitations

- **Hosting.** The server uses one worker without replication or automatic failover. Each account supports one session at a time for up to eight hours. The operator issues and replaces access keys.
- **Persistence.** SQLite lives on the server. Local profiles share a database. Hosted accounts each have their own database. Back up before upgrading. The engine quarantines incompatible snapshot versions and the UI has no manual repair tool.
- **Offline use.** The PWA caches the interface. Gameplay and telemetry require a backend connection.
- **Support games.** All ten games, the career to CTO and the daily challenge are playable. The daily challenge keeps "my results" only: a shared ranking between hosted accounts needs an explicit opt-in that is not part of this build. See the [daily challenge audit](./audits/reports/implementacoes/M12/README.md).
- **Audio.** Individual volume levels still need a listening pass to balance the mix.

---

## Contributing

Contributions and issue reports are welcome via [GitHub Issues](https://github.com/christiansousadev/simulator-crisis/issues). Before submitting a pull request, ensure all tests, linting, and type checks pass locally using the commands listed in [Testing & Quality Assurance](#testing--quality-assurance).

## Security

Please review [SECURITY.md](./SECURITY.md) for details on the security posture, accepted threat model, and how to report vulnerabilities.

## License

[MIT](./LICENSE) © Christian Sousa
