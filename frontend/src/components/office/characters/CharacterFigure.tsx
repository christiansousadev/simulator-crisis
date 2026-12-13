import { memo } from "react";
import type { CharacterAppearance } from "./appearance";
import { lightOf, mix } from "./appearance";

// STATIC SVG STRUCTURE OF ONE PERSON. React renders it once per appearance; every frame the
// FigureRenderer (renderFigure.ts) only rewrites attributes on these elements (paths, transforms,
// visibility). Arms and legs exist in a "behind the torso" and an "in front of the torso" slot and
// the renderer shows whichever the current depth order needs.

export const INK = "rgba(33,28,40,0.78)";
export const INK_SOFT = "rgba(33,28,40,0.45)";

interface FigureProps {
  look: CharacterAppearance;
  uid: string;
}

function Arm({ side, slot, look, uid }: { side: "L" | "R"; slot: "back" | "front"; look: CharacterAppearance; uid: string }) {
  return (
    <g data-part={`arm${side}-${slot}`} display="none">
      <path data-part="sleeve" fill={`url(#${uid}-top)`} stroke={INK} strokeWidth={0.7} strokeLinejoin="round" />
      {!look.longSleeves && <path data-part="forearm" fill={look.skin} stroke={INK} strokeWidth={0.6} strokeLinejoin="round" />}
      {look.longSleeves && <path data-part="cuff" fill="none" stroke={look.top === "blazer" ? look.innerColor : look.topShade} strokeWidth={1.1} strokeLinecap="round" />}
      {side === "L" && look.watch && <path data-part="watch" fill="none" stroke="#2e3440" strokeWidth={1.3} strokeLinecap="round" />}
      <path data-part="hand" fill={look.skin} stroke={INK} strokeWidth={0.55} strokeLinejoin="round" />
      {/* held props live with the hand that holds them */}
      {side === "R" && (
        <g data-part="mug" display="none">
          <path d="M-1.9 -3.6h3.8l-.35 4.1a.8.8 0 0 1-.8.7h-1.5a.8.8 0 0 1-.8-.7z" fill="#f4f1ea" stroke={INK} strokeWidth={0.5} />
          <path d="M1.75 -2.6c1.5-.2 1.6 1.9.05 1.9" fill="none" stroke="#f4f1ea" strokeWidth={0.7} />
          <path d="M-1.75 -2.2h3.5" stroke="#2f7f86" strokeWidth={0.7} />
          <path className="cf-steam" d="M-.4 -5c-.6-.9.5-1.4-.1-2.4M.8 -5.2c-.5-.8.4-1.2 0-2" fill="none" stroke="rgba(255,255,255,.65)" strokeWidth={0.45} strokeLinecap="round" />
        </g>
      )}
      {side === "R" && (
        <g data-part="phone" display="none">
          <rect x={-1.2} y={-2.2} width={2.4} height={4.2} rx={0.5} fill="#22252d" stroke={INK} strokeWidth={0.4} />
          <rect x={-0.85} y={-1.8} width={1.7} height={3.2} rx={0.3} fill="#7cc4e8" opacity={0.85} />
        </g>
      )}
      {side === "R" && (
        <g data-part="paddle" display="none">
          <path d="M0 0l0-3" stroke="#a5713f" strokeWidth={1.1} strokeLinecap="round" />
          <ellipse cx={0} cy={-5.2} rx={2.6} ry={3} fill="#c8474a" stroke={INK} strokeWidth={0.5} />
        </g>
      )}
      {side === "L" && (
        <g data-part="laptop" data-testid="worker-laptop-slot" display="none">
          <path d="M-5.5 -1.2l10 0 1.2 1.6-12.4 0z" fill="#9aa4b1" stroke={INK} strokeWidth={0.5} />
          <path d="M-5 -1.2l1-6.4h9l-1 6.4z" fill="#2a2f3a" stroke={INK} strokeWidth={0.5} />
          <path d="M-3.8 -2.4l.75-4.2h7.2l-.75 4.2z" fill="#58b6e0" opacity={0.9} />
        </g>
      )}
    </g>
  );
}

