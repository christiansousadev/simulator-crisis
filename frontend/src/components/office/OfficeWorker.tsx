import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useTranslation } from "../../i18n/useTranslation";
import { TIER_BUDGETS, useGraphicsStore } from "../../store/useGraphicsStore";
import { getCameraSnapshot } from "./cameraBus";
import { pxPerUnit, worldToViewportPx } from "./cameraMath";
import { coverClipPx, offscreenHz, stillHz } from "./coverShots";
import { registerActor, requestFocusActor } from "./characters/actorRegistry";
import { subscribeFrame } from "./characters/animationClock";
import { CharacterAnimator, HEADING_YAW, type Activity, type AnimInputs, type Gesture } from "./characters/animator";
import { characterAppearance, type CharacterRole } from "./characters/appearance";
import CharacterFigure from "./characters/CharacterFigure";
import { FigureRenderer } from "./characters/renderFigure";
import { project } from "./isoMath";
import { emit as emitSfx } from "../../utils/sfx";
import { CAMERA_ORIGIN } from "./officeGeometry";
import type { WalkEasing } from "./rosterStage";
import type { Heading } from "./waypointGraph";
import { CUE_CLASSES, panicVariantFor, replayClass, seedOf, startleWaveMs, type IdleGesture } from "./workerRig";
import "./characters/characters.css";

export type WorkerMood = "idle" | "panic" | "running" | "tired" | "happy" | "recovering";
export type WorkerRole = CharacterRole;
export type WorkerAction = "point" | "stomp" | "paddle";
export type WorkerActivity = Activity;

const QUIP_DISPLAY_MS = 3200;
const EXCLAIM_MS = 900;

// maps every mood onto one of the four flavoured quip pools
function quipPoolKey(mood: WorkerMood): "idle" | "panic" | "tired" | "happy" {
  if (mood === "panic") return "panic";
  if (mood === "tired") return "tired";
  if (mood === "happy") return "happy";
  return "idle";
}

interface OfficeWorkerProps {
  x: number;
  y: number;
  z?: number;
  /** optional colour overrides; otherwise everything comes from the seeded appearance */
  shirtColor?: string;
  hairColor?: string;
  skinTone?: string;
  mood?: WorkerMood;
  holdsMug?: boolean;
  transitionMs?: number;
  role?: WorkerRole;
  seated?: boolean;
  glasses?: boolean;
  badge?: boolean;
  glowColor?: string;
  /** legacy: which way a standing person faces (screen left/right, toward the camera) */
  facing?: "left" | "right";
  /** one of the four isometric directions to face when standing still */
  heading?: Heading;
  name?: string;
  workerStatusText?: string;
  /** seated at a desk: forearms on the keyboard, typing in bursts, glancing between monitors */
  typing?: boolean;
  /** standing at the desk, leaning in with both hands on it */
  leaning?: boolean;
  transitionEasing?: WalkEasing;
  /** stable scene role, used by the camera and movement checks */
  actor?: string;
  carriesLaptop?: boolean;
  fadeIn?: boolean;
  onActivate?: () => void;
  /** stable key for the person's look and personality; defaults to name + colours */
  seedKey?: string;
  /** rising edge = an alarm just hit: startle, then the mood takes over */
  alarmed?: boolean;
  cheering?: boolean;
  brewing?: boolean;
  lounging?: boolean;
  gestures?: readonly IdleGesture[];
  onGestureChange?: (gesture: IdleGesture | null) => void;
  action?: WorkerAction;
  /** contextual activity: inspect, talk, present, phone, listen, greet, point-screen, wait, think, clap, drink, diagnose, relieved */
  activity?: WorkerActivity;
  wary?: boolean;
  /** world point the person turns their head toward (alarm source, a colleague) */
  lookAt?: { x: number; y: number };
  /** the behaviour system's current task (living office), published as data-task for tests and debugging */
  task?: string;
}

function restYawFor(heading: Heading | undefined, facing: "left" | "right" | undefined): number | null {
  if (heading) return HEADING_YAW[heading];
  if (facing) return facing === "left" ? HEADING_YAW.sw : HEADING_YAW.se;
  return null;
}

