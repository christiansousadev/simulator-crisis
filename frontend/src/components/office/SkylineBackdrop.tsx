import { memo, useCallback } from "react";
import { useLightScope } from "./lightingBus";

interface SkylineBackdropProps {
  onElement?: (el: HTMLDivElement | null) => void;
}

// The silhouette repeats only beyond the sides of the view. Keep the sun and the
// horizon still while the commuter line and waterfront move with the camera.
const CITY = [
  [-26, 104, 248], [86, 48, 182], [143, 78, 282], [228, 52, 160],
  [283, 90, 222], [386, 58, 132], [450, 65, 198], [530, 88, 110],
  [650, 80, 175], [740, 75, 202], [870, 65, 138], [960, 58, 180],
  [1030, 88, 158], [1123, 109, 211], [1237, 58, 260], [1302, 75, 195],
  [1385, 86, 302], [1482, 51, 208], [1540, 110, 274],
] as const;

function SkylineLayer({ distant = false }: { distant?: boolean }) {
  const roofs = Array.from({ length: 54 }, (_, i) => {
    const h = 23 + (i * 193 + (distant ? 51 : 0)) % 89;
    return `M${i * 31 - 12} 0v-${h}h6v-6h18v6h7v${h}z`;
  }).join("");
  return <path d={roofs} transform={distant ? "translate(0 350)" : "translate(0 419)"} fill={distant ? "#478599" : "#26647b"} opacity={distant ? 0.35 : 0.58} />;
}

function Waterfront() {
  return (
    <g>
      {CITY.map(([x, w, h], i) => (
        <g key={x} transform={`translate(${x} ${494 - h})`}>
          <path d={`M0 0h${w}v${h}H0z`} fill="url(#iz-tower)" />
          <rect width={w} height={h} fill="url(#iz-panels)" />
          <rect width={w - 4} height={h} fill="url(#iz-panes)" style={{ opacity: "calc(.14 + .78 * var(--night))" }} />
          <path d={`M0 0h${w * 0.29}v${h}H0z`} fill="#092039" opacity=".45" />
          <path d={`M${w * 0.29} 0H${w}v${h}`} fill="none" stroke="#a6e6ec" strokeOpacity=".35" strokeWidth="2" />
          <path d={`M8 0v-7h${w * 0.5}v7 M${w - 16} 0v-3h10v3`} fill="#193c50" />
          {i % 3 === 1 && <path d={`M6 4v${h - 4}`} stroke="#62cddf" strokeWidth="2" opacity=".5" />}
          {h > 246 && (
            <g>
              <path d="M22 -7v-45m-9 45v-22M8 -15h28" stroke="#224d63" strokeWidth="2" />
              <circle cx="22" cy="-52" r="1.9" fill="#ff9f75" />
              <rect x="2" y="4" width={w - 4} height="3" fill="#81e3e4" opacity=".6" />
            </g>
          )}
        </g>
      ))}
      <rect y="456" width="1600" height="90" fill="url(#iz-mist)" />
      <rect y="491" width="1600" height="309" fill="url(#iz-river)" />
      <rect y="491" width="1600" height="128" fill="url(#iz-reflection)" opacity=".32" />
      <path d="M0 493H1600" stroke="#abcdc5" strokeWidth="2" opacity=".4" />
      <path d="M0 498H1600" stroke="#ffda8c" strokeWidth="2" strokeDasharray="1 11 3 4 1 12" opacity=".8" />
      <g transform="translate(0 551)">
        <path d="M0 0H1600" stroke="#102c42" strokeWidth="13" />
        {Array.from({ length: 13 }, (_, i) => <path key={i} d={`M${16 + i * 130} 0l16 15v31h10V15L${74 + i * 130} 0`} fill="#102c42" />)}
        <path d="M0 -5H1600" stroke="#aadbe7" strokeOpacity=".55" strokeWidth="1.5" />
        <g className="scene-train motion-only">
          <path d="M0 -9l6 -10h112l11 10z" fill="#9cdcd9" />
          <path d="M8 -15H118" stroke="#184665" strokeWidth="4" strokeDasharray="8 2" />
          <path d="M0 -9H129" stroke="#de9e59" strokeWidth="2" />
          <circle cx="127" cy="-12" r="2" fill="#fff6b7" />
        </g>
      </g>
      <path d="M0 560l50 29 94 -16 146 65 196 -27 162 65h430l192 -37 130 -74 32 14 98 -22 82 8v260H0z" fill="#0c263c" />
      <path d="M0 623l165 -24 72 37 112 -17 80 57 797 2 91 -37 44 13 192 -72 52 7v213H0z" fill="#081b2c" />
      <rect width="1600" height="800" fill="url(#iz-edge)" />
    </g>
  );
}

