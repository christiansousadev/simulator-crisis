import { create } from "zustand";
import type { CareerReceipt, SupportDifficulty } from "../types/support";

// PRESENTATIONAL STATE OF THE SUPPORT GAMES (selection, open panels, in-flight decision). The game
// state itself only lives on the server and arrives in telemetry.support -- nothing here decides a
// rule, a deadline or a result.
export type SupportDockTab = "queue" | "team" | "field" | "investigations" | "night" | "clock" | "operation" | "management" | "network" | "indicators" | "log";
export type QueueFilter = "all" | "overdue" | "unassigned" | "agent";
export type QueueSort = "risk" | "service" | "tier" | "priority";

interface SupportUiState {
  catalogOpen: boolean;
  historyOpen: boolean;
  // M11 career panel and the receipt of the career attempt that just finished (server-confirmed)
  careerOpen: boolean;
  dailyOpen: boolean;
  careerReceipt: CareerReceipt | null;
  // run id whose in-game briefing is open (the game opens paused on it)
  briefingRunId: string | null;
  // result dialog dismissed for this run (the player went back to the office to read it)
  resultDismissedRunId: string | null;
  abandonOpen: boolean;
  selectedTicketId: string | null;
  selectedAgentId: string | null;
  dockTab: SupportDockTab;
  dockCollapsed: boolean;
  filter: QueueFilter;
  sort: QueueSort;
  sending: number;
  // last conditions used to start, for "play again" with the same seed
  lastStart: { modeId: string; difficulty: SupportDifficulty; seed: number | null; missionId?: string | null } | null;

  openCareer: () => void;
  closeCareer: () => void;
  openDaily: () => void;
  closeDaily: () => void;
  setCareerReceipt: (receipt: CareerReceipt | null) => void;
  openCatalog: () => void;
  closeCatalog: () => void;
  openHistory: () => void;
  closeHistory: () => void;
  openBriefing: (runId: string) => void;
  closeBriefing: () => void;
  dismissResult: (runId: string) => void;
  setAbandonOpen: (open: boolean) => void;
  selectTicket: (id: string | null) => void;
  selectAgent: (id: string | null) => void;
  setDockTab: (tab: SupportDockTab) => void;
  setDockCollapsed: (collapsed: boolean) => void;
  setFilter: (filter: QueueFilter) => void;
  setSort: (sort: QueueSort) => void;
  beginSend: () => void;
  endSend: () => void;
  setLastStart: (value: SupportUiState["lastStart"]) => void;
  resetForRun: () => void;
}

export const useSupportStore = create<SupportUiState>((set) => ({
  catalogOpen: false,
  historyOpen: false,
  careerOpen: false,
  dailyOpen: false,
  careerReceipt: null,
  briefingRunId: null,
  resultDismissedRunId: null,
  abandonOpen: false,
  selectedTicketId: null,
  selectedAgentId: null,
  dockTab: "queue",
  dockCollapsed: false,
  filter: "all",
  sort: "risk",
  sending: 0,
  lastStart: null,

  openCareer: () => set({ careerOpen: true }),
  closeCareer: () => set({ careerOpen: false }),
  openDaily: () => set({ dailyOpen: true }),
  closeDaily: () => set({ dailyOpen: false }),
  setCareerReceipt: (receipt) => set({ careerReceipt: receipt }),
  openCatalog: () => set({ catalogOpen: true }),
  closeCatalog: () => set({ catalogOpen: false }),
  openHistory: () => set({ historyOpen: true }),
  closeHistory: () => set({ historyOpen: false }),
  openBriefing: (runId) => set({ briefingRunId: runId }),
  closeBriefing: () => set({ briefingRunId: null }),
  dismissResult: (runId) => set({ resultDismissedRunId: runId }),
  setAbandonOpen: (open) => set({ abandonOpen: open }),
  selectTicket: (id) => set({ selectedTicketId: id }),
  selectAgent: (id) => set({ selectedAgentId: id }),
  setDockTab: (tab) => set({ dockTab: tab, dockCollapsed: false }),
  setDockCollapsed: (collapsed) => set({ dockCollapsed: collapsed }),
  setFilter: (filter) => set({ filter }),
  setSort: (sort) => set({ sort }),
  beginSend: () => set((s) => ({ sending: s.sending + 1 })),
  endSend: () => set((s) => ({ sending: Math.max(0, s.sending - 1) })),
  setLastStart: (value) => set({ lastStart: value }),
  resetForRun: () =>
    set({ selectedTicketId: null, selectedAgentId: null, abandonOpen: false, filter: "all", sort: "risk", dockTab: "queue", resultDismissedRunId: null }),
}));
