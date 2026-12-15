import { memo, useId, useMemo } from "react";
import { characterAppearance, inkOf, lightOf, mix, shadeOf, type CharacterAppearance, type CharacterRole } from "../office/characters/appearance";
import { EAR_COVERING, LONG_HAIR_STYLES } from "../office/characters/CharacterFigure";
import { beardPath, hairCapPath, headOutline, r2 } from "../office/characters/shapes";
import { hairShinePath, hairTopPath, hairVolumePath, longHairPath } from "../office/characters/shapesHair";
import { appearanceFor } from "../office/rosterPlan";

// ROUND CHARACTER PORTRAIT: a head-and-shoulders bust of the SAME person who walks around the office.
// The look comes from the seeded appearance model (characters/appearance.ts) with exactly the colour
// overrides the office applies to hired engineers (rosterPlan.appearanceFor), and the head, hairline,
// hair silhouettes and beard are drawn by the same builders as the in-office painter, so skin, hair
// style and colour, facial hair, glasses and garment always match. The role tints the backdrop.

export type PortraitRole = "auth" | "payments" | "gateway" | "db" | "executive" | "visitor" | string;

interface CharacterPortraitProps {
  seed: string;
  role?: PortraitRole;
  size?: number;
  // a ring in the state colour (e.g. stressed) around the portrait
  ring?: "none" | "ok" | "warn" | "crit" | "info";
  className?: string;
  title?: string;
  // an explicit appearance (e.g. the one an OfficeWorker already computed); wins over seed + role
  look?: CharacterAppearance;
}

const BACKDROP: Record<string, string> = {
  auth: "#3a3f6e",
  payments: "#5b4a2a",
  gateway: "#1f4f56",
  db: "#4a2f4a",
  executive: "#4c3a2a",
  visitor: "#2f4a3a",
};
const RING: Record<NonNullable<CharacterPortraitProps["ring"]>, string> = {
  none: "transparent",
  ok: "rgb(var(--ok-400))",
  warn: "rgb(var(--warn-400))",
  crit: "rgb(var(--crit-400))",
  info: "rgb(var(--info-400))",
};

const CHARACTER_ROLES: ReadonlySet<string> = new Set<CharacterRole>(["engineer", "executive", "casual", "manager", "receptionist", "visitor", "technician", "barista"]);

