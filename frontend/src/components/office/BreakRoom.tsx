import { NODE } from "./waypointGraph";
import { memo, useMemo, useState } from "react";
import { useGameStore } from "../../store/useGameStore";
import { useRosterStage } from "./rosterStage";
import IsoBox, { IsoCylinder, Slab, facePoints } from "./IsoBox";
import {
  Armchair,
  BarStool,
  Bookshelf,
  EspressoMachine,
  FABRIC,
  Fridge,
  GlassCoffeeTable,
  GroundShadow,
  METAL,
  NightGlow,
  OfficePlant,
  PingPongBall,
  PingPongTable,
  Rug,
  Sofa,
  WaterCooler,
} from "./OfficeProps";
import IsoFaceDecal from "./IsoFaceDecal";
import { project } from "./isoMath";
import { COUNTER_TOP_Z } from "./officeGeometry";
import { useLightScope } from "./lightingBus";
import RosterWalkers from "./RosterWalkers";
import WanderingEmployee from "./WanderingEmployee";

interface BreakRoomProps {
  originX: number;
  originY: number;
}

// morale gates the lounge traffic: below the first line nobody is in the mood to hang around at all,
// below the second only the one coffee-drinker is left (the ping-pong waypoint has its own gate)
const MORALE_SOME_TRAFFIC = 45;
const MORALE_ANY_TRAFFIC = 20;

const C = COUNTER_TOP_Z;

// KITCHENETTE RUN: base cabinets with an oak worktop at counter height, a sink, a kettle, a fruit
// bowl and a microwave, backed by a low splashback screen toward the hallway
const KitchenRun = memo(function KitchenRun({ x, y, len }: { x: number; y: number; len: number }) {
  const D = 0.3;
  const doors: number[] = [];
  for (let i = 1; i < Math.round(len / 0.3); i++) doors.push(x + (len * i) / Math.round(len / 0.3));
  const sink = project(x + 1.25, y + 0.15, C + 0.003);
  const fruit = project(x + 1.95, y + 0.16, C + 0.04);
  return (
    <g pointerEvents="none">
      <IsoBox x={x - 0.02} y={y - 0.04} z={C - 0.02} w={len + 0.04} d={0.04} h={0.2} color="#e7e0d5" />
      <IsoBox x={x} y={y} z={0.03} w={len} d={D} h={C - 0.055} color="#3f7f7a" fillRight="#4c8d87" />
      <Slab x={x + 0.02} y={y + 0.02} z={0} w={len - 0.04} d={D - 0.04} h={0.03} color="#2f3540" stroke="none" />
      {doors.map((dx) => {
        const a = project(dx, y + D, 0.06);
        const b = project(dx, y + D, C - 0.05);
        return <line key={dx} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(29,27,38,0.35)" strokeWidth={0.6} />;
      })}
      <IsoBox x={x - 0.02} y={y - 0.02} z={C - 0.025} w={len + 0.04} d={D + 0.04} h={0.025} fillTop="url(#mat-oak)" color="#b5845a" />
      {/* sink with a gooseneck tap */}
      <ellipse cx={sink.x} cy={sink.y} rx={6} ry={3} fill="#b8c0c8" stroke="#8a949e" strokeWidth={0.5} />
      <path d={`M${sink.x + 1},${sink.y - 3} q0,-7 -4,-6`} fill="none" stroke={METAL.alu} strokeWidth={1.1} strokeLinecap="round" />
      {/* kettle and a fruit bowl */}
      <IsoCylinder x={x + 1.62} y={y + 0.13} z={C} r={0.05} h={0.09} color="#e9e2d6" />
      <ellipse cx={fruit.x} cy={fruit.y} rx={5} ry={2.4} fill="#c99a6b" />
      <circle cx={fruit.x - 2} cy={fruit.y - 1.5} r={1.6} fill="#e07a3a" />
      <circle cx={fruit.x + 1.5} cy={fruit.y - 1.8} r={1.6} fill="#a6c35a" />
      <circle cx={fruit.x} cy={fruit.y - 3} r={1.5} fill="#d4433a" />
      {/* microwave at the far end */}
      <IsoBox x={x + len - 0.42} y={y + 0.04} z={C} w={0.34} d={0.22} h={0.15} color="#d7dbdf" />
      {/* the kitchen notice strip on the splashback: a rota, a postcard and a lost-and-found note */}
      <IsoFaceDecal x={x + 0.2} y={y} z={C + 0.17} axis="x">
        <rect x={0} y={1} width={5} height={6} fill="#f6f1e7" stroke="#b8a68c" strokeWidth={0.3} />
        <path d="M1 2.6h3M1 4h3M1 5.4h2" stroke="#6b7280" strokeWidth={0.4} />
        <rect x={6.5} y={1.5} width={6} height={4} fill="#a7c7f2" />
        <rect x={14} y={2} width={3.4} height={3.4} fill="#f7d65a" />
      </IsoFaceDecal>
      <polygon points={facePoints("x", y + 0.26, x + len - 0.4, 0.22, C + 0.025, 0.1)} fill="#2b3038" />
    </g>
  );
});

