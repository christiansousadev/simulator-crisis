import { memo, useId } from "react";

// ROUND CHARACTER PORTRAIT. A friendly head-and-shoulders bust drawn in SVG, fully derived from a seed
// string (the engineer id or name), so the same person always looks the same in every card. No
// squares: round head, soft hair shapes, rounded shoulders, an ink outline at partial opacity (art
// direction section 3/5). The role tints the backdrop and picks the outfit family.

export type PortraitRole = "auth" | "payments" | "gateway" | "db" | "executive" | "visitor" | string;

interface CharacterPortraitProps {
  seed: string;
  role?: PortraitRole;
  size?: number;
  // a ring in the state colour (e.g. stressed) around the portrait
  ring?: "none" | "ok" | "warn" | "crit" | "info";
  className?: string;
  title?: string;
}

const SKIN = ["#f7d7bb", "#efc09c", "#e0a77f", "#c98d66", "#a96f4c", "#83553a", "#5f3c28"];
const SKIN_SHADE = ["#e8bf9f", "#dca883", "#c98f69", "#b07552", "#8f5a3b", "#6c442d", "#4a2e1e"];
const HAIR = ["#2a211f", "#3e2a22", "#5c3a26", "#8a5631", "#c08a4e", "#e0c48a", "#7d7f89", "#b8492f", "#3a3560"];
const SHIRT = ["#3f7f7a", "#d4a23c", "#c8674a", "#3d4a63", "#4a8fc0", "#7b5ea7", "#6f9a72", "#b0566f", "#5b6b8c"];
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
const INK = "#1d1b26";

// FNV-1a: small, fast, stable across sessions and engines
export function portraitHash(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// independent picks from one hash: each trait reads a different slice of a re-mixed value
function picker(seed: string) {
  let state = portraitHash(seed) || 1;
  return (n: number) => {
    // xorshift32 step
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % n + n) % n;
  };
}

export interface PortraitTraits {
  skin: number;
  hair: number;
  hairStyle: number;
  shirt: number;
  glasses: boolean;
  beard: boolean;
  blush: boolean;
  outfit: number;
}

export function portraitTraits(seed: string): PortraitTraits {
  const pick = picker(seed);
  return {
    skin: pick(SKIN.length),
    hair: pick(HAIR.length),
    hairStyle: pick(6),
    shirt: pick(SHIRT.length),
    glasses: pick(4) === 0,
    beard: pick(5) === 0,
    blush: pick(3) === 0,
    outfit: pick(3),
  };
}

// hair drawn as two layers: `back` sits behind the head (long styles), `top` over the scalp
function Hair({ style, color }: { style: number; color: string }) {
  const stroke = { stroke: INK, strokeOpacity: 0.55, strokeWidth: 1.2, strokeLinejoin: "round" as const };
  switch (style) {
    case 0: // short crop with a side sweep
      return <path d="M19 29c-1-9 5-16 13-16s14 6 13 15c-2-4-6-7-11-7-4 0-6 2-9 2s-4 2-6 6z" fill={color} {...stroke} />;
    case 1: // bob, covers the sides
      return (
        <path d="M17.5 33c-2-12 4-21 14.5-21S48.5 21 46.5 33c-.5 3-1.5 5-2.5 6 .5-6-.5-12-3-14-3 2-9 3-17 2-2 3-2.5 7-2 12-1.5-1-3-3-3.5-6z" fill={color} {...stroke} />
      );
    case 2: // curly crown
      return (
        <g fill={color} {...stroke}>
          <circle cx="21.5" cy="23" r="5" />
          <circle cx="27" cy="17.5" r="5.5" />
          <circle cx="33.5" cy="16" r="5.5" />
          <circle cx="40" cy="18.5" r="5" />
          <circle cx="43.5" cy="24.5" r="4" />
          <circle cx="20" cy="28.5" r="3.4" />
        </g>
      );
    case 3: // bun on top
      return (
        <g fill={color} {...stroke}>
          <circle cx="32" cy="11" r="5" />
          <path d="M19 30c-1.5-10 5-17 13-17s14.5 7 13 17c-2-5-7-8-13-8s-11 3-13 8z" />
        </g>
      );
    case 4: // buzz cut: a thin cap
      return <path d="M19.5 27c0-8 5.5-13.5 12.5-13.5S44.5 19 44.5 27c-3-3.5-7.5-5.5-12.5-5.5s-9.5 2-12.5 5.5z" fill={color} fillOpacity={0.9} {...stroke} />;
    default: // long, swept back, falls to the shoulders
      return (
        <path
          d="M17 44c-2-6-1.5-12 0-18 1.5-9 7.5-14 15-14s13.5 5 15 14c1.5 6 2 12 0 18-1.5-3-2.5-8-2.5-13 0-4-1-7-3-8.5-3 2-7 3-12 3s-6-1-7.5-2.5c-2 2-3 5-3 8 0 5-1 10-2 13z"
          fill={color}
          {...stroke}
        />
      );
  }
}

