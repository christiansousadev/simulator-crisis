import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useGameStore } from "../../store/useGameStore";
import { useGraphicsStore } from "../../store/useGraphicsStore";
import ExteriorGrounds, { ExteriorForeground } from "./ExteriorGrounds";
import { computeLightTargets, layerOpacities, snapLightState } from "./lighting";
import { getCurrentTargets, getLayerOpacity, lightingTargets, publishLightState, setLightingOverride } from "./lightingBus";
import LightingDriver from "./LightingDriver";
import { SceneOverlays, SceneUnderlay } from "./lightLayers";
import SkylineBackdrop from "./SkylineBackdrop";

// THE LIGHTING ARCHITECTURE CONTRACT: a lighting change must only touch layers that are cheap to
// re-rasterize, or nothing but a compositor opacity.

function Scene() {
  return (
    <div>
      <SkylineBackdrop />
      <svg data-testid="office-scene-background">
        <g style={{ transform: "translate(0px, 0px) scale(1)" }}>
          <ExteriorGrounds />
        </g>
      </svg>
      <SceneUnderlay />
      <svg data-testid="office-scene-svg">
        <g>
          <ExteriorForeground />
        </g>
      </svg>
      <SceneOverlays />
    </div>
  );
}

const usesVar = (el: Element) => /var\(--/.test(el.getAttribute("style") ?? "") || [...el.querySelectorAll("[style]")].some((n) => /var\(--/.test(n.getAttribute("style") ?? ""));

afterEach(() => {
  act(() => setLightingOverride(null));
  act(() => publishLightState(snapLightState(computeLightTargets(13, 5)).state));
  useGraphicsStore.setState({ tier: "high" });
});

describe("light layers", () => {
  it("keeps every lighting variable out of the static background and the detailed city", () => {
    const { container } = render(<Scene />);
    expect(usesVar(container.querySelector('[data-testid="office-scene-background"]')!)).toBe(false);
    expect(usesVar(container.querySelector('[data-layer="city-mid"]')!)).toBe(false);
  });

  it("drives the night shade, the tint and the city dusk / night by opacity alone", () => {
    const { container } = render(<Scene />);
    const names = ["shade-exterior", "shade-office", "cityDusk", "cityNight"];
    for (const name of names) {
      const el = container.querySelector(`[data-layer="${name}"]`)!;
      // static content: no variable anywhere inside
      expect([...el.querySelectorAll("[style]")].filter((n) => /var\(--/.test(n.getAttribute("style") ?? ""))).toEqual([]);
    }
    // the tint's only variable is its own (quantized) colour
    const tint = container.querySelector('[data-layer="tint"]')!;
    const tintVars = [...tint.querySelectorAll("[style]")].map((n) => n.getAttribute("style") ?? "").filter((s) => /var\(--/.test(s));
    expect(tintVars.every((s) => s.includes("var(--tint)") && !/var\(--(?!tint)/.test(s))).toBe(true);
    expect(lightingTargets().layers).toBeGreaterThanOrEqual(5);

    const shade = container.querySelector('[data-layer="shade-exterior"]') as SVGSVGElement;
    const before = shade.innerHTML;
    act(() => publishLightState(snapLightState(computeLightTargets(21.5, 5)).state));
    const night = layerOpacities(snapLightState(computeLightTargets(21.5, 5)).state);
    expect(Number(shade.style.opacity)).toBeCloseTo(night.shadeExterior, 2);
    expect(getLayerOpacity("shadeExterior")).toBeCloseTo(night.shadeExterior, 2);
    // nothing inside was touched
    expect(shade.innerHTML).toBe(before);
  });

  it("follows the office camera through the background rig", async () => {
    const { container } = render(<Scene />);
    const rig = container.querySelector('[data-testid="office-scene-background"] > g') as SVGGElement;
    rig.style.transform = "translate(12px, -30px) scale(1.5)";
    await new Promise((r) => setTimeout(r, 0));
    for (const name of ["shade-exterior", "glow", "street", "floor-light"]) {
      const layerRig = container.querySelector(`[data-layer="${name}"] > g`) as SVGGElement;
      expect(layerRig.style.transform).toBe("translate(12px, -30px) scale(1.5)");
    }
  });

  it("can force an hour and rain for benchmarks and captures, and release it", () => {
    useGraphicsStore.setState({ tier: "high" });
    const { container } = render(
      <>
        <LightingDriver />
        <SceneOverlays />
      </>
    );
    act(() => setLightingOverride({ hour: 18.3 }));
    expect(getCurrentTargets()?.dusk).toBeGreaterThan(0.8);
    act(() => setLightingOverride({ hour: 3, rain: 1 }));
    expect(getCurrentTargets()?.late).toBeGreaterThan(0.9);
    expect(getCurrentTargets()?.rain).toBe(1);
    expect(container.querySelector('[data-testid="exterior-rain"]')).not.toBeNull();
    expect((window as unknown as { __IZ_LIGHTING__?: { get: () => unknown } }).__IZ_LIGHTING__?.get()).toBe(getCurrentTargets());
    act(() => setLightingOverride(null));
    const tick = useGameStore.getState().telemetry.tick;
    expect(getCurrentTargets()?.rain).toBe(0);
    expect(tick).toBe(useGameStore.getState().telemetry.tick);
  });
});
