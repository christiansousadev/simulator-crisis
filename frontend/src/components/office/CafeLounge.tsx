import { memo } from "react";
import { useGameStore } from "../../store/useGameStore";
import GlassWall from "./GlassWall";
import IsoBox, { IsoCylinder, Slab, facePoints, quadPoints } from "./IsoBox";
import IsoFaceDecal from "./IsoFaceDecal";
import { project } from "./isoMath";
import { useLightScope } from "./lightingBus";
import { useInteriorStrings } from "../../i18n/interiorStrings";
import { GridFloor } from "./FloorDecals";
import { Armchair, BarStool, BeanBag, EspressoMachine, FABRIC, GlassCoffeeTable, METAL, NightGlow, OfficePlant, Rug, Sofa, useRichInterior } from "./OfficeProps";
import { CAFE_ORIGIN, COUNTER_TOP_Z, EAST_WING_X, FLOOR, WALL_HEIGHT } from "./officeGeometry";

const O = CAFE_ORIGIN;
const C = COUNTER_TOP_Z;

// layout (absolute grid units); officeGeometry.walkBlockers mirrors these footprints
export const CAFE_LAYOUT = {
  wallGlassY: O.y - 0.3,
  bar: { x: O.x + 0.7, y: O.y + 0.2, w: 2.4, d: 0.42 },
  backBar: { x: O.x + 0.7, y: O.y - 0.22, w: 2.4, d: 0.22 },
  arcade: { x: O.x + 3.75, y: O.y - 0.2, w: 0.42, d: 0.4 },
  games: { x: O.x + 0.6, y: O.y + 2.2, w: 0.6, d: 0.6 },
  lounge: { x: O.x + 2.8, y: O.y + 1.2 },
};

// growth thresholds by team size
export const CAFE_BEANBAGS_AT = 3;
export const CAFE_ARCADE_AT = 5;

// ESPRESSO BAR: a terracotta-tiled front, oak counter, a pastry case and a chalk menu on the back bar
function EspressoBar({ pro, golden }: { pro: boolean; golden: boolean }) {
  const { x, y, w, d } = CAFE_LAYOUT.bar;
  const bb = CAFE_LAYOUT.backBar;
  return (
    <g>
      {/* back bar: shelves of cups and beans under a chalk menu board */}
      <IsoBox x={bb.x} y={bb.y} z={0} w={bb.w} d={bb.d} h={C - 0.02} color="#3a404a" />
      <IsoBox x={bb.x} y={bb.y} z={C - 0.02} w={bb.w} d={bb.d} h={0.02} fillTop="url(#mat-oak)" color="#b5845a" />
      {[0.3, 0.7, 1.1, 1.5, 1.9].map((dx, i) => (
        <IsoCylinder key={dx} x={bb.x + dx} y={bb.y + 0.11} z={C} r={0.06} h={0.14} color={["#8a5a3c", "#c8674a", "#d4a23c", "#3f7f7a", "#8a5a3c"][i]} />
      ))}
      <IsoBox x={bb.x + 0.2} y={bb.y} z={C + 0.3} w={1.6} d={0.03} h={0.42} color="#2b2f2c" />
      <IsoFaceDecal x={bb.x + 0.2} y={bb.y + 0.03} z={C + 0.72} axis="x">
        <text x={3} y={5.5} fill="#f6f1e7" style={{ fontSize: 3.8, fontFamily: "Georgia, serif", fontStyle: "italic" }}>Café Zero</text>
        {["espresso", "flat white", "cold brew", "matcha"].map((item, i) => (
          <g key={item}>
            <text x={3} y={10 + i * 3.6} fill="#e9e2d6" style={{ fontSize: 2.4, fontFamily: "monospace" }}>{item}</text>
            <rect x={36} y={8.4 + i * 3.6} width={10} height={0.5} fill="#e9e2d6" opacity={0.4} />
          </g>
        ))}
        <path d="M40 2.6h5v2.4a2.5 1.6 0 0 1 -5 0zM45 3.4h1a.8 .8 0 0 1 0 1.6h-1M41.6 1.8q-.6 -.7 0 -1.4M43.4 1.8q-.6 -.7 0 -1.4M30 4.3l.9 -.9a.6 .6 0 0 1 .9 .9l-.9 .9 -.9 -.9a.6 .6 0 0 1 .9 -.9" fill="none" stroke="#f6f1e7" strokeWidth={0.35} opacity={0.8} />
      </IsoFaceDecal>
      {/* service counter */}
      <IsoBox x={x} y={y} z={0.03} w={w} d={d} h={C - 0.06} color="#c8674a" fillRight="#c56a4c" />
      <polygon points={facePoints("x", y + d + 0.001, x, w, 0.03, C - 0.06)} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={0.5} strokeDasharray="1.5 2.5" />
      <Slab x={x + 0.02} y={y + 0.02} z={0} w={w - 0.04} d={d - 0.04} h={0.03} color="#2f3540" stroke="none" />
      <IsoBox x={x - 0.03} y={y - 0.03} z={C - 0.03} w={w + 0.06} d={d + 0.06} h={0.03} fillTop="url(#mat-oak)" color="#b5845a" />
      <EspressoMachine x={x + 0.35} y={y + 0.08} z={C} tier={pro ? "pro" : "drip"} steam={pro ? "full" : "light"} isGolden={golden} />
      {pro && <IsoCylinder x={x + 0.82} y={y + 0.16} z={C} r={0.05} h={0.2} color="#2f3540" />}
      {/* glass pastry case */}
      <IsoBox x={x + 1.3} y={y + 0.05} z={C} w={0.7} d={0.32} h={0.18} fillLeft="url(#mat-glass)" fillRight="url(#mat-glass)" fillTop="#dfeef2" stroke="rgba(58,64,74,0.5)" />
      {[0, 1, 2].map((i) => {
        const p = project(x + 1.45 + i * 0.2, y + 0.22, C + 0.04);
        return <ellipse key={i} cx={p.x} cy={p.y} rx={3} ry={1.6} fill={["#d4a23c", "#c8674a", "#e9c98f"][i]} />;
      })}
      {/* cups on the counter */}
      <IsoCylinder x={x + 2.2} y={y + 0.25} z={C} r={0.03} h={0.05} color="#f4efe6" />
      <IsoCylinder x={x + 2.3} y={y + 0.15} z={C} r={0.03} h={0.05} color="#f4efe6" />
    </g>
  );
}

