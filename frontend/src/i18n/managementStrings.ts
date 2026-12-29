// strings of the M05 IT management and M07 support company panels (team, cash in BRL, portfolio,
// offers, shift summary and the month/campaign statements). Merged into SupportStrings as
// `management`; pt-BR and es live in locales/<lang>/management.ts.

export interface ManagementStrings {
  tab: string;
  day: (n: number, total: number) => string;
  month: (n: number) => string;
  balance: string;
  brl: (cents: number) => string;
  morale: string;
  moraleAria: (n: number) => string;
  reputation: string;
  monthly: string;
  projection: (cents: number, shifts: number) => string;
  teamTitle: string;
  wage: (cents: number) => string;
  trainingUntil: (clock: string) => string;
  absent: string;
  relief: string;
  promoted: string;
  train: (cents: number) => string;
  hireTitle: string;
  hire: (level: string, cents: number) => string;
  hireJoins: string;
  bookRelief: (level: string, cents: number) => string;
  reliefUsed: string;
  policy: string;
  policies: Record<string, string>;
  preventionTitle: string;
  prevention: Record<string, string>;
  fund: (cents: number) => string;
  funded: string;
  avoided: (n: number) => string;
  ledgerTitle: string;
  payrollForecast: string;
  sharedErp: string;
  ledgerKind: Record<string, string>;
  portfolioTitle: string;
  contractStatus: Record<string, string>;
  client: Record<string, string>;
  perDay: (cents: number) => string;
  perMonth: (cents: number) => string;
  credit: (cents: number) => string;
  creditUsed: string;
  offersTitle: string;
  sign: (cents: number) => string;
  starts: (day: number) => string;
  users: (n: number) => string;
  volume: (n: number) => string;
  slaTarget: (n: number) => string;
  missing: Record<string, string>;
  reviewTitle: string;
  verdict: Record<string, string>;
  reasons: Record<string, string>;
  summaryTitle: (n: number) => string;
  moraleChange: (before: number, after: number) => string;
  changes: Record<string, string>;
  revenue: (cents: number) => string;
  announce: Record<string, string>;
  nextEvents: Record<string, string>;
  continue: string;
  saved: string;
  planTitle: string;
  resultTitle: string;
  spentTitle: string;
  delaysTitle: string;
  endReason: Record<string, string>;
  monthsTitle: string;
  cancelledTitle: string;
  profit: string;
  briefingTitle: string;
  briefingIt: (budget: string, payroll: string) => string;
  briefingCompany: (cash: string, monthly: string) => string;
  briefingRules: string;
  ticketClient: (client: string) => string;
  onboarding: string;
  erpP1: string;
  sectorMove: string;
}