// KITCHEN ISLAND / BREAKFAST BAR with stools along its camera side
const BreakfastBar = memo(function BreakfastBar({ x, y }: { x: number; y: number }) {
  const W = 1.25;
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={0.03} w={W} d={0.28} h={C - 0.06} color="#e7e0d5" fillRight="#ddd5c8" />
      <IsoBox x={x - 0.03} y={y - 0.03} z={C - 0.03} w={W + 0.06} d={0.34} h={0.03} fillTop="url(#mat-oak)" color="#b5845a" />
      <IsoCylinder x={x + 0.3} y={y + 0.14} z={C} r={0.03} h={0.06} color="#f4efe6" />
      <IsoCylinder x={x + 0.9} y={y + 0.12} z={C} r={0.03} h={0.06} color={FABRIC.terracotta} />
    </g>
  );
});

// VENDING MACHINE with a lit glass front of snacks
function VendingMachine({ x, y }: { x: number; y: number }) {
  return (
    <g pointerEvents="none">
      <IsoBox x={x} y={y} z={0} w={0.4} d={0.36} h={1.02} color="#c8674a" chamfer />
      <polygon points={facePoints("x", y + 0.362, x + 0.04, 0.24, 0.32, 0.6)} fill="#1d2630" />
      {[0.4, 0.55, 0.7, 0.85].map((z, i) => (
        <polygon key={z} points={facePoints("x", y + 0.364, x + 0.06, 0.2, z, 0.06)} fill={["#d4a23c", "#7ccf8a", "#f2a6b5", "#a7c7f2"][i]} opacity={0.85} />
      ))}
      <polygon points={facePoints("x", y + 0.362, x + 0.3, 0.07, 0.55, 0.18)} fill="#2f3540" />
    </g>
  );
}