// FNV-1a: small, fast, stable across sessions and engines
export function portraitHash(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * The appearance a portrait draws. A character role ("executive", "visitor", ...) maps straight to
 * the appearance model; anything else (an engineer's competency such as "db", or nothing) is a hired
 * engineer and gets the same overrides as their office sprite (PathfindingEmployee).
 */
export function portraitLook(seed: string, role: PortraitRole = ""): CharacterAppearance {
  const key = seed || "?";
  if (CHARACTER_ROLES.has(role) && role !== "engineer") return characterAppearance(key, role as CharacterRole);
  const o = appearanceFor(key);
  return characterAppearance(key, "engineer", { topColor: o.shirtColor, hairColor: o.hairColor, skin: o.skinTone, glasses: o.glasses });
}

// head proportions per face shape (billboard units, same as the rig's FACE table)
const FACE: Record<CharacterAppearance["faceShape"], [number, number, number, number]> = {
  // rx, ry, jaw, chin
  round: [6.4, 6.5, 1.0, 0],
  oval: [6.0, 6.8, 0.93, 0.5],
  square: [6.3, 6.6, 1.1, 0.25],
  long: [5.8, 7.1, 0.9, 1],
};
const SHOULDER: Record<CharacterAppearance["build"], number> = { slim: 0.9, average: 1, broad: 1.12, heavy: 1.16 };

// the bust is seen slightly from the side, like the office camera (face turned a little to screen right)
const PHI = 0.2;
const S = 1.8;
const HX = 32;
const HY = 26.5;

interface Drawn {
  rx: number;
  ry: number;
  head: string;
  cap: string;
  capClip: string;
  volume: string;
  top: string;
  shine: string;
  long: string;
  beard: string;
}

function drawHead(look: CharacterAppearance): Drawn {
  const [rx, ry, jaw, chin] = FACE[look.faceShape];
  const head = headOutline(rx, ry, PHI, { jaw, chin, beard: look.facialHair === "beard" ? 1 : 0 });
  const bald = look.hairStyle === "bald";
  const volume = bald || look.hairStyle === "buzz" ? "" : hairVolumePath(look, rx, ry, PHI);
  return {
    rx,
    ry,
    head,
    cap: bald ? "" : volume || head,
    capClip: hairCapPath(look.hairStyle, rx, ry, PHI, 0, look.hairPart),
    volume,
    top: hairTopPath(look, rx, ry, PHI, 0),
    shine: bald || look.hairStyle === "buzz" ? "" : hairShinePath(look, rx, ry, PHI),
    long: LONG_HAIR_STYLES.has(look.hairStyle) ? longHairPath(look, rx, ry, PHI, 0, 0) : "",
    beard: beardPath(look.facialHair, rx, ry, PHI, 0),
  };
}

function Face({ look, rx, ry }: { look: CharacterAppearance; rx: number; ry: number }) {
  const ax = (a: number, k = 1) => -rx * k * Math.sin(a - PHI);
  const av = (a: number) => Math.cos(a - PHI);
  const eyeY = ry * 0.1;
  const iris = mix(look.eyeColor, "#120d0c", 0.35);
  const lidColor = mix(look.skin, "#2a1a16", 0.7);
  const browColor = look.hairStyle === "bald" ? look.hairShade : mix(look.hairColor, "#1d1b26", 0.35);
  const eyes = [-0.43, 0.43].map((a) => ({ x: ax(a, 0.86), f: Math.min(1, Math.max(0.35, av(a) * 1.25)) }));
  const mx = ax(0, 0.86);
  const my = ry * 0.62;
  const mw = 1.25 * Math.min(1, Math.max(0.38, Math.cos(PHI) * 1.15));
  const smile = 0.45;
  const nx = ax(0, 1);
  const ny = ry * 0.36;
  const lip = mix(look.skin, "#9c4a4a", 0.42);
  let brows = "";
  let glasses = "";
  eyes.forEach((e, i) => {
    const inner = i === 0 ? 1 : -1;
    const bw = 1.2 * e.f;
    const by = eyeY - 1.95;
    brows += `M${r2(e.x + inner * bw * Math.cos(PHI))} ${r2(by + 0.15)}Q${r2(e.x)} ${r2(by - 0.4)} ${r2(e.x - inner * bw * Math.cos(PHI))} ${r2(by)}`;
    const gr = 1.45 * Math.max(0.45, e.f);
    if (look.eyewear === "round") glasses += `M${r2(e.x - gr)} ${r2(eyeY)}a${r2(gr)} 1.4 0 1 0 ${r2(gr * 2)} 0a${r2(gr)} 1.4 0 1 0 ${r2(-gr * 2)} 0z`;
    else if (look.eyewear === "rect") glasses += `M${r2(e.x - gr)} ${r2(eyeY - 1.05)}h${r2(gr * 2)}v2.05q0 .25 -.3 .25h${r2(-gr * 2 + 0.6)}q-.3 0 -.3 -.25z`;
  });
  if (look.eyewear !== "none") glasses += `M${r2(Math.min(eyes[0].x, eyes[1].x) + 1.35)} ${r2(eyeY - 0.3)}Q${r2((eyes[0].x + eyes[1].x) / 2)} ${r2(eyeY - 0.8)} ${r2(Math.max(eyes[0].x, eyes[1].x) - 1.35)} ${r2(eyeY - 0.3)}`;
  return (
    <g data-part="portrait-face">
      {[-0.75, 0.75].map((a) => (
        <ellipse key={a} cx={r2(ax(a, 0.8))} cy={r2(ry * 0.44)} rx={r2(1.15 * Math.max(0.3, av(a)))} ry={0.65} fill="#e8737a" opacity={0.16} />
      ))}
      {eyes.map((e) => (
        <g key={e.x}>
          <ellipse cx={r2(e.x)} cy={r2(eyeY)} rx={r2(1.02 * e.f)} ry={0.74} fill="#f8f5ef" />
          <ellipse data-part="portrait-iris" cx={r2(e.x + 0.12)} cy={r2(eyeY + 0.05)} rx={r2(0.6 * Math.max(0.5, e.f))} ry={0.64} fill={iris} />
          <circle cx={r2(e.x - 0.1)} cy={r2(eyeY - 0.2)} r={0.24} fill="#fff" opacity={0.9} />
          <path d={`M${r2(e.x - 1.02 * e.f * 1.12)} ${r2(eyeY + 0.12)}Q${r2(e.x)} ${r2(eyeY - 1.3)} ${r2(e.x + 1.02 * e.f * 1.08)} ${r2(eyeY - 0.05)}`} fill="none" stroke={lidColor} strokeWidth={0.36} strokeLinecap="round" />
        </g>
      ))}
      <path d={brows} fill="none" stroke={browColor} strokeWidth={0.72 * look.browWeight} strokeLinecap="round" />
      <path d={`M${r2(nx + 0.15)} ${r2(ny - 1.25)}q${r2(0.65)} .95 .05 1.3q-.45 .18 -.9 -.05`} fill="none" stroke={mix(look.skinShade, "#3a2420", 0.25)} strokeOpacity={0.8} strokeWidth={0.5} strokeLinecap="round" />
      {(look.facialHair === "mustache" || look.facialHair === "beard") && (
        <path
          d={`M${r2(mx - mw - 0.5)} ${r2(my - 0.25)}Q${r2(mx - mw * 0.5)} ${r2(my - 1.55)} ${r2(mx)} ${r2(my - 1.25)}Q${r2(mx + mw * 0.5)} ${r2(my - 1.55)} ${r2(mx + mw + 0.5)} ${r2(my - 0.25)}Q${r2(mx)} ${r2(my - 0.85)} ${r2(mx - mw - 0.5)} ${r2(my - 0.25)}Z`}
          fill={look.hairColor}
          stroke={inkOf(look.hairColor, 0.55)}
          strokeOpacity={0.5}
          strokeWidth={0.25}
        />
      )}
      <path
        d={`M${r2(mx - mw)} ${r2(my - smile * 0.35)}Q${r2(mx)} ${r2(my + smile * 0.55)} ${r2(mx + mw)} ${r2(my - smile * 0.35)}Q${r2(mx)} ${r2(my + smile * 0.55 + 0.5)} ${r2(mx - mw)} ${r2(my - smile * 0.35)}Z`}
        fill="#6e2f33"
        stroke={lip}
        strokeWidth={0.5}
        strokeLinejoin="round"
      />
      {glasses && <path data-part="portrait-glasses" d={glasses} fill="rgba(190,225,240,0.16)" stroke={look.eyewearColor} strokeWidth={0.45} strokeLinejoin="round" />}
    </g>
  );
}

// the garment on the shoulders, in portrait px (64 grid); `hw` = half the shoulder span
function Garment({ look, uid, hw, nw }: { look: CharacterAppearance; uid: string; hw: number; nw: number }) {
  const ink = inkOf(look.topColor);
  const vest = look.top === "vest";
  const body = `M${r2(HX - hw - 5)} 66C${r2(HX - hw - 5)} 55 ${r2(HX - hw)} 48.6 ${r2(HX - nw - 3)} 46.4Q${HX} 45.4 ${r2(HX + nw + 3)} 46.4C${r2(HX + hw)} 48.6 ${r2(HX + hw + 5)} 55 ${r2(HX + hw + 5)} 66Z`;
  const neckL = HX - nw - 0.6;
  const neckR = HX + nw + 0.6;
  const open = look.top === "blazer" || look.top === "cardigan";
  return (
    <g data-part="portrait-garment" data-top={look.top}>
      <path d={body} fill={vest ? look.innerColor : `url(#${uid}-top)`} stroke={vest ? inkOf(look.innerColor) : ink} strokeWidth={1} strokeLinejoin="round" />
      {/* deltoid seams: where the sleeves meet the body */}
      <path d={`M${r2(HX - hw + 1.5)} 49.5q-2.2 6 -1.2 15M${r2(HX + hw - 1.5)} 49.5q2.2 6 1.2 15`} fill="none" stroke={vest ? inkOf(look.innerColor) : ink} strokeOpacity={0.45} strokeWidth={0.7} strokeLinecap="round" />
      {vest && (
        <g>
          <path d={`M${r2(HX - hw * 0.7)} 66L${r2(HX - hw * 0.7)} 51Q${r2(HX - hw * 0.62)} 46.8 ${r2(neckL - 0.5)} 46.6L${HX} 53L${r2(neckR + 0.5)} 46.6Q${r2(HX + hw * 0.62)} 46.8 ${r2(HX + hw * 0.7)} 51L${r2(HX + hw * 0.7)} 66Z`} fill={`url(#${uid}-top)`} stroke={ink} strokeWidth={0.9} strokeLinejoin="round" />
          <path d={`M${r2(HX - hw * 0.7)} 58.5H${r2(HX - 1)}M${r2(HX + 1)} 58.5H${r2(HX + hw * 0.7)}`} stroke="#e4ecef" strokeWidth={1.7} />
        </g>
      )}
      {open && (
        <g>
          <path d={`M${r2(neckL - 1)} 46.6L${HX} ${look.top === "cardigan" ? 62 : 57}L${r2(neckR + 1)} 46.6Z`} fill={look.innerColor} stroke={inkOf(look.innerColor, 0.3)} strokeWidth={0.5} />
          {look.tieColor && <path d={`M${HX - 1} 48.5h2l.9 9.5-1.9 2-1.9-2z`} fill={look.tieColor} stroke={inkOf(look.tieColor, 0.3)} strokeWidth={0.4} />}
          <path d={`M${r2(neckL - 1)} 46.6L${HX} 57L${r2(HX - hw * 0.55)} 50M${r2(neckR + 1)} 46.6L${HX} 57L${r2(HX + hw * 0.55)} 50`} fill="none" stroke={look.topShade} strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" />
          {look.pocketSquare && <path d={`M${r2(HX + hw * 0.45)} 55.5l.8-1.4.7.8.7-1 .8 1.6z`} fill={look.pocketSquare} />}
        </g>
      )}
      {(look.top === "tee" || look.top === "sweater") && <path d={`M${r2(neckL)} 46.6Q${HX} 52 ${r2(neckR)} 46.6`} fill="none" stroke={look.topShade} strokeWidth={1.5} strokeLinecap="round" />}
      {(look.top === "shirt" || look.top === "polo") && (
        <g>
          <path d={`M${r2(neckL)} 46.4L${r2(HX - 3.2)} 51.5L${HX} 49.4L${r2(HX + 3.2)} 51.5L${r2(neckR)} 46.4Q${HX} 48.6 ${r2(neckL)} 46.4Z`} fill={lightOf(look.topColor, 0.25)} stroke={ink} strokeOpacity={0.6} strokeWidth={0.6} strokeLinejoin="round" />
          <path d={`M${HX} 50V64`} stroke={look.topShade} strokeWidth={1.2} strokeLinecap="round" strokeDasharray="0.1 3.4" />
        </g>
      )}
      {look.top === "hoodie" && (
        <g>
          <path d={`M${r2(HX - 1.2)} 49.5l-.3 6M${r2(HX + 1.2)} 49.5l.2 5.4`} stroke={look.innerColor} strokeWidth={0.8} strokeLinecap="round" />
          <path d={`M${HX} 49V66`} stroke="rgba(255,255,255,.5)" strokeWidth={0.8} />
        </g>
      )}
      {look.top === "jacket" && <path d={`M${r2(neckL - 0.5)} 46.6L${r2(HX - 2)} 50.5M${r2(neckR + 0.5)} 46.6L${r2(HX + 2)} 50.5M${HX} 49V66`} fill="none" stroke={shadeOf(look.topColor, 0.4)} strokeWidth={0.9} strokeLinecap="round" />}
      {look.apronColor && <path d={`M${r2(HX - hw * 0.42)} 66V54.5Q${r2(HX - hw * 0.42)} 53 ${r2(HX - hw * 0.3)} 53H${r2(HX + hw * 0.3)}Q${r2(HX + hw * 0.42)} 53 ${r2(HX + hw * 0.42)} 54.5V66ZM${r2(HX - hw * 0.3)} 53L${r2(neckL)} 47M${r2(HX + hw * 0.3)} 53L${r2(neckR)} 47`} fill={look.apronColor} stroke={inkOf(look.apronColor)} strokeWidth={0.8} />}
      {look.badge && (
        <g>
          <path d={`M${r2(neckL)} 47Q${HX + 2} 54 ${HX + 5} 57.5M${r2(neckR)} 47Q${HX + 5.5} 53 ${HX + 5} 57.5`} fill="none" stroke={look.lanyardColor} strokeWidth={0.9} />
          <rect x={HX + 3.4} y={57.3} width={3.4} height={4.2} rx={0.6} fill="#f4f1ea" stroke="#8a8680" strokeWidth={0.4} />
          <rect x={HX + 4} y={58} width={2.2} height={1.4} rx={0.3} fill={look.lanyardColor} />
        </g>
      )}
    </g>
  );
}

export default memo(function CharacterPortrait({ seed, role = "", size = 40, ring = "none", className = "", title, look: given }: CharacterPortraitProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const look = useMemo(() => given ?? portraitLook(seed, role), [given, seed, role]);
  const h = useMemo(() => drawHead(look), [look]);
  const backdrop = BACKDROP[role] ?? (look.role === "executive" ? BACKDROP.executive : look.role === "visitor" ? BACKDROP.visitor : "#33384f");
  const inkSkin = inkOf(look.skin, 0.38);
  const inkHair = inkOf(look.hairColor, 0.55);
  const hairFill = `url(#${uid}-hair)`;
  const hw = 15 * SHOULDER[look.build];
  const nw = 3.4 * (look.build === "heavy" || look.build === "broad" ? 1.1 : 1);
  const headT = `translate(${HX} ${HY}) scale(${S})`;
  const bald = look.hairStyle === "bald";
  const earsCovered = EAR_COVERING.has(look.hairStyle);
  const ax = (a: number, k = 1) => -h.rx * k * Math.sin(a - PHI);
  const curl = look.hairStyle === "curly" || look.hairStyle === "afro" || look.hairStyle === "coily";

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`shrink-0 ${className}`}
      data-portrait-seed={seed}
      data-hair-style={look.hairStyle}
      data-facial-hair={look.facialHair}
      data-eyewear={look.eyewear}
    >
      {title && <title>{title}</title>}
      <defs>
        <clipPath id={`${uid}-frame`}>
          <circle cx="32" cy="32" r="30" />
        </clipPath>
        <clipPath id={`${uid}-head`}>
          <path d={h.head} />
        </clipPath>
        <clipPath id={`${uid}-hl`}>
          <path d={h.capClip} />
        </clipPath>
        <radialGradient id={`${uid}-bg`} cx="35%" cy="25%" r="85%">
          <stop offset="0" stopColor={backdrop} stopOpacity="0.75" />
          <stop offset="1" stopColor={backdrop} />
        </radialGradient>
        <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor={lightOf(look.topColor, 0.16)} />
          <stop offset="0.5" stopColor={look.topColor} />
          <stop offset="1" stopColor={look.topShade} />
        </linearGradient>
        <radialGradient id={`${uid}-skin`} cx="0.36" cy="0.3" r="0.78">
          <stop offset="0" stopColor={lightOf(look.skin, 0.14)} />
          <stop offset="0.68" stopColor={look.skin} />
          <stop offset="1" stopColor={look.skinShade} />
        </radialGradient>
        <linearGradient id={`${uid}-hair`} gradientUnits="userSpaceOnUse" x1="-8" y1="-10" x2="6" y2="14">
          <stop offset="0" stopColor={lightOf(look.hairColor, 0.2)} />
          <stop offset="0.45" stopColor={look.hairColor} />
          <stop offset="1" stopColor={look.hairShade} />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="31" fill={RING[ring]} />
      <g clipPath={`url(#${uid}-frame)`}>
        <rect width="64" height="64" fill={`url(#${uid}-bg)`} />
        {/* soft key light from the upper left, like the office */}
        <circle cx="20" cy="14" r="22" fill="#fff6e8" opacity="0.08" />
        {h.long && <path data-part="portrait-hair-long" transform={headT} d={h.long} fill={hairFill} stroke={inkHair} strokeWidth={0.5} strokeLinejoin="round" />}
        <Garment look={look} uid={uid} hw={hw} nw={nw} />
        {/* neck, with the jaw's shadow */}
        <path d={`M${r2(HX - nw)} 36V46.2Q${HX} 48.6 ${r2(HX + nw)} 46.2V36Z`} fill={look.skin} stroke={inkSkin} strokeWidth={0.9} />
        <path d={`M${r2(HX - nw)} 37Q${HX} 43.5 ${r2(HX + nw)} 37Z`} fill={look.skinShade} opacity={0.85} />
        <g transform={headT}>
          {h.volume && <path data-part="portrait-hair-volume" d={h.volume} fill={hairFill} stroke={inkHair} strokeWidth={0.5} strokeLinejoin="round" />}
          {look.hairStyle === "bun" && <ellipse cx={r2(-h.rx * 0.6 * Math.sin(PHI))} cy={r2(-h.ry * 0.72)} rx={r2(h.rx * 0.46)} ry={r2(h.rx * 0.42)} fill={hairFill} stroke={inkHair} strokeWidth={0.45} />}
          {!earsCovered &&
            [-Math.PI / 2, Math.PI / 2].map((a) => (
              <ellipse key={a} cx={r2(ax(a, 0.95))} cy={r2(h.ry * 0.14)} rx={r2(0.75 + 0.45 * Math.max(0, Math.cos(a - PHI)))} ry={1.4} fill={look.skin} stroke={inkSkin} strokeWidth={0.4} />
            ))}
          <path data-part="portrait-skull" d={h.head} fill={`url(#${uid}-skin)`} stroke={inkSkin} strokeWidth={0.5} strokeLinejoin="round" />
          {h.beard && <path data-part="portrait-beard" d={h.beard} clipPath={`url(#${uid}-head)`} fill={look.facialHair === "stubble" ? look.hairShade : look.hairColor} opacity={look.facialHair === "stubble" ? 0.3 : 1} />}
          {!bald && <path data-part="portrait-hair-cap" d={h.cap} clipPath={`url(#${uid}-hl)`} fill={hairFill} opacity={look.hairStyle === "buzz" ? 0.62 : 1} />}
          <Face look={look} rx={h.rx} ry={h.ry} />
          {h.top && <path data-part="portrait-hair-top" d={h.top} fill={hairFill} stroke={curl ? look.hairShade : inkHair} strokeWidth={curl ? 0.3 : 0.45} strokeLinejoin="round" />}
          {h.shine && <path d={h.shine} fill="none" stroke={lightOf(look.hairColor, 0.42)} strokeOpacity={0.6} strokeWidth={0.32} strokeLinecap="round" />}
          {look.headset && (
            <g>
              <path d={`M${r2(ax(Math.PI / 2, 0.98))} ${r2(-h.ry * 0.05)}Q${r2((ax(Math.PI / 2) + ax(-Math.PI / 2)) / 2)} ${r2(-h.ry * 1.55)} ${r2(ax(-Math.PI / 2, 0.98))} ${r2(-h.ry * 0.05)}`} fill="none" stroke="#2e3440" strokeWidth={0.85} strokeLinecap="round" />
              <ellipse cx={r2(ax(-Math.PI / 2, 0.98))} cy={r2(h.ry * 0.15)} rx={1.35} ry={1.8} fill="#3a404a" stroke="#1f232a" strokeWidth={0.4} />
            </g>
          )}
        </g>
      </g>
      <circle cx="32" cy="32" r="30" fill="none" stroke="#fff6e8" strokeOpacity="0.14" strokeWidth="1" />
    </svg>
  );
});
