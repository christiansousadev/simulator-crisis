// strings of the M12 daily challenge (edition, official attempt, practice, result and "my results").
// Merged into SupportStrings as `daily`; pt-BR and es live in locales/<lang>/daily.ts.

export interface DailyStrings {
  title: string;
  menuHint: string;
  open: string;
  edition: (date: string) => string;
  mission: Record<string, string>;
  extra: Record<string, string>;
  game: (title: string) => string;
  conditions: string;
  seed: (seed: number) => string;
  difficulty: string;
  changesAt: (utc: string, local: string) => string;
  official: string;
  officialAvailable: string;
  officialUsed: string;
  practice: string;
  startOfficial: string;
  startPractice: string;
  consumeWarning: string;
  forfeitWarning: string;
  noServer: string;
  streak: (n: number) => string;
  myResults: string;
  noResults: string;
  status: Record<string, string>;
  points: (n: number) => string;
  baseWon: string;
  baseLost: string;
  extraMet: string;
  extraMissed: string;
  challengeWon: string;
  challengeLost: string;
  bestTitle: string;
  practiceLabel: string;
  officialLabel: string;
  noXp: string;
  resultTitle: string;
  breakdown: (inSla: number, late: number, reopenings: number) => string;
}

export const dailyEn: DailyStrings = {
  title: "Daily challenge",
  menuHint: "New at 00:00 UTC",
  open: "Daily challenge",
  edition: (d) => `Edition of ${d} (UTC)`,
  mission: { queue_control: "Queue under control", decisive_clue: "Decisive clue", right_visit: "Right visit", service_sprint: "Service sprint" },
  extra: {
    queue_control: "Close at least five tickets on the first contact",
    decisive_clue: "Get the first hypothesis right in at least two waves",
    right_visit: "Confirm four repairs on the first trip of each ticket",
    service_sprint: "Close every P1 within both of its deadlines",
  },
  game: (t) => `Game: ${t}`,
  conditions: "Same conditions for everyone today: fixed seed, standard difficulty, no extra events, no career perks.",
  seed: (s) => `Seed ${s}`,
  difficulty: "Standard",
  changesAt: (utc, local) => `Changes at ${utc} UTC (${local} your time)`,
  official: "Official attempt",
  officialAvailable: "Your official attempt for today is available.",
  officialUsed: "Today's official attempt is done; new games are practice.",
  practice: "Practice",
  startOfficial: "Start the official attempt",
  startPractice: "Play as practice",
  consumeWarning: "Starting uses today's official attempt. You can resume from the menu. Abandoning or replacing the game ends the attempt.",
  forfeitWarning: "Confirming ends your official attempt. You can only play that edition again as practice.",
  noServer: "The daily challenge needs the server. No local score is created.",
  streak: (n) => (n === 0 ? "No streak yet" : `${n}-day winning streak`),
  myResults: "My results",
  noResults: "No attempt yet.",
  status: { running: "In progress", victory: "Challenge won", defeat: "Not won", abandoned: "Abandoned" },
  points: (n) => `${n} pts`,
  baseWon: "Game won",
  baseLost: "Game lost",
  extraMet: "Extra goal met",
  extraMissed: "Extra goal missed",
  challengeWon: "Daily challenge won",
  challengeLost: "Daily challenge not won",
  bestTitle: "Best by game and rules",
  practiceLabel: "practice",
  officialLabel: "official",
  noXp: "Daily challenges never change the career.",
  resultTitle: "Daily challenge",
  breakdown: (s, l, r) => `${s} on time ×100 · ${l} late ×25 · ${r} reopening${r === 1 ? "" : "s"} ×−30`,
};
