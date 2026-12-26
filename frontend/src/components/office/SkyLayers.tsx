import { memo } from "react";
import { useLightScope } from "./lightingBus";

// drifting cloud banks: [top %, width px, height px, duration s, start offset 0..1]
const CLOUDS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [6, 420, 92, 240, 0.08],
  [14, 300, 70, 190, 0.52],
  [22, 520, 104, 300, 0.31],
  [9, 260, 58, 170, 0.77],
  [30, 360, 66, 260, 0.9],
];

// THE SKY BEHIND THE SKYLINE. A static daytime gradient (scene.css, on the office container's
// ::before) under cross-fading morning / afternoon / dawn / sunset / overcast / night / late-night
// layers (each its own compositor layer: the clock only changes their opacities), a sun and a moon
// that travel along their arcs and slow-drifting clouds. Every layer reads the lighting variables
// written on this wrapper (lightingBus scope), so the sky eases with the clock without re-rendering;
// the layers only change opacity / position, and the clouds move with compositor-only transforms.
function SkyLayers() {
  const scope = useLightScope();
  return (
    <div ref={scope} className="iz-sky" aria-hidden="true">
      <div className="iz-sky-layer iz-sky-morning" />
      <div className="iz-sky-layer iz-sky-afternoon" />
      <div className="iz-sky-layer iz-sky-dawn" />
      <div className="iz-sky-layer iz-sky-dusk" />
      <div className="iz-sky-layer iz-sky-overcast" />
      <div className="iz-sky-layer iz-sky-night">
        <div className="iz-stars" />
      </div>
      <div className="iz-sky-layer iz-sky-late" />
      <div className="iz-sun" />
      <div className="iz-moon" />
      <div className="iz-clouds">
        {CLOUDS.map(([top, w, h, dur, offset], i) => (
          <div
            key={i}
            className="iz-cloud"
            style={{
              top: `${top}%`,
              width: w,
              height: h,
              // resting spot under reduced motion (no animation): spread across the sky
              transform: `translateX(${Math.round(offset * 95)}vw)`,
              animationDuration: `${dur}s`,
              animationDelay: `${-dur * offset}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export default memo(SkyLayers);