// LOUNGE: PING PONG TABLE, KITCHENETTE, BREAKFAST BAR, SOFA AND A READING CORNER, TWO WANDERING
// STAFF AND THE ENGINEERS ON BREAK. The espresso upgrade swaps the compact machine for a twin-group.
export default function BreakRoom({ originX, originY }: BreakRoomProps) {
  // boolean selectors: the room re-renders when traffic crosses a morale line, not on every tick of drift
  const showEmployeeA = useGameStore((s) => s.telemetry.user_happiness >= MORALE_ANY_TRAFFIC);
  const showEmployeeB = useGameStore((s) => s.telemetry.user_happiness >= MORALE_SOME_TRAFFIC);
  const espressoBought = useGameStore((s) => s.telemetry.purchased_upgrades.includes("espresso_machine"));
  const isGoldenCoffee = useGameStore((s) => s.telemetry.unlocked_cosmetics?.includes("golden_coffee_machine") ?? false);
  const isExecutiveSofa = useGameStore((s) => s.telemetry.unlocked_cosmetics?.includes("executive_leather_sofa") ?? false);
  const scope = useLightScope();

  // the ball animates only while employeeB has actually arrived at the pingpong waypoint --
  // previously it played on an infinite CSS loop keyed to a bare happiness threshold, so it kept
  // volleying by itself across the empty table for the two-thirds of the patrol loop employeeB
  // spent walking or on the sofa instead
  const [employeeBAction, setEmployeeBAction] = useState<string>("walk");
  const [brewing, setBrewing] = useState(false);
  // the cushion sinks under whoever is lounging: either wanderer, or an engineer on a break
  const [seatedA, setSeatedA] = useState(false);
  const [seatedB, setSeatedB] = useState(false);
  // only someone actually on THIS sofa (a café chair or a lounge elsewhere does not sink it)
  const engineerLounging = useRosterStage((s) => s.walkers.some((w) => w.seated && (w.nodeId === NODE.loungeSofaA || w.nodeId === NODE.loungeSofaB)));
  const sofaOccupied = (showEmployeeA && seatedA) || (showEmployeeB && seatedB) || engineerLounging;
  const gameInPlay = showEmployeeB && employeeBAction === "pingpong";

  const employeeA = useMemo(
    () => [
      { x: originX + 0.55, y: originY + 1.35, action: "walk" as const },
      { x: originX + 2.3, y: originY + 0.72, action: "coffee" as const },
      { x: originX + 0.5, y: originY + 1.78, action: "sofa" as const },
    ],
    [originX, originY]
  );
  const employeeB = useMemo(
    () => [
      { x: originX + 1.7, y: originY + 1.22, action: "walk" as const },
      { x: originX + 1.58, y: originY + 0.6, action: "pingpong" as const, requiresMoraleAbove: 70 },
      { x: originX + 0.95, y: originY + 1.78, action: "sofa" as const },
    ],
    [originX, originY]
  );

  return (
    <g ref={scope}>
      {/* reading corner rug (the furniture on it is painted after the kitchen, in depth order) */}
      <Rug x={originX + 3.3} y={originY + 2.1} w={2.3} d={1.7} field="#c8674a" border="#a8543c" />

      <GroundShadow x={originX + 0.85} y={originY + 0.6} rx={24} ry={12} />

      {/* ping pong table with net */}
      <PingPongTable x={originX + 0.3} y={originY + 0.3} z={0.02} />
      {gameInPlay && (
        <g className="ol-table">
          {/* A fold-up return board at the far end for solo practice. */}
          <IsoBox x={originX + 0.3} y={originY + 0.3} z={0.44} w={0.02} d={0.6} h={0.18} color="#2f6aa3" />
          <PingPongBall x={originX + 0.83} y={originY + 0.55} z={0.49} />
        </g>
      )}

      {/* kitchenette: water cooler, the counter run with the espresso machine, the fridge at its end */}
      <WaterCooler x={originX + 1.7} y={originY + 0.25} />
      <KitchenRun x={originX + 2.05} y={originY + 0.2} len={3.2} />
      <EspressoMachine
        x={originX + 2.15}
        y={originY + 0.24}
        z={C}
        steam={espressoBought ? "full" : "light"}
        tier={espressoBought ? "pro" : "drip"}
        isGolden={isGoldenCoffee}
        brewing={brewing}
      />
      <Fridge x={originX + 5.3} y={originY + 0.15} />
      <NightGlow x={originX + 3.6} y={originY + 0.6} rx={60} ry={22} strength={0.28} />

      {/* breakfast bar with stools on its camera side */}
      <BreakfastBar x={originX + 2.95} y={originY + 0.88} />
      {[3.2, 3.65, 4.1].map((dx, i) => (
        <BarStool key={dx} x={originX + dx} y={originY + 1.42} seat={[FABRIC.terracotta, FABRIC.mustard, FABRIC.teal][i]} />
      ))}

      <Bookshelf x={originX + 3.35} y={originY + 1.55} len={1.1} h={0.55} sparse />
      <VendingMachine x={originX + 4.7} y={originY + 1.45} />

      {/* lounge sofa */}
      <Sofa x={originX + 0.2} y={originY + 1.5} isExecutive={isExecutiveSofa} occupied={sofaOccupied} />

      <OfficePlant x={originX + 2.9} y={originY + 1.7} />
      <Armchair x={originX + 3.55} y={originY + 2.45} fabric={FABRIC.mustard} facing="+x" />
      <GlassCoffeeTable x={originX + 4.1} y={originY + 2.55} />
      <Armchair x={originX + 4.75} y={originY + 2.5} fabric={FABRIC.teal} facing="-x" />
      <OfficePlant x={originX + 5.35} y={originY + 3.4} kind="palm" />

      {showEmployeeA && <WanderingEmployee waypoints={employeeA} shirtColor="#ea580c" hairColor="#1c1917" onBrewingChange={setBrewing} onSeatedChange={setSeatedA} />}
      {showEmployeeB && (
        <WanderingEmployee
          waypoints={employeeB}
          shirtColor="#0d9488"
          hairColor="#3f2e25"
          dwellMs={5200}
          onActionChange={setEmployeeBAction}
          onSeatedChange={setSeatedB}
        />
      )}

      {/* engineers on their break: they walk in from the engineering bay and are drawn by this layer */}
      <RosterWalkers band="lounge" />
    </g>
  );
}

// re-exported for the geometry docs: where the breakroom furniture added in the 2026-12 pass sits
export const BREAKROOM_FIXTURES = { kitchenRunLen: 3.2, barX: 2.95, barY: 0.88 };