function SkylineBackdrop({ onElement }: SkylineBackdropProps) {
  const scope = useLightScope();
  const setRef = useCallback((el: HTMLDivElement | null) => {
    scope(el);
    onElement?.(el);
  }, [scope, onElement]);

  return (
    <div ref={setRef} className="absolute pointer-events-none overflow-hidden" style={{ zIndex: 0, inset: "-28px" }} aria-hidden="true">
      <svg viewBox="0 0 1600 800" preserveAspectRatio="none" className="w-full h-full">
        <defs>
          <linearGradient id="iz-tower" x2="0" y2="1">
            <stop stopColor="#295568" /><stop offset="1" stopColor="#0a2841" />
          </linearGradient>
          <linearGradient id="iz-river" x2="0" y2="1">
            <stop stopColor="#387d91" /><stop offset=".45" stopColor="#21516d" /><stop offset="1" stopColor="#102139" />
          </linearGradient>
          <linearGradient id="iz-mist" x2="0" y2="1">
            <stop stopColor="#94d5d6" stopOpacity="0" /><stop offset="1" stopColor="#94d5d6" stopOpacity=".35" />
          </linearGradient>
          <linearGradient id="iz-edge" x2="0" y2="1">
            <stop stopColor="#061222" stopOpacity="0" /><stop offset=".72" stopColor="#061222" stopOpacity=".22" /><stop offset="1" stopColor="#061222" stopOpacity=".94" />
          </linearGradient>
          <pattern id="iz-panels" width="13" height="12" patternUnits="userSpaceOnUse">
            <rect x="3" y="3" width="8" height="6" fill="#0b243c" opacity=".38" />
          </pattern>
          <pattern id="iz-panes" width="65" height="84" patternUnits="userSpaceOnUse">
            <path d="M3 6h8m5 0h8m5 12h8m18 24h8M3 42h8m18 24h8M16 78h8" stroke="#ffda94" strokeWidth="5" />
            <path d="M42 6h8M3 30h8m5 0h8m18 24h8M3 66h8m44 12h8" stroke="#95def2" strokeWidth="4" />
          </pattern>
          <pattern id="iz-reflection" width="160" height="41" patternUnits="userSpaceOnUse">
            <path d="M30 3h37m-55 5h29m54 8h32m-51 9h16M22 32h75m12 7h35" stroke="#77cddc" strokeWidth="2" />
            <path d="M100 6h11m-6 6h8M33 25h11m-4 11h5" stroke="#ffd991" strokeWidth="2" />
          </pattern>
        </defs>
        <path d="M0 240Q80 214 130 225Q224 167 330 230Q420 206 530 244T920 222Q1060 146 1180 215Q1250 212 1360 251Q1510 187 1600 200V431H0Z" opacity=".28" fill="#467e91" />
        <SkylineLayer distant /><SkylineLayer />
        <Waterfront />
        <rect y="128" width="1600" height="672" fill="url(#iz-edge)" style={{ opacity: "calc(.28 * var(--night))" }} />
      </svg>
    </div>
  );
}

export default memo(SkylineBackdrop);