const brl = (cents: number) => `R$ ${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const managementEn: ManagementStrings = {
  tab: "Management",
  day: (n, total) => `Day ${n}/${total}`,
  month: (n) => `Month ${n}`,
  balance: "Cash (BRL)",
  brl,
  morale: "Morale",
  moraleAria: (n) => `Team morale ${n} of 100`,
  reputation: "Reputation",
  monthly: "Contracted per month",
  projection: (c, n) => `Projected at the end: ${brl(c)} (${n} days to pay)`,
  teamTitle: "Team",
  wage: (c) => `${brl(c)}/day`,
  trainingUntil: (c) => `training until ${c}`,
  absent: "away today",
  relief: "relief",
  promoted: "promoted this month",
  train: (c) => `Train (${brl(c)})`,
  hireTitle: "Hire (joins tomorrow)",
  hire: (level, c) => `${level} · ${brl(c)}`,
  hireJoins: "New people start on the next day and are paid from then on.",
  bookRelief: (level, c) => `Relief ${level} · ${brl(c)}`,
  reliefUsed: "Relief already booked today.",
  policy: "Dispatch",
  policies: { manual: "Manual", deadline: "By deadline", severity: "By severity" },
  preventionTitle: "Prevention (once a month)",
  prevention: { printer: "Printers", erp: "ERP" },
  fund: (c) => `Fund · ${brl(c)}`,
  funded: "funded",
  avoided: (n) => `${n} case${n === 1 ? "" : "s"} avoided`,
  payrollForecast: "Payroll and operations through the end",
  sharedErp: "Shared ERP outage at the provider",
  ledgerTitle: "Ledger",
  ledgerKind: { payroll: "Payroll", hire: "Hiring", training: "Training", relief: "Relief", prevention: "Prevention",
    revenue: "Revenue", acquisition: "Signing fee", service_credit: "Service credit" },
  portfolioTitle: "Portfolio",
  contractStatus: { active: "Active", at_risk: "At risk", pending: "Starts tomorrow", cancelled: "Cancelled" },
  client: { accounting: "Accounting office", market: "Supermarket", clinic: "Medical clinic", college: "College",
    industry: "Factory", hospitals: "Hospital network" },
  perDay: (c) => `${brl(c)}/day`,
  perMonth: (c) => `${brl(c)}/month`,
  credit: (c) => `Offer a credit · ${brl(c)}`,
  creditUsed: "credit already used",
  offersTitle: "Opportunities",
  sign: (c) => `Sign · fee ${brl(c)}`,
  starts: (d) => `starts on day ${d}`,
  users: (n) => `${n} users`,
  volume: (n) => `${n} ticket${n === 1 ? "" : "s"}/day`,
  slaTarget: (n) => `SLA ${n}%`,
  missing: { reputation: "reputation too low", staff: "not enough staff", cash: "not enough cash", no_future_shift: "no day left",
    one_per_shift: "one signing per day" },
  reviewTitle: "Daily review",
  verdict: { good: "Good day", bad: "Bad day", neutral: "No evidence" },
  reasons: { sla: "SLA below the contract", csat: "satisfaction below 70", p1_overdue: "P1 overdue" },
  summaryTitle: (n) => `Day ${n} closed`,
  moraleChange: (b, a) => `Morale ${b} → ${a}`,
  changes: { rested_team: "+2 rested team", exhausted: "−4 someone exhausted", p1_breached: "−3 P1 deadline missed" },
  revenue: (c) => `Revenue today ${brl(c)}`,
  announce: { n2_absence: "Tomorrow the N2 is away: plan training, relief or redistribution." },
  nextEvents: { onboarding: "Tomorrow: three new employees need access.", n2_absence: "Tomorrow: the N2 is away.",
    sales_stop: "Tomorrow: a sales stop is expected at the supermarket.", shared_erp: "Tomorrow: an ERP vendor failure may hit two clients.",
    monthly_review: "Tomorrow: the monthly review with the board.", units_link: "Tomorrow: a link between hospital units may fail." },
  continue: "Open the next day",
  saved: "Saved games",
  planTitle: "Plan for tomorrow",
  resultTitle: "Statement",
  spentTitle: "Spending",
  delaysTitle: "Main delays",
  endReason: { month_closed: "Month closed", campaign_closed: "Two months closed", bankrupt: "Cash went negative",
    morale: "Morale reached zero", reputation: "Reputation reached zero", no_clients: "No client left", stopped: "Stopped" },
  monthsTitle: "Monthly statements",
  cancelledTitle: "Cancelled contracts",
  profit: "Profit",
  briefingTitle: "Plan the month",
  briefingIt: (budget, payroll) => `One budget of ${budget} for 20 working days. The team costs ${payroll} a day with operations.`,
  briefingCompany: (cash, monthly) => `Cash ${cash}; ${monthly} a month contracted with two clients. Grow the portfolio without breaking the SLA.`,
  briefingRules: "Each day closes at 16:00 with payroll, morale and the reviews; the summary pauses the clock until you open the next day.",
  ticketClient: (c) => `Client: ${c}`,
  onboarding: "New employee onboarding",
  erpP1: "ERP failure after an update — update the directors before the fix",
  sectorMove: "Sector move: visit to the workstation",
};
