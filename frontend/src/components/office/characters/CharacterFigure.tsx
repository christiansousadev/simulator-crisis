import { memo } from "react";
import type { CharacterAppearance, HairStyle } from "./appearance";
import { inkOf, lightOf, mix, shadeOf } from "./appearance";

// STATIC SVG STRUCTURE OF ONE PERSON. React renders it once per appearance; every frame the
// FigureRenderer (renderFigure.ts) only rewrites attributes on these elements (paths, transforms,
// visibility). Arms and legs exist in a "behind the torso" and an "in front of the torso" slot and
// the renderer shows whichever the current depth order needs.
//
// Outlines: every material is outlined in a deep tone of its OWN colour (inkOf), and the outline
// width comes from the `--cf-ow` custom property the renderer sets from the live zoom, so contours
// stay ~1 screen px whether the camera is at the operational or the detailed zoom
// (`cf-ol` = silhouette, `cf-ol2` = inner seams). The strokeWidth attributes are the fallback.
// Level of detail: `cf-detail` disappears below the tier's detailMinPx, `cf-fine` only exists at
// the detailed zoom (sclera, lids, hair strands, fabric folds).

export const INK = "rgba(33,28,40,0.78)";
export const INK_SOFT = "rgba(33,28,40,0.45)";

interface FigureProps {
  look: CharacterAppearance;
  uid: string;
}

const OL = "cf-ol";
const OL2 = "cf-ol2";

export const LONG_HAIR_STYLES: ReadonlySet<HairStyle> = new Set<HairStyle>(["long", "bob", "braids", "ponytail", "wavy", "locs"]);
// styles whose hair covers the ears
export const EAR_COVERING: ReadonlySet<HairStyle> = new Set<HairStyle>(["long", "bob", "wavy", "locs"]);
const HAIR_TOP: ReadonlySet<HairStyle> = new Set<HairStyle>(["quiff", "sidePart", "curly", "afro", "coily", "topBun"]);

interface Palette {
  topFill: string;
  sleeveFill: string;
  inkTop: string;
  inkSleeve: string;
  inkSkin: string;
  inkHair: string;
  inkPants: string;
  inkShoe: string;
}

function palette(look: CharacterAppearance, uid: string): Palette {
  const vest = look.top === "vest";
  return {
    topFill: `url(#${uid}-top)`,
    sleeveFill: vest ? look.innerColor : `url(#${uid}-top)`,
    inkTop: inkOf(look.topColor),
    inkSleeve: inkOf(vest ? look.innerColor : look.topColor),
    inkSkin: inkOf(look.skin, 0.38),
    inkHair: inkOf(look.hairColor, 0.55),
    inkPants: inkOf(look.pantsColor),
    inkShoe: inkOf(look.shoeColor, 0.6),
  };
}