// PENDANT LAMP hanging over the bar: a cord from the ceiling line and a brass dome shade
function Pendant({ x, y, z = 1.05 }: { x: number; y: number; z?: number }) {
  const top = project(x, y, WALL_HEIGHT - 0.1);
  const shade = project(x, y, z);
  return (
    <g>
      <line x1={top.x} y1={top.y} x2={shade.x} y2={shade.y - 3} stroke="#1d1b26" strokeWidth={0.5} opacity={0.7} />
      <path d={`M${shade.x - 5},${shade.y + 2} Q${shade.x},${shade.y - 7} ${shade.x + 5},${shade.y + 2} Z`} fill="#b8873a" stroke="rgba(29,27,38,0.5)" strokeWidth={0.4} />
      <ellipse cx={shade.x} cy={shade.y + 2} rx={3} ry={1} fill="#fff3c4" style={{ opacity: "calc(0.3 + 0.7 * var(--night, 0))" }} />
    </g>
  );
}

// ARCADE CABINET: a tall terracotta cabinet with a lit screen and a control deck
function Arcade({ x, y }: { x: number; y: number }) {
  const { w, d } = CAFE_LAYOUT.arcade;
  return (
    <g data-testid="cafe-arcade">
      <IsoBox x={x} y={y} z={0} w={w} d={d} h={0.98} color="#2f3a4a" />
      <IsoBox x={x} y={y + d} z={0.48} w={w} d={0.12} h={0.06} color="#c8674a" />
      <polygon points={facePoints("x", y + d + 0.002, x + 0.06, w - 0.12, 0.58, 0.26)} fill="#1b2a45" />
      <IsoFaceDecal x={x + 0.06} y={y + d + 0.004} z={0.84} axis="x">
        <rect x={2} y={2} width={3} height={2} fill="#f0c35a" />
        <rect x={6} y={6} width={2} height={2} fill="#7ccf8a" />
        <rect x={1} y={10} width={10} height={1} fill="#c8674a" />
      </IsoFaceDecal>
      <polygon points={facePoints("x", y + d + 0.002, x + 0.04, w - 0.08, 0.86, 0.1)} fill="#d4a23c" />
    </g>
  );
}

