// strings of the IT career track (M11). Merged into Translations as `career`; pt-BR and es live in
// locales/<lang>/career.ts. XP, conditions and promotions always come from the server.

export interface CareerRankCopy {
  title: string;
  // the colleague's short presentation on the first entry of the rank
  intro: string;
  task: string;
}

export interface CareerStrings {
  menu: string;
  menuHint: string;
  title: string;
  loading: string;
  unavailable: string;
  retry: string;
  colleague: string;
  firstDay: { kicker: string; title: string; body: string; points: string[]; begin: string };
  ranks: Record<string, CareerRankCopy>;
  rewards: Record<string, string>;
  requirement: Record<string, (minimum: number) => string>;
  measure: Record<string, string>;
  currentRank: string;
  xp: (xp: number) => string;
  xpProgress: (xp: number, required: number) => string;
  xpMissing: (missing: number) => string;
  xpReady: string;
  nextPromotion: (rank: string) => string;
  mission: string;
  requirementsTitle: string;
  requirementDone: string;
  requirementPending: string;
  rewardTitle: string;
  rewardsTitle: string;
  chooseDifficulty: string;
  victoryXp: (xp: number) => string;
  learningNote: (xp: number) => string;
  start: string;
  starting: string;
  practiceNote: string;
  practice: string;
  blocked: Record<string, string>;
  complete: string;
  retro: {
    title: string;
    intro: string;
    totals: (attempts: number, victories: number, xp: number) => string;
    promotions: string;
    perGame: string;
    wins: (victories: number, attempts: number) => string;
    via: (game: string, level: string) => string;
  };
  timeline: string;
  timelineNow: string;
  timelineDone: string;
  timelineLater: string;
  timelineVersion: string;
  history: string;
  historyEmpty: string;
  historyRow: (mode: string, difficulty: string, xp: number) => string;
  page: (page: number, pages: number) => string;
  previous: string;
  next: string;
  outcome: Record<string, string>;
  receipt: {
    title: string;
    xpGained: (xp: number) => string;
    xpTotal: (before: number, after: number) => string;
    promoted: (rank: string) => string;
    stays: (rank: string) => string;
    reason: Record<string, string>;
    condition: (label: string, value: number | null, minimum: number) => string;
    conditionMet: string;
    conditionMissed: string;
    continue: string;
    tryAgain: string;
    openCareer: string;
  };
  promotion: {
    title: string;
    handover: string;
    reactions: string[];
    announce: (rank: string) => string;
    continue: string;
    newRewards: string;
  };
  skip: string;
  understood: string;
}

