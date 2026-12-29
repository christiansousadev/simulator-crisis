import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useDisplay } from "../../store/useDisplay";
import { useGameStore } from "../../store/useGameStore";
import { useGraphicsStore } from "../../store/useGraphicsStore";
import SettingsModal from "./SettingsModal";

beforeEach(() => {
  useGameStore.setState({ language: "en", settingsOpen: true });
  useGraphicsStore.getState().setPref("auto");
  useDisplay.setState({ quality: "auto" });
});

describe("SettingsModal graphics quality", () => {
  it("offers the five tiers, with low labelled Economy", () => {
    render(<SettingsModal />);
    const group = screen.getByRole("radiogroup", { name: "Graphics quality" });
    const options = Array.from(group.querySelectorAll('[role="radio"]')).map((el) => el.textContent);
    expect(options).toEqual(["Auto", "Economy", "Medium", "High", "Ultra"]);
    expect(screen.getByRole("radio", { name: "Auto" })).toHaveAttribute("aria-checked", "true");
  });

  it("writes the choice to the graphics store and keeps the display budget in step", () => {
    render(<SettingsModal />);
    fireEvent.click(screen.getByTestId("quality-eco"));
    expect(useGraphicsStore.getState().pref).toBe("low");
    expect(useDisplay.getState().quality).toBe("eco");
    fireEvent.click(screen.getByRole("radio", { name: "Ultra" }));
    expect(useGraphicsStore.getState().pref).toBe("ultra");
    expect(useGraphicsStore.getState().tier).toBe("ultra");
    expect(useDisplay.getState().quality).toBe("full");
    expect(screen.getByRole("radio", { name: "Ultra" })).toHaveAttribute("aria-checked", "true");
  });
});

describe("SettingsModal camera preferences", () => {
  it("toggles and persists the contextual P1 glide", async () => {
    const { useCameraPrefsStore } = await import("../../store/useCameraPrefsStore");
    useCameraPrefsStore.getState().setAutoFocusP1(true);
    useGameStore.setState({ settingsOpen: true, language: "en" });
    render(<SettingsModal />);
    const toggle = screen.getByRole("checkbox", { name: "Glide to new P1 incidents" });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(useCameraPrefsStore.getState().autoFocusP1).toBe(false);
    expect(localStorage.getItem("incidentzero.camera_auto_focus")).toBe("false");
    useCameraPrefsStore.getState().setAutoFocusP1(true);
  });
});