function Leg({ side, slot, look }: { side: "L" | "R"; slot: "back" | "front"; look: CharacterAppearance; uid: string }) {
  return (
    <g data-part={`leg${side}-${slot}`} display="none">
      <path data-part="pants" fill={side === "L" ? look.pantsShade : look.pantsColor} stroke={INK} strokeWidth={0.7} strokeLinejoin="round" />
      <path data-part="shoe" fill={look.shoeColor} stroke={INK} strokeWidth={0.6} strokeLinejoin="round" />
      {look.shoes === "sneakers" && <path data-part="sole" fill="none" stroke={look.soleColor} strokeWidth={0.9} strokeLinecap="round" />}
    </g>
  );
}

function hairVolumeKind(style: CharacterAppearance["hairStyle"]): "behind" | "none" {
  return style === "bald" || style === "buzz" ? "none" : "behind";
}

function CharacterFigure({ look, uid }: FigureProps) {
  const skinLight = lightOf(look.skin, 0.16);
  const topLight = lightOf(look.topColor, 0.14);
  const hairLight = lightOf(look.hairColor, 0.18);
  const lip = mix(look.skin, "#9c4a4a", 0.45);
  const longHair = look.hairStyle === "long" || look.hairStyle === "bob" || look.hairStyle === "braids" || look.hairStyle === "ponytail";
  const tucked = look.top === "shirt" || look.top === "blazer" || look.top === "polo";
  return (
    <g data-part="figure">
      <defs>
        <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="0.35">
          <stop offset="0" stopColor={topLight} />
          <stop offset="0.55" stopColor={look.topColor} />
          <stop offset="1" stopColor={look.topShade} />
        </linearGradient>
        <radialGradient id={`${uid}-skin`} cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor={skinLight} />
          <stop offset="0.7" stopColor={look.skin} />
          <stop offset="1" stopColor={look.skinShade} />
        </radialGradient>
        <linearGradient id={`${uid}-hair`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor={hairLight} />
          <stop offset="0.6" stopColor={look.hairColor} />
          <stop offset="1" stopColor={look.hairShade} />
        </linearGradient>
        <clipPath id={`${uid}-headclip`}>
          <ellipse data-part="clip-ellipse" cx={0} cy={0} rx={5.5} ry={6} />
        </clipPath>
      </defs>

      <ellipse data-part="shadow" cx={0} cy={0} rx={7.5} ry={3.5} fill="rgba(24,20,30,0.28)" />
      {longHair && <path data-part="hair-long-behind" fill={`url(#${uid}-hair)`} stroke={INK} strokeWidth={0.6} display="none" />}
      {look.backpack && <path data-part="backpack-behind" fill={look.backpackColor} stroke={INK} strokeWidth={0.6} display="none" />}

      <Arm side="L" slot="back" look={look} uid={uid} />
      <Arm side="R" slot="back" look={look} uid={uid} />
      <Leg side="L" slot="back" look={look} uid={uid} />
      <Leg side="R" slot="back" look={look} uid={uid} />

      {look.top === "hoodie" && <path data-part="hood" fill={look.topShade} stroke={INK} strokeWidth={0.6} />}
      <path data-part="torso" fill={`url(#${uid}-top)`} stroke={INK} strokeWidth={0.75} strokeLinejoin="round" />
      {tucked && <path data-part="pants-top" fill={look.pantsColor} stroke={INK} strokeWidth={0.6} />}
      {tucked && <path data-part="belt" fill="none" stroke="#2b2523" strokeWidth={0.9} strokeLinecap="round" />}
      <g data-part="torso-front" className="cf-detail">
        {(look.top === "blazer" || look.top === "cardigan") && <path data-part="shirt-v" fill={look.innerColor} stroke={INK_SOFT} strokeWidth={0.4} />}
        {look.tieColor && <path data-part="tie" fill={look.tieColor} stroke={INK_SOFT} strokeWidth={0.35} />}
        {(look.top === "blazer" || look.top === "cardigan") && <path data-part="lapels" fill="none" stroke={look.topShade} strokeWidth={1.1} strokeLinejoin="round" strokeLinecap="round" />}
        {(look.top === "hoodie" || look.top === "jacket") && <path data-part="zip" fill="none" stroke={look.top === "hoodie" ? "rgba(255,255,255,.55)" : look.topShade} strokeWidth={0.55} />}
        {(look.top === "shirt" || look.top === "polo") && <path data-part="buttons" fill="none" stroke={look.topShade} strokeWidth={0.75} strokeLinecap="round" strokeDasharray="0.1 2.2" />}
        {look.top === "hoodie" && <path data-part="pocket" fill="rgba(0,0,0,0.1)" stroke={INK_SOFT} strokeWidth={0.45} />}
        {look.top === "hoodie" && <path data-part="strings" fill="none" stroke={look.innerColor} strokeWidth={0.5} strokeLinecap="round" />}
        <path data-part="collar" fill={look.top === "polo" || look.top === "shirt" ? lightOf(look.topColor, 0.25) : "none"} stroke={look.top === "tee" || look.top === "sweater" ? look.topShade : INK_SOFT} strokeWidth={look.top === "tee" || look.top === "sweater" ? 1 : 0.5} strokeLinejoin="round" />
        {look.badge && <path data-part="lanyard" fill="none" stroke={look.lanyardColor} strokeWidth={0.6} />}
        {look.badge && (
          <g data-part="badge">
            <rect x={-1.3} y={-0.2} width={2.6} height={3.2} rx={0.4} fill="#f4f1ea" stroke={INK} strokeWidth={0.4} />
            <rect x={-0.85} y={0.35} width={1.7} height={1.1} rx={0.2} fill={look.lanyardColor} />
          </g>
        )}
      </g>
      {look.backpack && <path data-part="backpack-front" fill={look.backpackColor} stroke={INK} strokeWidth={0.6} display="none" />}

      <Leg side="L" slot="front" look={look} uid={uid} />
      <Leg side="R" slot="front" look={look} uid={uid} />
      <path data-part="neck" fill={look.skinShade} stroke={INK} strokeWidth={0.55} />
      {/* seen from behind, long hair falls over the nape and the upper back */}
      {longHair && <path data-part="hair-long-over" fill={`url(#${uid}-hair)`} stroke={INK} strokeWidth={0.6} display="none" />}
      <Arm side="L" slot="front" look={look} uid={uid} />
      <Arm side="R" slot="front" look={look} uid={uid} />

      <g data-part="head">
        <ellipse data-part="glow" rx={9} ry={8} opacity={0} display="none" />
        {hairVolumeKind(look.hairStyle) === "behind" && <path data-part="hair-volume" fill={`url(#${uid}-hair)`} stroke={INK} strokeWidth={0.6} />}
        <path data-part="bun-back" fill={`url(#${uid}-hair)`} stroke={INK} strokeWidth={0.55} display="none" />
        <ellipse data-part="ear-l" fill={look.skin} stroke={INK} strokeWidth={0.5} />
        <ellipse data-part="ear-r" fill={look.skin} stroke={INK} strokeWidth={0.5} />
        <ellipse data-part="skull" fill={`url(#${uid}-skin)`} />
        <g clipPath={`url(#${uid}-headclip)`}>
          {look.hairStyle !== "bald" && (
            <ellipse data-part="hair-cap" fill={`url(#${uid}-hair)`} opacity={look.hairStyle === "buzz" ? 0.62 : 1} />
          )}
          <ellipse data-part="face-window" fill={`url(#${uid}-skin)`} />
          <path data-part="hairline" fill={`url(#${uid}-hair)`} display="none" />
          {look.facialHair !== "none" && (
            <path
              data-part="beard"
              fill={look.facialHair === "stubble" ? look.hairShade : look.hairColor}
              opacity={look.facialHair === "stubble" ? 0.32 : 1}
            />
          )}
          <ellipse data-part="cheek-l" fill="#e8737a" opacity={0.14} className="cf-detail" />
          <ellipse data-part="cheek-r" fill="#e8737a" opacity={0.14} className="cf-detail" />
        </g>
        <ellipse data-part="skull-outline" fill="none" stroke={INK} strokeWidth={0.65} />
        <ellipse data-part="ear-l-front" fill={look.skin} stroke={INK} strokeWidth={0.5} display="none" />
        <ellipse data-part="ear-r-front" fill={look.skin} stroke={INK} strokeWidth={0.5} display="none" />
        <g data-part="face">
          <ellipse data-part="sclera-l" fill="#fbfaf7" display="none" />
          <ellipse data-part="sclera-r" fill="#fbfaf7" display="none" />
          <ellipse data-part="eye-l" fill="#241c1a" />
          <ellipse data-part="eye-r" fill="#241c1a" />
          <circle data-part="shine-l" r={0.32} fill="#fff" opacity={0.9} className="cf-detail" />
          <circle data-part="shine-r" r={0.32} fill="#fff" opacity={0.9} className="cf-detail" />
          <path data-part="brows" fill="none" stroke={look.hairStyle === "bald" ? look.hairShade : mix(look.hairColor, "#1d1b26", 0.35)} strokeWidth={0.85} strokeLinecap="round" className="cf-detail" />
          <path data-part="nose" fill="none" stroke={look.skinShade} strokeWidth={0.7} strokeLinecap="round" className="cf-detail" />
          {(look.facialHair === "mustache" || look.facialHair === "beard" || look.facialHair === "goatee") && (
            <path data-part="mustache" fill={look.hairColor} stroke={INK_SOFT} strokeWidth={0.3} className="cf-detail" />
          )}
          <path data-part="mouth" fill="#6e2f33" stroke={lip} strokeWidth={0.6} strokeLinecap="round" strokeLinejoin="round" className="cf-detail" />
          {look.eyewear !== "none" && <path data-part="glasses" fill="rgba(190,225,240,0.18)" stroke={look.eyewearColor} strokeWidth={0.55} strokeLinejoin="round" />}
        </g>
        {(look.hairStyle === "quiff" || look.hairStyle === "sidePart" || look.hairStyle === "curly" || look.hairStyle === "short" || look.hairStyle === "afro" || look.hairStyle === "braids") && (
          <path data-part="hair-top" fill={`url(#${uid}-hair)`} stroke={INK} strokeWidth={0.55} strokeLinejoin="round" />
        )}
        <path data-part="bun-front" fill={`url(#${uid}-hair)`} stroke={INK} strokeWidth={0.55} display="none" />
        {look.headset && (
          <g data-part="headset">
            <path data-part="headset-band" fill="none" stroke="#2e3440" strokeWidth={0.9} strokeLinecap="round" />
            <ellipse data-part="headset-cup" rx={1.45} ry={1.9} fill="#3a404a" stroke={INK} strokeWidth={0.45} />
            <path data-part="headset-mic" fill="none" stroke="#2e3440" strokeWidth={0.55} strokeLinecap="round" />
          </g>
        )}
        <path data-part="sweat" d="M0 0c-.7 1.1-.9 1.7-.9 2.1a.9.9 0 0 0 1.8 0c0-.4-.2-1-.9-2.1z" fill="#8fd3f0" stroke={INK_SOFT} strokeWidth={0.3} display="none" />
      </g>
    </g>
  );
}

export default memo(CharacterFigure);
