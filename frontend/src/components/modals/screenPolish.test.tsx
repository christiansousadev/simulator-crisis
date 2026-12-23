import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SCREEN_POLISH_STRINGS } from "../../i18n/screenPolishStrings";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import type { SaveSlot } from "../../types/game";
import AchievementsPanel from "../dock/AchievementsPanel";
import CompanyMenu from "./CompanyMenu";
import SaveMenu from "./SaveMenu";
import ScenarioSelectModal from "./ScenarioSelectModal";

// Phase 14: every disabled action says why, loading has a visible state, outcomes have feedback.

vi.mock("../../services/api", () => ({
  api: {
    saves: vi.fn(),
    save: vi.fn(),
    load: vi.fn(),
    getAchievementCatalog: vi.fn(),
    getCosmeticCatalog: vi.fn(),
    unlockCosmetic: vi.fn(),
    getDifficultyPresets: vi.fn(() => Promise.resolve([])),
    getScenarioCatalog: vi.fn(),
    getCareerRecords: vi.fn(() => Promise.resolve([])),
  },
}));
vi.mock("../../utils/simPause", () => ({ simPause: { settled: () => Promise.resolve(), rebase: vi.fn() } }));
vi.mock("../../utils/sound", () => ({
  playUiConfirmSound: vi.fn(),
  playCashSound: vi.fn(),
  playClickSound: vi.fn(),
  playErrorSound: vi.fn(),
  playUiHoverSound: vi.fn(),
  playPlugSound: vi.fn(),
}));

const slot = (n: number): SaveSlot => ({
  slot: n,
  name: `Run ${n}`,
  saved_at: "2026-12-01T10:00:00Z",
  tick: 5,
  scenario_id: null,
  difficulty: "standard",
  budget: 1000,
});

function seed(language: "en" | "pt-BR" | "es" = "en", extra: Partial<ReturnType<typeof useGameStore.getState>["telemetry"]> = {}) {
  useGameStore.setState({ language, telemetry: { ...useGameStore.getState().telemetry, tick: 0, ...extra } });
}

beforeEach(() => {
  vi.mocked(api.saves).mockReset();
  vi.mocked(api.save).mockReset();
});

describe("SaveMenu", () => {
  it("shows a loading state, then empty slots, and explains why saving is unavailable", async () => {
    seed();
    let resolve!: (rows: SaveSlot[]) => void;
    vi.mocked(api.saves).mockReturnValue(new Promise((r) => (resolve = r)));
    render(<SaveMenu />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("open-saves"));
    });
    expect(screen.getByTestId("saves-loading")).toHaveTextContent("Loading saved games");

    await act(async () => resolve([slot(1)]));
    expect(screen.queryByTestId("saves-loading")).toBeNull();
    expect(within(screen.getByTestId("save-slot-2")).getByText("Nothing saved here yet")).toBeInTheDocument();

    // tick 0: no run to save yet, so Save is disabled and points at the reason
    const save = within(screen.getByTestId("save-slot-1")).getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    const reasonId = save.getAttribute("aria-describedby");
    expect(reasonId).toBeTruthy();
    expect(document.getElementById(reasonId!)).toHaveTextContent("advance one hour before saving");
    expect(within(screen.getByTestId("save-slot-1")).getByRole("button", { name: "Load" })).toBeEnabled();
  });

  it("reports a failed fetch as an error line with a retry", async () => {
    seed();
    vi.mocked(api.saves).mockRejectedValue(new Error("boom"));
    render(<SaveMenu />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("open-saves"));
    });
    expect(screen.getByText("Unable to access this game.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });

  it("gives the incompatible save's Load button a reason", async () => {
    seed();
    vi.mocked(api.saves).mockResolvedValue([{ ...slot(1), incompatible: true }]);
    render(<SaveMenu />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("open-saves"));
    });
    const load = within(screen.getByTestId("save-slot-1")).getByRole("button", { name: "Load" });
    expect(load).toBeDisabled();
    expect(load).toHaveAttribute("title", SCREEN_POLISH_STRINGS.en.incompatibleReason);
  });
});

describe("CompanyMenu", () => {
  it("explains the disabled Create button until a name is typed", () => {
    seed("pt-BR");
    render(<CompanyMenu player="p" onSelect={() => {}} />);
    fireEvent.click(screen.getByTestId("local-companies"));
    const create = screen.getByRole("button", { name: "Criar" });
    expect(create).toBeDisabled();
    expect(document.getElementById(create.getAttribute("aria-describedby")!)).toHaveTextContent("Digite um nome de empresa");
    fireEvent.change(screen.getByRole("textbox", { name: "Nome da empresa" }), { target: { value: "Acme" } });
    expect(create).toBeEnabled();
    expect(create).not.toHaveAttribute("aria-describedby");
  });
});

describe("AchievementsPanel cosmetics", () => {
  it("says how many prestige points an unaffordable cosmetic still needs", async () => {
    seed("es", { prestige_points: 10, unlocked_cosmetics: [], achievements_unlocked: [] });
    vi.mocked(api.getAchievementCatalog).mockResolvedValue([]);
    vi.mocked(api.getCosmeticCatalog).mockResolvedValue([{ id: "sofa", name: "Sofa", description: "", prestige_cost: 25 } as never]);
    render(<AchievementsPanel />);
    const button = await screen.findByRole("button", { name: /Sofa/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", "Faltan 15 puntos de prestigio");
    expect(button).toHaveAccessibleName(/Faltan 15 puntos de prestigio/);
  });
});

describe("ScenarioSelectModal", () => {
  it("marks a locked chapter with its unlock requirement and ties it to the disabled launch", async () => {
    seed("pt-BR");
    useGameStore.setState({ scenarioSelectOpen: true });
    vi.mocked(api.getScenarioCatalog).mockResolvedValue([
      { scenario_id: "black_friday_rush", display_name: "BF", duration_ticks: 48, unlocked: true, best_record: { outcome: "victory", final_sla_percentage: 99.9, difficulty: "standard" } },
      { scenario_id: "chaos_engineering_drill", display_name: "Chaos", duration_ticks: 40, unlocked: false, unlock_requirement: "Win BF" },
    ] as never);
    render(<ScenarioSelectModal />);
    const chapter = await screen.findByTestId("chapter-chaos_engineering_drill");
    expect(chapter).toHaveAttribute("title", "Bloqueado: Conclua uma partida ou conquiste o Century Club.");
    expect(within(screen.getByTestId("chapter-black_friday_rush")).getByLabelText("Concluído")).toBeInTheDocument();

    fireEvent.click(chapter);
    const launch = screen.getByTestId("launch-mission");
    expect(launch).toBeDisabled();
    expect(document.getElementById(launch.getAttribute("aria-describedby")!)).toHaveTextContent("Conclua uma partida");
    useGameStore.setState({ scenarioSelectOpen: false });
  });
});

describe("screenPolishStrings", () => {
  it("keeps the three languages complete", () => {
    const en = Object.keys(SCREEN_POLISH_STRINGS.en).sort();
    expect(Object.keys(SCREEN_POLISH_STRINGS["pt-BR"]).sort()).toEqual(en);
    expect(Object.keys(SCREEN_POLISH_STRINGS.es).sort()).toEqual(en);
  });
});
