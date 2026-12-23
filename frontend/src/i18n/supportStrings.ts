import { dailyEn, DailyStrings } from "./dailyStrings";
import { ispEn, IspStrings } from "./ispStrings";
import { managementEn, ManagementStrings } from "./managementStrings";
import { survivalEn, SurvivalStrings } from "./survivalStrings";
import { crisisEn, CrisisStrings } from "./crisisStrings";
import { timeEn, TimeStrings } from "./timeStrings";
import { nightEn, NightStrings } from "./nightStrings";
// strings of the IT support games (catalog, help desk HUD, tickets, results). Merged into
// Translations as `support`; pt-BR and es live in locales/<lang>/support.ts. Rule data (which answer
// is correct) never lives here -- only the wording of ids the server sends.

export interface ModeCopy {
  title: string;
  tagline: string;
  decision: string;
  description: string;
  defeat: string;
  scene: string;
}

export interface SupportStrings {
  productShort: string;
  modes: Record<string, ModeCopy>;
  groups: Record<"support" | "operations" | "crisis" | "academy" | "classic" | "progression", string>;
  catalog: {
    title: string;
    subtitle: string;
    loading: string;
    unavailable: string;
    retry: string;
    chooseMode: string;
    chooseDifficulty: string;
    briefing: string;
    back: string;
    next: string;
    start: string;
    starting: string;
    openClassic: string;
    duration: (minutes: number) => string;
    shiftLength: (ticks: number) => string;
    decisionLabel: string;
    objectivesLabel: string;
    defeatLabel: string;
    sceneLabel: string;
    best: (outcome: string, closed: number) => string;
    noRecord: string;
    replaceTitle: string;
    replaceBody: (mode: string, tick: number) => string;
    replaceConfirm: string;
    keepPlaying: string;
    stepOf: (step: number, total: number) => string;
  };
  difficulty: Record<"intern" | "standard" | "chaos", { name: string; blurb: string }>;
  difficultyFacts: {
    tickets: (n: number) => string;
    noOpenP2: string;
    waves: (n: number) => string;
    stock: (n: number) => string;
    restock: (minutes: number) => string;
    staff: (summary: string) => string;
    minClosed: (n: number) => string;
    minSla: (n: number) => string;
    minCsat: (n: number) => string;
    noOpenP1: string;
    hints: string;
    hiddenReach: string;
    perWave: (n: number) => string;
    estimateAt: (when: string) => string;
    leads: (n: number) => string;
    incidentsCount: (n: number) => string;
    firstUpdate: (minutes: number) => string;
    restoreWithin: (minutes: number) => string;
    startConfidence: (n: number) => string;
    initialWave: (n: number) => string;
    waveCap: (n: number) => string;
    tokensStart: (n: number) => string;
    queueLimit: (n: number) => string;
    secondCrisis: (n: number) => string;
    budget: (cents: number) => string;
    minMorale: (n: number) => string;
    minReserve: (cents: number) => string;
    cash: (cents: number) => string;
    minClients: (n: number) => string;
    minMonthly: (cents: number) => string;
    startReputation: (n: number) => string;
    individual: (n: number) => string;
    eventsCount: (n: number) => string;
    maxImpact: (n: number) => string;
    energy: (n: number) => string;
    n3Wait: (minutes: number) => string;
    pages: (n: number) => string;
    extras: (n: number) => string;
    criticalOnTime: string;
    maxPending: (n: number) => string;
    handoffRequired: string;
  };
  briefing: {
    kicker: string;
    begin: string;
    howTo: string;
    steps: string[];
    goalsTitle: (clock: string) => string;
    tips: string;
    skipTips: string;
  };
  hud: {
    shift: (n: number) => string;
    clockAria: (clock: string) => string;
    remaining: (minutes: number) => string;
    queueTab: string;
    teamTab: string;
    indicatorsTab: string;
    logTab: string;
    filterAll: string;
    filterOverdue: string;
    filterUnassigned: string;
    filterMine: string;
    emptyQueue: string;
    sending: string;
    offline: string;
    selectTicket: string;
    closeTicket: string;
    followAgent: string;
    objectives: string;
    paused: string;
  };
  objectives: Record<string, (value: string, target: string) => string>;
  status: Record<string, string>;
  channel: Record<string, string>;
  sector: Record<string, string>;
  category: Record<string, string>;
  priority: Record<"P1" | "P2" | "P3" | "P4", string>;
  impact: Record<"P1" | "P2" | "P3" | "P4", string>;
  impactUnknown: string;
  report: Record<string, (name: string) => string>;
  question: Record<string, string>;
  answer: Record<string, string>;
  solution: Record<string, string>;
  template: Record<string, string>;
  reason: Record<string, string>;
  tier: Record<"N1" | "N2" | "N3", string>;
  ticket: {
    requester: string;
    channelLabel: string;
    opened: (clock: string) => string;
    responseDue: string;
    resolutionDue: string;
    met: string;
    breached: string;
    inTicks: (n: number) => string;
    overdueBy: (n: number) => string;
    triage: string;
    category: string;
    priority: string;
    saveTriage: string;
    contact: string;
    ask: string;
    asked: string;
    awaitingAnswer: string;
    assign: string;
    assignStart: string;
    start: string;
    escalate: string;
    escalateTo: string;
    reasonLabel: string;
    solve: string;
    solveHint: string;
    ticks: (n: number) => string;
    needsTier: (tier: string) => string;
    tiredExtra: string;
    history: string;
    clues: string;
    noClues: string;
    hintQuestion: (q: string) => string;
    hintPriority: (category: string, priority: string) => string;
    working: (name: string, endsIn: number) => string;
    confirming: string;
    closedWith: (csat: number) => string;
    reopened: (n: number) => string;
    assignedTo: (name: string) => string;
    unassigned: string;
    noActions: string;
    hintTitle: string;
  };
  historyKind: Record<string, (e: Record<string, unknown>) => string>;
  agent: {
    energy: string;
    perHour: string;
    keptSla: string;
    sampleSince: (tick: number) => string;
    service: (closed: number, minutes: number) => string;
    tired: string;
    free: string;
    busy: Record<string, string>;
    workingOn: (ticket: string) => string;
    breakBtn: string;
    breakHint: string;
    specialties: string;
  };
  metrics: {
    sla: string;
    csat: string;
    tme: string;
    tma: string;
    lead: string;
    fcr: string;
    reopen: string;
    backlog: string;
    overdue: (count: number) => string;
    noSample: string;
    fraction: (num: number, den: number) => string;
    minutes: (value: string) => string;
    refusals: (n: number) => string;
  };
  events: Record<string, (e: { ticket?: string; agent?: string; data?: Record<string, unknown> }) => string>;
  errors: Record<string, string>;
  result: {
    victory: string;
    lessonPassed: string;
    lessonFailed: string;
    defeat: string;
    abandoned: string;
    subtitle: (mode: string, difficulty: string) => string;
    objectives: string;
    whatHappened: string;
    howAffected: string;
    tryNext: string;
    insight: Record<string, (count: number, tickets: string) => string>;
    effect: Record<string, string>;
    tryIt: Record<string, string>;
    playAgain: string;
    playAgainHint: string;
    history: string;
    backToMenu: string;
    met: string;
    missed: string;
    metricsTitle: string;
  };
  history: {
    title: string;
    empty: string;
    standalone: string;
    review: string;
    record: string;
    seed: (n: number) => string;
    rules: (version: string) => string;
    position: (n: number) => string;
    groups: string;
    shifts: (n: number) => string;
    columns: { when: string; mode: string; difficulty: string; outcome: string; closed: string; sla: string; csat: string };
  };
  investigation: {
    tab: string;
    incident: (id: string) => string;
    noIncidents: string;
    links: string;
    evidence: string;
    noEvidence: string;
    hypothesis: string;
    cause: string;
    proposeCause: string;
    chooseEvidence: string;
    sustained: string;
    contradicted: (why: string) => string;
    runbook: string;
    applyRunbook: string;
    runbookRunning: (clock: string) => string;
    recovered: (clock: string) => string;
    attempts: string;
    link: string;
    unlink: string;
    openGroup: string;
    contactGroup: string;
    groupHelp: string;
    linkedTo: (id: string) => string;
    collect: string;
    source: Record<string, string>;
    signal: Record<string, string>;
    context: Record<string, string>;
    causeName: Record<string, string>;
    runbookName: Record<string, string>;
    contradiction: Record<string, string>;
    suggestion: (n: number) => string;
    clueFrom: (ticket: string) => string;
    wave: (n: number) => string;
    needsN3: string;
    precision: string;
    coverage: string;
  };
  deck: {
    title: string;
    warning: (when: string) => string;
    decideBy: (when: string) => string;
    automatic: string;
    resolved: (option: string) => string;
    toggle: string;
    toggleHint: string;
    modeHints: Record<string, string>;
    beforeNextDay: string;
    reserved: string;
    unavailable: string;
    card: Record<string, { title: string; body: string }>;
    option: Record<string, string>;
  };
  field: {
    tab: string;
    stock: string;
    visits: string;
    noVisits: string;
    part: Record<string, string>;
    location: Record<"reception" | "station" | "rack", string>;
    team: Record<string, string>;
    phase: Record<string, string>;
    dispatch: string;
    dispatchHint: string;
    partLabel: string;
    recall: string;
    order: string;
    ordered: (clock: string) => string;
    stockLine: (free: number, reserved: number, capacity: number) => string;
    eta: (clock: string) => string;
    back: (clock: string) => string;
    busyUntil: (clock: string) => string;
    recommended: string;
    atBase: string;
    onVisit: (where: string) => string;
    travel: (minutes: number) => string;
    assignFirst: string;
    outcome: Record<string, string>;
  };
  pause: {
    abandon: string;
    abandonConfirm: string;
    abandonBody: string;
    restartMode: string;
  };
  announce: {
    newTicket: (id: string, priority: string) => string;
    breach: (id: string) => string;
    closed: (id: string) => string;
    refused: (id: string) => string;
  };
  night: NightStrings;
  time: TimeStrings;
  crisis: CrisisStrings;
  survival: SurvivalStrings;
  management: ManagementStrings;
  isp: IspStrings;
  daily: DailyStrings;
}

