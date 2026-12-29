import { memo, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import { useReducedMotion } from "../../../hooks/useReducedMotion";
import { useGraphicsStore } from "../../../store/useGraphicsStore";
import { subscribeFrame } from "../../office/characters/animationClock";
import { CharacterAnimator, HEADING_YAW, type Activity, type AnimInputs, type Gesture, type Mood } from "../../office/characters/animator";
import { characterAppearance, inkOf, shadeOf, type CharacterAppearance, type CharacterRole } from "../../office/characters/appearance";
import CharacterFigure from "../../office/characters/CharacterFigure";
import { FigureRenderer } from "../../office/characters/renderFigure";
import "../../office/characters/characters.css";
import { project } from "../../office/isoMath";
import { SEAT_Z } from "../../office/officeGeometry";
import { SceneScale } from "./sceneScale";

export type Face = "se" | "sw" | "nw" | "ne";
export interface SceneActorProps {
  /** stable key: the same person looks the same in every scene */
  who: string;
  role?: CharacterRole;
  at: [number, number];
  z?: number;
  face?: Face;
  /** finer facing than the four diagonals, in grid radians (0 = +x) */
  yaw?: number;
  sit?: boolean;
  lounge?: boolean;
  typing?: boolean;
  lean?: boolean;
  act?: Activity;
  mood?: Mood;
  cheer?: boolean;
  laptop?: boolean;
  mug?: boolean;
  gestures?: readonly Gesture[];
  lookAt?: [number, number];
  glow?: string;
  /** walks this loop of points, resting `rest` ms at each */
  route?: readonly [number, number][];
  stepMs?: number;
  rest?: number;
  look?: Partial<CharacterAppearance>;
}

const PANIC = "shiver" as const;

function dress(who: string, role: CharacterRole, look?: Partial<CharacterAppearance>): CharacterAppearance {
  const base = characterAppearance(who, role);
  if (!look) return base;
  const out = { ...base, ...look };
  if (look.topColor) out.topShade = shadeOf(look.topColor, 0.24);
  if (look.hairColor) out.hairShade = shadeOf(look.hairColor, 0.3);
  if (look.skin) out.skinShade = shadeOf(look.skin, 0.16);
  if (look.pantsColor) out.pantsShade = shadeOf(look.pantsColor, 0.22);
  return out;
}

// A PERSON IN A MENU SCENE. Same rig, same drawing and same shared clock as the office people, minus
// everything that belongs to the game: no actor registry, no camera, no foley, no telemetry.
function SceneActor(props: SceneActorProps) {
  const { who, role = "engineer", at, z, face, yaw, sit = false, lounge = false, route, stepMs = 1500, rest = 1800, look: over, glow } = props;
  const reduced = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const overKey = over ? JSON.stringify(over) : "";
  const look = useMemo(() => dress(who, role, over), [who, role, overKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const scale = useContext(SceneScale);
  const root = useRef<SVGGElement>(null);
  const rig = useRef<SVGGElement>(null);
  const live = useRef<{ anim: CharacterAnimator; leg: number; until: number } | null>(null);

  // a seat raises the hips; a platform raises the whole person, feet included
  const raised = !sit && !lounge ? z ?? 0 : 0;
  const inputs: AnimInputs = {
    x: at[0], y: at[1], z: raised ? 0 : z ?? (sit ? SEAT_Z : 0),
    travelMs: 0, easing: "ease-in-out",
    restYaw: yaw ?? (face ? HEADING_YAW[face] : null),
    seated: sit, lounging: lounge, typing: props.typing ?? false, leaning: props.lean ?? false,
    holdsMug: props.mug ?? false, carriesLaptop: props.laptop ?? false,
    alarmed: false, cheering: props.cheer ?? false, brewing: false, action: null,
    activity: props.act ?? null, wary: false, mood: props.mood ?? "idle",
    gestures: props.gestures ?? null, lookAt: props.lookAt ? { x: props.lookAt[0], y: props.lookAt[1] } : null,
    panicStyle: PANIC, reduced,
  };
  const latest = useRef(inputs);
  latest.current = inputs;
  const path = useRef(route);
  path.current = route;

  useLayoutEffect(() => {
    const g = root.current;
    const r = rig.current;
    if (!g || !r) return;
    const anim = new CharacterAnimator(look, latest.current);
    const renderer = new FigureRenderer(r, look);
    const state = { anim, leg: 0, until: performance.now() + rest * 0.4 };
    live.current = state;
    const paint = (dt: number, now: number) => {
      const loop = path.current;
      if (loop && loop.length > 1 && !reduced && now >= state.until) {
        const from = loop[state.leg % loop.length];
        state.leg += 1;
        const to = loop[state.leg % loop.length];
        const ms = Math.max(500, Math.hypot(to[0] - from[0], to[1] - from[1]) * stepMs);
        state.until = now + ms + rest;
        anim.setInputs({ ...latest.current, x: to[0], y: to[1], travelMs: ms }, now);
      }
      anim.update(dt, now);
      const p = project(anim.x, anim.y, anim.zU / 56 + raised);
      g.style.transform = `translate(${Math.round(p.x * 100) / 100}px, ${Math.round(p.y * 100) / 100}px)`;
      renderer.draw(anim, {
        mug: anim.props.mug, phone: anim.props.phone, paddle: false, laptop: anim.props.laptop,
        glowColor: glow ?? null, screenPx: anim.dims.height * scale.current, detailMinPx: 40,
      });
    };
    // settle into the pose before the first visible frame, so nobody is seen sitting down
    paint(0, performance.now());
    if (!reduced) for (let i = 0; i < 12; i++) paint(0.1, performance.now());
    if (reduced) return;
    const low = useGraphicsStore.getState().tier === "low";
    const handle = subscribeFrame(paint, low ? 20 : 30, undefined, "menu");
    handle.setPriority(path.current ? 1 : 0);
    return () => { handle.dispose(); live.current = null; };
  }, [look, reduced, rest, stepMs, glow, scale, raised]);

  const inputKey = JSON.stringify([at, z, face, yaw, sit, lounge, props.typing, props.lean, props.act, props.mood, props.cheer, props.lookAt]);
  useEffect(() => {
    if (!path.current) live.current?.anim.setInputs(latest.current, performance.now());
  }, [inputKey]);

  const start = project(at[0], at[1], inputs.z + raised);
  return (
    <g ref={root} className="cf-person" style={{ transform: `translate(${start.x}px, ${start.y}px)`, color: inkOf(look.topColor) }}>
      <g ref={rig} className="ol-rig"><CharacterFigure look={look} uid={uid} /></g>
    </g>
  );
}

export default memo(SceneActor, (a, b) => JSON.stringify(a) === JSON.stringify(b));
