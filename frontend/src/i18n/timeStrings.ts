// strings of the M09 time attack (wave strip, final minutes, live estimate and the final score).
// Merged into SupportStrings as `time`; pt-BR and es live in locales/<lang>/time.ts.

export interface TimeStrings {
  tab: string;
  strip: string;
  wave: (n: number, clock: string, count: number) => string;
  waveReleased: string;
  wavePending: string;
  nextWave: (clock: string, count: number) => string;
  allReleased: string;
  released: (n: number, total: number) => string;
  ticksLeft: (minutes: number) => string;
  finalMinutes: (minutes: number, critical: number) => string;
  openP1: (n: number) => string;
  estimateTitle: string;
  estimateNote: string;
  parts: { service: string; penalty: string; time_bonus: string; total: string };
  closedOnTime: (n: number) => string;
  closedLate: (n: number) => string;
  reopenings: (n: number) => string;
  suggestedTier: (tier: string) => string;
  estimate: (minutes: number) => string;
  points: (n: number) => string;
  scoreTitle: string;
  endReason: Record<"all_closed" | "time_up", (clock: string) => string>;
  bonusRule: string;
  noBonus: string;
  sameSeed: (seed: number | null, version: string) => string;
  briefingWaves: string;
  briefingScore: string;
  sort: string;
  sorts: Record<"risk" | "service" | "tier" | "priority", string>;
  announceWave: (n: number, count: number) => string;
  announceFinal: (minutes: number, critical: number) => string;
}

export const timeEn: TimeStrings = {
  tab: "Clock",
  strip: "Morning waves",
  wave: (n, c, count) => `Wave ${n} at ${c}: ${count} cases`,
  waveReleased: "arrived",
  wavePending: "coming",
  nextWave: (c, count) => `Next wave at ${c} · ${count} cases`,
  allReleased: "Every wave has arrived",
  released: (n, total) => `${n} of ${total} cases released`,
  ticksLeft: (m) => `${m} min left`,
  finalMinutes: (m, critical) => `Final ${m} min · ${critical} critical pending`,
  openP1: (n) => (n === 0 ? "No P1 open" : `${n} P1 open`),
  estimateTitle: "Score so far",
  estimateNote: "An estimate: the server settles the score once at the end.",
  parts: { service: "Service", penalty: "Reopenings", time_bonus: "Time bonus", total: "Total" },
  closedOnTime: (n) => `${n} closed on time`,
  closedLate: (n) => `${n} closed late (half)`,
  reopenings: (n) => `${n} reopening${n === 1 ? "" : "s"} (−15 each)`,
  suggestedTier: (tier) => `Suggested level: ${tier}`,
  estimate: (m) => `≈ ${m} min of work`,
  points: (n) => `${n} pts`,
  scoreTitle: "Score",
  endReason: {
    all_closed: (c) => `Everything closed at ${c}`,
    time_up: (c) => `Time's up at ${c}`,
  },
  bonusRule: "Time bonus: 10 points per 5 minutes left, only in a victory with every case closed.",
  noBonus: "No time bonus: it needs a victory with every case closed.",
  sameSeed: (seed, v) => `Same sequence when you repeat${seed !== null ? ` · seed ${seed}` : ""} · rules ${v}`,
  briefingWaves: "Four waves at 08:00, 08:50, 09:50 and 10:50. A wave's cases are revealed only when it arrives.",
  briefingScore: "P1 120 · P2 80 · P3 50 · P4 30 points, half when closed late; −15 per reopening.",
  sort: "Sort",
  sorts: { risk: "Deadline risk", service: "Known work time", tier: "Level", priority: "Priority" },
  announceWave: (n, count) => `Wave ${n} arrived with ${count} cases`,
  announceFinal: (m, critical) => `${m} minutes left, ${critical} critical pending`,
};