export const supportEn: SupportStrings = {
  productShort: "IncidentZero",
  modes: {
    academy_triage: {
      title: "Academy · Triage",
      tagline: "Four tickets, twenty minutes: read each report and set the category and the real priority the first time.",
      decision: "Category and priority right on the first triage",
      description: "A practice lesson on the Help Desk rules. Four people write in during the first 20 minutes. Ask what you need, triage each ticket once, assign the right level and let each requester confirm. The lesson checks the first triage, not a later correction. No career XP.",
      defeat: "A first triage with the wrong category or priority, an open ticket or a refused fix ends the lesson without the pass.",
      scene: "The desk with four new tickets on the board",
    },
    academy_diagnosis: {
      title: "Academy · Diagnosis",
      tagline: "Five complaints in other words, one database behind them, and a look-alike in the second round.",
      decision: "Group by cause, not by wording",
      description: "A practice lesson on the Technical Investigation rules. The ERP is slow, orders disappear, HR cannot open payroll, reports come out empty and the sales app stops: different words, one shared dependency. Ask where it happens, link the reports, read a source, back the cause and let the N3 fail over the database. In the second round one payroll complaint is a single person's permission: keep it out of the group. No career XP.",
      defeat: "An unrecovered round or a local case left open ends the lesson without the pass.",
      scene: "The analysts compare five different complaints on the board",
    },
    academy_visit: {
      title: "Academy · Visit",
      tagline: "Two visits, one part each: find out what is broken before the technician walks.",
      decision: "Ask first, then take the right part",
      description: "A practice lesson on the Field Support rules: a dark workstation and a stopped reception printer. Ask what is happening, pick the part and send a technician; each visit should solve its ticket on the first trip. No career XP.",
      defeat: "A visit that comes back without the fix or a ticket left open ends the lesson without the pass.",
      scene: "A technician leaves with the toolkit",
    },
    isp_support: {
      title: "Internet Provider",
      tagline: "The operations centre of a fictitious provider for one shift",
      decision: "Is it one subscriber's Wi-Fi or a whole neighbourhood down — and who goes out first?",
      description:
        "600 fictitious subscribers in three areas behind one shared transit link. Tell a Wi-Fi complaint from a collective break, read the network, declare the outage, inform the affected reports and send the field crew or the failover. One intervention can bring a whole area back, but a subscriber with a second problem may still have no internet.",
      defeat: "At 16:00 fewer closures, SLA or satisfaction than the minimum, more subscriber-minutes without service than the limit, a segment still down or a P1 open.",
      scene: "The NOC wall with the provider map, a north area going red and a crew van leaving the building.",
    },
    it_management: {
      title: "IT Management",
      tagline: "A month of 20 working days with one budget",
      decision: "Who answers, who goes out on a visit, who trains, and how much do you keep for the next emergency?",
      description:
        "Run the company's internal IT for a month. Each day brings the desk queue, printer visits and a few surprises: new employees, the N2 away for a day, an ERP failure after an update and a sector move. Hire, train, book a relief or fund prevention — the board reviews deadlines, satisfaction, the team's morale and the cash left at the end.",
      defeat: "Cash below zero or morale at zero after any closing; on day 20 any goal missed, a P1 or P2 open, or less than 95% of the tickets closed.",
      scene: "A planning board with twenty days, the team at the desks and a technician leaving with the toolkit.",
    },
    managed_services: {
      title: "Support Company",
      tagline: "Two months running an IT services provider",
      decision: "Take the big client now, or keep the team able to deliver every SLA you already signed?",
      description:
        "Start with an accounting office and a supermarket. Sign new clients when the reputation and the team allow, deliver each contract's SLA and keep satisfaction up. Two bad days in a row cancel a contract; one service credit per client can buy time. Revenue is daily, payroll is daily, and the cash is all in BRL.",
      defeat: "Negative cash, morale or reputation at zero, or no client left after any closing; on day 40 any goal missed, a contract at risk, a P1 open or a client below its SLA.",
      scene: "A client walks into the reception, a contract is signed in the boardroom and the portfolio grows on the wall.",
    },
    survival: {
      title: "Survival",
      tagline: "A 24-hour operation, shift after shift, until you retire",
      decision: "Spend the last reserve now to free the specialist, or keep it for the night?",
      description:
        "The company never stops. Teams change at 08:00, 16:00 and 00:00 while waves of requests grow and outages keep coming. Answer the queue, coordinate each crisis, call a reserve when the queue fills up and hand the pending work to the next team. Between shifts the operation pauses for a summary: continue, save or retire with your record.",
      defeat: "More open tickets than the limit after any tick, or operational stability at zero. Leaving or abandoning never counts as retiring.",
      scene: "Three clocks for three teams, a colleague handing over at the desk and the queue board filling up.",
    },
    crisis_room: {
      title: "Crisis Room",
      tagline: "Simultaneous outages, one lead per incident, staged public updates",
      decision: "When do you move someone off an incident still under watch to a new emergency?",
      description:
        "Several services go down during the shift and reports pour in from different areas. Group the reports with the right outage, give each incident an N2 lead, read the evidence, back a cause and let the N3 run the fix. Keep people informed in order — investigating, identified, mitigating — and watch the service stay healthy before calling it restored. Every requester confirms on their own.",
      defeat: "At 16:00 a service not restored, a report still open, a public update missing or confidence below 50 — or confidence at zero at any time.",
      scene: "The war room table, a lead turning to the team while the status board goes from red to amber to green.",
    },
    time_attack: {
      title: "Against the Clock",
      tagline: "08:00–12:00 in four fixed waves, scored once",
      decision: "In what order do you answer, who needs the specialist and what can wait?",
      description:
        "The morning ends at noon and the team must free the operations. In the same wave a till cannot sell, a printer stopped and someone asks for ERP access. Four waves arrive at fixed times with the same sequence every time you repeat, so you can compare strategies: close on time, avoid reopenings and finish early for the time bonus.",
      defeat: "At 12:00 fewer closures than the minimum, SLA below the minimum or any P1 open — even with a high score.",
      scene: "A wall clock over the service desk, four marks on the board and the first calls coming in.",
    },
    night_shift: {
      title: "Night Shift",
      tagline: "22:00–06:00 with a reduced team and a hand-off to the morning",
      decision: "When do you page the specialist, and when do you let someone rest?",
      description:
        "One N1 and one N2 on site, an N3 on call from home. An inherited ticket, a wave of look-alike complaints at midnight, a rack call at 02:00, a sales warning before a critical outage and a vendor item that can only be handed over. Keep someone at the desk, page the specialist in time and leave the morning a hand-off they can act on.",
      defeat: "At 06:00 any P1 or P2 late or open, more than two items pending, a pending item without a valid hand-off, or SLA below the minimum.",
      scene: "A lamp-lit desk at night, the on-call phone rings and a colleague stretches before the next call.",
    },
    technical_investigation: {
      title: "Technical Investigation",
      tagline: "Waves of look-alike complaints, 08:00–16:00",
      decision: "What evidence separates a local problem from a shared outage?",
      description:
        "Five people complain at once about the same symptom. Four share a cause; one has a local problem that only looks the same. Compare on another station, group the shared reports in the investigation, read a technical source, state the cause the evidence supports and let the N3 run the matching procedure. Every person still confirms individually.",
      defeat: "At 16:00 a shared cause not recovered, a local case open, or the closed tickets or SLA below the minimum.",
      scene: "An analyst turns to the side monitor, follows the log and points the service out to a colleague.",
    },
    field_support: {
      title: "Field Support",
      tagline: "Technicians on foot, parts in hand, 08:00–16:00",
      decision: "Who do you send, with which part, and in what order?",
      description:
        "Printers, screens, counter readers and rack links fail around the building. Find out what is happening, take the right part from a small shelf, send someone qualified and follow the trip: the way there, the inspection, the repair, the test and the way back. A wrong part means a wasted trip while the deadline keeps running.",
      defeat: "At 16:00 missing the closed tickets or the SLA, or any P2 still open.",
      scene: "A technician picks up the toolkit, walks to the rack, crouches and tests the link.",
    },
    classic: {
      title: "Classic & Free play",
      tagline: "Six missions, the open shift and custom scenarios",
      decision: "Keep five services alive while money, SLA and the error budget run out.",
      description: "The original SRE campaign in the ready office, with its own clock, budget in US$ and hall of fame.",
      defeat: "Bankruptcy or the mission's own failure condition.",
      scene: "War room watching the five racks.",
    },
    help_desk: {
      title: "Help Desk",
      tagline: "One 08:00–16:00 shift at the service desk",
      decision: "Which ticket do you answer first, and who do you give it to?",
      description:
        "Calls, chats and e-mails arrive all shift long. Find out who is blocked, set the priority, answer, distribute the work across N1, N2 and N3 and wait for the requester to confirm. A stopped cash register at peak time can matter more than ten password resets.",
      defeat: "Missing a minimum of closed tickets, SLA or satisfaction at 16:00, or any P1 still open.",
      scene: "An operator settles the headset, answers and types while a colleague is called over.",
    },
  },
  groups: {
    academy: "Support Academy",
    support: "Service desk",
    operations: "Operations",
    crisis: "Crises & challenges",
    classic: "Classic & Free",
    progression: "Progression",
  },
  catalog: {
    title: "New game",
    subtitle: "Choose an operation. Only games that are ready to play are listed.",
    loading: "Loading games…",
    unavailable: "The game list is unavailable. Playing needs the server.",
    retry: "Try again",
    chooseMode: "Game",
    chooseDifficulty: "Difficulty",
    briefing: "Briefing",
    back: "Back",
    next: "Continue",
    start: "Start paused",
    starting: "Opening the shift…",
    openClassic: "Open the classic selector",
    duration: (m) => `≈ ${m} min at 1×`,
    shiftLength: (t) => `${t} ticks · 5 virtual minutes each`,
    decisionLabel: "Your decision",
    objectivesLabel: "To win",
    defeatLabel: "You lose when",
    sceneLabel: "In the office",
    best: (outcome, closed) => `Best: ${outcome === "victory" ? "won" : "lost"} · ${closed} closed`,
    noRecord: "No record yet",
    replaceTitle: "Replace the current game?",
    replaceBody: (mode, tick) => `A game of ${mode} is in progress (tick ${tick}). Starting a new one closes it. Saved slots are not touched.`,
    replaceConfirm: "Replace and start",
    keepPlaying: "Keep the current game",
    stepOf: (s, t) => `Step ${s} of ${t}`,
  },
  difficulty: {
    intern: { name: "Intern", blurb: "Fewer tickets, more people and hints on what to ask." },
    standard: { name: "Standard", blurb: "The reference shift: impact visible, no hints." },
    chaos: { name: "Chaos", blurb: "More tickets, a smaller team and reach you must ask for." },
  },
  difficultyFacts: {
    energy: (n) => `On-site energy ${n}`,
    n3Wait: (m) => `N3 answers in ${m} min`,
    pages: (n) => `${n} page${n === 1 ? "" : "s"}`,
    extras: (n) => (n === 0 ? "No extra tickets" : `${n} extra ticket${n === 1 ? "" : "s"}`),
    criticalOnTime: "Every P1 and P2 closed on time",
    maxPending: (n) => `At most ${n} items pending`,
    handoffRequired: "Valid hand-off for every pending item",
    tickets: (n) => `${n} tickets`,
    staff: (s) => `Team: ${s}`,
    minClosed: (n) => `≥ ${n} closed`,
    minSla: (n) => `SLA ≥ ${n}%`,
    minCsat: (n) => `Satisfaction ≥ ${n}`,
    noOpenP1: "No P1 left open",
    hints: "Hints: useful question and why the priority",
    hiddenReach: "Reach of ambiguous cases hidden until you ask",
    individual: (n) => `${n} individual reports`,
    eventsCount: (n) => `${n} network events`,
    maxImpact: (n) => `Impact ≤ ${n.toLocaleString("en-US")} subscriber-min`,
    budget: (cents) => `Budget R$ ${(cents / 100).toLocaleString("en-US")}`,
    minMorale: (n) => `Morale ≥ ${n}`,
    minReserve: (cents) => `Keep R$ ${(cents / 100).toLocaleString("en-US")}`,
    cash: (cents) => `Cash R$ ${(cents / 100).toLocaleString("en-US")}`,
    minClients: (n) => `≥ ${n} clients`,
    minMonthly: (cents) => `≥ R$ ${(cents / 100).toLocaleString("en-US")}/month`,
    startReputation: (n) => `Reputation ${n}`,
    initialWave: (n) => `${n} cases per wave at first`,
    waveCap: (n) => `Up to ${n} per wave`,
    tokensStart: (n) => `${n} reserve token${n === 1 ? "" : "s"}`,
    queueLimit: (n) => `Collapse above ${n} open`,
    secondCrisis: (n) => `Two outages per shift from shift ${n}`,
    leads: (n) => `${n} N2 leads`,
    incidentsCount: (n) => `${n} outages`,
    firstUpdate: (m) => `First update within ${m} min`,
    restoreWithin: (m) => `Restore within ${m} min`,
    startConfidence: (n) => `Confidence starts at ${n}`,
    perWave: (n) => `${n} cases per wave`,
    estimateAt: (when) => (when === "first_contact" ? "Work time shown after the first contact" : "Work time shown after triage"),
    noOpenP2: "No P2 left open",
    waves: (n) => `${n} waves of 5 reports`,
    stock: (n) => `${n} unit${n === 1 ? "" : "s"} of each part`,
    restock: (m) => `Restock in ${m} min`,
  },
  briefing: {
    kicker: "Shift briefing",
    begin: "Begin shift",
    howTo: "How the desk works",
    steps: [
      "Open a ticket in the queue. Read who is affected and set category and priority (triage).",
      "Answer the requester: a reply or a question counts as the first response. A good question reveals the cause.",
      "Assign someone qualified, start the work and choose the fix. N1 can escalate to N2, N2 to N3.",
      "The requester confirms one step after the fix. A wrong fix is refused and the ticket comes back.",
    ],
    goalsTitle: (c) => `Goals at ${c}`,
    tips: "The clock only runs after you begin. Pausing still lets you read and plan.",
    skipTips: "Got it",
  },
  hud: {
    shift: (n) => `Shift ${n}`,
    clockAria: (c) => `Shift clock ${c}`,
    remaining: (m) => `${m} min left`,
    queueTab: "Queue",
    teamTab: "Team",
    indicatorsTab: "Indicators",
    logTab: "Log",
    filterAll: "All",
    filterOverdue: "Overdue",
    filterUnassigned: "Unassigned",
    filterMine: "Selected agent",
    emptyQueue: "No tickets match this filter.",
    sending: "Sending…",
    offline: "Connection lost · decisions are blocked until it returns",
    selectTicket: "Open ticket",
    closeTicket: "Close ticket panel",
    followAgent: "Locate in the office",
    objectives: "Shift goals",
    paused: "Paused",
  },
  objectives: {
    triage_correct: (v, t) => `First triage right ${v}/${t}`,
    no_refusals: (v) => (v === "0" ? "No refused fix" : `${v} refused fix${v === "1" ? "" : "es"}`),
    first_visit: (v, t) => `Solved on the first trip ${v}/${t}`,
    causes_recovered: (v, t) => `Causes recovered ${v}/${t}`,
    local_cases_closed: (v) => (v === "0" ? "No local case open" : `${v} local case${v === "1" ? "" : "s"} open`),
    no_open_p2: (v) => (v === "0" ? "No open P2" : `${v} P2 open`),
    closed: (v, t) => `Closed ${v}/${t}`,
    sla: (v, t) => `SLA ${v} / ${t}%`,
    csat: (v, t) => `CSAT ${v} / ${t}`,
    no_open_p1: (v) => (v === "0" ? "No open P1" : `${v} P1 open`),
    impact: (v, t) => `Impact ${v} / ${t}`,
    segments_ok: (v) => (v === "0" ? "Network operational" : `${v} segment${v === "1" ? "" : "s"} down`),
    morale: (v, t) => `Morale ${v} / ${t}`,
    reserve: (v, t) => `Cash R$ ${v} / R$ ${t}`,
    no_open_p1_p2: (v) => (v === "0" ? "No P1/P2 open" : `${v} P1/P2 open`),
    closed_share: (v, t) => `Closed ${v}% / ${t}%`,
    active_clients: (v, t) => `Clients ${v}/${t}`,
    monthly_revenue: (v, t) => `R$ ${v}/month · ≥ R$ ${t}`,
    profit: (v) => `Profit R$ ${v}`,
    contracts_healthy: (v) => (v === "0" ? "No contract at risk" : `${v} at risk`),
    client_sla: (v, t) => `Clients within SLA ${v}/${t}`,
    stability: (v) => `Stability ${v}`,
    queue_limit: (v, t) => `Open ${v}/${t}`,
    shifts_complete: (v) => `Shifts ${v}`,
    services_restored: (v, t) => `Restored ${v}/${t}`,
    all_closed: (v) => (v === "0" ? "All reports closed" : `${v} report${v === "1" ? "" : "s"} open`),
    updates_published: (v, t) => `Updates ${v}/${t}`,
    confidence: (v, t) => `Confidence ${v} / ${t}`,
    critical_on_time: (v) => (v === "0" ? "P1/P2 on time" : `${v} P1/P2 late or open`),
    pending_max: (v, t) => `Pending ${v} / max ${t}`,
    handoff_valid: (v, t) => `Hand-off ${v}/${t}`,
  },
  status: {
    new: "New",
    triaged: "Triaged",
    waiting_user: "Waiting for user",
    assigned: "Assigned",
    in_progress: "In progress",
    waiting_external: "Waiting for vendor",
    resolved: "Awaiting confirmation",
    closed: "Closed",
  },
  channel: { phone: "Phone", chat: "Chat", email: "E-mail", walk_in: "Walk-in" },
  sector: {
    center: "Center",
    north: "North",
    south: "South",
    customer_service: "Customer service",
    directors: "Directors",
    store: "Store",
    cashier: "Cashier",
    billing: "Billing",
    audit: "Audit",
    partners: "Partners",
    purchasing: "Purchasing",
    support: "Support",
    deliveries: "Deliveries",
    commercial: "Commercial",
    management: "Management",
    reception: "Reception",
    sales: "Sales",
    finance: "Finance",
    hr: "HR",
    logistics: "Logistics",
    marketing: "Marketing",
    operations: "Operations",
  },
  category: {
    printing: "Printing",
    access: "Access",
    workstation: "Workstation",
    sales: "Sales / POS",
    erp: "ERP",
    network: "Network",
  },
  priority: { P1: "P1 · critical", P2: "P2 · high", P3: "P3 · medium", P4: "P4 · low" },
  impact: {
    P1: "Company-wide stop",
    P2: "A sector or essential flow stopped",
    P3: "One person with no alternative",
    P4: "Request with an alternative",
  },
  impactUnknown: "Reach unknown — ask the requester",
  report: {
    erp_slow: (n) => `${n}: “The ERP takes forever to open.”`,
    orders_missing: (n) => `${n}: “Today's orders are not showing up.”`,
    payroll_unavailable: (n) => `${n}: “I cannot open the payroll.”`,
    reports_empty: (n) => `${n}: “The reports come out empty.”`,
    sales_app_stopped: (n) => `${n}: “The sales app stopped.”`,
    session_dropped: (n) => `${n}: “The system keeps logging me out.”`,
    payments_slow: (n) => `${n}: “Payment confirmations take forever.”`,
    search_hangs: (n) => `${n}: “Searching freezes the screen.”`,
    wifi_unstable: (n) => `${n}: “My Wi-Fi keeps dropping.”`,
    registration_pending: (n) => `${n}: “My new plan was never activated.”`,
    invoice_doubt: (n) => `${n}: “I do not understand my invoice.”`,
    no_internet: (n) => `${n}: “I have no internet at all.”`,
    login_failing: (n) => `${n}: “Nobody can log in since this morning's change.”`,
    payments_unconfirmed: (n) => `${n}: “Payments are not being confirmed.”`,
    portal_intermittent: (n) => `${n}: “The portal keeps dropping.”`,
    notices_not_arriving: (n) => `${n}: “Customers are not receiving our notices.”`,
    reception_counter_down: (n) => `${n}: “The reception counter stopped working.”`,
    workstation_dark: (n) => `${n}: “My workstation shows nothing.”`,
    rack_link_unstable: (n) => `${n}: “The connection to a rack keeps dropping.”`,
    printer_stopped: (n) => `${n}: “The printer stopped.”`,
    cannot_sell: (n) => `${n}: “I can't sell anything!”`,
    forgot_password: (n) => `${n}: “I forgot my password.”`,
    computer_frozen: (n) => `${n}: “My computer froze.”`,
    erp_denied: (n) => `${n}: “I can't use the ERP.”`,
    finance_offline: (n) => `${n}: “Finance lost the connection.”`,
    stores_down: (n) => `${n}: “All the stores stopped!”`,
    network_down: (n) => `${n}: “The company has no network!”`,
  },
  question: {
    inspection: "On-site inspection",
    scope: "Is anyone else affected?",
    workaround: "Is there an alternative you can use meanwhile?",
    other_device: "Does it happen on another computer?",
    recent_change: "Did anything change recently?",
    identity: "Can you confirm your identity in the verification flow?",
    error_message: "What exactly is on the screen?",
  },
  answer: {
    whole_team_slow: "“The whole team is waiting on the ERP.”",
    colleagues_missing_orders_too: "“My colleagues are missing orders too.”",
    hr_team_all_affected: "“Nobody in HR can open it.”",
    reports_empty_since_nine: "“They have been empty since about nine; yesterday they were fine.”",
    sales_app_down_for_team: "“It stopped for the whole sales team.”",
    colleague_login_works: "“A colleague opens payroll fine on my computer — only my user is denied.”",
    error_follows_account: "“On another computer it logs me out too — it follows my account.”",
    colleagues_also_logged_out: "“My colleagues are being logged out as well.”",
    works_on_other_station: "“On another station it works fine.”",
    only_me_it_seems: "“It seems to be only me.”",
    only_my_wifi_drops: "“Only the Wi-Fi drops; with a cable it works.”",
    neighbours_fine: "“My neighbours are fine.”",
    wifi_light_blinking: "“The Wi-Fi light keeps blinking.”",
    contract_signed_not_activated: "“I signed the contract last week; it was never activated.”",
    only_my_contract: "“It is only about my contract.”",
    plan_changed_this_month: "“I changed my plan this month.”",
    only_my_invoice: "“It is only about my invoice.”",
    neighbours_also_offline: "“My neighbours have no internet either.”",
    router_lights_normal_no_link: "“The router lights look normal, but there is no connection.”",
    equipment_lights_off: "“The equipment has no lights at all.”",
    login_fails_for_everyone_since_change: "“Everyone here fails to log in, since the change.”",
    payments_pending_in_every_store: "“Every store has payments stuck as pending.”",
    portal_drops_for_partners_too: "“Our partners see the portal drop too.”",
    notices_accepted_never_sent: "“The system accepts the notices, but none ever goes out.”",
    catalog_ok_payments_slow: "“The catalog loads fine; only payments hang.”",
    same_on_other_station: "“Same thing on another station.”",
    other_services_fine_search_hangs: "“Everything else works; only search hangs.”",
    printer_cartridge_empty: "“The printer says the cartridge is empty.”",
    monitor_no_signal_cable: "“The monitor says ‘no signal’ and the cable looks loose.”",
    reader_beeps_intermittently: "“The barcode reader beeps and then stops reading.”",
    rack_port_link_flapping: "“The port light on the rack blinks on and off.”",
    only_reception_counter: "“Only the reception counter.”",
    customers_waiting_at_counter: "“Customers are waiting at the counter.”",
    only_my_desk: "“Only my desk.”",
    laptop_screen_ok: "“My laptop screen works.”",
    typing_codes_by_hand: "“We are typing the codes by hand.”",
    service_dropping_for_everyone: "“The service drops for everyone using it.”",
    nothing_changed_in_rack: "“Nobody touched the rack today.”",
    another_printer_available: "“There's another printer on this floor that works.”",
    only_sales_station_locked: "“Only this register is locked — it's the only one we have.”",
    identity_validated: "“Done, the verification flow confirmed it's me.”",
    only_this_device_slow: "“On my colleague's computer everything is fine. Just mine.”",
    permission_approved_not_applied: "“My new ERP profile was approved yesterday but nothing changed.”",
    only_finance_isolated: "“Only Finance is offline. Next door they're working normally.”",
    all_stores_payments_down: "“Every store, every register — no payment goes through.”",
    no_route_all_areas: "“Nobody reaches anything, in every area of the building.”",
    only_me_printing: "“I'm the only one printing right now.”",
    job_stuck_in_queue: "“The job just sits in the queue.”",
    session_expired_on_terminal: "“It says the session expired.”",
    no_other_terminal: "“There's no other register.”",
    can_use_colleague_computer_later: "“I can borrow a colleague's computer later.”",
    only_me_access: "“Only me, the others logged in.”",
    only_me_device: "“Just me.”",
    no_spare_computer: "“There's no spare computer.”",
    only_me_erp: "“The rest of the team is using it.”",
    erp_access_denied_screen: "“Access denied for my profile.”",
    no_offline_option: "“There's nothing we can do offline.”",
    no_network_icon: "“The network icon has a red cross.”",
    cash_only_queue: "“Only cash, and the line is huge.”",
    payment_declined_everywhere: "“Every card is declined.”",
    generic_scope: "“I don't know about the others.”",
    generic_workaround: "“Not that I know of.”",
    generic_other_device: "“I haven't tried another one.”",
    generic_recent_change: "“Nothing I'm aware of.”",
    generic_identity: "“Sure, it's me.”",
    generic_error_message: "“Nothing special on the screen.”",
  },
  solution: {
    investigation: "Fix through the investigation",
    field_visit: "On-site repair",
    redirect_print_queue: "Redirect the print queue",
    replace_toner: "Replace the toner",
    access_recovery: "Guided access recovery",
    unlock_account: "Unlock the account",
    end_stuck_task: "End the stuck local task",
    reimage_workstation: "Reimage the workstation",
    recover_terminal_session: "Recover the register session",
    reinstall_pos_app: "Reinstall the POS app",
    sales_continuity: "Sales continuity procedure",
    sync_erp_profile: "Sync the approved ERP profile",
    clear_erp_cache: "Clear the ERP cache",
    sector_contingency: "Switch the sector to contingency",
    activate_backup_link: "Activate the backup link",
    guide_wifi: "Guide the Wi-Fi setup",
    guide_power_check: "Guide the power check of the equipment",
    fix_registration: "Activate the registration",
    explain_invoice: "Explain the invoice",
    isp_recovery: "Service recovered (area)",
  },
  template: {
    acknowledge: "We got it, we're on it",
    investigating: "Investigating now",
    workaround: "Here's a workaround meanwhile",
    eta: "Expected time to fix",
    resolved_check: "Fixed — please check",
  },
  reason: {
    needs_tier: "Needs a higher level",
    needs_access: "Needs privileged access",
    needs_specialist: "Needs a specialist",
    second_opinion: "Second opinion",
  },
  tier: { N1: "N1 · service desk", N2: "N2 · diagnosis", N3: "N3 · specialist" },
  ticket: {
    requester: "Requester",
    channelLabel: "Channel",
    opened: (c) => `Opened ${c}`,
    responseDue: "First response",
    resolutionDue: "Confirmation",
    met: "met",
    breached: "breached",
    inTicks: (n) => (n === 0 ? "due now" : `in ${n * 5} min`),
    overdueBy: (n) => `${n * 5} min late`,
    triage: "Triage",
    category: "Category",
    priority: "Priority",
    saveTriage: "Classify",
    contact: "Reply",
    ask: "Ask",
    asked: "asked",
    awaitingAnswer: "Waiting for the answer (5 min)",
    assign: "Assign",
    assignStart: "Assign and start",
    start: "Start work",
    escalate: "Escalate",
    escalateTo: "Escalate to",
    reasonLabel: "Reason",
    solve: "Apply fix",
    solveHint: "The requester confirms 5 minutes after the work ends.",
    ticks: (n) => `${n * 5} min`,
    needsTier: (t) => `needs ${t}`,
    tiredExtra: "+5 min (tired)",
    history: "Conversation and history",
    clues: "What we know",
    noClues: "Nothing confirmed yet. Ask a question.",
    hintQuestion: (q) => `Hint: ask “${q}”`,
    hintPriority: (c, p) => `${c} issues like this are usually ${p}.`,
    working: (n, e) => `${n} is working · ${e * 5} min left`,
    confirming: "Requester is testing the fix…",
    closedWith: (c) => `Closed · satisfaction ${c}`,
    reopened: (n) => `Reopened ${n}×`,
    assignedTo: (n) => `With ${n}`,
    unassigned: "Unassigned",
    noActions: "Nothing to do on this ticket right now.",
    hintTitle: "Hint",
  },
  historyKind: {
    waiting_other_fault: () => "Waiting for the other network outage to clear",
    handed_over: (e) => `Handed over to ${String(e.agent_name ?? e.agent_id)}`,
    inherited: (e) => `Inherited from the evening shift (${String(e.age_ticks ?? 0)} ticks old, already answered)`,
    waiting_external: () => "Waiting for the vendor",
    returned_to_queue: () => "Back to the queue when the specialist logged off",
    linked: (e) => `Linked to ${String(e.incident_id)}`,
    unlinked: (e) => `Unlinked from ${String(e.incident_id)}`,
    evidence_requested: () => "Technical source requested",
    evidence: () => "Technical evidence recorded",
    visit_dispatched: () => "Technician sent",
    visit_arrived: () => "Technician on site",
    inspection_ok: () => "Inspection: right part",
    inspection_failed: () => "Inspection: wrong part — back to the queue",
    visit_recalled: () => "Visit called back",
    opened: (e) => `Opened by ${String(e.channel ?? "")}`,
    triaged: (e) => `${e.corrected ? "Reclassified" : "Triaged"} as ${String(e.category)} · ${String(e.priority)}`,
    update: (e) => `Reply sent${e.first_response ? " (first response)" : ""}${e.repeated ? " · repeated" : ""}`,
    asked: () => "Question sent",
    answered: () => "Requester answered",
    assigned: (e) => `Assigned to ${String(e.agent_name ?? e.agent_id)}`,
    work_started: () => "Work started",
    escalated: (e) => `Escalated to ${String(e.target_tier)}`,
    solution_started: () => "Fix in progress",
    resolved: () => "Work finished · awaiting confirmation",
    confirmed: (e) => `Requester confirmed · satisfaction ${String(e.csat)}`,
    refused: () => "Requester refused: the problem persists",
    response_breached: () => "First-response deadline breached",
    resolution_breached: () => "Confirmation deadline breached",
  },
  agent: {
    perHour: "Closed/hour",
    keptSla: "On time, no reopening",
    sampleSince: (tick) => `Since tick ${tick}`,
    service: (n, min) => `${n} closed in ${min} min on duty`,
    energy: "Energy",
    tired: "Tired: next task +5 min",
    free: "Available",
    busy: {
      inspect_segment: "Reading the network",
      visit: "On a visit",
      collect: "Gathering evidence",
      hypothesis_review: "Reviewing the hypothesis",
      runbook: "Running the recovery procedure",
      backup_power: "Switching to backup power",
      batch_watch: "Monitoring the closing batch",
      onboarding: "Helping new hires",
      failover: "Running the failover",
      training: "In training",
      absent: "Away",
      gone: "Gone",
      reserve: "In reserve",
      en_route: "On the way",
      reserve_ended: "Reserve time over",
      on_call: "At home, on call",
      coverage_ended: "Coverage ended",
      assigned: "Holding a ticket",
      solution: "Fixing",
      break: "On a break",
      off: "Off shift",
    },
    workingOn: (t) => `On ${t}`,
    breakBtn: "Coffee break (15 min)",
    breakHint: "Recovers 12 energy every 5 min. Someone must stay on duty.",
    specialties: "Specialties",
  },
  metrics: {
    sla: "SLA",
    csat: "Satisfaction",
    tme: "Avg. first response",
    tma: "Avg. handling",
    lead: "Avg. time to confirmation",
    fcr: "First-contact resolution",
    reopen: "Reopen rate",
    backlog: "Backlog",
    overdue: (n) => `${n} overdue`,
    noSample: "No sample",
    fraction: (n, d) => `${n}/${d}`,
    minutes: (v) => `${v} min`,
    refusals: (n) => `${n} refusal${n === 1 ? "" : "s"}`,
  },
  events: {
    investigation_opened: (e) => `Investigation ${String(e.data?.incident ?? "")} opened`,
    ticket_linked: (e) => `${e.ticket} linked to ${String(e.data?.incident ?? "")}`,
    ticket_unlinked: (e) => `${e.ticket} unlinked`,
    evidence_requested: (e) => `${e.agent} is reading a source for ${e.ticket}`,
    evidence_collected: (e) => `New evidence on ${e.ticket}`,
    evidence_recalled: () => "Same reading as before (no cost)",
    hypothesis_sustained: (e) => `Hypothesis backed on ${String(e.data?.incident ?? "")}`,
    hypothesis_contradicted: (e) => `Hypothesis contradicted on ${String(e.data?.incident ?? "")}`,
    runbook_started: (e) => `${e.agent} started a procedure`,
    runbook_failed: () => "The procedure did not fix it",
    service_recovered: (e) => `Service recovered (${String(e.data?.service ?? "")})`,
    event_warning: () => "Something is about to happen",
    event_started: () => "An unexpected event needs a decision",
    event_resolved: () => "Event handled",
    agent_back: (e) => `${e.agent} is back on shift`,
    visit_dispatched: (e) => `${e.agent} left for ${e.ticket}`,
    visit_arrived: (e) => `${e.agent} arrived for ${e.ticket}`,
    inspection_ok: (e) => `${e.ticket}: right part, repairing`,
    inspection_failed: (e) => `${e.ticket}: wrong part, coming back`,
    repair_done: (e) => `${e.ticket}: repaired, testing`,
    visit_recalled: (e) => `${e.agent} called back from ${e.ticket}`,
    visit_back: (e) => `${e.agent} is back at base`,
    part_ordered: () => "Part ordered",
    part_delivered: () => "Part delivered to the shelf",
    ticket_arrived: (e) => `New ticket ${e.ticket} (${String(e.data?.priority ?? "")})`,
    ticket_triaged: (e) => `${e.ticket} triaged`,
    update_published: (e) => `Reply sent on ${e.ticket}`,
    question_asked: (e) => `Question sent on ${e.ticket}`,
    answer_received: (e) => `${e.ticket}: the requester answered`,
    ticket_assigned: (e) => `${e.ticket} → ${e.agent}`,
    work_started: (e) => `${e.agent} started ${e.ticket}`,
    escalated: (e) => `${e.ticket} escalated to ${String(e.data?.target_tier ?? "")}`,
    solution_started: (e) => `${e.agent} is applying a fix on ${e.ticket}`,
    solution_finished: (e) => `${e.ticket}: fix done, awaiting confirmation`,
    confirmation_accepted: (e) => `${e.ticket} closed · satisfaction ${String(e.data?.csat ?? "")}`,
    confirmation_refused: (e) => `${e.ticket} refused — back to the queue`,
    violation_response: (e) => `${e.ticket}: first-response deadline missed`,
    violation_resolution: (e) => `${e.ticket}: confirmation deadline missed`,
    break_started: (e) => `${e.agent} went for a coffee`,
    break_finished: (e) => `${e.agent} is back from the break`,
    specialist_paged: () => "Specialist paged",
    specialist_online: () => "The specialist is online remotely",
    specialist_offline: () => "The specialist's coverage ended",
    sales_warning: () => "Warning: sales instability",
    handoff_opened: () => "The hand-off to the morning is open",
    handoff_saved: (e) => `Hand-off version ${String(e.data?.version ?? "")} saved`,
    handoff_incomplete: (e) => `New item ${e.ticket ?? ""}: the hand-off is incomplete`,
    date_changed: () => "Midnight: a new day",
    wave_released: (e) => `Wave ${Number(e.data?.wave ?? 0) + 1} arrived`,
    final_minutes: () => "Final 30 minutes",
    incident_acknowledged: (e) => `${String(e.data?.incident ?? "")} acknowledged by ${e.agent ?? ""}`,
    lead_assigned: (e) => `${e.agent ?? ""} leads ${String(e.data?.incident ?? "")}`,
    status_published: (e) => `${String(e.data?.incident ?? "")}: “${String(e.data?.stage ?? "")}” published`,
    service_stabilizing: (e) => `${String(e.data?.incident ?? "")}: fix applied, watching stability`,
    service_relapsed: (e) => `${String(e.data?.incident ?? "")}: the service relapsed`,
    service_restored: (e) => `${String(e.data?.incident ?? "")}: service restored`,
    confidence_lost: (e) => `Confidence −${String(e.data?.points ?? "")} (${String(e.data?.incident ?? "")})`,
    shift_started: (e) => `Shift ${String(e.data?.shift ?? "")} started`,
    stability_changed: (e) => `Stability ${String(e.data?.points ?? "")} (${String(e.data?.reason ?? "")})`,
    crisis_saturated: () => "Another outage, but every service is already in crisis",
    crisis_warning: () => "Warning: an outage is expected in 20 minutes",
    reserve_called: () => "Reserve called",
    reserve_arrived: () => "The reserve N2 arrived",
    reserve_left: () => "The reserve N2 left",
    work_handed_over: (e) => `${e.agent ?? ""} took over the work in progress`,
    task_suspended: () => "A task waits for someone qualified",
    task_resumed: (e) => `${e.agent ?? ""} resumed a waiting task`,
    shift_summary: (e) => `Shift ${String(e.data?.shift ?? "")} summary`,
    expense: (e) => `Expense: ${String(e.data?.expense ?? "")}`,
    technician_joined: (e) => `${e.agent ?? ""} joined the team`,
    technician_absent: (e) => `${e.agent ?? ""} is away today`,
    technician_hired: (e) => `Hired an ${String(e.data?.level ?? "")} for tomorrow`,
    training_started: (e) => `${e.agent ?? ""} started a training`,
    technician_promoted: (e) => `${e.agent ?? ""} was promoted to ${String(e.data?.tier ?? "")}`,
    relief_booked: (e) => `Relief ${String(e.data?.level ?? "")} booked`,
    prevention_funded: (e) => `Prevention funded: ${String(e.data?.category ?? "")}`,
    dispatch_policy: (e) => `Dispatch policy: ${String(e.data?.policy ?? "")}`,
    prevented: () => "A case was avoided by prevention",
    shift_closed: (e) => `Day ${String(e.data?.shift ?? "")} closed`,
    contract_activated: (e) => `Contract ${String(e.data?.contract ?? "")} active`,
    contract_signed: (e) => `Contract ${String(e.data?.contract ?? "")} signed`,
    contract_at_risk: (e) => `Contract ${String(e.data?.contract ?? "")} at risk`,
    contract_cancelled: (e) => `Contract ${String(e.data?.contract ?? "")} cancelled`,
    service_credit: (e) => `Service credit for ${String(e.data?.contract ?? "")}`,
    inspection_started: (e) => `Reading ${String(e.data?.segment ?? "")}`,
    segment_read: (e) => `${String(e.data?.segment ?? "")} read: ${String(e.data?.signal ?? "")}`,
    outage_declared: (e) => `Outage ${String(e.data?.incident ?? "")} declared`,
    area_update: (e) => `Update sent to ${String(e.data?.reached ?? "")} report(s)`,
    repair_dispatched: (e) => `Crew sent to ${String(e.data?.incident ?? "")}`,
    crew_arrived: () => "The crew arrived on site",
    crew_back: () => "The crew is back at base",
    segment_restored: (e) => `${String(e.data?.segment ?? "")} restored`,
    recovery_requested: (e) => `Transit recovery: ${String(e.data?.method ?? "")}`,
    isp_charge: (e) => `Spent on ${String(e.data?.charge ?? "")}`,
    run_finished: () => "Shift over",
  },
  errors: {
    unknown_incident: "Investigation not found.",
    already_linked: "That report is already in an investigation.",
    not_linked: "That report is not linked.",
    incident_recovered: "That investigation is already recovered.",
    duplicate_evidence: "The same evidence was chosen twice.",
    invalid_evidence: "Choose evidence from this investigation's wave.",
    needs_requester_clue: "Include something a requester told you.",
    needs_technical_evidence: "Include a technical reading.",
    hypothesis_required: "Back a hypothesis first.",
    needs_linked_report: "Link at least one report first.",
    unknown_event: "Event not found.",
    event_not_open: "That event is not waiting for a decision.",
    unknown_option: "Unknown option.",
    power_outage: "No power: fixes cannot start yet.",
    option_unavailable: "That option is not available for this game.",
    unknown_part: "Unknown part.",
    agent_not_at_base: "That technician is not back at base yet.",
    part_not_compatible: "That part does not fit this location.",
    part_unavailable: "No unit of that part on the shelf.",
    destination_busy: "Someone is already working at that spot.",
    unknown_visit: "Visit not found.",
    visit_not_recallable: "Only a technician still on the way can be called back.",
    order_pending: "There is already an order for that part.",
    stock_full: "The shelf is full for that part.",
    run_not_active: "This game is no longer active. The screen was refreshed.",
    run_finished: "The shift has already ended.",
    stale_revision: "Something changed before your decision arrived. Review and decide again.",
    command_conflict: "That decision id was already used for something else.",
    action_not_allowed: "That action is not part of this game.",
    unknown_action: "Unknown action.",
    invalid_payload: "Incomplete decision. Check the fields.",
    unknown_ticket: "Ticket not found.",
    unknown_agent: "Person not found.",
    ticket_closed: "The ticket is already closed.",
    ticket_awaiting_confirmation: "Wait for the requester's confirmation.",
    question_pending: "A question is already waiting for an answer.",
    ticket_not_reachable: "The requester can't be reached right now.",
    intervention_in_progress: "Work is in progress on this ticket.",
    question_already_answered: "That question was already answered.",
    ticket_not_triaged: "Triage the ticket first.",
    ticket_busy: "The ticket is not waiting for an assignment.",
    agent_unavailable: "That person is not available.",
    tier_too_low: "That person doesn't have the required level.",
    ticket_not_assigned: "Assign the ticket first.",
    escalation_not_higher: "Escalate to a higher level.",
    ticket_not_in_progress: "Start the work first.",
    solution_not_offered: "That fix doesn't belong to the chosen category.",
    agent_rested: "Already fully rested.",
    coverage_required: "Someone has to stay on duty.",
    confirmation_required: "Confirm to continue.",
    active_session: "A game is in progress.",
    request_conflict: "That start request was already used.",
    request_superseded: "That start request is outdated.",
    mode_unavailable: "This game is not available.",
    challenge_not_current: "That daily challenge is no longer today's edition.",
    challenge_mismatch: "The daily challenge uses another game or difficulty.",
    daily_no_slots: "Saved games are off during a daily challenge.",
    reading_not_abnormal: "That reading is normal or not the latest one.",
    reading_outdated: "The segment changed after this reading: read it again.",
    outage_already_open: "There is already an open outage for that segment.",
    area_not_compatible: "That subscriber is not in an area of this outage.",
    unknown_crew: "Unknown crew.",
    repair_not_applicable: "This outage is not fixed by a field visit.",
    mission_already_sent: "A mission was already sent to this outage.",
    crew_busy: "The crew is on another mission.",
    recovery_not_applicable: "Only the transit outage takes a failover or the provider.",
    recovery_already_requested: "A recovery was already requested.",
    insufficient_funds: "Not enough cash for that.",
    month_ending: "No day left for a new person to start.",
    no_vacancy: "The team is at its maximum size.",
    not_trainable: "Only an N1 or N2 of the team can be trained.",
    already_trained: "One promotion per person per month.",
    training_does_not_fit: "The training does not fit in what is left of the day.",
    relief_already_booked: "One relief per day.",
    prevention_already_funded: "That prevention was already funded this month.",
    directors_update_required: "Send an update to the directors before the fix.",
    unknown_contract: "Unknown contract.",
    unknown_offer: "Unknown offer.",
    client_not_available: "That client is not available.",
    offer_requirements: "The offer requirements are not met yet.",
    contract_not_at_risk: "Only a contract at risk takes a service credit.",
    credit_already_used: "This contract already had its service credit.",
    shift_summary_open: "The shift summary is open: continue, save or retire.",
    not_the_reserve: "Only the reserve N2 can be called with a token.",
    reserve_busy: "The reserve is already on the way or working.",
    no_tokens: "No reserve token left.",
    not_at_summary: "Retire from the summary of a complete shift.",
    retire_blocked: "You cannot retire yet.",
    shift_in_progress: "The shift is still running.",
    wrong_shift: "That is not the next shift.",
    not_night_shift: "The specialist is on call only at night.",
    crisis_needs_recovery: "A crisis report closes when its service is restored.",
    not_a_lead: "Only an N2 enabled for this crisis can lead.",
    already_lead: "This person already leads that incident.",
    lead_busy: "This lead is busy with another front.",
    stage_already_published: "That update was already published.",
    stage_out_of_order: "Publish the updates in order: investigating, identified, mitigating.",
    stage_not_supported: "The record does not support that update yet.",
    incident_stabilizing: "The fix is in; wait for the stability checks.",
    remote_no_break: "The on-call specialist works from home and takes no break here.",
    specialist_already_paged: "The specialist is already paged or online.",
    no_pages_left: "No pages left tonight.",
    coverage_ended: "The specialist no longer takes new work tonight.",
    visit_not_needed: "This ticket is solved from the desk, not with a visit.",
    visit_required: "This one needs a visit with the right part.",
    not_in_investigation: "This ticket is not part of the wave under investigation.",
    handoff_not_open: "The hand-off opens at 05:00.",
    duplicate_entry: "The same ticket appears twice in the hand-off.",
    unknown_owner: "Choose someone from the morning team.",
    owner_tier_too_low: "The morning owner needs a higher level for this ticket.",
    handoff_action_incompatible: "That next action does not fit the ticket's state.",
    follow_up_out_of_window: "Follow up between 06:00 and 07:00.",
    follow_up_before_vendor: "The vendor only answers at 06:30.",
    follow_up_after_deadline: "Follow up before the ticket's original deadline.",
    career_not_started: "Open the career first.",
    career_complete: "The career is already complete.",
    mission_not_current: "That is not your current promotion mission.",
    mission_mode_mismatch: "That game does not count for the current mission.",
    intro_not_current: "That presentation belongs to another role.",
    receipt_not_found: "Career result not found.",
    variant_unavailable: "This variant is not available yet.",
    support_mode_active: "Not available during a support game.",
    generic: "The server refused the action.",
    network: "No connection to the server. Playing needs the server.",
  },
  result: {
    victory: "Shift won",
    lessonPassed: "Lesson passed",
    lessonFailed: "Lesson not passed yet",
    defeat: "Shift lost",
    abandoned: "Shift abandoned",
    subtitle: (m, d) => `${m} · ${d}`,
    objectives: "Goals",
    whatHappened: "What happened",
    howAffected: "How it affected the result",
    tryNext: "Try next time",
    insight: {
      triage_mismatch: (n, t) => `${n} ticket${n === 1 ? "" : "s"} had the wrong category or priority on the first triage (${t}).`,
      lesson_refused: (n, t) => `${n} requester${n === 1 ? "" : "s"} refused the fix (${t}).`,
      lesson_lookalike: (n, t) => `The look-alike was grouped with the shared cause and refused it (${t}).`,
      lesson_clean: () => "Lesson passed: every step was right the first time.",
      link_quality: (n) => `${n} correct link${n === 1 ? "" : "s"} in an investigation.`,
      specialist_wait: (n, t) => `${n} ticket${n === 1 ? "" : "s"} waited for the specialist (${t}).`,
      break_timing: (n, t) => `${n} ticket${n === 1 ? "" : "s"} waited while someone was on a break (${t}).`,
      slow_diagnosis: (n, t) => `${n} ticket${n === 1 ? "" : "s"} missed the deadline in the diagnosis (${t}).`,
      handoff_missing: (n, t) => `${n} pending item${n === 1 ? "" : "s"} without a valid hand-off (${t}).`,
      clean_night: () => "A clean night: deadlines kept and the morning has everything it needs.",
      impact_over: (n) => `${n.toLocaleString("en-US")} subscriber-minutes without service, above the limit.`,
      provider_wait: (n) => `Waiting for the provider kept the transit down for ${n} minutes.`,
      local_fault_refused: (n, t) => `${n} subscriber${n === 1 ? "" : "s"} still had a local problem after the area came back (${t}).`,
      clean_network: () => "A clean shift: every outage found, explained and fixed.",
      bankrupt: () => "The cash went below zero after a closing.",
      morale_zero: () => "The team's morale reached zero.",
      goal_sla: () => "The SLA goal was missed.",
      goal_csat: () => "The satisfaction goal was missed.",
      goal_morale: () => "Morale ended below the goal.",
      goal_reserve: () => "The cash left was below the reserve.",
      goal_no_open_p1_p2: (n, t) => `A P1 or P2 was still open (${t}).`,
      goal_closed_share: () => "Less than 95% of the tickets were closed.",
      goal_active_clients: () => "Fewer active clients than the goal.",
      goal_monthly_revenue: () => "The contracted revenue was below the goal.",
      goal_profit: () => "The two months ended without profit.",
      goal_contracts_healthy: (n, t) => `A contract ended at risk (${t}).`,
      goal_no_open_p1: (n, t) => `A P1 was still open (${t}).`,
      goal_client_sla: () => "A client ended below its contracted SLA.",
      delay_reason: (n, t) => `${n} late ticket${n === 1 ? "" : "s"} in ${t}.`,
      clean_month: () => "A clean month: every goal met with cash to spare.",
      end_bankrupt: () => "The cash went below zero.",
      end_morale: () => "Morale reached zero.",
      end_reputation: () => "Reputation reached zero.",
      end_no_clients: () => "No client was left.",
      contract_lost: (n, t) => `Contract ${t} cancelled: R$ ${n} a month lost.`,
      clean_campaign: (n) => `Two months with ${n} healthy contracts.`,
      queue_collapse: (n) => `The queue reached ${n} open tickets, above the limit.`,
      stability_collapse: (n) => `Stability ran out after ${n} debits.`,
      debit_sla: (n) => `Missed deadlines cost ${n} stability points.`,
      debit_first_update: (n) => `Late first updates cost ${n} stability points.`,
      debit_late_restore: (n) => `Late restores cost ${n} stability points.`,
      debit_saturation: (n) => `Outages with every service already in crisis cost ${n} points.`,
      debit_handoff: (n) => `Incomplete hand-offs cost ${n} stability points.`,
      clean_survival: (n) => `${n} shift${n === 1 ? "" : "s"} survived without losing control.`,
      missing_updates: (n, t) => `${n} required public update${n === 1 ? "" : "s"} missing (${t}).`,
      late_first_update: (n, t) => `${n} incident${n === 1 ? "" : "s"} got the first update late (${t}).`,
      late_restore: (n, t) => `${n} service${n === 1 ? "" : "s"} restored past the deadline (${t}).`,
      wrong_links: (n, t) => `${n} report${n === 1 ? " was" : "s were"} linked to the wrong outage and refused the fix (${t}).`,
      relapses: (n, t) => `${n} service${n === 1 ? "" : "s"} relapsed while under watch (${t}).`,
      clean_crisis: () => "A clean crisis: every outage handled, explained and confirmed.",
      no_time_bonus: (n) => `Victory without the time bonus: ${n} case${n === 1 ? "" : "s"} still open at the end.`,
      high_score_defeat: (n) => `${n} points, but a goal was missed: the score never replaces the goals.`,
      wrong_actions: (n) => `${n} action${n === 1 ? "" : "s"} wasted on a wrong hypothesis or procedure.`,
      local_open: (n, t) => `${n} local case${n === 1 ? "" : "s"} left open (${t}).`,
      field_trips: (n) => `${n} trip${n === 1 ? "" : "s"} out of base.`,
      wrong_parts: (n, t) => `${n} trip${n === 1 ? "" : "s"} with the wrong part (${t}).`,
      second_visits: (n, t) => `${n} ticket${n === 1 ? "" : "s"} needed a second visit (${t}).`,
      p2_open: (n, t) => `${n} P2 still open at the end (${t}).`,
      late_responses: (n, t) => `${n} ticket${n === 1 ? "" : "s"} got the first response late (${t}).`,
      late_closures: (n, t) => `${n} ticket${n === 1 ? "" : "s"} confirmed after the deadline (${t}).`,
      refused_solutions: (n, t) => `${n} fix${n === 1 ? " was" : "es were"} refused by the requester (${t}).`,
      unneeded_escalations: (n, t) => `${n} escalation${n === 1 ? "" : "s"} went above the level needed (${t}).`,
      tired_team: (n) => `${n} person${n === 1 ? " ended" : "s ended"} the shift exhausted.`,
      p1_open: (n, t) => `${n} P1 still open at the end (${t}).`,
      clean_shift: () => "A clean shift: deadlines met and no refusals.",
    },
    effect: {
      wrong_queue: "A wrong priority puts the ticket in the wrong place in the queue.",
      reopenings: "Each refusal sends the ticket back and costs time.",
      impact: "Every minute of an outage counts for every subscriber without service.",
      revenue: "Less revenue in the following days.",
      stability: "Each debit lowers operational stability.",
      stability_watch: "Each relapse restarted the stability watch.",
      confidence: "Each loss lowers the operation's confidence.",
      score: "Fewer points in the final score.",
      refusals_or_retests: "Wrong links are refused; missing ones need a retest.",
      lost_time: "Each wrong attempt kept the specialist busy.",
      lost_trips: "A wasted trip keeps the person away while the deadline keeps running.",
      csat_and_sla: "Late answers cost satisfaction and the SLA.",
      sla: "Late confirmations count against the SLA.",
      reopen_and_csat: "Each refusal reopens the ticket and lowers satisfaction.",
      csat: "Unneeded escalations lower satisfaction.",
      slower_work: "Tired people take longer on every new task.",
      defeat: "The run ended because a required condition was missed.",
      none: "Nothing held the shift back.",
    },
    tryIt: {
      ask_scope_first: "Ask who else is affected before choosing the priority.",
      read_the_clue: "Pick the fix from the requester's answer, not from the title.",
      next_lesson: "Try the next lesson or the full game.",
      compare_other_station: "Ask whether it happens on another station before linking.",
      page_on_warning: "Page the N3 on the warning or when the wave arrives, not when the outage is already open.",
      rest_before_peaks: "Schedule breaks in quiet stretches, away from 00:00, 02:00 and 03:30.",
      review_handoff: "Review the hand-off after 05:00 and again when something new arrives.",
      read_discriminant_signal: "Read the signal that tells the causes apart before proposing.",
      fix_local_with_n2: "The local look-alike needs its own fix by an N2.",
      ask_before_leaving: "Ask what is happening before leaving — the answer tells you the part.",
      send_n2_to_racks: "Keep the N2 free for racks: they are P2 and only N2 can fix them.",
      answer_first: "Reply or ask as soon as a ticket arrives — triage alone is not a response.",
      prioritize_by_deadline: "Work the queue by nearest deadline, not by arrival.",
      ask_useful_question: "Ask the question that separates causes before choosing a fix.",
      keep_with_qualified: "Keep tickets with whoever already has the right level.",
      schedule_breaks: "Plan short breaks while the queue is calm.",
      escalate_p1_to_n3: "Send company-wide stops straight to the specialist.",
      raise_difficulty: "Try the next difficulty.",
      declare_and_repair_early: "Read the area as soon as several reports say the same, then declare and send the crew.",
      consider_failover: "The failover costs money but saves minutes for 600 subscribers.",
      ask_what_the_device_shows: "Ask what the device shows before linking a report to an outage.",
      watch_projection: "Check the projected cash before each spend.",
      rest_the_team: "Plan breaks and relief before people burn out.",
      plan_the_month: "Plan the peaks: onboarding days, the N2 absence and the ERP failure.",
      staff_for_peaks: "Book relief or train someone before the peak days.",
      grow_with_capacity: "Grow the portfolio only when the team can deliver every SLA.",
      use_service_credit: "Offer a service credit after the first bad day.",
      call_reserve_early: "Call the reserve before the queue is near the limit.",
      protect_deadlines: "Answer first and keep P1/P2 deadlines; each miss costs stability once.",
      read_the_debits: "Read the stability changes in the Operation tab: each one names the ticket or outage.",
      go_further: "Try one more shift or a harder level.",
      publish_each_stage: "Publish each stage as soon as the panel offers it; after the restore it is too late.",
      lead_then_link_then_publish: "Assign a lead and link one report right away, then publish “Investigating”.",
      split_the_team: "Give each outage its own lead so one does not wait for the other.",
      compare_symptoms: "Compare the symptom and the area before linking a report to an outage.",
      watch_stability: "Keep the lead on the incident until the second healthy check.",
      close_everything: "Close every case before 12:00 to earn the time bonus.",
      meet_goals_first: "Secure the P1s and the minimum closures before chasing points.",
    },
    playAgain: "Play again (same conditions)",
    playAgainHint: "Same game, difficulty and seed.",
    history: "Match history",
    backToMenu: "Back to the menu",
    met: "met",
    missed: "missed",
    metricsTitle: "Indicators",
  },
  history: {
    title: "Support match history",
    empty: "No finished support games yet.",
    standalone: "Standalone",
    review: "Review result",
    record: "Personal best",
    seed: (n) => `Seed ${n}`,
    rules: (version) => `Rules ${version}`,
    position: (n) => `Rank #${n}`,
    groups: "Ranks compare wins under the same rules and difficulty. Crisis Room uses the same script. Against the Clock and Survival use the same seed. Survival losses rank separately.",
    shifts: (n) => `Complete shifts · ${n}`,
    columns: { when: "When", mode: "Game", difficulty: "Difficulty", outcome: "Result", closed: "Closed", sla: "SLA", csat: "CSAT" },
  },
  investigation: {
    tab: "Investigations",
    incident: (id) => `Investigation ${id}`,
    noIncidents: "No investigation yet.",
    links: "Linked reports",
    evidence: "Evidence",
    noEvidence: "No technical reading yet. Assign the report to an N2 or N3 and read a source.",
    hypothesis: "Hypothesis",
    cause: "Cause",
    proposeCause: "Propose the cause",
    chooseEvidence: "Pick one requester clue and one technical reading",
    sustained: "Backed by the evidence",
    contradicted: (why) => `Contradicted: ${why}`,
    runbook: "Procedure",
    applyRunbook: "Run with the N3",
    runbookRunning: (c) => `Procedure running until ${c}`,
    recovered: (c) => `Recovered at ${c}`,
    attempts: "Attempts",
    link: "Link to investigation",
    unlink: "Unlink",
    openGroup: "Start investigation",
    contactGroup: "Send to selected",
    groupHelp: "Link related reports and select who should receive the update. Confirm each resolution separately.",
    linkedTo: (id) => `Linked to ${id}`,
    collect: "Read a source",
    source: { change_history: "Change history", metrics: "Metrics", logs: "Logs" },
    signal: {
      no_change_on_database: "No recent change on the database",
      database_lock_waits_grow: "Queries wait longer and longer on locks",
      database_lock_timeouts: "Database calls time out on locks",
      auth_config_changed_before_failures: "A login configuration change went out minutes before the failures",
      auth_errors_spike: "Login errors spiked at the same time",
      auth_rejects_new_config_tokens: "The login service rejects tokens issued by the new configuration",
      payment_version_stable_no_change: "Payments are on the same version; nothing was deployed",
      payment_queue_grows_with_traffic: "The payment queue grows with traffic",
      payment_workers_saturated: "All payment workers are busy",
      no_change_on_search: "No recent change on search",
      gateway_waits_concentrated_on_search: "The gateway's waits are all on calls to search",
      search_timeouts_from_gateway: "Search calls from the gateway time out",
      no_change_on_notify: "No recent change on notifications",
      notify_queue_grows_no_sends: "The notice queue grows and nothing is sent",
      notify_accepted_never_dispatched: "Notices are accepted but never dispatched",
    },
    context: {
      ctx_healthcheck_ok: "health check ok", ctx_cache_hit_ratio_steady: "cache hit ratio steady", ctx_disk_usage_normal: "disk usage normal",
      ctx_cron_job_finished: "scheduled job finished", ctx_tls_certificate_valid: "certificate valid", ctx_backup_completed: "backup completed",
      ctx_dns_resolution_ok: "DNS resolution ok", ctx_cpu_within_range: "CPU within range", ctx_queue_consumer_online: "queue consumer online",
      ctx_config_reload_skipped: "config reload skipped (no change)", ctx_session_cleanup_ran: "session cleanup ran", ctx_mail_relay_ok: "mail relay ok",
    },
    causeName: {
      auth_config_regression: "Incompatible login configuration", payment_capacity: "Not enough payment capacity",
      search_dependency_slow: "Slow search dependency", network_partition: "Network split", database_lock: "Database locks",
      notify_processing_stalled: "Notice processing stalled",
    },
    runbookName: {
      restore_previous_config: "Restore the previous configuration", scale_replicas: "Add replicas",
      isolate_search: "Isolate search and check recovery", restart_service: "Restart the service", failover_database: "Fail over the database",
    },
    contradiction: {
      database_locks_persist: "the database locks persist",
      no_auth_change_recorded: "no login change was recorded", payment_queue_normal: "the payment queue is normal",
      search_latency_normal: "search latency is normal", network_traffic_normal: "network traffic is normal",
      database_locks_normal: "database locks are normal",
      auth_errors_persist: "login errors persist", payment_queue_still_growing: "the payment queue is still growing",
      search_waits_persist: "the waits on search persist",
      notify_queue_draining: "the notice queue is draining",
      notify_queue_still_growing: "the notice queue is still growing",
    },
    suggestion: (n) => `${n} recent reports share a symptom — investigate them together?`,
    clueFrom: (t) => `Requester clue · ${t}`,
    wave: (n) => `Wave ${n}`,
    needsN3: "Only an N3 can run a procedure",
    precision: "Precision",
    coverage: "Coverage",
  },
  deck: {
    title: "Unexpected event",
    warning: (w) => `Coming at ${w}`,
    decideBy: (w) => `Decide by ${w}`,
    automatic: "Decided automatically",
    resolved: (o) => `Chosen: ${o}`,
    toggle: "Unexpected events",
    modeHints: {
      field_support: "Coordinate visits and parts for an office move or a replacement.",
      isp_support: "Review a scheduled outage before sending a crew.",
      managed_services: "Respond when a customer is at risk of leaving.",
    },
    beforeNextDay: "Decide before starting the next day",
    reserved: "Reserved",
    unavailable: "Unavailable",
    toggleHint: "Training with 1/2/3 events per shift drawn by the seed.",
    card: {
      monday_rush: { title: "Monday rush", body: "Phones ring at the opening: two tickets arrive early." },
      back_from_vacation: { title: "Back from vacation", body: "People return and ask for access." },
      sick_leave: { title: "Sick leave", body: "A technician has to leave for 12 ticks." },
      power_outage: { title: "Power outage", body: "Emergency lights on: switch to backup or wait." },
      new_hires: { title: "New hires", body: "The reception is full of new people needing access." },
      erp_update: { title: "ERP update", body: "A scheduled change meets the slowness." },
      director_urgent: { title: "The director is in a hurry", body: "An individual request interrupts the plan." },
      month_close: { title: "Month close", body: "Reports and queries compete for the system." },
      office_move: { title: "Office move", body: "People wait to be reconnected at a new desk." },
      equipment_end_of_life: { title: "End of life", body: "A workstation is due for replacement." },
      client_threatens_cancel: { title: "Client threatens to cancel", body: "An account at risk asks for a call back." },
      internet_down: { title: "Internet down", body: "Many users lost access." },
    },
    option: {
      keep_queue: "Keep the normal queue", prepare_triage: "Prepare the triage", individual: "Handle one by one",
      group_notice: "Send one group notice", redistribute: "Redistribute the work", wait_power: "Wait for power (30 min)",
      switch_backup: "Switch to backup (N2, 10 min)", onboarding: "Onboarding session (N1, 15 min)", postpone: "Postpone 1 hour",
      update_now: "Update now", explain_deadline: "Explain the deadline", divert_agent: "Divert someone now",
      watch_batch: "Watch the batch (N2, 10 min)", run_investigation: "Look into it now", single_route: "One route for both",
      separate_visits: "Separate trips", schedule_visit: "Schedule the visit",
      reserve_part: "Reserve a part", offer_credit: "Offer the contract credit", prioritize: "Prioritize the account",
      regional_check: "Check the region",
    },
  },
  field: {
    tab: "Field",
    stock: "Parts shelf",
    visits: "Trips",
    noVisits: "No trips yet.",
    part: { cartridge: "Toner cartridge", video_cable: "Video cable", spare_reader: "Spare barcode reader", network_cable: "Network cable" },
    location: { reception: "Reception counter", station: "Workstation", rack: "Server rack" },
    team: { "srv-auth": "Identity", "srv-payment": "Payments", "srv-api-gw": "API", "srv-search": "Search", "srv-notify": "Notifications" },
    phase: { outbound: "On the way", inspect: "Inspecting", repair: "Repairing", test: "Testing", return: "Coming back", done: "Back at base" },
    dispatch: "Send with part",
    dispatchHint: "One unit per trip. The technician inspects on arrival; a wrong part comes back unused.",
    partLabel: "Part",
    recall: "Call back",
    order: "Order",
    ordered: (c) => `arrives ${c}`,
    stockLine: (f, r, c) => `${f} free · ${r} out · capacity ${c}`,
    eta: (c) => `arrives ${c}`,
    back: (c) => `back ${c}`,
    busyUntil: (c) => `Spot taken until ${c}`,
    recommended: "recommended",
    atBase: "At base",
    onVisit: (w) => `On a trip · ${w}`,
    travel: (m) => `${m} min each way`,
    assignFirst: "Assign a technician who is at base, then choose the part.",
    outcome: { fixed: "Fixed", wrong_part: "Wrong part", recalled: "Called back" },
  },
  pause: {
    abandon: "Abandon the shift",
    abandonConfirm: "Abandon and see the result",
    abandonBody: "The shift ends now and counts as abandoned. This can't be undone.",
    restartMode: "Restart this game",
  },
  announce: {
    newTicket: (id, p) => `New ticket ${id}, ${p}`,
    breach: (id) => `Deadline missed on ${id}`,
    closed: (id) => `${id} closed`,
    refused: (id) => `${id} refused by the requester`,
  },
  night: nightEn,
  time: timeEn,
  crisis: crisisEn,
  survival: survivalEn,
  management: managementEn,
  isp: ispEn,
  daily: dailyEn,
};