// BOARD-GAME TABLE: a small square oak table with a game in progress and two stools
function GameTable() {
  const { x, y, w, d } = CAFE_LAYOUT.games;
  const top = 0.4;
  return (
    <g>
      <IsoCylinder x={x - 0.15} y={y + d / 2} z={0} r={0.12} h={0.25} color={FABRIC.mustard} />
      <Slab x={x + w / 2 - 0.03} y={y + d / 2 - 0.03} z={0} w={0.06} d={0.06} h={top - 0.03} color={METAL.graphite} />
      <IsoBox x={x} y={y} z={top - 0.03} w={w} d={d} h={0.03} fillTop="url(#mat-oak)" color="#b5845a" />
      <polygon points={quadPoints(x + 0.12, y + 0.12, top + 0.002, w - 0.24, d - 0.24)} fill="#e9e2d6" stroke="#8a5a3c" strokeWidth={0.5} />
      <polygon points={quadPoints(x + 0.2, y + 0.2, top + 0.003, w - 0.4, d - 0.4)} fill="none" stroke="#3f7f7a" strokeWidth={0.8} />
      {[0.22, 0.3, 0.38].map((f, i) => {
        const p = project(x + f + 0.05, y + 0.6 - f, top + 0.02);
        return <circle key={f} cx={p.x} cy={p.y} r={1.1} fill={["#c8674a", "#2f6aa3", "#d4a23c"][i]} />;
      })}
      <IsoCylinder x={x + w / 2} y={y + d + 0.2} z={0} r={0.12} h={0.25} color={FABRIC.terracotta} />
    </g>
  );
}

// MACRAME HANGING PLANTER: a cord from the ceiling, a terracotta bowl and trailing pothos vines
function HangingPlanter({ x, y }: { x: number; y: number }) {
  const top = project(x, y, WALL_HEIGHT - 0.08);
  const pot = project(x, y, 1.25);
  return (
    <g>
      <path d={`M${top.x},${top.y}L${pot.x},${pot.y - 4}M${pot.x - 4},${pot.y}L${pot.x},${pot.y - 4}L${pot.x + 4},${pot.y}`} stroke="#d8cdb9" strokeWidth={0.6} fill="none" />
      <path d={`M${pot.x - 4.5},${pot.y}h9a4.5 3.4 0 0 1 -9 0z`} fill="#c8674a" stroke="rgba(29,27,38,0.5)" strokeWidth={0.4} />
      <path d={`M${pot.x - 3},${pot.y + 1}q-3,7 -1,14M${pot.x + 2},${pot.y + 2}q3,6 1,11M${pot.x - 0.5},${pot.y + 2}q1,9 -0.5,17`} stroke="#4f9a55" strokeWidth={2.2} strokeDasharray="1.6 1" fill="none" />
    </g>
  );
}

// THE OFFICE DOG asleep on its cushion: a curled body, a tucked head, an ear and a tail
function SleepingDog({ x, y }: { x: number; y: number }) {
  const c = project(x, y, 0.02);
  return (
    <g data-testid="cafe-dog">
      <ellipse cx={c.x} cy={c.y} rx={11} ry={5.2} fill={FABRIC.sage} stroke="rgba(29,27,38,0.45)" strokeWidth={0.5} />
      <path d={`M${c.x - 6},${c.y - 1}c0,-5 11,-6 12,-1c1,3 -2,4 -6,4c-4,0 -6,-1 -6,-3z`} fill="#c99a6b" stroke="rgba(29,27,38,0.5)" strokeWidth={0.4} />
      <path d={`M${c.x + 3},${c.y - 2}c2,-3 6,-2 5,1c-1,2 -4,2 -5,-1z`} fill="#b5845a" stroke="rgba(29,27,38,0.5)" strokeWidth={0.4} />
      <path d={`M${c.x + 5},${c.y - 3}l1.5,2.5M${c.x - 6},${c.y}q-3,1 -2,3`} stroke="#6e4630" strokeWidth={0.8} strokeLinecap="round" fill="none" />
    </g>
  );
}

