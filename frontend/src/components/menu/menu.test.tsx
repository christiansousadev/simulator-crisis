import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MENU_STRINGS } from "../../i18n/menuStrings";
import { useGameStore } from "../../store/useGameStore";
import { useSceneCover } from "../../store/useSceneCover";
import type { Engineer } from "../../types/game";
import { coverCast, officeStaff } from "../office/coverCast";
import { coverClipPx, offscreenHz, runCoverCamera, stillHz } from "../office/coverShots";
import CableNav, { CableOption } from "./CableNav";
import { Choice, Fader, Rocker } from "./Controls";
import LockoutTag from "./LockoutTag";
import ModeScene, { SCENE_IDS } from "./scenes/ModeScene";
import Stage from "./Stage";

beforeEach(() => useGameStore.setState({ language: "en", reducedMotionPref: "on" }));
afterEach(() => {
  cleanup();
  useGameStore.setState({ reducedMotionPref: "system", titleScreenVisible: true });
});

describe("CableNav", () => {
  const options = (onCurrent = vi.fn(), hover = true) => {
    render(
      <CableNav label="Menu" onCurrent={onCurrent} hover={hover}>
        <CableOption itemKey="a" label="First" />
        <CableOption itemKey="b" label="Second" preselected />
        <CableOption itemKey="c" label="Third" />
      </CableNav>
    );
    return onCurrent;
  };
  const at = (name: string) => screen.getByRole("button", { name });

  it("marks only the preselected option", () => {
    const onCurrent = options();
    expect(at("Second")).toHaveAttribute("data-current", "true");
    expect(document.querySelectorAll("[data-current]")).toHaveLength(1);
    expect(onCurrent).toHaveBeenLastCalledWith("b");
  });

  it("shows the visible settings section again after the shortcut loses focus", async () => {
    render(
      <>
        <CableNav label="Settings" activeKey="graphics" hover={false}>
          <CableOption itemKey="audio" label="Audio" />
          <CableOption itemKey="graphics" label="Graphics" />
        </CableNav>
        <button type="button">Quality</button>
      </>
    );
    expect(at("Graphics")).toHaveAttribute("data-current", "true");
    act(() => at("Audio").focus());
    expect(at("Audio")).toHaveAttribute("data-current", "true");
    expect(at("Graphics")).not.toHaveAttribute("data-current");
    await act(async () => at("Quality").focus());
    expect(at("Graphics")).toHaveAttribute("data-current", "true");
    expect(at("Audio")).not.toHaveAttribute("data-current");
    expect(at("Quality")).toHaveFocus();
  });

  it("gives each catalog choice a distinct icon without changing the spoken label", () => {
    const choices = SCENE_IDS.filter((id) => id !== "result" && id !== "promotion");
    render(
      <CableNav label="Catalog">
        {choices.map((id) => <CableOption key={id} itemKey={id} label={id} />)}
      </CableNav>
    );
    const icons = choices.map((id) => at(id).querySelector('svg[aria-hidden="true"]')?.innerHTML);
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(choices.length);
  });

  it("follows the arrow keys, wrapping, and reports each option", () => {
    const onCurrent = options();
    act(() => at("Second").focus());
    fireEvent.keyDown(at("Second"), { key: "ArrowDown" });
    expect(at("Third")).toHaveFocus();
    expect(at("Third")).toHaveAttribute("data-current", "true");
    expect(onCurrent).toHaveBeenLastCalledWith("c");
    fireEvent.keyDown(at("Third"), { key: "ArrowDown" });
    expect(at("First")).toHaveFocus();
  });

  it("moves with a mouse in motion, but not when moving changes a choice", () => {
    options();
    fireEvent.pointerMove(at("Third"), { pointerType: "mouse" });
    expect(at("Third")).toHaveAttribute("data-current", "true");
    cleanup();
    options(vi.fn(), false);
    fireEvent.pointerMove(at("Third"), { pointerType: "mouse" });
    expect(at("Second")).toHaveAttribute("data-current", "true");
  });
});