function Arm({ side, slot, look, pal }: { side: "L" | "R"; slot: "back" | "front"; look: CharacterAppearance; pal: Palette }) {
  const cuffColor = look.top === "blazer" ? look.innerColor : look.top === "vest" ? shadeOf(look.innerColor, 0.2) : look.topShade;
  return (
    <g data-part={`arm${side}-${slot}`} display="none">
      <path data-part="sleeve" className={OL} fill={pal.sleeveFill} stroke={pal.inkSleeve} strokeWidth={0.55} strokeLinejoin="round" />
      {!look.longSleeves && <path data-part="forearm" className={OL} fill={look.skin} stroke={pal.inkSkin} strokeWidth={0.5} strokeLinejoin="round" />}
      {look.longSleeves && <path data-part="cuff" fill="none" stroke={cuffColor} strokeWidth={1} />}
      <path data-part="folds" className="cf-fine" fill="none" stroke={look.longSleeves ? pal.inkSleeve : pal.inkSkin} strokeOpacity={0.55} strokeWidth={0.32} strokeLinecap="round" />
      {side === "L" && look.watch && <path data-part="watch" fill="none" stroke="#2e3440" strokeWidth={1.2} />}
      <path data-part="hand" className={OL} fill={look.skin} stroke={pal.inkSkin} strokeWidth={0.45} strokeLinejoin="round" />
      {/* held props live with the hand that holds them */}
      {side === "R" && (
        <g data-part="mug" display="none">
          <path d="M-1.9 -3.6h3.8l-.35 4.1a.8.8 0 0 1-.8.7h-1.5a.8.8 0 0 1-.8-.7z" fill="#f4f1ea" stroke="#6b6560" strokeWidth={0.4} />
          <path d="M1.75 -2.6c1.5-.2 1.6 1.9.05 1.9" fill="none" stroke="#f4f1ea" strokeWidth={0.7} />
          <path d="M-1.75 -2.2h3.5" stroke="#2f7f86" strokeWidth={0.7} />
          <path className="cf-steam" d="M-.4 -5c-.6-.9.5-1.4-.1-2.4M.8 -5.2c-.5-.8.4-1.2 0-2" fill="none" stroke="rgba(255,255,255,.65)" strokeWidth={0.45} strokeLinecap="round" />
        </g>
      )}
      {side === "R" && (
        <g data-part="phone" display="none">
          <rect x={-1.2} y={-2.2} width={2.4} height={4.2} rx={0.5} fill="#22252d" stroke="#14161b" strokeWidth={0.35} />
          <rect x={-0.85} y={-1.8} width={1.7} height={3.2} rx={0.3} fill="#7cc4e8" opacity={0.85} />
        </g>
      )}
      {side === "R" && (
        <g data-part="paddle" display="none">
          <path d="M0 0l0-3" stroke="#a5713f" strokeWidth={1.1} strokeLinecap="round" />
          <ellipse cx={0} cy={-5.2} rx={2.6} ry={3} fill="#c8474a" stroke="#7a2a2c" strokeWidth={0.45} />
        </g>
      )}
      {side === "L" && (
        <g data-part="laptop" data-testid="worker-laptop-slot" display="none">
          <path d="M-5.5 -1.2l10 0 1.2 1.6-12.4 0z" fill="#9aa4b1" stroke="#5b636e" strokeWidth={0.45} />
          <path d="M-5 -1.2l1-6.4h9l-1 6.4z" fill="#2a2f3a" stroke="#151820" strokeWidth={0.45} />
          <path d="M-3.8 -2.4l.75-4.2h7.2l-.75 4.2z" fill="#58b6e0" opacity={0.9} />
        </g>
      )}
    </g>
  );
}

function Leg({ side, slot, look, pal }: { side: "L" | "R"; slot: "back" | "front"; look: CharacterAppearance; pal: Palette }) {
  const sneakers = look.shoes === "sneakers";
  return (
    <g data-part={`leg${side}-${slot}`} display="none">
      <path data-part="pants" className={OL} fill={side === "L" ? look.pantsShade : look.pantsColor} stroke={pal.inkPants} strokeWidth={0.55} strokeLinejoin="round" />
      <path data-part="folds" className="cf-fine" fill="none" stroke={pal.inkPants} strokeOpacity={0.6} strokeWidth={0.32} strokeLinecap="round" />
      <path data-part="shoe" className={OL} fill={look.shoeColor} stroke={pal.inkShoe} strokeWidth={0.5} strokeLinejoin="round" />
      <path data-part="sole" fill="none" stroke={sneakers ? look.soleColor : shadeOf(look.shoeColor, 0.45)} strokeWidth={sneakers ? 0.85 : 0.5} strokeLinecap="round" />
    </g>
  );
}

