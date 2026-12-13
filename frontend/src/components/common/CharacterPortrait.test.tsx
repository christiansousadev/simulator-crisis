import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CharacterPortrait, { portraitHash, portraitTraits } from "./CharacterPortrait";

describe("CharacterPortrait", () => {
  it("derives the same traits from the same seed, every time", () => {
    expect(portraitTraits("eng-42")).toEqual(portraitTraits("eng-42"));
    expect(portraitHash("eng-42")).toBe(portraitHash("eng-42"));
  });

  it("varies the look across seeds", () => {
    const looks = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(portraitTraits(`eng-${i}`))));
    expect(looks.size).toBeGreaterThan(30);
  });

  it("renders a round, decorative svg by default and a labelled image when titled", () => {
    const { container, rerender, getByRole } = render(<CharacterPortrait seed="eng-1" role="db" size={40} />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg.querySelector("clipPath circle")).not.toBeNull();
    expect(svg.querySelector("rect[width='64'][rx]")).toBeNull();
    rerender(<CharacterPortrait seed="eng-1" role="db" title="Ada Lovelace" />);
    expect(getByRole("img", { name: "Ada Lovelace" })).toBeInTheDocument();
  });
});
