import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useGameStore } from "../../store/useGameStore";
import FloatingCombatText from "./FloatingCombatText";

const initial = useGameStore.getState();

describe("transient callouts", () => {
  afterEach(() => {
    cleanup();
    useGameStore.setState(initial, true);
  });

  it("merges identical callouts into one toast with a counter instead of stacking duplicates", () => {
    render(<FloatingCombatText />);
    act(() => {
      for (let i = 0; i < 4; i++) useGameStore.getState().pushFloatingText("-$4,500 :: REGULATORY FINE", "danger");
      useGameStore.getState().pushFloatingText("Rollback executed", "success");
    });
    expect(screen.getAllByTestId("floating-text")).toHaveLength(2);
    expect(screen.getByTestId("floating-text-count")).toHaveTextContent("×4");
    // a different tone with the same text is a different message
    act(() => useGameStore.getState().pushFloatingText("-$4,500 :: REGULATORY FINE", "warning"));
    expect(screen.getAllByTestId("floating-text")).toHaveLength(3);
  });
});
