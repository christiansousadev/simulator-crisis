import { useLayoutEffect, useRef, useState } from "react";
import { project } from "./isoMath";
import type { WalkEasing } from "./rosterStage";
import type { Heading } from "./waypointGraph";
import { footAt, gaitFor, type GaitTiming, headingFromDelta, strideLength, travelProgress } from "./workerRig";

interface Position {
  x: number;
  y: number;
  z: number;
}

function legPainter(root: SVGGElement, side: "l" | "r") {
  const leg = root.querySelector(".ol-leg-" + side);
  const pants = leg?.querySelectorAll("path");
  const shoe = leg?.querySelector("g");
  const hip = side === "l" ? -2.45 : 2.45;
  return (dx: number, dy: number, toe: number, bend: number, bounce: number) => {
    if (!pants || !shoe) return;
    const ankleX = hip + dx;
    const ankleY = dy - 1.5;
    const kneeX = hip + dx * 0.45 + 0.55 + bend;
    const kneeY = (ankleY - 10 + bounce) * 0.5;
    const path = "M" + hip + " " + (bounce - 10) + " L" + kneeX + " " + kneeY + " L" + ankleX + " " + ankleY;
    pants.forEach((stroke) => stroke.setAttribute("d", path));
    shoe.setAttribute("transform", "translate(" + ankleX + " " + dy + ") rotate(" + toe + ")");
  };
}

// Cache SVG handles for one move. No layout reads, React renders or store writes per frame.
// Legs articulate from the hip to a world-space contact, so the chest can rise independently.
function createPainter(root: SVGGElement) {
  const left = legPainter(root, "l");
  const right = legPainter(root, "r");
  const body = root.querySelector(".ol-drive");
  const shadow = root.querySelector(".ol-shadow");
  const leftArm = root.querySelector(".ol-swing-l");
  const rightArm = root.querySelector(".ol-swing-r");
  const gaze = root.querySelector(".ol-gaze");
  return (gait: GaitTiming["gait"], phase: number, strength: number, vx: number, vy: number) => {
    const running = gait === "run";
    const a = footAt(phase, gait);
    const b = footAt(phase + 0.5, gait);
    const weight = Math.sin(phase * 2 * Math.PI) * strength;
    const passing = (1 - Math.cos(phase * 4 * Math.PI)) * 0.5;
    const rise = running ? 1 - passing : passing;
    const bounce = (0.42 - rise * (running ? 2.35 : 1.18)) * strength;
    left(a.along * vx * strength, (a.along * vy - a.height) * strength, a.toe * strength, a.height * strength, bounce);
    right(b.along * vx * strength, (b.along * vy - b.height) * strength, b.toe * strength, b.height * strength, bounce);
    const swing = Math.cos(phase * 2 * Math.PI - 0.27) * (running ? 31 : 17) * strength;
    leftArm?.setAttribute("transform", "rotate(" + swing + " -6 -22)");
    rightArm?.setAttribute("transform", "rotate(" + -swing + " 6 -22)");
    const tilt = (running ? 8 : 2.2) * strength;
    body?.setAttribute("transform", "translate(" + weight * 0.7 + " " + bounce + ") rotate(" + tilt + " 0 -10)");
    gaze?.setAttribute("transform", "rotate(" + (-tilt * 0.58 + weight) + " 0 -25)");
    shadow?.setAttribute("rx", String(6.5 + bounce * 0.54));
  };
}

// Keep the last *painted* position if an alarm interrupts a stroll. The travel envelope and the
// feet share one clock. A leg of the path may end halfway through a stride; carry its phase on.
export function useWorkerMotion(
  { x, y, z }: Position,
  duration: number,
  easing: WalkEasing,
  reduced: boolean,
  seed: number
) {
  const root = useRef<SVGGElement>(null);
  const painted = useRef({ x, y, z });
  const phase = useRef(seed % 2 === 0 ? 0.25 : 0.75);
  const [walk, setWalk] = useState<GaitTiming | null>(null);
  const [heading, setHeading] = useState<Heading>("se");

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const from = painted.current;
    const dx = x - from.x;
    const dy = y - from.y;
    const distance = Math.hypot(dx, dy);
    const place = (p: Position) => {
      painted.current = p;
      const point = project(p.x, p.y, p.z);
      el.style.transform = "translate(" + point.x + "px, " + point.y + "px)";
    };
    if (distance > 0) setHeading((prev) => headingFromDelta(dx, dy, prev));
    if (reduced || !duration || (distance === 0 && z === from.z)) {
      place({ x, y, z });
      setWalk(null);
      return;
    }
    const gait = gaitFor(distance, duration);
    const pose = createPainter(el);
    const startPhase = phase.current;
    const direction = distance ? project(dx / distance, dy / distance) : { x: 0, y: 0 };
    const start = performance.now();
    const accelerate = easing === "ease-in" || easing === "ease-in-out";
    const brake = easing === "ease-out" || easing === "ease-in-out";
    const ms = distance === 0 ? 210 : duration;
    setWalk(distance === 0 ? null : gait);
    let raf = 0;
    const draw = (t: number) => {
      const progress = travelProgress(t, easing);
      const travel = progress * distance;
      const envelope = Math.min(1, accelerate ? travel / 0.2 : 1, brake ? (distance - travel) / 0.2 : 1);
      // Stand before stepping away, settle onto the seat only when close to it.
      const seat = z < from.z ? Math.min(1, t * 4) : Math.max(0, 1 - (1 - t) * 4);
      const rise = distance ? seat : progress;
      place({ x: from.x + dx * progress, y: from.y + dy * progress, z: from.z + (z - from.z) * rise });
      if (!distance) return;
      phase.current = startPhase + travel / strideLength(gait.gait);
      const flip = el.dataset.facing === "left" ? -1 : 1;
      pose(gait.gait, phase.current, envelope, direction.x * flip, direction.y);
    };
    const render = () => {
      const time = performance.now();
      draw(Math.max(0, Math.min(1, (time - start) / ms)));
      if (time < start + ms) raf = requestAnimationFrame(render);
    };
    draw(0);
    raf = requestAnimationFrame(render);
    const timer = setTimeout(() => {
      cancelAnimationFrame(raf);
      draw(1);
      place({ x, y, z });
      setWalk(null);
    }, ms);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      pose(gait.gait, 0, 0, 0, 0);
    };
  }, [x, y, z, duration, easing, reduced]);

  return { root, walk, heading };
}