describe("Stage", () => {
  it("opens on its first choice, goes back with Escape and rests the office behind it", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const { unmount } = render(
      <Stage open onClose={onClose} title="Place" back={{ label: "Close", onClick: onClose }} heading={null} view={<i />}
        wall={<CableNav label="Menu"><CableOption label="Go" /></CableNav>} />
    );
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.getByRole("dialog", { name: "Place" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go" })).toHaveFocus();
    expect(useSceneCover.getState().covers).toBe(1);
    fireEvent.keyDown(screen.getByRole("button", { name: "Go" }), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(useSceneCover.getState().covers).toBe(0);
    vi.useRealTimers();
  });

  it("keeps the office awake when the game must stay in sight", () => {
    vi.useFakeTimers();
    render(<Stage open through onClose={() => {}} title="Pause" heading={null} wall={<button>x</button>} />);
    act(() => { vi.advanceTimersByTime(600); });
    expect(useSceneCover.getState().covers).toBe(0);
    vi.useRealTimers();
  });
});

describe("controls", () => {
  it("chooses with the arrow keys like a radio group", () => {
    const onPick = vi.fn();
    render(<Choice label="Level" value="b" onPick={onPick} options={[{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }]} />);
    fireEvent.keyDown(screen.getByRole("radio", { name: "B" }), { key: "ArrowRight" });
    expect(onPick).toHaveBeenLastCalledWith("c");
    fireEvent.click(screen.getByRole("radio", { name: "A" }));
    expect(onPick).toHaveBeenLastCalledWith("a");
  });

  it("keeps real inputs under the rocker and the fader", () => {
    const flip = vi.fn();
    const slide = vi.fn();
    const settle = vi.fn();
    render(<><Rocker label="Shake" checked={false} onChange={flip} /><Fader label="Volume" value={40} display="40%" min={0} max={100} step={5} onChange={slide} onSettle={settle} hint="Everything" /></>);
    fireEvent.click(screen.getByRole("checkbox", { name: "Shake" }));
    expect(flip).toHaveBeenCalledWith(true);
    const fader = screen.getByRole("slider", { name: "Volume" });
    fireEvent.change(fader, { target: { value: "65" } });
    expect(slide).toHaveBeenCalledWith(65);
    fireEvent.keyUp(fader, { key: "ArrowRight" });
    expect(settle).toHaveBeenCalledTimes(1);
    expect(fader).toHaveAccessibleDescription("Everything");
  });

  it("puts the safe answer first and focused on a destructive step", () => {
    render(<LockoutTag titleId="t" title="Restart?" body="It ends here" keep={{ label: "Cancel", onClick: () => {} }} go={{ label: "Restart", onClick: () => {} }} />);
    expect(screen.getByRole("alertdialog", { name: "Restart?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });
});

describe("mode scenes", () => {
  it("covers the ten games, the three lessons, the classic, the career and the daily", () => {
    for (const id of ["help_desk", "technical_investigation", "field_support", "night_shift", "it_management", "isp_support", "managed_services", "crisis_room", "time_attack", "survival", "academy_triage", "academy_diagnosis", "academy_visit", "classic", "career", "daily"]) expect(SCENE_IDS).toContain(id);
  });

  it.each(SCENE_IDS)("draws %s with people in it, as decoration by default", (id) => {
    const { container } = render(<ModeScene modeId={id} />);
    const svg = container.querySelector("svg.ms-canvas")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg.querySelectorAll(".cf-person").length).toBeGreaterThan(0);
    expect(container.innerHTML).not.toMatch(/NaN|undefined/);
    // one scene is one budget: the largest one stays well under the office's own node count
    expect(svg.querySelectorAll("*").length).toBeLessThan(2600);
  });
});

describe("the cover never touches the game", () => {
  const telemetry = () => useGameStore.getState().telemetry;

  it("lends a day team only to an empty company on the title", () => {
    const empty = { ...telemetry(), engineers: [], support: null };
    expect(coverCast({ titleScreenVisible: true, telemetry: empty }).length).toBeGreaterThan(0);
    expect(coverCast({ titleScreenVisible: false, telemetry: empty })).toHaveLength(0);
    const own = [{ id: "e1" } as Engineer];
    expect(officeStaff({ titleScreenVisible: true, telemetry: { ...empty, engineers: own } })).toBe(own);
  });

  it("keeps the desk team away until the server has sent the services their desks belong to", () => {
    const waiting = { ...telemetry(), engineers: [], support: null, services: [] };
    const early = coverCast({ titleScreenVisible: true, telemetry: waiting });
    expect(early.length).toBeGreaterThan(0);
    expect(early.every((e) => e.assigned_service_id === null)).toBe(true);
    // the same list every time: it is read inside store selectors
    expect(coverCast({ titleScreenVisible: true, telemetry: waiting })).toBe(early);
    const services = [{ id: "srv-auth" }] as ReturnType<typeof telemetry>["services"];
    expect(coverCast({ titleScreenVisible: true, telemetry: { ...waiting, services } }).some((e) => e.assigned_service_id)).toBe(true);
  });

  it("leaves telemetry untouched while a scene plays", () => {
    const before = telemetry();
    render(<ModeScene modeId="help_desk" />);
    expect(telemetry()).toBe(before);
    expect(telemetry().engineers.some((e) => e.id.startsWith("cover-"))).toBe(false);
  });
});

describe("menuStrings", () => {
  it("keeps the three languages complete and non-empty", () => {
    const keys = Object.keys(MENU_STRINGS.en).sort();
    for (const lang of ["pt-BR", "es"] as const) {
      expect(Object.keys(MENU_STRINGS[lang]).sort()).toEqual(keys);
      for (const value of Object.values(MENU_STRINGS[lang])) if (typeof value === "string") expect(value.trim()).not.toBe("");
    }
  });
});

describe("people hidden by the title's wall", () => {
  it("only trims the view while the title is up, on wide windows", () => {
    const controller = { getTarget: () => ({ x: 0, y: 0, scale: 1 }), getLevels: () => ({ strategic: 1, operational: 1, detailed: 1 }), flyToWorld: vi.fn(), flyTo: vi.fn() };
    expect(coverClipPx(1600)).toBe(0);
    const leave = runCoverCamera(controller as unknown as Parameters<typeof runCoverCamera>[0], () => false);
    expect(coverClipPx(1600)).toBeCloseTo(280);
    // nobody is being directed: still people on the light tiers and hidden ones slow down, high tiers do not
    expect([stillHz(12, false), stillHz(20, false), stillHz(24, false), offscreenHz()]).toEqual([6, 10, 24, 2]);
    leave();
    expect(coverClipPx(1600)).toBe(0);
    expect([stillHz(12, false), stillHz(20, false), stillHz(24, true), offscreenHz()]).toEqual([12, 20, 12, 5]);
    // the player's own framing comes back
    expect(controller.flyTo).toHaveBeenCalledWith({ x: 0, y: 0, scale: 1 }, expect.anything());
  });
});
