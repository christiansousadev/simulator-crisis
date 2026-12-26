import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { loadLanguage } from "../../i18n/loadLanguage";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import type { SaveSlot } from "../../types/game";
import { getOrCreatePlayerId } from "../../utils/playerId";
import SaveMenu from "./SaveMenu";
import ScenarioSelectModal from "./ScenarioSelectModal";
import SettingsModal from "./SettingsModal";

vi.mock("../menu/scenes/ModeScene", () => ({ default: () => null }));
vi.mock("../../utils/simPause", () => ({ simPause: { settled: async () => {}, rebase: vi.fn() } }));
vi.mock("../../utils/sound", () => ({ playPlugSound: vi.fn(), playUiConfirmSound: vi.fn() }));

const saved: SaveSlot = {
  slot: 2, name: "Plantão", saved_at: "2026-12-01T10:00:00Z",
  tick: 5, scenario_id: null, difficulty: "standard", budget: 1000,
};

beforeAll(() => loadLanguage("pt-BR"));
beforeEach(() => {
  useGameStore.setState({
    language: "pt-BR", reducedMotionPref: "on", settingsOpen: false, scenarioSelectOpen: false,
    telemetry: { ...useGameStore.getState().telemetry, tick: 5, player_id: getOrCreatePlayerId(), is_running: false },
  });
});
afterEach(() => { vi.restoreAllMocks(); });

it("keeps a single chapter in the Tab order and sends Enter to the selected difficulty", async () => {
  const user = userEvent.setup();
  useGameStore.setState({ scenarioSelectOpen: true });
  vi.spyOn(api, "getDifficultyPresets").mockResolvedValue([]);
  vi.spyOn(api, "getCareerRecords").mockResolvedValue([]);
  vi.spyOn(api, "getScenarioCatalog").mockResolvedValue([
    { scenario_id: "black_friday_rush", display_name: "BF", duration_ticks: 48 },
    { scenario_id: "chaos_engineering_drill", display_name: "Chaos", duration_ticks: 40 },
  ]);
  render(<ScenarioSelectModal />);
  const first = await screen.findByTestId("chapter-black_friday_rush");
  const second = screen.getByTestId("chapter-chaos_engineering_drill");
  await user.click(first);
  expect(first).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(second).toHaveFocus();
  expect(second).toHaveAttribute("aria-pressed", "true");
  expect([first, second, screen.getByTestId("chapter-sandbox")].map((button) => button.tabIndex)).toEqual([-1, 0, -1]);
  await user.keyboard("{Enter}");
  expect(screen.getByTestId("difficulty-standard")).toHaveFocus();
  expect(second).toHaveAttribute("aria-pressed", "true");
});

async function openSaves() {
  const user = userEvent.setup();
  vi.spyOn(api, "saves").mockResolvedValue([saved]);
  render(<SaveMenu />);
  await user.click(screen.getByTestId("open-saves"));
  await screen.findByTestId("save-slot-2");
  return user;
}

it.each(["Carregar", "Salvar"])("focuses Cancelar for %s on an occupied slot and backs out one step per Escape", async (label) => {
  const user = await openSaves();
  const trigger = within(screen.getByTestId("save-slot-2")).getByRole("button", { name: label });
  await user.click(trigger);
  expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(screen.queryByTestId("confirm-checkpoint")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(screen.getByTestId("open-saves")).toHaveFocus();
});

it("saves a new name on Enter but requires an explicit click or keypress on overwrite", async () => {
  const user = await openSaves();
  const save = vi.spyOn(api, "save").mockResolvedValue({ ...saved, slot: 1, name: "Operação" });
  const trigger = within(screen.getByTestId("save-slot-1")).getByRole("button", { name: "Salvar" });
  await user.click(trigger);
  const field = screen.getByRole("textbox");
  expect(field).toHaveFocus();
  await user.clear(field);
  await user.keyboard("Operação{Enter}");
  expect(save).toHaveBeenCalledWith(1, "Operação");
  expect(trigger).toHaveFocus();
  await user.click(trigger);
  await user.click(screen.getByRole("textbox"));
  await user.keyboard("{Enter}");
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
  await user.click(screen.getByTestId("confirm-checkpoint"));
  expect(save).toHaveBeenCalledTimes(2);
  expect(trigger).toHaveFocus();
});

it("allows Escape during a slow listing and ignores old results after reopening", async () => {
  const user = userEvent.setup();
  let finish!: (slots: SaveSlot[]) => void;
  vi.spyOn(api, "saves").mockReturnValueOnce(new Promise((resolve) => { finish = resolve; })).mockResolvedValue([]);
  render(<SaveMenu />);
  const trigger = screen.getByTestId("open-saves");
  await user.click(trigger);
  await screen.findByTestId("saves-loading");
  screen.getByRole("button", { name: "Fechar" }).focus();
  await user.keyboard("{Escape}");
  expect(trigger).toHaveFocus();
  await user.click(trigger);
  await screen.findByTestId("save-slot-2");
  await act(async () => finish([saved]));
  expect(screen.queryByText("Plantão")).not.toBeInTheDocument();
});

it("takes keyboard users to the current language when following the settings shortcut", async () => {
  const user = userEvent.setup();
  useGameStore.setState({ settingsOpen: true });
  render(<SettingsModal />);
  const shortcut = screen.getByRole("button", { name: "Idioma" });
  act(() => shortcut.focus());
  await user.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: "Português" })).toHaveFocus();
});
