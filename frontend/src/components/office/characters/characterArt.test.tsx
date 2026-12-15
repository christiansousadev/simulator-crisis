import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CharacterAnimator, type AnimInputs } from "./animator";
import { characterAppearance, inkOf, type CharacterAppearance, type CharacterRole, type HairStyle } from "./appearance";
import CharacterFigure from "./CharacterFigure";
import { FigureRenderer, outlineUnits } from "./renderFigure";
import { handPath, headOutline, limbAdd, limbBegin, limbEnd } from "./shapes";

const ALL_HAIR: HairStyle[] = ["buzz", "short", "sidePart", "quiff", "curly", "afro", "coily", "bun", "topBun", "ponytail", "long", "wavy", "bob", "bald", "braids", "locs"];
const ROLES: CharacterRole[] = ["engineer", "executive", "casual", "manager", "receptionist", "visitor", "technician", "barista"];

// node budget: the previous art pass measured 108-126 elements per person (avg 118); this pass may
// add at most +30 %
const BEFORE_MAX = 126;

const inputs = (over: Partial<AnimInputs> = {}): AnimInputs => ({
  x: 2, y: 2, z: 0, travelMs: 0, easing: "ease-in-out", restYaw: 0, seated: false, lounging: false, typing: false, leaning: false,
  holdsMug: false, carriesLaptop: false, alarmed: false, cheering: false, brewing: false, action: null, activity: null, wary: false,
  mood: "idle", gestures: [], lookAt: null, panicStyle: "head", reduced: false, ...over,
});

function paint(look: CharacterAppearance, yaw: number, screenPx = 115) {
  const { container, unmount } = render(
    <svg>
      <g className="ol-rig">
        <CharacterFigure look={look} uid="t" />
      </g>
    </svg>
  );
  const rig = container.querySelector(".ol-rig") as SVGGElement;
  const anim = new CharacterAnimator(look, inputs({ restYaw: yaw }));
  for (let t = 0; t < 300; t += 1000 / 60) anim.update(1 / 60, t);
  new FigureRenderer(rig, look).draw(anim, { mug: false, phone: false, paddle: false, laptop: false, glowColor: null, screenPx, detailMinPx: 48 });
  return { rig, unmount };
}

describe("appearance coverage", () => {
  it("reaches every hair style and both new roles' wardrobe marks", () => {
    const seen = new Set<HairStyle>();
    for (let i = 0; i < 600; i++) seen.add(characterAppearance(`cast-${i}`, ROLES[i % ROLES.length]).hairStyle);
    expect([...seen].sort()).toEqual([...ALL_HAIR].sort());
    const techs = Array.from({ length: 30 }, (_, i) => characterAppearance(`tech-${i}`, "technician"));
    expect(techs.filter((t) => t.top === "vest").length).toBeGreaterThan(12);
    expect(techs.every((t) => t.shoes === "boots")).toBe(true);
    expect(Array.from({ length: 10 }, (_, i) => characterAppearance(`bar-${i}`, "barista")).every((b) => b.apronColor !== null)).toBe(true);
  });

  it("keeps a person's look deterministic per key", () => {
    for (const role of ROLES) expect(characterAppearance("same-key", role)).toEqual(characterAppearance("same-key", role));
  });

  it("outlines every material in a darker tone of itself, never pure black", () => {
    for (const c of ["#3f7f7a", "#f6d7bd", "#eef2f6", "#1f1712"]) {
      const ink = inkOf(c);
      expect(ink).not.toBe("#000000");
      expect(ink).not.toBe(c);
    }
  });
});