// CAFE & REST AREA (east wing, south): a terrazzo floor, an espresso bar with stools, pendant lamps,
// a lounge on a rug, a board-game table and plants. Grows with the company: the espresso upgrade
// brings the twin-group machine and a grinder, a bigger team brings bean bags and then the arcade.
function CafeLounge() {
  const scope = useLightScope();
  const t = useInteriorStrings();
  const rich = useRichInterior();
  const pro = useGameStore((s) => s.telemetry.purchased_upgrades.includes("espresso_machine"));
  const golden = useGameStore((s) => s.telemetry.unlocked_cosmetics?.includes("golden_coffee_machine") ?? false);
  const team = useGameStore((s) => Math.min(8, s.telemetry.engineers.length));
  const y0 = CAFE_LAYOUT.wallGlassY;
  const L = CAFE_LAYOUT;
  return (
    <g ref={scope} pointerEvents="none" data-testid="cafe-lounge" data-team={team}>
      {/* encaustic cement tiles, and the warm wash of the pendants over the bar all day long */}
      <GridFloor x={EAST_WING_X + 0.04} y={y0} w={FLOOR.maxX - EAST_WING_X - 0.04} d={FLOOR.maxY - y0} fill="url(#fl-cafe)" />
      <ellipse cx={project(L.bar.x + 1.2, L.bar.y + 0.9, 0.02).x} cy={project(L.bar.x + 1.2, L.bar.y + 0.9, 0.02).y} rx={95} ry={36} fill="url(#lightPool-warm)" opacity={0.3} />
      <ellipse cx={project(L.lounge.x + 0.9, L.lounge.y + 0.8, 0.02).x} cy={project(L.lounge.x + 0.9, L.lounge.y + 0.8, 0.02).y} rx={70} ry={28} fill="url(#lightPool-amber)" opacity={0.1} />
      <GlassWall axis="x" fixed={y0} from={EAST_WING_X + 0.02} to={FLOOR.maxX} height={1.05} doorFrom={EAST_WING_X + 0.55} doorTo={EAST_WING_X + 1.45} sign={{ text: t.plaqueCafe, accent: "#d4a23c" }} />

      {team >= CAFE_ARCADE_AT && <Arcade x={L.arcade.x} y={L.arcade.y} />}
      <OfficePlant x={FLOOR.maxX - 0.45} y={O.y - 0.15} kind="palm" />
      <EspressoBar pro={pro} golden={golden} />
      <NightGlow x={L.bar.x + 1.2} y={L.bar.y + 0.6} rx={70} ry={22} strength={0.35} />
      {[0.5, 1.2, 1.9].map((dx) => (
        <Pendant key={dx} x={L.bar.x + dx} y={L.bar.y + 0.2} />
      ))}
      {[0.45, 0.95, 1.45, 1.95].map((dx, i) => (
        <BarStool key={dx} x={L.bar.x + dx} y={L.bar.y + L.bar.d + 0.28} seat={[FABRIC.mustard, FABRIC.teal, FABRIC.terracotta, FABRIC.ink][i]} />
      ))}

      {/* lounge: a sofa facing the room, armchairs and a low table on a rug */}
      <Rug x={L.lounge.x - 0.2} y={L.lounge.y - 0.15} w={2.5} d={1.9} field="#3f7f7a" border="#2f5e5a" />
      <Sofa x={L.lounge.x} y={L.lounge.y} fabric={FABRIC.mustard} />
      <GlassCoffeeTable x={L.lounge.x + 0.65} y={L.lounge.y + 0.85} />
      <Armchair x={L.lounge.x + 1.9} y={L.lounge.y + 0.9} fabric={FABRIC.terracotta} facing="-x" />
      {team >= CAFE_BEANBAGS_AT && (
        <g data-testid="cafe-beanbags">
          <BeanBag x={L.lounge.x + 0.25} y={L.lounge.y + 1.65} color={FABRIC.teal} />
          <BeanBag x={L.lounge.x + 0.95} y={L.lounge.y + 1.85} color={FABRIC.terracotta} />
        </g>
      )}
      <GameTable />
      {rich && (
        <>
          <SleepingDog x={O.x + 1.9} y={O.y + 3.35} />
          <HangingPlanter x={FLOOR.maxX - 0.35} y={O.y + 1.0} />
          <HangingPlanter x={EAST_WING_X + 0.35} y={O.y + 2.6} />
        </>
      )}
      <OfficePlant x={EAST_WING_X + 0.12} y={O.y + 1.2} kind="fiddle" />
      <OfficePlant x={FLOOR.maxX - 0.45} y={FLOOR.maxY - 0.5} kind="snake" />
    </g>
  );
}

export default memo(CafeLounge);
