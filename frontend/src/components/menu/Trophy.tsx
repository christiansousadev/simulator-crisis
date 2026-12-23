import { memo } from "react";
import { EspressoMachine, ReceptionDesk, Sofa } from "../office/OfficeProps";
import IsoBox from "../office/IsoBox";
import { LightGradients } from "../office/FloorDecals";

// WHAT STANDS ON THE SHELF. Three objects, each with its own silhouette so the outcome reads without
// colour: a cup on a plinth, a scorched server blade, a packed cardboard box. Light from the upper left.
const METALS: Record<string, [string, string, string, string]> = {
  intern: ["#f0b98a", "#b8733f", "#7c4420", "#ffdcbf"],
  standard: ["#eef3f1", "#a3b2ae", "#667571", "#ffffff"],
  chaos: ["#ffe08a", "#e2a01f", "#94600c", "#fff6cf"],
};

export const Trophy = memo(function Trophy({ kind, level }: { kind: "cup" | "server" | "box"; level: string }) {
  const [light, mid, dark, shine] = METALS[level] ?? METALS.standard;
  const id = `tr-${METALS[level] ? level : "standard"}`;
  return (
    <svg viewBox="0 0 120 118" className="m-trophy" aria-hidden="true">
      <ellipse cx="64" cy="110" rx="44" ry="7" fill="#081615" opacity=".45" />
      {kind === "cup" && <>
        <defs><linearGradient id={id}><stop stopColor={light} /><stop offset=".34" stopColor={shine} /><stop offset=".56" stopColor={mid} /><stop offset="1" stopColor={dark} /></linearGradient></defs>
        <path d="M34 92h52v17H34z" fill="#3a2a1f" /><path d="M34 92h52l-5-6H39z" fill="#5c4433" /><path d="M46 96h28v8H46z" fill={mid} /><path d="M46 96h28v1.5H46z" fill={shine} />
        <path d="M32 26c-19-3-17 31 11 31M88 26c19-3 17 31-11 31" fill="none" stroke={dark} strokeWidth="7" strokeLinecap="round" />
        <path d="M32 25c-17-2-15 29 11 30M88 25c17-2 15 29-11 30" fill="none" stroke={mid} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M53 66h14l3 14c2 3 6 3 8 6H42c2-3 6-3 8-6z" fill={`url(#${id})`} />
        <path d="M29 14h62c1 34-9 54-31 56C38 68 28 48 29 14z" fill={`url(#${id})`} />
        <ellipse cx="60" cy="14" rx="31" ry="6" fill={dark} /><ellipse cx="60" cy="13" rx="31" ry="5.4" fill="none" stroke={shine} strokeWidth="1.6" />
        {/* a network port on the cup: this one is won with cables */}
        <path d="M50 32h20v16H50z" fill={dark} /><path d="M53 36h3v-2h8v2h3v9H53z" fill="#101a19" /><path d="M56 42v3M59 42v3M62 42v3M65 42v3" stroke={shine} strokeWidth="1.2" />
      </>}
      {kind === "server" && <>
        <path d="M34 92h52v17H34z" fill="#3a2a1f" /><path d="M34 92h52l-5-6H39z" fill="#5c4433" /><path d="M46 96h28v8H46z" fill="#7d8b85" />
        <g transform="rotate(-7 60 60)">
          <path d="M36 24l42-7 10 6v62l-42 7-10-6z" fill="#2c3836" /><path d="M46 30l42-7v62l-42 7z" fill="#465652" /><path d="M36 24l10 6v62l-10-6z" fill="#1c2624" />
          {[0, 1, 2, 3].map((n) => <g key={n} transform={`translate(0 ${n * 14.5})`}><path d="M50 35l34-5.6v10L50 45z" fill="#222d2b" /><path d="M53 38l14-2.3v4.6L53 42.6z" fill="#5c6f69" /><circle cx="79.5" cy="35.6" r="1.8" fill={n === 1 ? "#ff7a5c" : "#3d4c48"} /></g>)}
          <path d="M66 23c9 8 1 14 7 22 5 8-4 12 0 20-14-6-18-13-15-23-7-7 2-12 8-19z" fill="#0d1413" opacity=".8" /><path d="M62 88l9-22-6-5 8-13" fill="none" stroke="#ff7a5c" strokeWidth="1.6" opacity=".7" />
        </g>
      </>}
      {kind === "box" && <>
        <path d="M24 62l36-10 38 9v36l-37 12-37-11z" fill="#a9774a" /><path d="M24 62l37 9v38l-37-11z" fill="#8a5c36" /><path d="M61 71l37-10v36l-37 12z" fill="#c08a58" /><path d="M24 62l36-10 38 9-37 10z" fill="#5d3c22" />
        <path d="M41 60V34l12-3v26z" fill="#e7e2d2" /><path d="M43 38l8-2M43 43l8-2M43 48l8-2" stroke="#8a978f" strokeWidth="1.3" />
        <path d="M66 62c-2-15-12-15-12-26 7 2 11 7 13 14 0-12 5-19 13-22 1 13-7 17-9 34z" fill="#4f8a5c" /><path d="M59 58h16l-2 9-6 2-6-2z" fill="#c8674a" />
        <path d="M24 62l37 9v7l-37-9zM61 71l37-10v7L61 78z" fill="#d9a873" /><path d="M70 84l17-5v9l-17 5z" fill="#f0ead9" /><path d="M73 87l11-3.2" stroke="#7a5236" strokeWidth="1.4" />
      </>}
    </svg>
  );
});

// the three pieces of the shop are the very objects that will stand in the office
export function DecorPiece({ id }: { id: string }) {
  const [view, piece] = id === "golden_coffee_machine"
    ? ["-19 -41 38 44", <g key="c"><IsoBox x={-0.1} y={-0.1} z={-0.12} w={0.6} d={0.45} h={0.12} color="#8a5a3c" fillTop="url(#mat-oak)" /><EspressoMachine x={0.05} y={0.03} isGolden steam="full" /></g>]
    : id === "executive_leather_sofa"
      ? ["-27 -36 90 82", <Sofa key="s" x={0} y={0} isExecutive />]
      : ["-24 -46 80 86", <ReceptionDesk key="d" x={0} y={0} isMarble />];
  return <svg viewBox={view as string} className="m-decor" aria-hidden="true"><defs><LightGradients /></defs>{piece}</svg>;
}