describe("character figure", () => {
  it("stays within the node budget (+30 % of the previous pass) for every role and hair style", () => {
    const counts: number[] = [];
    for (let i = 0; i < 48; i++) {
      const base = characterAppearance(`budget-${i}`, ROLES[i % ROLES.length]);
      const look = { ...base, hairStyle: ALL_HAIR[i % ALL_HAIR.length], backpack: i % 7 === 0, headset: i % 3 === 0 };
      const { container, unmount } = render(
        <svg>
          <CharacterFigure look={look} uid="n" />
        </svg>
      );
      counts.push(container.querySelector('[data-part="figure"]')!.querySelectorAll("*").length + 1);
      unmount();
    }
    expect(Math.max(...counts)).toBeLessThanOrEqual(Math.round(BEFORE_MAX * 1.3));
    expect(counts.reduce((a, b) => a + b, 0) / counts.length).toBeLessThanOrEqual(118 * 1.3);
  });

  it("paints finite geometry for every hair style from the front, the side and the back", () => {
    for (const hairStyle of ALL_HAIR) {
      for (const yaw of [Math.PI / 4, -Math.PI / 4, (-3 * Math.PI) / 4]) {
        const look = { ...characterAppearance(`paint-${hairStyle}`, "casual"), hairStyle };
        const { rig, unmount } = paint(look, yaw);
        expect(rig.innerHTML).not.toMatch(/NaN|Infinity/);
        expect(rig.querySelector('[data-part="skull"]')!.getAttribute("d")).toMatch(/^M.*Z$/);
        if (hairStyle !== "bald") expect(rig.querySelector('[data-part="hair-cap"]')!.getAttribute("d")).toMatch(/^M/);
        unmount();
      }
    }
  });

  it("switches level of detail by on-screen size and sets a zoom-aware outline width", () => {
    const look = characterAppearance("lod", "engineer");
    const far = paint(look, 0, 30);
    expect(far.rig).toHaveAttribute("data-lod", "low");
    const farOw = parseFloat(far.rig.style.getPropertyValue("--cf-ow"));
    far.unmount();
    const mid = paint(look, 0, 65);
    expect(mid.rig).toHaveAttribute("data-lod", "mid");
    mid.unmount();
    const near = paint(look, 0, 115);
    expect(near.rig).toHaveAttribute("data-lod", "high");
    // fine layer: sclera of a facing eye and the lid line are drawn close up
    expect(near.rig.querySelector('[data-part="lids"]')!.getAttribute("d")).toMatch(/^M/);
    const nearOw = parseFloat(near.rig.style.getPropertyValue("--cf-ow"));
    near.unmount();
    // thinner in user units when zoomed in, so the contour stays ~1 px on screen
    expect(nearOw).toBeLessThan(farOw);
  });

  it("keeps outlines between ~0.7 and ~1.3 screen px at every zoom", () => {
    for (const px of [30, 48, 65, 90, 115, 160]) {
      const units = outlineUnits(px, 54);
      const onScreen = units * (px / 54);
      expect(onScreen).toBeGreaterThan(0.6);
      expect(onScreen).toBeLessThan(1.4);
    }
  });

  it("draws the tucked shirt without a waist bag: the trousers' seat ends below the belt", () => {
    const look = { ...characterAppearance("tucked", "executive"), top: "shirt" as const };
    const { rig, unmount } = paint(look, 0);
    expect(rig.querySelector('[data-part="pants-top"]')!.getAttribute("d")).toMatch(/^M.*Z$/);
    expect(rig.querySelector('[data-part="pants-top"]')!.getAttribute("stroke")).toBeNull();
    unmount();
  });
});

describe("shape builders", () => {
  it("build closed, finite limb, hand and head outlines", () => {
    limbBegin();
    limbAdd(0, 0, 6);
    limbAdd(1, 8, 5);
    limbAdd(0, 16, 4.5);
    limbAdd(0.5, 22, 3.4);
    const limb = limbEnd();
    expect(limb).toMatch(/^M.*Z$/);
    expect(limb).not.toMatch(/NaN|Infinity/);
    const hand = handPath(0, 0, 0, 3, 3, 1);
    expect(hand).toMatch(/^M.*Z$/);
    for (const phi of [0, 0.8, 1.57, 2.6, -2.6]) expect(headOutline(6, 6.6, phi, { jaw: 1, chin: 0.5, beard: 0 })).not.toMatch(/NaN/);
  });
});
