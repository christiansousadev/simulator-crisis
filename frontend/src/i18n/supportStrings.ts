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
  groups: Record<"support" | "operations" | "crisis" | "classic" | "progression", string>;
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
    staff: (summary: string) => string;
    minClosed: (n: number) => string;
    minSla: (n: number) => string;
    minCsat: (n: number) => string;
    noOpenP1: string;
    hints: string;
    hiddenReach: string;
  };
  briefing: {
    kicker: string;
    begin: string;
    howTo: string;
    steps: string[];
    goalsTitle: string;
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
    overdue: string;
    noSample: string;
    fraction: (num: number, den: number) => string;
    minutes: (value: string) => string;
    refusals: (n: number) => string;
  };
  events: Record<string, (e: { ticket?: string; agent?: string; data?: Record<string, unknown> }) => string>;
  errors: Record<string, string>;
  result: {
    victory: string;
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
    columns: { when: string; mode: string; difficulty: string; outcome: string; closed: string; sla: string; csat: string };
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
}

export const supportEn: SupportStrings = {
  productShort: "IncidentZero",
  modes: {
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
    tickets: (n) => `${n} tickets`,
    staff: (s) => `Team: ${s}`,
    minClosed: (n) => `≥ ${n} closed`,
    minSla: (n) => `SLA ≥ ${n}%`,
    minCsat: (n) => `Satisfaction ≥ ${n}`,
    noOpenP1: "No P1 left open",
    hints: "Hints: useful question and why the priority",
    hiddenReach: "Reach of ambiguous cases hidden until you ask",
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
    goalsTitle: "Goals at 16:00",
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
    closed: (v, t) => `Closed ${v}/${t}`,
    sla: (v, t) => `SLA ${v} / ${t}%`,
    csat: (v, t) => `CSAT ${v} / ${t}`,
    no_open_p1: (v) => (v === "0" ? "No open P1" : `${v} P1 open`),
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
    scope: "Is anyone else affected?",
    workaround: "Is there an alternative you can use meanwhile?",
    other_device: "Does it happen on another computer?",
    recent_change: "Did anything change recently?",
    identity: "Can you confirm your identity in the verification flow?",
    error_message: "What exactly is on the screen?",
  },
  answer: {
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
    energy: "Energy",
    tired: "Tired: next task +5 min",
    free: "Available",
    busy: {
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
    overdue: "overdue",
    noSample: "No sample",
    fraction: (n, d) => `${n}/${d}`,
    minutes: (v) => `${v} min`,
    refusals: (n) => `${n} refusal${n === 1 ? "" : "s"}`,
  },
  events: {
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
    run_finished: () => "Shift over",
  },
  errors: {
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
    variant_unavailable: "This variant is not available yet.",
    support_mode_active: "Not available during a support game.",
    generic: "The server refused the action.",
    network: "No connection to the server. Playing needs the server.",
  },
  result: {
    victory: "Shift won",
    defeat: "Shift lost",
    abandoned: "Shift abandoned",
    subtitle: (m, d) => `${m} · ${d}`,
    objectives: "Goals",
    whatHappened: "What happened",
    howAffected: "How it affected the result",
    tryNext: "Try next time",
    insight: {
      late_responses: (n, t) => `${n} ticket${n === 1 ? "" : "s"} got the first response late (${t}).`,
      late_closures: (n, t) => `${n} ticket${n === 1 ? "" : "s"} confirmed after the deadline (${t}).`,
      refused_solutions: (n, t) => `${n} fix${n === 1 ? " was" : "es were"} refused by the requester (${t}).`,
      unneeded_escalations: (n, t) => `${n} escalation${n === 1 ? "" : "s"} went above the level needed (${t}).`,
      tired_team: (n) => `${n} person${n === 1 ? " ended" : "s ended"} the shift exhausted.`,
      p1_open: (n, t) => `${n} P1 still open at the end (${t}).`,
      clean_shift: () => "A clean shift: deadlines met and no refusals.",
    },
    effect: {
      csat_and_sla: "Late answers cost satisfaction and the SLA.",
      sla: "Late confirmations count against the SLA.",
      reopen_and_csat: "Each refusal reopens the ticket and lowers satisfaction.",
      csat: "Unneeded escalations lower satisfaction.",
      slower_work: "Tired people take longer on every new task.",
      defeat: "An open P1 at 16:00 is a defeat on its own.",
      none: "Nothing held the shift back.",
    },
    tryIt: {
      answer_first: "Reply or ask as soon as a ticket arrives — triage alone is not a response.",
      prioritize_by_deadline: "Work the queue by nearest deadline, not by arrival.",
      ask_useful_question: "Ask the question that separates causes before choosing a fix.",
      keep_with_qualified: "Keep tickets with whoever already has the right level.",
      schedule_breaks: "Plan short breaks while the queue is calm.",
      escalate_p1_to_n3: "Send company-wide stops straight to the specialist.",
      raise_difficulty: "Try the next difficulty.",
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
    columns: { when: "When", mode: "Game", difficulty: "Difficulty", outcome: "Result", closed: "Closed", sla: "SLA", csat: "CSAT" },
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
};
