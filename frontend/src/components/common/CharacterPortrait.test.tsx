import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { characterAppearance } from "../office/characters/appearance";
import { appearanceFor } from "../office/rosterPlan";
import CharacterPortrait, { portraitHash, portraitLook } from "./CharacterPortrait";

describe("CharacterPortrait", () => {
  it("derives the same look from the same seed, every time", () => {
    expect(portraitLook("eng-42", "db")).toEqual(portraitLook("eng-42", "db"));
    expect(portraitHash("eng-42")).toBe(portraitHash("eng-42"));
  });

  it("varies the look across seeds", () => {
    const looks = new Set(Array.from({ length: 40 }, (_, i) => {
      const l = portraitLook(`eng-${i}`, "auth");
      return `${l.skin}|${l.hairStyle}|${l.hairColor}|${l.top}|${l.topColor}|${l.facialHair}|${l.eyewear}`;
    }));
    expect(looks.size).toBeGreaterThan(30);
  });

  it("draws an engineer exactly as the office sprite sees them (same appearance and overrides)", () => {
    const id = "eng-7f3a";
    const o = appearanceFor(id);
    const office = characterAppearance(id, "engineer", { topColor: o.shirtColor, hairColor: o.hairColor, skin: o.skinTone, glasses: o.glasses });
    expect(portraitLook(id, "payments")).toEqual(office);

    const { container } = render(<CharacterPortrait seed={id} role="payments" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("data-hair-style", office.hairStyle);
    expect(svg).toHaveAttribute("data-facial-hair", office.facialHair);
    expect(svg).toHaveAttribute("data-eyewear", office.eyewear);
    expect(svg.querySelector('[data-part="portrait-garment"]')).toHaveAttribute("data-top", office.top);
    const html = svg.innerHTML.toLowerCase();
    expect(html).toContain(office.skin.toLowerCase());
    expect(html).toContain(office.topColor.toLowerCase());
    if (office.hairStyle !== "bald") expect(html).toContain(office.hairColor.toLowerCase());
    expect(Boolean(svg.querySelector('[data-part="portrait-glasses"]'))).toBe(office.eyewear !== "none");
    expect(Boolean(svg.querySelector('[data-part="portrait-beard"]'))).toBe(office.facialHair !== "none" && office.facialHair !== "mustache");
  });

  it("uses the character role directly for non-engineers, and an explicit look wins", () => {
    expect(portraitLook("coach-mentor-ana", "executive")).toEqual(characterAppearance("coach-mentor-ana", "executive"));
    const look = { ...characterAppearance("x", "visitor"), hairStyle: "locs" as const };
    const { container } = render(<CharacterPortrait seed="ignored" look={look} />);
    expect(container.querySelector("svg")).toHaveAttribute("data-hair-style", "locs");
  });

  it("renders every hair style with finite geometry", () => {
    const styles = ["buzz", "short", "sidePart", "quiff", "curly", "afro", "coily", "bun", "topBun", "ponytail", "long", "wavy", "bob", "bald", "braids", "locs"] as const;
    for (const hairStyle of styles) {
      const look = { ...characterAppearance(`h-${hairStyle}`, "casual"), hairStyle };
      const { container, unmount } = render(<CharacterPortrait seed="h" look={look} />);
      expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
      unmount();
    }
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