// A PERSON IN THE OFFICE: a procedurally animated, articulated 2.5D character (characters/*).
// The component owns no per-frame React state: the shared animation clock drives the animator and
// the renderer writes straight to the SVG. React only re-renders when the inputs change.
function OfficeWorker({
  x,
  y,
  z = 0,
  shirtColor,
  hairColor,
  skinTone,
  mood = "idle",
  holdsMug = false,
  transitionMs,
  role = "casual",
  seated = false,
  glasses,
  glowColor,
  facing,
  heading,
  name,
  workerStatusText,
  typing = false,
  leaning = false,
  transitionEasing = "ease-in-out",
  actor,
  fadeIn = false,
  carriesLaptop = false,
  onActivate,
  seedKey,
  alarmed = false,
  cheering = false,
  brewing = false,
  lounging = false,
  gestures,
  onGestureChange,
  action,
  activity,
  wary = false,
  lookAt,
  task,
}: OfficeWorkerProps) {
  const t = useTranslation();
  const reduced = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const key = seedKey ?? `${name ?? ""}|${shirtColor ?? ""}|${hairColor ?? ""}`;
  const look = useMemo(
    () => characterAppearance(key, role, { topColor: shirtColor, hairColor, skin: skinTone, glasses }),
    [key, role, shirtColor, hairColor, skinTone, glasses]
  );

  const rootRef = useRef<SVGGElement>(null);
  const rigRef = useRef<SVGGElement>(null);
  const cueRef = useRef<SVGGElement>(null);
  const animRef = useRef<CharacterAnimator | null>(null);
  const rendererRef = useRef<FigureRenderer | null>(null);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [gait, setGait] = useState<"still" | "walk" | "run">("still");

  const seed = useMemo(() => seedOf(key), [key]);
  const panicStyle = panicVariantFor(seed);
  const inputs: AnimInputs = {
    x,
    y,
    z,
    travelMs: transitionMs ?? 0,
    easing: transitionEasing,
    restYaw: restYawFor(heading, facing),
    seated,
    lounging,
    typing,
    leaning,
    holdsMug,
    carriesLaptop,
    alarmed,
    cheering,
    brewing,
    action: action ?? null,
    activity: activity ?? null,
    wary,
    mood,
    gestures: (gestures as readonly Gesture[] | undefined) ?? null,
    lookAt: lookAt ?? null,
    panicStyle,
    reduced,
  };
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;
  const gestureCb = useRef(onGestureChange);
  gestureCb.current = onGestureChange;
  const glowRef = useRef(glowColor ?? null);
  glowRef.current = glowColor ?? null;

  // build the animator + renderer for this look, and paint the first frame synchronously so the
  // very first commit already shows the right pose (tests and reduced motion rely on it)
  useLayoutEffect(() => {
    const root = rootRef.current;
    const rig = rigRef.current;
    if (!root || !rig) return;
    const anim = new CharacterAnimator(look, inputsRef.current);
    anim.onGestureChange = (g) => {
      setGesture(g);
      gestureCb.current?.(g as IdleGesture | null);
    };
    const renderer = new FigureRenderer(rig, look);
    animRef.current = anim;
    rendererRef.current = renderer;
    let lastGait: "still" | "walk" | "run" = "still";
    let lastX = NaN;
    let lastY = NaN;
    let lastState: string | undefined;
    let reacting: boolean | undefined;
    const placeRoot = (gx: number, gy: number, zU: number) => {
      const p = project(gx, gy, zU / 56);
      // A seated worker can keep typing while the root stays in exactly the same place.
      const px = Math.round(p.x * 100) / 100;
      const py = Math.round(p.y * 100) / 100;
      if (px === lastX && py === lastY) return;
      lastX = px;
      lastY = py;
      root.style.transform = `translate(${px}px, ${py}px)`;
    };
    // far (small on screen) characters update at the tier's farHz; on the frames in between their
    // root keeps sliding along the time-based travel segment so a walker never judders across the room
    let slideRoot = false;
    // world foley from the real motion: a step sound when a foot lands, a chair when someone sits
    // down or gets up, keys while typing (sfx.emit rate-limits and spatialises every kind)
    const wasStepping = [false, false];
    let wasSeated = anim.state === "sit" || anim.state === "type";
    let nextKeys = 0;
    const foley = (now: number) => {
      for (let i = 0; i < 2; i++) {
        const stepping = anim.feet[i].stepping;
        if (wasStepping[i] && !stepping && anim.speed > 0.2) emitSfx("footstep", { x: anim.feet[i].x, y: anim.feet[i].y, space: "grid" });
        wasStepping[i] = stepping;
      }
      const seated = anim.state === "sit" || anim.state === "type";
      if (seated !== wasSeated) emitSfx("chair", { x: anim.x, y: anim.y, space: "grid" });
      wasSeated = seated;
      if (anim.state === "type" && now > nextKeys) {
        nextKeys = now + 1800 + Math.random() * 2600;
        emitSfx("typing", { x: anim.x, y: anim.y, space: "grid" });
      }
    };
    const paint = (dt: number, now: number) => {
      anim.update(dt, now);
      if (dt > 0) foley(now);
      placeRoot(anim.x, anim.y, anim.zU);
      const snap = getCameraSnapshot();
      const k = snap.view.width > 0 ? pxPerUnit(snap.camera, snap.view) : 1;
      const budget = TIER_BUDGETS[useGraphicsStore.getState().tier];
      const inp = inputsRef.current;
      renderer.draw(anim, {
        // the animator knows which props are in hand (sip, drink, brew, phone call, diagnose laptop)
        mug: anim.props.mug,
        phone: anim.props.phone,
        paddle: inp.action === "paddle",
        laptop: anim.props.laptop,
        glowColor: glowRef.current,
        screenPx: anim.dims.height * k,
        detailMinPx: budget.detailMinPx,
      });
      if (lastState !== anim.state) {
        lastState = anim.state;
        rig.setAttribute("data-anim-state", anim.state);
      }
      if (reacting !== anim.reacting) {
        reacting = anim.reacting;
        if (reacting) rig.setAttribute("data-reaction", "startle");
        else rig.removeAttribute("data-reaction");
      }
      if (anim.gait !== lastGait) {
        lastGait = anim.gait;
        rig.setAttribute("data-gait", lastGait);
        setGait(lastGait);
      }
    };
    paint(0, performance.now());
    let updates = 0;
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const unregister = registerActor({
      id: key,
      label: name ?? t.officeLife.workerLabel,
      role,
      kind: actor,
      position: () => ({ x: anim.x, y: anim.y, z: anim.zU / 56 }),
      probe: () => {
        const sk = anim.skeleton;
        return {
          x: anim.x,
          y: anim.y,
          z: anim.zU / 56,
          yaw: anim.yaw,
          speed: anim.speed,
          state: anim.state,
          gait: anim.gait,
          gesture: anim.gesture,
          legs: [r2(sk.kneeL[0]), r2(sk.kneeL[2]), r2(sk.ankleL[0]), r2(sk.ankleL[2]), r2(sk.kneeR[0]), r2(sk.kneeR[2]), r2(sk.ankleR[0]), r2(sk.ankleR[2])],
          feet: anim.feet.map((f) => ({ x: f.x, y: f.y, planted: !f.stepping })),
          updates,
        };
      },
    });

    // level of detail + culling: characters off screen update at a trickle, small ones at farHz
    const handle = subscribeFrame((dt, now) => {
      updates++;
      paint(dt, now);
      const snap = getCameraSnapshot();
      if (snap.view.width <= 0) return;
      const budget = TIER_BUDGETS[useGraphicsStore.getState().tier];
      const px = worldToViewportPx(snap.camera, project(anim.x, anim.y, anim.zU / 56), snap.view, CAMERA_ORIGIN);
      const margin = 120;
      // on the title, whoever stands behind the wall or past the shifted edge is off screen too
      const clip = coverClipPx(snap.view.width);
      const onScreen = px.x > clip - margin && px.y > -margin && px.x < snap.view.width - clip + margin && px.y < snap.view.height + margin;
      const size = anim.dims.height * pxPerUnit(snap.camera, snap.view);
      const far = onScreen && size < 36;
      slideRoot = far;
      // people standing or sitting still move little: they update at the tier's idleHz (far ones
      // at most half of it); walkers and runners keep the full rate so their gait stays fluid
      const still = anim.gait === "still" && anim.speed < 0.05;
      const moving = far ? budget.farHz : budget.nearHz;
      const rate = !onScreen ? offscreenHz() : still ? Math.min(moving, stillHz(budget.idleHz, far)) : moving;
      handle.setRate(rate);
      handle.setPriority(still ? 0 : 1);
    }, TIER_BUDGETS[useGraphicsStore.getState().tier].nearHz, (now) => {
      if (!slideRoot) return;
      const r = anim.rootAt(now);
      placeRoot(r.x, r.y, r.zU);
    });
    return () => {
      handle.dispose();
      unregister();
      animRef.current = null;
      rendererRef.current = null;
    };
  }, [look]); // eslint-disable-line react-hooks/exhaustive-deps

  // push new inputs to the live animator (positions start a new travel segment)
  useEffect(() => {
    animRef.current?.setInputs(inputsRef.current, performance.now());
  });

  // ---- one-shot cues: startle balloon + press squash ----
  const prevAlarmed = useRef(alarmed);
  const [exclaim, setExclaim] = useState(false);
  useEffect(() => {
    const was = prevAlarmed.current;
    prevAlarmed.current = alarmed;
    if (!reduced && alarmed && !was) setExclaim(true);
  }, [alarmed, reduced]);
  const waveMs = startleWaveMs(x, y);
  useEffect(() => {
    if (!exclaim) return;
    const timer = setTimeout(() => setExclaim(false), EXCLAIM_MS + waveMs);
    return () => clearTimeout(timer);
    // the wave delay is fixed at the moment the balloon appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exclaim]);

  // ---- banter on click ----
  const [quip, setQuip] = useState<string | null>(null);
  useEffect(() => {
    if (!quip) return;
    const timer = setTimeout(() => setQuip(null), QUIP_DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [quip]);
  const handleBanter = (evt: ReactMouseEvent<SVGGElement>) => {
    const pool = t.workerQuips[quipPoolKey(mood)];
    setQuip(pool[Math.floor(Math.random() * pool.length)]);
    if (!reduced) replayClass(cueRef.current, "ol-press", CUE_CLASSES);
    if (onActivate) {
      evt.stopPropagation();
      onActivate();
    }
  };

  // emotes sit just above the head: lower for someone sitting or lounging
  const headTop = -Math.round(look.height * 54 * (seated || lounging ? 0.74 : 1) + 6);
  const initial = useMemo(() => project(x, y, z), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <g
      ref={rootRef}
      data-actor={actor}
      data-task={task}
      data-facing={facing ?? (heading && heading[1] === "w" ? "left" : "right")}
      data-travel-ms={transitionMs ?? 0}
      onClick={handleBanter}
      onDoubleClick={(e) => {
        e.stopPropagation();
        requestFocusActor(key);
      }}
      className={`cursor-pointer group cf-person${fadeIn ? " ol-sprite-in" : ""}`}
      style={{ transform: `translate(${initial.x}px, ${initial.y}px)` }}
    >
      <title>{name ? `${name} [${workerStatusText || t.officeLife.moods[mood]}]` : `${t.officeLife.workerLabel} [${t.officeLife.moods[mood]}]`}</title>
      <g
        ref={rigRef}
        className="ol-rig"
        data-gait="still"
        data-mood={mood}
        data-role={role}
        data-gesture={gesture ?? (cheering ? "cheer" : undefined)}
        data-action={action}
        data-pose={lounging ? "lounge" : undefined}
        data-heading={heading}
        data-panic={mood === "panic" && !action ? panicStyle : undefined}
        data-wary={wary ? "" : undefined}
        style={{ "--wave": `${waveMs}ms`, "--seed": seed % 1000 } as CSSProperties}
      >
        <g ref={cueRef} className="ol-cue">
          <CharacterFigure look={look} uid={uid} />
        </g>
        {/* behaviour markers: stable hooks for tests and the screenshot tooling */}
        {typing && seated && gesture !== "sip" && gesture !== "watch" && <g data-testid="worker-typing" />}
        {carriesLaptop && <g data-testid="worker-laptop" />}
        {action === "paddle" && <g className="ol-paddle" data-testid="worker-paddle" />}
        {gesture === "sip" && <g data-testid="worker-sip-mug" />}
        {gait === "run" && !reduced && (
          <g data-testid="worker-dust" pointerEvents="none">
            <ellipse className="cf-dust" cx={-5} cy={-1} rx={2.2} ry={1} fill="rgba(160,150,140,.5)" />
            <ellipse className="cf-dust cf-dust-2" cx={-3} cy={-1.5} rx={1.6} ry={0.8} fill="rgba(160,150,140,.4)" />
          </g>
        )}
      </g>

      {/* emote balloons above the head: round, soft, readable at a distance */}
      {mood === "panic" && (
        <g transform={`translate(0 ${headTop - 8})`}>
          <g className="ol-pop cf-emote">
            <circle r={5.2} fill="#e5484d" stroke="#fff" strokeWidth={1} />
            <text y={2.6} textAnchor="middle" fill="white" style={{ fontSize: 7.5, fontWeight: 900 }}>
              !
            </text>
          </g>
        </g>
      )}
      {mood === "tired" && (
        <g transform={`translate(5 ${headTop - 4})`}>
          {["z", "Z", "z"].map((glyph, i) => (
            <text key={i} x={i * 2.8} y={-i * 3.2} style={{ fontSize: 5 + i, fontWeight: 800, animationDelay: `${i * 0.5}s` }} fill="#8d9bb0" className="cf-zzz">
              {glyph}
            </text>
          ))}
        </g>
      )}
      {mood === "happy" && (
        <g transform={`translate(6 ${headTop - 6})`}>
          <g className="ol-pop cf-emote">
            <circle r={4.2} fill="#2fa36b" stroke="#fff" strokeWidth={0.9} />
            <path d="M-1.9 -.4c0-1.2 1.6-1.6 1.9-.4.3-1.2 1.9-.8 1.9.4 0 1.1-1.9 2.3-1.9 2.3s-1.9-1.2-1.9-2.3z" fill="#fff" />
          </g>
        </g>
      )}
      {mood === "recovering" && (
        <g transform={`translate(-6 ${headTop - 6})`}>
          <g className="ol-pop cf-emote">
            <circle r={4.2} fill="#2b8fd6" stroke="#fff" strokeWidth={0.9} />
            <path d="M.6 -3 -1.8 .6h1.6l-.5 2.6 2.5-3.7H.2z" fill="#fff" />
          </g>
        </g>
      )}

      {/* startle balloon, sprouting in the same back-to-front wave as the reaction */}
      {exclaim && mood !== "panic" && !reduced && (
        <g transform={`translate(0 ${headTop - 8})`}>
        <g className="ol-exclaim cf-emote" data-testid="worker-exclaim" style={{ "--wave": `${waveMs}ms` } as CSSProperties}>
          <path d="M-4.6 -5.5h9.2a1.6 1.6 0 0 1 1.6 1.6v6.2a1.6 1.6 0 0 1-1.6 1.6H1.4L0 6.4-1.4 3.9h-3.2a1.6 1.6 0 0 1-1.6-1.6v-6.2a1.6 1.6 0 0 1 1.6-1.6z" fill="#fff8f2" stroke="#c2410c" strokeWidth={0.8} />
          <text y={2} textAnchor="middle" fill="#c2410c" style={{ fontSize: 6.5, fontWeight: 900 }}>
            !
          </text>
        </g>
        </g>
      )}

      {quip && (
        <foreignObject x={-72} y={headTop - 56} width={144} height={54} className="overflow-visible pointer-events-none">
          <div className="flex justify-center">
            <div className="relative px-2.5 py-1.5 rounded-xl bg-white text-slate-900 text-[9px] font-semibold leading-tight text-center shadow-[0_4px_14px_rgba(15,12,30,0.35)] animate-pop-in max-w-[136px]">
              {quip}
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-white rotate-45 rounded-[2px]" />
            </div>
          </div>
        </foreignObject>
      )}
    </g>
  );
}

export default memo(OfficeWorker);