export const careerEn: CareerStrings = {
  menu: "Career",
  menuHint: "From intern to CTO, one real mission at a time",
  title: "IT career",
  loading: "Loading your career…",
  unavailable: "The career could not be loaded.",
  retry: "Try again",
  colleague: "Rafa · desk lead",
  firstDay: {
    kicker: "First day",
    title: "Welcome to the support desk",
    body: "You start as an IT intern. Every promotion needs a mission played for real and enough experience. Standalone games stay open for practice and never change your career.",
    points: [
      "Answer people first: a quick reply keeps the response deadline.",
      "Ask one useful question before trying a fix.",
      "Hand each ticket to someone with the right level and follow it until the person confirms.",
    ],
    begin: "Get my provisional badge",
  },
  ranks: {
    intern: {
      title: "IT Intern",
      intro: "Hi! I'm Rafa. Today you watch the queue with us. When you're ready, take a full shift at the desk and win it.",
      task: "Win a Help Desk shift at any level",
    },
    support_technician: {
      title: "Support Technician",
      intro: "Nice work on that shift. Now try to solve people's problems at first contact: no escalation, no second attempt.",
      task: "Win a new Help Desk shift with at least five first-contact closures",
    },
    analyst_n1: {
      title: "Analyst N1",
      intro: "Time to leave the desk. Field visits cost time: ask before leaving and take the right part.",
      task: "Win Field Support with three visits confirmed on the first trip",
    },
    analyst_n2: {
      title: "Analyst N2",
      intro: "Now the hard ones: several people, one cause. Back your hypothesis with evidence before you act.",
      task: "Win Technical Investigation with a correct hypothesis on the first try",
    },
    analyst_n3: {
      title: "Analyst N3",
      intro: "You can now diagnose shared failures. The next steps of the career open with the next games.",
      task: "Win Internet Provider restoring the northern fiber",
    },
    network_specialist: { title: "Network Specialist", intro: "", task: "Win Night Shift with a valid handover and Against the Clock" },
    it_coordinator: { title: "IT Coordinator", intro: "", task: "Win IT Management with positive final cash" },
    it_manager: { title: "IT Manager", intro: "", task: "Win Support Company and Crisis Room" },
    technology_director: { title: "Technology Director", intro: "", task: "Finish Survival with a voluntary retreat after two full shifts" },
    cto: { title: "CTO", intro: "", task: "Career complete" },
  },
  rewards: {
    badge_provisional: "Provisional badge",
    triage_guide: "Triage guide",
    badge_technician: "Technician badge",
    service_history: "Service history",
    service_insignia: "Service insignia",
    quality_sheet: "Quality sheet",
    toolcase_finish: "Tool case with alternate finish",
    diagnosis_badge: "Diagnosis badge",
    incident_compare: "Incident comparison",
    network_emblem: "Network emblem",
    regional_timeline: "Regional timeline",
    coordination_id: "Coordination ID",
    shift_history: "Shift history",
    management_badge: "Management badge",
    monthly_compare: "Monthly comparison",
    executive_emblem: "Executive emblem",
    client_gallery: "Gallery of served clients",
    final_badge: "Final badge",
    retrospective: "Retrospective",
  },
  requirement: {
    help_desk_win: () => "Win Help Desk at any level",
    help_desk_fcr5: (m) => `Win Help Desk with at least ${m} first-contact closures`,
    field_first_visits3: (m) => `Win Field Support with ${m} visits confirmed on the first trip`,
    investigation_first_hypothesis: (m) => `Win Technical Investigation with ${m} correct hypothesis on the first try`,
    isp_north_fiber: () => "Win Internet Provider restoring the northern fiber",
    night_handover: () => "Win Night Shift with a valid handover",
    time_attack_win: () => "Win Against the Clock",
    it_management_cash: () => "Win IT Management with positive final cash",
    company_win: () => "Win Support Company",
    crisis_room_win: () => "Win Crisis Room",
    survival_retreat: () => "Voluntary retreat in Survival after two full shifts",
  },
  measure: {
    first_contact_closures: "First-contact closures",
    first_time_visits: "Visits solved on the first trip",
    first_try_hypotheses: "Hypotheses right on the first try",
  },
  currentRank: "Current role",
  xp: (xp) => `${xp} XP`,
  xpProgress: (xp, required) => `${xp} / ${required} XP`,
  xpMissing: (missing) => `${missing} XP to go`,
  xpReady: "Experience ready, the mission is what's left",
  nextPromotion: (rank) => `Next promotion: ${rank}`,
  mission: "Promotion mission",
  requirementsTitle: "What the mission asks",
  requirementDone: "done",
  requirementPending: "pending",
  rewardTitle: "Reward",
  rewardsTitle: "Your rewards",
  chooseDifficulty: "Level of the attempt",
  victoryXp: (xp) => `Victory: +${xp} XP`,
  learningNote: (xp) => `A finished defeat teaches ${xp} XP once per level while you hold this role. Abandoning gives nothing.`,
  start: "Start the mission",
  starting: "Preparing the mission…",
  practiceNote: "Practising in the catalog never changes your career.",
  practice: "Practise in the catalog",
  blocked: {
    version_limit: "This version has no game for the next promotion yet. Your XP is kept and the career continues when the game arrives.",
  },
  complete: "Career complete. Keep playing any game.",
  retro: {
    title: "CTO retrospective",
    intro: "From the first ticket at the desk to the company's technology: the attempts that counted, read from your receipts.",
    totals: (a, v, xp) => `${a} counted attempts · ${v} wins · ${xp} XP`,
    promotions: "Promotions",
    perGame: "Wins per game",
    wins: (v, a) => `${v} of ${a}`,
    via: (game, level) => `${game} · ${level}`,
  },
  timeline: "Career timeline",
  timelineNow: "now",
  timelineDone: "reached",
  timelineLater: "later",
  timelineVersion: "next version",
  history: "Career attempts",
  historyEmpty: "No mission played yet.",
  historyRow: (mode, difficulty, xp) => `${mode} · ${difficulty} · +${xp} XP`,
  page: (page, pages) => `Page ${page} of ${pages}`,
  previous: "Previous",
  next: "Next",
  outcome: { victory: "Victory", defeat: "Defeat", abandoned: "Abandoned" },
  receipt: {
    title: "Career progress",
    xpGained: (xp) => `+${xp} XP`,
    xpTotal: (before, after) => `${before} → ${after} XP`,
    promoted: (rank) => `Promoted to ${rank}`,
    stays: (rank) => `You remain ${rank}`,
    reason: {
      condition_missing: "The victory counted, but the mission condition was not met.",
      xp_short: "The mission condition is done. More experience is needed for the promotion.",
      learning_already_paid: "The learning XP of this mission and level was already granted in this role.",
      abandoned: "An abandoned attempt grants no XP.",
      mission_outdated: "This attempt belongs to a mission you already completed. Nothing is paid twice.",
    },
    condition: (label, value, minimum) => `${label}: ${value ?? "—"} of ${minimum}`,
    conditionMet: "met",
    conditionMissed: "not met",
    continue: "Continue",
    tryAgain: "Try again",
    openCareer: "Open career",
  },
  promotion: {
    title: "Promotion!",
    handover: "Rafa hands you the new badge",
    reactions: ["The team claps at the huddle board", "A colleague raises a coffee mug", "Someone shouts “well done!” from the racks"],
    announce: (rank) => `Promotion confirmed: you are now ${rank}.`,
    continue: "Continue to the next goal",
    newRewards: "New rewards",
  },
  skip: "Skip",
  understood: "Got it",
};