export default memo(function CharacterPortrait({ seed, role = "", size = 40, ring = "none", className = "", title }: CharacterPortraitProps) {
  const clipId = useId();
  const tr = portraitTraits(seed || "?");
  const skin = SKIN[tr.skin];
  const shade = SKIN_SHADE[tr.skin];
  const hair = HAIR[tr.hair];
  const shirt = SHIRT[tr.shirt];
  const backdrop = BACKDROP[role] ?? "#33384f";
  const ink = { stroke: INK, strokeOpacity: 0.6, strokeWidth: 1.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const longHair = tr.hairStyle === 5;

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
    >
      {title && <title>{title}</title>}
      <defs>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="30" />
        </clipPath>
        <radialGradient id={`${clipId}-bg`} cx="35%" cy="25%" r="85%">
          <stop offset="0" stopColor={backdrop} stopOpacity="0.75" />
          <stop offset="1" stopColor={backdrop} />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="31" fill={RING[ring]} />
      <g clipPath={`url(#${clipId})`}>
        <rect width="64" height="64" fill={`url(#${clipId}-bg)`} />
        {/* soft key light from the upper left, like the office */}
        <circle cx="20" cy="14" r="22" fill="#fff6e8" opacity="0.08" />
        {/* the bust is framed a little larger than the 64 grid so the face reads at 32-44px */}
        <g transform="translate(32 35) scale(1.14) translate(-32 -32)">
        {longHair && <Hair style={5} color={hair} />}
        {/* shoulders */}
        <path d="M8 66c0-11 9-18.5 24-18.5S56 55 56 66z" fill={shirt} {...ink} />
        {tr.outfit === 0 && <path d="M25 48.5l7 7 7-7" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />}
        {tr.outfit === 1 && (
          <g fill="none" stroke={INK} strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round">
            <path d="M26 49c1 4 3.5 6 6 6s5-2 6-6" />
            <path d="M28.5 56v6M35.5 56v6" />
          </g>
        )}
        {tr.outfit === 2 && <path d="M32 50v14" stroke={INK} strokeOpacity="0.3" strokeWidth="1.4" strokeLinecap="round" />}
        {/* neck */}
        <path d="M27.5 40h9v7.5c0 2.5-2 4-4.5 4s-4.5-1.5-4.5-4z" fill={shade} {...ink} strokeWidth={1} />
        {/* ears */}
        <circle cx="19.2" cy="30.5" r="3" fill={shade} {...ink} strokeWidth={1} />
        <circle cx="44.8" cy="30.5" r="3" fill={shade} {...ink} strokeWidth={1} />
        {/* head */}
        <ellipse cx="32" cy="29" rx="13" ry="14" fill={skin} {...ink} />
        {/* cheek shade on the far side */}
        <path d="M40 22c3 3 4.5 7 4 11-1 5-4 8.5-8 10 3-4 5-9 4-21z" fill={shade} opacity="0.55" />
        {!longHair && <Hair style={tr.hairStyle} color={hair} />}
        {longHair && <path d="M19.5 27c1-7 6-11.5 12.5-11.5S43.5 20 44.5 27c-3-3-7-5-12.5-5s-9.5 2-12.5 5z" fill={hair} stroke={INK} strokeOpacity={0.55} strokeWidth={1.2} />}
        {/* face */}
        <g fill={INK}>
          <ellipse cx="27" cy="30.5" rx="1.5" ry="1.8" />
          <ellipse cx="37" cy="30.5" rx="1.5" ry="1.8" />
        </g>
        <path d="M25 26.5c1-.8 2.3-1 3.5-.6M35.5 25.9c1.2-.4 2.5-.2 3.5.6" stroke={hair} strokeWidth="1.3" strokeLinecap="round" fill="none" />
        {tr.blush && (
          <g fill="#e46a5a" opacity="0.28">
            <ellipse cx="24.5" cy="35" rx="2.4" ry="1.4" />
            <ellipse cx="39.5" cy="35" rx="2.4" ry="1.4" />
          </g>
        )}
        {tr.beard ? (
          <path d="M20.5 32c1 7 5.5 11 11.5 11s10.5-4 11.5-11c-2 3-4 4-6 4-1.5-1.5-3.5-2-5.5-2s-4 .5-5.5 2c-2 0-4-1-6-4z" fill={hair} {...ink} strokeWidth={1} />
        ) : (
          <path d="M28.5 36.5c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2" fill="none" stroke={INK} strokeOpacity="0.7" strokeWidth="1.3" strokeLinecap="round" />
        )}
        {tr.glasses && (
          <g fill="none" stroke={INK} strokeOpacity="0.8" strokeWidth="1.2">
            <circle cx="27" cy="30.5" r="3.6" fill="#ffffff" fillOpacity="0.12" />
            <circle cx="37" cy="30.5" r="3.6" fill="#ffffff" fillOpacity="0.12" />
            <path d="M30.6 30.3h2.8" />
          </g>
        )}
        </g>
      </g>
      <circle cx="32" cy="32" r="30" fill="none" stroke="#fff6e8" strokeOpacity="0.14" strokeWidth="1" />
    </svg>
  );
});