function CharacterFigure({ look, uid }: FigureProps) {
  const pal = palette(look, uid);
  const skinLight = lightOf(look.skin, 0.14);
  const topLight = lightOf(look.topColor, 0.16);
  const hairLight = lightOf(look.hairColor, 0.2);
  const lip = mix(look.skin, "#9c4a4a", 0.42);
  const longHair = LONG_HAIR_STYLES.has(look.hairStyle);
  const tucked = look.top === "shirt" || look.top === "blazer" || look.top === "polo";
  const open = look.top === "blazer" || look.top === "cardigan";
  const hasPocket = look.top === "hoodie" || look.top === "shirt" || look.top === "polo" || look.top === "jacket" || look.top === "blazer" || look.top === "vest";
  const hairInk = pal.inkHair;
  const bald = look.hairStyle === "bald";
  const hairFill = `url(#${uid}-hairU)`;
  const curlFringe = look.hairStyle === "curly" || look.hairStyle === "afro" || look.hairStyle === "coily";
  return (
    <g data-part="figure">
      <defs>
        {/* key light from the upper left (window wall): lit left, shade right */}
        <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor={topLight} />
          <stop offset="0.5" stopColor={look.topColor} />
          <stop offset="1" stopColor={look.topShade} />
        </linearGradient>
        <radialGradient id={`${uid}-skin`} cx="0.36" cy="0.3" r="0.78">
          <stop offset="0" stopColor={skinLight} />
          <stop offset="0.68" stopColor={look.skin} />
          <stop offset="1" stopColor={look.skinShade} />
        </radialGradient>
        {/* one gradient in head space for every hair piece, so volume, cap, fringe and length match */}
        <linearGradient id={`${uid}-hairU`} gradientUnits="userSpaceOnUse" x1="-8" y1="-10" x2="6" y2="14">
          <stop offset="0" stopColor={hairLight} />
          <stop offset="0.45" stopColor={look.hairColor} />
          <stop offset="1" stopColor={look.hairShade} />
        </linearGradient>
        <clipPath id={`${uid}-headclip`}>
          <path data-part="clip-head" />
        </clipPath>
        {!bald && (
          <clipPath id={`${uid}-hairclip`}>
            <path data-part="clip-hair" />
          </clipPath>
        )}
      </defs>

      <ellipse data-part="shadow" cx={0} cy={0} rx={7.5} ry={3.5} fill="rgba(24,20,30,0.26)" />
      {longHair && <path data-part="hair-long-behind" className={OL} fill={hairFill} stroke={hairInk} strokeWidth={0.5} strokeLinejoin="round" display="none" />}
      {look.backpack && <path data-part="backpack-behind" className={OL} fill={look.backpackColor} stroke={inkOf(look.backpackColor)} strokeWidth={0.5} display="none" />}

      <Arm side="L" slot="back" look={look} pal={pal} />
      <Arm side="R" slot="back" look={look} pal={pal} />
      <Leg side="L" slot="back" look={look} pal={pal} />
      <Leg side="R" slot="back" look={look} pal={pal} />

      {look.top === "hoodie" && <path data-part="hood" className={OL} fill={look.topShade} stroke={pal.inkTop} strokeWidth={0.5} />}
      <path data-part="torso" className={OL} fill={pal.topFill} stroke={pal.inkTop} strokeWidth={0.6} strokeLinejoin="round" />
      {!tucked && <path data-part="hem" fill="none" stroke={look.top === "hoodie" || look.top === "sweater" ? look.topShade : pal.inkTop} strokeOpacity={look.top === "hoodie" || look.top === "sweater" ? 1 : 0.45} strokeWidth={look.top === "hoodie" || look.top === "sweater" ? 1.1 : 0.35} strokeLinecap="round" className="cf-detail" />}
      <path data-part="torso-folds" className="cf-fine" fill="none" stroke={pal.inkTop} strokeOpacity={0.4} strokeWidth={0.32} strokeLinecap="round" />
      {tucked && <path data-part="pants-top" fill={look.pantsColor} />}
      {tucked && <path data-part="belt" fill="none" stroke="#2b2523" strokeWidth={0.8} strokeLinecap="round" />}
      {look.top === "vest" && <path data-part="stripes" fill="none" stroke="#e4ecef" strokeWidth={0.9} strokeLinecap="butt" />}
      <g data-part="torso-front" className="cf-detail">
        {open && <path data-part="shirt-v" fill={look.innerColor} stroke={inkOf(look.innerColor, 0.3)} strokeWidth={0.3} />}
        {look.tieColor && <path data-part="tie" fill={look.tieColor} stroke={inkOf(look.tieColor, 0.3)} strokeWidth={0.3} />}
        {open && <path data-part="lapels" fill="none" stroke={look.topShade} strokeWidth={1} strokeLinejoin="round" strokeLinecap="round" />}
        {(look.top === "hoodie" || look.top === "jacket" || look.top === "vest") && (
          <path data-part="zip" fill="none" stroke={look.top === "hoodie" ? "rgba(255,255,255,.5)" : look.top === "vest" ? "#c9d3d8" : shadeOf(look.topColor, 0.4)} strokeWidth={0.45} />
        )}
        {(look.top === "shirt" || look.top === "polo") && <path data-part="buttons" fill="none" stroke={look.topShade} strokeWidth={0.7} strokeLinecap="round" strokeDasharray="0.1 2.2" />}
        {hasPocket && <path data-part="pocket" className={OL2} fill={look.top === "hoodie" ? "rgba(0,0,0,0.08)" : "none"} stroke={pal.inkTop} strokeOpacity={0.55} strokeWidth={0.35} strokeLinejoin="round" />}
        {look.pocketSquare && <path data-part="square" fill={look.pocketSquare} />}
        {look.top === "hoodie" && <path data-part="strings" fill="none" stroke={look.innerColor} strokeWidth={0.45} strokeLinecap="round" />}
        <path
          data-part="collar"
          fill={look.top === "polo" || look.top === "shirt" ? lightOf(look.topColor, 0.25) : "none"}
          stroke={look.top === "tee" || look.top === "sweater" || look.top === "vest" ? look.topShade : pal.inkTop}
          strokeOpacity={look.top === "polo" || look.top === "shirt" ? 0.6 : 1}
          strokeWidth={look.top === "tee" || look.top === "sweater" || look.top === "vest" ? 0.9 : 0.4}
          strokeLinejoin="round"
        />
        {look.badge && <path data-part="lanyard" fill="none" stroke={look.lanyardColor} strokeWidth={0.55} />}
        {look.badge && (
          <g data-part="badge">
            <rect x={-1.3} y={-0.2} width={2.6} height={3.2} rx={0.4} fill="#f4f1ea" stroke="#8a8680" strokeWidth={0.3} />
            <rect x={-0.85} y={0.35} width={1.7} height={1.1} rx={0.2} fill={look.lanyardColor} />
          </g>
        )}
      </g>
      {look.backpack && <path data-part="backpack-front" className={OL} fill={look.backpackColor} stroke={inkOf(look.backpackColor)} strokeWidth={0.5} display="none" />}

      <Leg side="L" slot="front" look={look} pal={pal} />
      <Leg side="R" slot="front" look={look} pal={pal} />
      {look.apronColor && <path data-part="apron" className={OL} fill={look.apronColor} stroke={inkOf(look.apronColor)} strokeWidth={0.45} strokeLinejoin="round" display="none" />}
      <path data-part="neck" className={OL} fill={look.skin} stroke={pal.inkSkin} strokeWidth={0.45} />
      <path data-part="neck-shadow" fill={look.skinShade} opacity={0.85} />
      {/* seen from behind, long hair falls over the nape and the upper back */}
      {longHair && <path data-part="hair-long-over" className={OL} fill={hairFill} stroke={hairInk} strokeWidth={0.5} strokeLinejoin="round" display="none" />}
      <Arm side="L" slot="front" look={look} pal={pal} />
      <Arm side="R" slot="front" look={look} pal={pal} />

      <g data-part="head">
        <ellipse data-part="glow" rx={9} ry={8} opacity={0} display="none" />
        {!bald && look.hairStyle !== "buzz" && <path data-part="hair-volume" className={OL} fill={hairFill} stroke={hairInk} strokeWidth={0.5} strokeLinejoin="round" />}
        <path data-part="bun-back" className={OL} fill={hairFill} stroke={hairInk} strokeWidth={0.45} display="none" />
        <ellipse data-part="ear-l" className={OL} fill={look.skin} stroke={pal.inkSkin} strokeWidth={0.4} />
        <ellipse data-part="ear-r" className={OL} fill={look.skin} stroke={pal.inkSkin} strokeWidth={0.4} />
        <path data-part="skull" fill={`url(#${uid}-skin)`} />
        <g clipPath={`url(#${uid}-headclip)`}>
          {look.facialHair !== "none" && look.facialHair !== "mustache" && (
            <path data-part="beard" fill={look.facialHair === "stubble" ? look.hairShade : look.hairColor} opacity={look.facialHair === "stubble" ? 0.3 : 1} />
          )}
          <ellipse data-part="cheek-l" fill="#e8737a" opacity={0.14} className="cf-detail" />
          <ellipse data-part="cheek-r" fill="#e8737a" opacity={0.14} className="cf-detail" />
        </g>
        <path data-part="skull-outline" className={OL} fill="none" stroke={pal.inkSkin} strokeWidth={0.5} strokeLinejoin="round" />
        {/* the hair mass above the hairline, drawn OVER the skull contour so hair never shows a skin line */}
        {!bald && <path data-part="hair-cap" clipPath={`url(#${uid}-hairclip)`} fill={hairFill} opacity={look.hairStyle === "buzz" ? 0.62 : 1} />}
        <ellipse data-part="ear-l-front" className={OL2} fill={look.skin} stroke={pal.inkSkin} strokeWidth={0.4} display="none" />
        <ellipse data-part="ear-r-front" className={OL2} fill={look.skin} stroke={pal.inkSkin} strokeWidth={0.4} display="none" />
        <g data-part="face">
          <ellipse data-part="sclera-l" fill="#f8f5ef" display="none" />
          <ellipse data-part="sclera-r" fill="#f8f5ef" display="none" />
          <ellipse data-part="eye-l" fill={mix(look.eyeColor, "#120d0c", 0.35)} />
          <ellipse data-part="eye-r" fill={mix(look.eyeColor, "#120d0c", 0.35)} />
          <circle data-part="shine-l" r={0.24} fill="#fff" opacity={0.9} className="cf-detail" />
          <circle data-part="shine-r" r={0.24} fill="#fff" opacity={0.9} className="cf-detail" />
          <path data-part="lids" fill="none" stroke={mix(look.skin, "#2a1a16", 0.7)} strokeWidth={0.36} strokeLinecap="round" className="cf-fine" />
          <path data-part="brows" fill="none" stroke={bald ? look.hairShade : mix(look.hairColor, "#1d1b26", 0.35)} strokeWidth={0.72 * look.browWeight} strokeLinecap="round" className="cf-detail" />
          <path data-part="nose" fill="none" stroke={mix(look.skinShade, "#3a2420", 0.25)} strokeOpacity={0.8} strokeWidth={0.5} strokeLinecap="round" className="cf-detail" />
          {(look.facialHair === "mustache" || look.facialHair === "beard" || look.facialHair === "goatee") && (
            <path data-part="mustache" fill={look.hairColor} stroke={hairInk} strokeOpacity={0.5} strokeWidth={0.25} className="cf-detail" />
          )}
          <path data-part="mouth" fill="#6e2f33" stroke={lip} strokeWidth={0.5} strokeLinecap="round" strokeLinejoin="round" className="cf-detail" />
          {look.eyewear !== "none" && <path data-part="glasses" fill="rgba(190,225,240,0.16)" stroke={look.eyewearColor} strokeWidth={0.45} strokeLinejoin="round" />}
        </g>
        {HAIR_TOP.has(look.hairStyle) && (
          <path data-part="hair-top" className={curlFringe ? OL2 : OL} fill={hairFill} stroke={curlFringe ? look.hairShade : hairInk} strokeWidth={0.45} strokeLinejoin="round" />
        )}
        {!bald && look.hairStyle !== "buzz" && <path data-part="hair-shine" className="cf-fine" fill="none" stroke={lightOf(look.hairColor, 0.42)} strokeOpacity={0.6} strokeWidth={0.32} strokeLinecap="round" />}
        <path data-part="bun-front" className={OL} fill={hairFill} stroke={hairInk} strokeWidth={0.45} display="none" />
        {look.headset && (
          <g data-part="headset">
            <path data-part="headset-band" fill="none" stroke="#2e3440" strokeWidth={0.85} strokeLinecap="round" />
            <ellipse data-part="headset-cup" rx={1.35} ry={1.8} fill="#3a404a" stroke="#1f232a" strokeWidth={0.4} />
            <path data-part="headset-mic" fill="none" stroke="#2e3440" strokeWidth={0.5} strokeLinecap="round" />
          </g>
        )}
        <path data-part="sweat" d="M0 0c-.7 1.1-.9 1.7-.9 2.1a.9.9 0 0 0 1.8 0c0-.4-.2-1-.9-2.1z" fill="#8fd3f0" stroke="#4f8aa6" strokeWidth={0.25} display="none" />
      </g>
    </g>
  );
}

export default memo(CharacterFigure);
