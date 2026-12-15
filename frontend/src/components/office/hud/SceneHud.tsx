import type { ReactNode } from "react";

// CENTRALISED LAYOUT FOR EVERYTHING DRAWN OVER THE OFFICE SCENE.
//
// Before, every overlay (camera dock, zoom levels, rack inspector, objective hint, Feature Freeze
// banner, alert stack, objective tracker, minimap, build palette, follow chip) was absolutely
// positioned with its own fixed offsets, unaware of the others: the freeze banner covered the build
// button, the camera dock covered the inspector, the inspector covered the hint.
//
// Now the scene HUD is ONE grid with three reserved columns. Each overlay is placed in a region and
// flows inside it, so when a panel opens the others in that region move predictably instead of
// overlapping:
//
//   ┌ left ─────────────┬ center ──────────────┬ right ─────────────┐
//   │ camera toolbar    │ emergency banner(s)  │ build palette      │
//   │ inspector (grows, │ follow / cinematic   │ objectives         │
//   │   scrolls)        │   chip               │ alerts (scroll)    │
//   │        ⋮          │          ⋮           │        ⋮           │
//   │ hint (bottom)     │ notifications        │ minimap (bottom)   │
//   └───────────────────┴──────────────────────┴────────────────────┘
//
// The grid itself ignores the pointer; only the overlays inside it receive clicks, so the scene
// stays draggable everywhere else. World-anchored UI (tooltips, the rack radial menu) is not part
// of this grid: it follows the camera.

export type HudRegion = "left-top" | "left-bottom" | "center-top" | "center-bottom" | "right-top" | "right-bottom";

interface SceneHudProps {
  leftTop?: ReactNode;
  leftBottom?: ReactNode;
  centerTop?: ReactNode;
  centerBottom?: ReactNode;
  rightTop?: ReactNode;
  rightBottom?: ReactNode;
}

export default function SceneHud({ leftTop, leftBottom, centerTop, centerBottom, rightTop, rightBottom }: SceneHudProps) {
  return (
    <div data-testid="scene-hud" className="scene-hud" data-camera-ignore-children>
      <div className="scene-hud-col scene-hud-left" data-hud-column="left">
        <div className="scene-hud-stack items-start min-h-0" data-hud-region="left-top">
          {leftTop}
        </div>
        <div className="scene-hud-stack items-start" data-hud-region="left-bottom">
          {leftBottom}
        </div>
      </div>
      <div className="scene-hud-col scene-hud-center" data-hud-column="center">
        <div className="scene-hud-stack items-center" data-hud-region="center-top">
          {centerTop}
        </div>
        <div className="scene-hud-stack items-center" data-hud-region="center-bottom">
          {centerBottom}
        </div>
      </div>
      <div className="scene-hud-col scene-hud-right" data-hud-column="right">
        <div className="scene-hud-stack items-end min-h-0" data-hud-region="right-top">
          {rightTop}
        </div>
        <div className="scene-hud-stack items-end" data-hud-region="right-bottom">
          {rightBottom}
        </div>
      </div>
    </div>
  );
}
