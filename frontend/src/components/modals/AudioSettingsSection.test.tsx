import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_VOLUMES, useAudioStore } from "../../store/useAudioStore";
import { useGameStore } from "../../store/useGameStore";
import * as sound from "../../utils/sound";
import AudioSettingsSection from "./AudioSettingsSection";
import SettingsModal from "./SettingsModal";

const LABELS = ["Master", "Music", "Ambience", "Interface", "Alerts", "Effects"];

describe("Settings > Audio", () => {
  beforeEach(() => {
    localStorage.clear();
    useGameStore.setState({ language: "en", settingsOpen: true });
    useAudioStore.setState({ volumes: { ...DEFAULT_VOLUMES }, muted: false });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("offers six labelled, keyboard-operable sliders with spoken values", () => {
    render(<AudioSettingsSection />);
    for (const name of LABELS) {
      const slider = screen.getByRole("slider", { name });
      // a native range input: arrows, Page Up/Down, Home and End work out of the box
      expect(slider.tagName).toBe("INPUT");
      expect(slider).toHaveAttribute("type", "range");
      expect(slider).not.toBeDisabled();
      expect(slider).not.toHaveAttribute("tabindex", "-1");
      expect(slider).toHaveAccessibleDescription();
    }
    expect(screen.getByRole("slider", { name: "Ambience" })).toHaveAttribute("aria-valuetext", "60 percent");
    expect(screen.getByRole("slider", { name: "Alerts" })).toHaveValue("100");
  });

  it("writes each slider to its own bus and persists it", () => {
    render(<AudioSettingsSection />);
    fireEvent.change(screen.getByRole("slider", { name: "Alerts" }), { target: { value: "35" } });
    fireEvent.change(screen.getByRole("slider", { name: "Ambience" }), { target: { value: "10" } });
    const { volumes } = useAudioStore.getState();
    expect(volumes.alerts).toBe(0.35);
    expect(volumes.ambience).toBe(0.1);
    expect(volumes.sfx).toBe(DEFAULT_VOLUMES.sfx);
    expect(screen.getByRole("slider", { name: "Alerts" })).toHaveAttribute("aria-valuetext", "35 percent");
    expect(JSON.parse(localStorage.getItem("incidentzero.audio_mix")!).volumes.alerts).toBe(0.35);
  });

  it("previews the bus when a keyboard adjustment ends", () => {
    const preview = vi.spyOn(sound, "playBusPreview").mockImplementation(() => {});
    render(<AudioSettingsSection />);
    fireEvent.keyUp(screen.getByRole("slider", { name: "Effects" }), { key: "ArrowRight" });
    expect(preview).toHaveBeenCalledWith("sfx");
    fireEvent.keyUp(screen.getByRole("slider", { name: "Effects" }), { key: "Tab" });
    expect(preview).toHaveBeenCalledTimes(1);
  });

  it("mutes everything from one toggle and says so on every slider", () => {
    render(<AudioSettingsSection />);
    const toggle = screen.getByRole("checkbox", { name: "Mute all audio" });
    fireEvent.click(toggle);
    expect(useAudioStore.getState().muted).toBe(true);
    expect(sound.isAudioMuted()).toBe(true);
    expect(screen.getByRole("slider", { name: "Music" })).toHaveAttribute("aria-valuetext", "50 percent, muted");
    fireEvent.click(toggle);
    expect(useAudioStore.getState().muted).toBe(false);
  });

  it("is translated", () => {
    useGameStore.setState({ language: "pt-BR" });
    render(<AudioSettingsSection />);
    expect(screen.getByRole("slider", { name: "Ambiente" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Silenciar todo o áudio" })).toBeInTheDocument();
  });

  it("is part of the settings dialog", () => {
    render(<SettingsModal />);
    expect(screen.getByTestId("audio-settings")).toBeInTheDocument();
    expect(screen.getAllByRole("slider")).toHaveLength(6);
  });
});
