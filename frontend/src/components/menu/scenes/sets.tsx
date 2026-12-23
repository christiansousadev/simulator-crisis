import type { SupportDifficulty } from "../../../types/support";
import { Slab, IsoCylinder, quadPoints } from "../../office/IsoBox";
import IsoBox from "../../office/IsoBox";
import { ChairBackrest, ChairSeat, DeskAssembly, DeskPedestal } from "../../office/EngineerDesk";
import { Bookshelf, Credenza, DeskLamp, EspressoMachine, FABRIC, OfficePlant, ReceptionDesk, Rug, Sofa, WaterCooler } from "../../office/OfficeProps";
import { project } from "../../office/isoMath";
import SceneActor from "./SceneActor";
import { Beacon, Cabinet, Case, Chair, Clock, Contact, DeskPhone, Dim, FrontDesk, Mug, OnWall, Paper, PaperPile, Pendant, Pool, Room, Sun, Table, WallScreen, pt } from "./kit";

export interface SetProps { level?: SupportDifficulty; day?: string; rank?: number; ranks?: number; outcome?: "victory" | "defeat" | "abandoned" }

// ---- things drawn flat on walls and screens ---------------------------------------------------------
const CARD = ["#ffc845", "#ff7a5c", "#8fd0e8", "#8ddcae"];
function TicketWall({ rows = 4, cols = 3, live = 2 }: { rows?: number; cols?: number; live?: number }) {
  return <>{Array.from({ length: rows * cols }, (_, i) => {
    const c = i % cols; const r = Math.floor(i / cols);
    return <g key={i} transform={`translate(${5 + c * 25} ${8 + r * 14})`}>
      <g className={i < live ? "ms-ticket" : undefined} style={i < live ? { animationDelay: `${i * -2.7}s` } : undefined}>
        <rect width="22" height="11" fill="#f3f4ea" /><rect width="3" height="11" fill={CARD[(i * 7 + r) % 4]} /><path d="M6 3.5h12M6 7h8" stroke="#6c7f7b" strokeWidth="1.3" />
      </g></g>;
  })}</>;
}
function Graph({ w, h, down = false, color = "#6df0b2" }: { w: number; h: number; down?: boolean; color?: string }) {
  const y = h * 0.42;
  return <><path d={`M4 ${h * 0.25}H${w - 4}M4 ${h * 0.5}H${w - 4}M4 ${h * 0.75}H${w - 4}`} stroke="#28505c" strokeWidth=".7" />
    <path d={down ? `M4 ${y}l${w * 0.14} -3l${w * 0.12} 5l${w * 0.12} -4l${w * 0.08} ${h * 0.44}h${w * 0.4}` : `M4 ${h * 0.7}l${w * 0.16} -8l${w * 0.15} 5l${w * 0.18} -15l${w * 0.16} 6l${w * 0.2} -12`} fill="none" stroke={down ? "#ff7a5c" : color} strokeWidth="2" strokeLinejoin="round" /></>;
}
const Person2 = SceneActor;

// ---- M01 the front line: calls coming in, a queue on the wall, colleagues on both sides ---------------
export function HelpDeskSet({ level }: SetProps) {
  const busy = level === "chaos";
  return <>
    <Room floor="carpet" wall="#e9e5d5" band="#2f6d65" left={[{ from: 1, to: 3.6 }, { from: 4.4, to: 7 }]} />
    <WallScreen a={0.9} z={1.02} len={2.55} high={1.12}><TicketWall live={busy ? 6 : 2} /></WallScreen>
    <Clock a={4.35} z={1.86} h={8} m={12} />
    <Credenza x={3.9} y={0.1} len={1.5} /><OfficePlant x={5.75} y={0.45} kind="snake" /><OfficePlant x={0.45} y={4.05} kind="fiddle" />
    <Chair x={1.35} y={1.15} /><Person2 who="hd-luiza" at={[1.35, 1.2]} sit face="sw" typing look={{ headset: true, topColor: "#c8674a" }} />
    <FrontDesk x={0.95} y={1.5} front={FABRIC.mustard} screens={[0.8]} />
    <Chair x={3.25} y={1.15} /><Person2 who="hd-marcos" at={[3.25, 1.2]} sit face="sw" act="phone" look={{ headset: false, topColor: "#4a7fb0" }} />
    <FrontDesk x={2.85} y={1.5} front={FABRIC.mustard} screens={[0.8]}><DeskPhone x={3.35} y={1.72} /></FrontDesk>
    <Person2 who="hd-lead" role="manager" at={[4.9, 2.1]} route={[[4.9, 2.1], [4.9, 3.5], [4.2, 4.5]]} rest={2600} mug />
    <Chair x={2.15} y={3.05} color="#c98a12" />
    <Person2 who="hd-star" at={[2.15, 3.1]} sit face="sw" act="talk" look={{ headset: true, topColor: "#ffc845", hairStyle: "bob", hairColor: "#5b2f22", skin: "#cf9467" }} />
    <FrontDesk x={1.7} y={3.42} len={1.55} front={FABRIC.teal} screens={[1.0]} laptop={0.62}><Mug x={1.85} y={3.72} color="#d9482e" /><PaperPile x={2.98} y={3.5} n={busy ? 12 : 3} /></FrontDesk>
  </>;
}

// ---- M02 the case wall: complaints pinned, one thread through them, logs on every surface -------------
export function InvestigationSet({ level }: SetProps) {
  const pins: [number, number, string][] = [[10, 12, "#f3f4ea"], [38, 7, "#ffc845"], [68, 14, "#f3f4ea"], [22, 36, "#8fd0e8"], [54, 36, "#f3f4ea"], [84, 33, "#ff7a5c"]];
  return <>
    <Room hour="dusk" floor="boards" wall="#cfd6cc" band="#3a4f63" right={[{ from: 4.5, to: 6.9 }]} />
    <OnWall a={0.7} z={2.06} len={3.1} axis="x"><rect width="100" height="62" fill="#7a5236" /><rect x="2.5" y="2.5" width="95" height="57" fill="#c79868" />
      <path d="M17 18L45 13L75 20L61 42L29 42L17 18M61 42L91 39" fill="none" stroke="#d9482e" strokeWidth="1.3" />
      {pins.map(([x, y, c], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${(i % 3) * 3 - 3})`}><rect width="15" height="14" fill={c} stroke="#1d1b26" strokeOpacity=".25" strokeWidth=".5" /><path d="M2.5 9.5h9M2.5 11.8h6" stroke="#4a5f5a" /><path d="M2.5 2.5h10v5h-10z" fill="#4a5f5a" opacity=".4" /><circle cx="7.5" cy=".8" r="1.4" fill="#d9482e" /></g>)}</OnWall>
    <WallScreen axis="y" a={1} z={1.0} len={2.7} high={1.05}>
      {[[14, 28], [40, 12], [40, 44], [68, 28]].map(([x, y], i) => <g key={i}><rect x={x - 7} y={y - 5} width="14" height="10" fill={i === 3 ? "#ff7a5c" : "#2d6474"} /><path d={`M${x - 4} ${y}h8`} stroke="#dff3ee" /></g>)}
      <path className="ms-trace" d="M21 28L33 12M21 28L33 44M47 12L61 26M47 44L61 30" stroke="#ffc845" strokeWidth="1.6" fill="none" />
    </WallScreen>
    <Cabinet x={0.25} y={4.1} /><Cabinet x={0.25} y={4.8} alarm={level !== "intern"} />
    <Person2 who="inv-nina" at={[2.35, 0.95]} yaw={-Math.PI / 2} act="point-screen" lookAt={[2.4, 0]} look={{ topColor: "#a84862" }} />
    <Person2 who="inv-caio" at={[3.3, 1.35]} yaw={-2.1} act="think" lookAt={[2.4, 0.2]} />
    <Table x={1.7} y={2.75} w={2.1} d={1.05} />
    <Paper x={1.85} y={2.9} w={0.3} d={0.22} /><Paper x={2.2} y={3.2} color="#ffe39a" /><Paper x={2.35} y={2.86} w={0.26} /><Paper x={3.2} y={3.42} w={0.3} color="#cfe6ea" />
    <Slab x={2.75} y={3.0} z={0.42} w={0.27} d={0.18} h={0.012} color="#b8c0c8" /><Slab x={2.75} y={2.98} z={0.43} w={0.27} d={0.014} h={0.16} color="#2b3038" right="#7fd4ea" />
    <Mug x={3.55} y={2.95} /><DeskLamp x={1.8} y={3.5} z={0.42} lit color="#d9482e" />
    <Person2 who="inv-rosa" at={[1.45, 3.35]} yaw={-0.2} act="inspect" lookAt={[2.4, 3.2]} look={{ eyewear: "round", topColor: "#3f7f7a" }} />
    <Dim color="#1b2440" amount={0.2} /><Pool x={2.6} y={3.2} z={0.42} rx={96} ry={46} strength={0.55} /><Pendant x={2.7} y={3.15} z={1.62} tone="#d9482e" />
  </>;
}

function Van() {
  return <g><IsoBox x={1.75} y={-1.75} z={0.14} w={2.2} d={0.95} h={0.86} color="#f3f1e6" chamfer /><IsoBox x={3.95} y={-1.72} z={0.14} w={0.62} d={0.9} h={0.5} color="#f3f1e6" chamfer />
    <polygon points={`${pt(3.95, -0.8, 0.62)} ${pt(4.36, -0.8, 0.62)} ${pt(4.1, -0.8, 0.96)} ${pt(3.95, -0.8, 0.96)}`} fill="#476672" />
    <polygon points={`${pt(1.76, -0.8, 0.34)} ${pt(4.56, -0.8, 0.34)} ${pt(4.56, -0.8, 0.46)} ${pt(1.76, -0.8, 0.46)}`} fill="#2f6d65" />
    <polygon points={`${pt(2.3, -0.8, 0.56)} ${pt(3, -0.8, 0.56)} ${pt(3, -0.8, 0.86)} ${pt(2.3, -0.8, 0.86)}`} fill="#ffc845" />
    {[2.2, 4.0].map((x) => { const c = project(x, -0.8, 0.14); return <g key={x}><ellipse cx={c.x} cy={c.y} rx="6.4" ry="8" fill="#22292d" /><ellipse cx={c.x} cy={c.y} rx="3" ry="3.8" fill="#aab4b4" /></g>; })}</g>;
}
// ---- M03 on site: the van at the door, the case open, the customer watching the repair ----------------
export function FieldSet() {
  return <>
    <Room floor="tiles" wall="#efe3cf" band="#c8674a" right={[{ from: 1.5, to: 4.7, low: 0.3, high: 2.0 }]} beyond={<Van />} left={[{ from: 5, to: 7 }]} />
    <Sun from={1.6} to={4.6} strength={0.26} />
    <OnWall axis="y" a={1.3} z={2.02} len={2.3}><rect width="73" height="19" fill="#8a3f2a" /><path d="M8 7h38M8 12h24" stroke="#fbe9c8" strokeWidth="2.4" strokeLinecap="round" /><circle cx="61" cy="9.5" r="5" fill="#ffc845" /></OnWall>
    <IsoBox x={0.12} y={1.2} w={0.55} d={2.6} h={0.55} color="#8a5a3c" fillTop="url(#mat-oak)" chamfer /><PaperPile x={0.28} y={1.4} z={0.55} /><OfficePlant x={0.4} y={2.6} z={0.55} small /><Slab x={0.24} y={3.1} z={0.55} w={0.24} d={0.28} h={0.16} color="#39434b" />
    <OfficePlant x={5.5} y={0.45} kind="fiddle" />
    <Person2 who="field-client" role="visitor" at={[3.95, 1.55]} yaw={1.9} act="listen" lookAt={[2.7, 2.7]} look={{ backpack: false, topColor: "#e9e2d6", apronColor: "#2f6d65" }} />
    <Contact x={2.7} y={1.9} rx={46} ry={22} />
    <IsoBox x={2.1} y={1.45} w={1.05} d={0.75} h={0.34} color="#d8d5c8" chamfer /><IsoBox x={2.12} y={1.47} z={0.34} w={1.01} d={0.7} h={0.3} color="#edeadc" chamfer />
    <IsoBox x={2.2} y={1.5} z={0.64} w={0.85} d={0.55} h={0.07} color="#39434b" chamfer /><polygon points={`${pt(2.25, 2.2, 0.08)} ${pt(2.98, 2.2, 0.08)} ${pt(2.98, 2.2, 0.3)} ${pt(2.25, 2.2, 0.3)}`} fill="#20282c" />
    <Slab x={2.32} y={2.2} z={0.1} w={0.6} d={0.32} h={0.03} color="#bfc6bf" />
    <Person2 who="field-tech" role="technician" at={[2.6, 3.0]} yaw={-Math.PI / 2 + 0.35} act="diagnose" lookAt={[2.6, 2.1]} look={{ headset: false, topColor: "#ffc845" }} />
    <Case x={3.35} y={2.85} open /><Case x={1.55} y={3.3} color="#2f6d65" />
    <Slab x={3.7} y={3.45} w={0.3} d={0.22} h={0.1} color="#c79868" /><path d={`M${pt(3.28, 2.1, 0.06)}Q${pt(3.7, 2.4)} ${pt(3.1, 3.4)}T${pt(1.2, 4.2)}`} fill="none" stroke="#3a7fb5" strokeWidth="2" />
  </>;
}

// ---- M04 the quiet hours: one lit desk, the city asleep outside --------------------------------------
export function NightSet({ level }: SetProps) {
  return <>
    <Room hour="night" floor="carpet" wall="#8d9ba2" band="#2d4353" right={[{ from: 0.7, to: 3.3, low: 0.45 }, { from: 3.6, to: 6.2, low: 0.45 }]} left={[{ from: 0.8, to: 3.6, low: 0.45 }]} />
    <Cabinet x={0.2} y={4.3} alarm={level === "chaos"} /><Cabinet x={0.2} y={5.0} />
    <Chair x={4.2} y={1.15} /><FrontDesk x={3.8} y={1.5} front="#33505d" top="url(#mat-laminate)" />
    <Chair x={1.1} y={1.45} /><FrontDesk x={0.7} y={1.8} front="#33505d" top="url(#mat-laminate)" />
    <Credenza x={5.2} y={2.1} axis="y" len={1.2} /><EspressoMachine x={5.35} y={2.35} z={0.42} /><Person2 who="night-guard" role="technician" at={[4.75, 2.65]} yaw={0.6} act="drink" mug look={{ topColor: "#33505d" }} />
    <Clock axis="y" a={4.0} z={1.95} h={3} m={8} />
    <Dim amount={0.5} color="#081a30" />
    <Pool x={2.7} y={3.5} z={0.42} rx={150} ry={76} strength={0.75} /><Pool x={0.6} y={5} z={0.8} rx={60} ry={52} tone="mint" strength={0.2} />
    <Chair x={2.55} y={3.05} color="#3f7f7a" />
    <Person2 who="night-op" at={[2.55, 3.1]} sit face="sw" mood="tired" gestures={["yawn", "sip", "chin", "neck"]} look={{ headset: true, topColor: "#8a4f7d", hairStyle: "topBun" }} glow="#ffdf9a" />
    <FrontDesk x={2.1} y={3.42} len={1.6} front="#3f7f7a" screens={[1.05]}><DeskLamp x={2.2} y={3.55} z={0.42} lit color="#d9772e" /><Mug x={2.95} y={3.6} /><Mug x={2.82} y={3.76} color="#8fd0e8" /><Paper x={2.45} y={3.72} /></FrontDesk>
    <Pool x={2.35} y={3.6} z={0.62} rx={52} ry={30} strength={0.6} />
  </>;
}

// ---- M05 the monthly meeting: the schedule on the wall and a team that needs an answer ----------------
export function ManagementSet() {
  const mark = ["#ffc845", "#8ddcae", "#8fd0e8", "#ff7a5c", "#f3f4ea"];
  return <>
    <Room floor="boards" wall="#e9e5d5" band="#6b4a35" left={[{ from: 0.9, to: 3.4 }, { from: 3.8, to: 6.3 }]} />
    <Rug x={0.95} y={1.5} w={4} d={2.7} field="#3a5f6d" border="#ffc845" />
    <OnWall a={0.8} z={2.1} len={3.4}><rect x="-2" y="-2" width="113" height="70" fill="#6d7a76" /><rect width="109" height="66" fill="#fbfaf1" /><path d="M0 11h109" stroke="#2f6d65" strokeWidth="11" transform="translate(0 -5.5)" />
      {Array.from({ length: 5 }, (_, r) => Array.from({ length: 7 }, (_, c) => <rect key={`${r}-${c}`} x={5 + c * 14.6} y={15 + r * 10} width="12" height="7.6" fill={mark[(r * 3 + c * 2) % 5]} opacity={(r * 7 + c) % 6 === 0 ? 0.25 : 0.95} />))}</OnWall>
    <Bookshelf x={4.6} y={0.1} len={1.2} h={1.2} /><OfficePlant x={6.2} y={0.6} kind="palm" />
    <Person2 who="mgmt-boss" role="executive" at={[3.35, 0.95]} yaw={1.75} act="present" lookAt={[2.4, 3]} look={{ topColor: "#2f6d65", skin: "#9a6038" }} />
    <Chair x={1.45} y={1.75} /><Chair x={2.45} y={1.75} /><Person2 who="mgmt-1" role="manager" at={[1.45, 1.8]} sit face="sw" act="listen" lookAt={[3.3, 1]} /><Person2 who="mgmt-2" at={[2.45, 1.8]} sit yaw={1.2} act="think" lookAt={[3.3, 1]} />
    <Chair x={0.85} y={2.55} dir="se" /><Person2 who="mgmt-3" at={[0.9, 2.55]} sit face="se" gestures={["chin", "tidy", "glasses"]} lookAt={[3.3, 1]} look={{ headset: false }} />
    <Table x={1.2} y={2.1} w={2.1} d={1.15} color="#8a5a3c" top="url(#mat-walnut)" /><PaperPile x={1.4} y={2.25} /><Paper x={2} y={2.35} w={0.28} /><Paper x={2.7} y={2.8} w={0.28} color="#ffe39a" /><Mug x={2.5} y={2.3} /><Mug x={1.45} y={2.85} color="#ff7a5c" />
    <Slab x={2.05} y={2.75} z={0.42} w={0.27} d={0.18} h={0.012} color="#b8c0c8" /><Slab x={2.05} y={2.92} z={0.43} w={0.27} d={0.014} h={0.16} color="#b8c0c8" />
    <Pendant x={1.8} y={2.65} z={1.75} tone="#ffc845" /><Pendant x={2.8} y={2.65} z={1.75} tone="#ffc845" />
  </>;
}

// the desk of the office itself, seen from behind: DeskAssembly in front of its person
function BackDesk({ x, y, who, seed, screen = "#38bdf8", act, look, away }: { x: number; y: number; who?: string; seed: number; screen?: string; act?: "phone" | "listen"; look?: Parameters<typeof SceneActor>[0]["look"]; away?: boolean }) {
  return <g>
    <Contact x={x + 0.5} y={y + 0.4} rx={48} ry={24} />
    <DeskAssembly x={x} y={y} seed={seed} screen={away ? null : screen} screensaver={false} finish={seed % 2 ? "oak" : "laminate"} clutter={3} lampOn monitorSeed={seed} />
    <ChairSeat cx={x + 0.5} cy={y + 0.8} ergonomic />
    {who && <SceneActor who={who} at={[x + 0.5, y + 0.8]} sit face="ne" typing={!act} act={act} look={look} glow={screen} />}
    <ChairBackrest cx={x + 0.5} cy={y + 0.8} ergonomic /><DeskPedestal x={x} y={y} seed={seed} finish={seed % 2 ? "oak" : "laminate"} />
  </g>;
}

// ---- M06 the operations centre: a region on the wall, one district blinking ---------------------------
export function IspSet({ level }: SetProps) {
  const towns: [number, number][] = [[18, 20], [42, 11], [66, 24], [34, 40], [60, 48], [88, 38], [104, 16]];
  return <>
    <Room hour="night" floor="raised" wall="#6d8087" band="#22363f" left={[{ from: 3.6, to: 6.2 }]} beyondLeft={<g><path d={`M${pt(-1.4, 6.2)}L${pt(-1.4, 6.0, 2)}L${pt(-1.4, 5.8)}M${pt(-1.4, 6.14, 0.5)}L${pt(-1.4, 5.89, 0.9)}L${pt(-1.4, 6.08, 1.2)}`} stroke="#c7d3d6" strokeWidth="1.6" fill="none" /><circle className="ms-alarm" cx={project(-1.4, 6.0, 2).x} cy={project(-1.4, 6.0, 2).y} r="3" fill="#ff5a3c" /></g>} />
    <WallScreen a={0.55} z={0.86} len={3.9} high={1.26} glass="#0c2733">
      <path d="M8 34L22 12L46 5L70 14L92 8L116 18L112 44L90 62L58 60L38 64L16 54Z" fill="#17495a" stroke="#4f93a4" strokeWidth=".9" />
      <path d={towns.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("")} fill="none" stroke="#6fb9c8" strokeWidth=".9" /><path className="ms-trace" d="M18 20L42 11L66 24L34 40L60 48" fill="none" stroke="#fff4bd" strokeWidth="1.6" />
      {towns.map(([x, y], i) => { const bad = i === 5 || (level === "chaos" && (i === 1 || i === 3)); return <g key={i}>{bad && <circle className="ms-pulse" cx={x} cy={y} r="5" fill="none" stroke="#ff7a5c" strokeWidth="1.3" />}<circle cx={x} cy={y} r="2.7" fill={bad ? "#ff7a5c" : "#6df0b2"} /></g>; })}
    </WallScreen>
    <Cabinet x={4.95} y={0.2} alarm /><Cabinet x={5.65} y={0.2} /><Cabinet x={0.2} y={2.1} h={1.55} />
    <Dim amount={0.34} color="#071a2a" /><Pool x={2.4} y={0.6} z={1} rx={150} ry={90} tone="cool" strength={0.28} />
    <BackDesk x={1.35} y={1.55} who="isp-1" seed={12} act="listen" look={{ headset: true, topColor: "#c8674a" }} /><BackDesk x={2.75} y={1.55} who="isp-2" seed={7} screen="#f59e0b" look={{ headset: true, topColor: "#3f7f7a" }} />
    <Person2 who="isp-lead" role="manager" at={[4.35, 2.15]} yaw={-2.2} act="phone" lookAt={[2.5, 0]} />
    <BackDesk x={2.05} y={3.1} who="isp-3" seed={21} look={{ headset: true, topColor: "#8a4f7d" }} />
  </>;
}

// ---- M07 the client at the counter: a handshake, a contract on the table ------------------------------
export function ServicesSet() {
  return <>
    <Room floor="boards" wall="#f0ead9" band="#2f6d65" right={[{ from: 3.6, to: 6.4, low: 0.35 }]} left={[{ from: 3.4, to: 6, low: 0.35 }]} />
    <Sun from={3.7} to={6.3} strength={0.24} />
    <OnWall a={0.7} z={1.98} len={2.4}><rect width="77" height="34" fill="#17403d" /><rect x="8" y="8" width="15" height="18" fill="#16201f" /><path d="M8 17h15" stroke="#4b605b" /><path d="M12.5 17a3 5 0 1 0 6 0a3 5 0 1 0-6 0" fill="none" stroke="#ffc845" strokeWidth="2.6" /><path d="M29 13h38M29 21h26" stroke="#f3f4ea" strokeWidth="3.4" /></OnWall>
    {[0, 1, 2].map((i) => <OnWall key={i} axis="y" a={0.7 + i * 0.75} z={1.75} len={0.5}><rect width="16" height="20" fill="#8a5a3c" /><rect x="2" y="2" width="12" height="16" fill="#fbfaf1" /><circle cx="8" cy="12" r="2.6" fill={CARD[i]} /><path d="M4.5 6h7" stroke="#4a5f5a" /></OnWall>)}
    <Person2 who="msp-front" role="receptionist" at={[1.55, 1.2]} yaw={1.15} act="greet" lookAt={[3, 2.8]} look={{ topColor: "#ffc845" }} />
    <ReceptionDesk x={1.0} y={1.45} />
    <OfficePlant x={0.45} y={3} kind="palm" />
    <Person2 who="msp-client" role="executive" at={[3.35, 2.3]} yaw={2.7} act="talk" lookAt={[2.6, 2.9]} look={{ topColor: "#46566e" }} /><Person2 who="msp-owner" role="manager" at={[2.55, 2.95]} yaw={-0.6} act="talk" lookAt={[3.35, 2.3]} look={{ topColor: "#a84862", skin: "#7a4a2b" }} />
    <Sofa x={4.4} y={1.3} fabric={FABRIC.mustard} /><Table x={3.55} y={3.2} w={1.05} d={0.75} z={0.3} /><Paper x={3.7} y={3.35} z={0.3} w={0.34} d={0.25} /><Paper x={4.1} y={3.55} z={0.3} color="#ffe39a" /><path d={`M${pt(4.0, 3.42, 0.32)}l9 -5`} stroke="#d9482e" strokeWidth="1.8" strokeLinecap="round" />
  </>;
}

// ---- M08 all hands: the line that fell, one table, everybody on a call --------------------------------
export function CrisisSet({ level }: SetProps) {
  return <>
    <Room hour="dusk" floor="carpet" wall="#a3a9a4" band="#38424d" left={[{ from: 3.8, to: 6.4 }]} />
    <WallScreen a={0.7} z={0.92} len={3.5} high={1.22} glass="#1a1f29"><Graph w={112} h={68} down /><rect x="70" y="8" width="35" height="16" fill="#d9482e" /><path d="M75 16h24" stroke="#fff" strokeWidth="3" /></WallScreen>
    <WallScreen axis="y" a={1.0} z={1.0} len={2.2} high={1.0} glass="#1a1f29"><path d="M7 11h56M7 21h44M7 31h50M7 41h30" stroke="#ffc845" strokeWidth="3" opacity=".8" /></WallScreen>
    <Cabinet x={4.9} y={0.2} alarm /><Cabinet x={5.6} y={0.2} alarm />
    <Dim color="#1b1230" amount={0.4} /><Pool x={5.4} y={1.1} rx={130} ry={74} tone="red" strength={0.75} className="ms-alarm" /><Beacon x={5.25} y={0.55} z={1.45} />{level === "chaos" && <Beacon x={5.95} y={0.55} z={1.45} />}
    <Person2 who="cr-1" at={[3.1, 0.9]} yaw={-1.4} act="point-screen" lookAt={[2.6, 0]} look={{ topColor: "#d9772e" }} /><Person2 who="cr-2" at={[1.25, 1.85]} yaw={0.9} act="phone" lookAt={[2.4, 2.9]} />
    <Person2 who="cr-lead" role="manager" at={[2.35, 1.95]} yaw={1.5} act="talk" lookAt={[2.4, 3.6]} look={{ topColor: "#f3f4ea", skin: "#b8794c" }} /><Person2 who="cr-3" at={[1.0, 2.95]} yaw={0} lean lookAt={[2.4, 2.8]} look={{ topColor: "#3f7f7a" }} />
    <Table x={1.3} y={2.3} w={2.2} d={1.2} color="#4c565e" top="#5f6c74" />
    <Pool x={2.4} y={2.9} z={0.45} rx={120} ry={58} strength={0.62} />
    <Slab x={1.7} y={2.75} z={0.42} w={0.27} d={0.18} h={0.012} color="#b8c0c8" /><Slab x={1.7} y={2.92} z={0.43} w={0.27} d={0.014} h={0.16} color="#b8c0c8" /><Slab x={2.65} y={2.6} z={0.42} w={0.27} d={0.18} h={0.012} color="#b8c0c8" /><Slab x={2.65} y={2.77} z={0.43} w={0.27} d={0.014} h={0.16} color="#b8c0c8" /><DeskPhone x={2.2} y={2.55} /><Paper x={2.2} y={3.1} w={0.3} color="#ffe39a" /><Mug x={3.2} y={3.2} /><Mug x={1.5} y={3.25} />
    <Pendant x={2.4} y={2.85} z={1.72} tone="#d9482e" />
    <Person2 who="cr-run" at={[4.4, 3.5]} mood="running" laptop route={[[4.6, 2.0], [4.3, 4.4]]} stepMs={720} rest={1100} />
  </>;
}

// ---- M09 four hours, one clock: the clock is the room ------------------------------------------------
export function TimeAttackSet({ level }: SetProps) {
  const n = level === "intern" ? 9 : level === "chaos" ? 24 : 16;
  return <>
    <Room floor="tiles" wall="#f2c14a" band="#d9772e" left={[{ from: 1, to: 3.2 }]} />
    <Clock a={2.25} z={1.52} r={34} h={11} m={47} className="ms-sweep-fast" />
    <WallScreen a={4.2} z={1.05} len={1.7} high={1.0}><TicketWall rows={3} cols={2} live={6} /></WallScreen>
    {[0, 1, 2].map((i) => <g key={i}><Contact x={0.55} y={3.4 + i * 0.6} rx={16} ry={8} /><PaperPile x={0.42} y={3.3 + i * 0.6} z={0} n={n + i * 7} /></g>)}
    <Chair x={1.65} y={1.55} /><Person2 who="ta-1" at={[1.65, 1.6]} sit face="sw" typing look={{ headset: true, topColor: "#2f6d65" }} /><FrontDesk x={1.25} y={1.9} front="#2f6d65" screens={[0.82]}><PaperPile x={1.75} y={2.0} n={n} /></FrontDesk>
    <Chair x={3.45} y={1.55} /><Person2 who="ta-2" at={[3.45, 1.6]} sit face="sw" act="phone" look={{ topColor: "#a84862" }} /><FrontDesk x={3.05} y={1.9} front="#2f6d65" screens={[0.82]}><PaperPile x={3.55} y={2.0} n={Math.round(n * 0.7)} /></FrontDesk>
    <Person2 who="ta-run" at={[1.2, 3.6]} mood="running" laptop route={[[1.3, 3.2], [4.6, 3.2]]} stepMs={760} rest={500} look={{ topColor: "#d9482e" }} />
  </>;
}

// ---- M10 the twenty-fourth hour: one team drops, the next walks in -----------------------------------
export function SurvivalSet() {
  return <>
    <Room hour="dawn" floor="carpet" wall="#b9b6ac" band="#4c4560" right={[{ from: 3.5, to: 6.3, low: 0.4 }]} left={[{ from: 4, to: 6.4 }]} />
    <OnWall a={0.7} z={2.02} len={2.3}><rect x="-2" y="-2" width="77" height="52" fill="#6d7a76" /><rect width="73" height="48" fill="#fbfaf1" />
      {[0, 1, 2, 3, 4, 5].map((i) => <g key={i} transform={`translate(${8 + (i % 3) * 22} ${9 + Math.floor(i / 3) * 19})`}><path d={i < 5 ? "M0 0v12M4 0v12M8 0v12M12 0v12M-2 10L15 2" : "M0 0v12M4 0v12"} stroke={i < 5 ? "#24413f" : "#d9482e"} strokeWidth="1.8" strokeLinecap="round" /></g>)}</OnWall>
    <Sun from={3.6} to={6.2} strength={0.3} />
    <Sofa x={0.55} y={1.0} fabric={FABRIC.terracotta} occupied /><Person2 who="sv-1" at={[1.05, 1.42]} z={0.2} lounge face="sw" mood="tired" look={{ headset: false, topColor: "#6d6a86" }} />
    <Chair x={1.35} y={3.0} /><Person2 who="sv-2" at={[1.35, 3.05]} sit face="sw" mood="tired" gestures={["yawn", "neck", "chin"]} look={{ headset: true, topColor: "#8a6a3a" }} />
    <FrontDesk x={0.95} y={3.38} len={1.5} front="#4c4560" screens={[0.95]}>{[0, 1, 2, 3, 4].map((i) => <Mug key={i} x={1.05 + (i % 3) * 0.1} y={3.55 + Math.floor(i / 3) * 0.14} color={CARD[i % 4]} />)}<PaperPile x={1.55} y={3.45} n={11} /></FrontDesk>
    <WaterCooler x={2.9} y={0.4} /><Table x={2.6} y={1.6} w={0.8} d={0.7} /><Slab x={2.7} y={1.7} z={0.42} w={0.42} d={0.42} h={0.04} color="#e0c39a" /><Slab x={2.74} y={1.74} z={0.46} w={0.42} d={0.42} h={0.04} color="#d9b27f" />
    <Person2 who="sv-new" at={[4.6, 2.5]} yaw={2.9} act="greet" lookAt={[3.3, 2.9]} look={{ backpack: true, backpackColor: "#d9482e", topColor: "#ffc845" }} /><Person2 who="sv-old" role="manager" at={[3.35, 2.95]} yaw={-0.25} act="talk" mood="tired" lookAt={[4.6, 2.5]} /><Person2 who="sv-new2" at={[5.2, 3.3]} yaw={3} act="drink" mug look={{ backpack: true, topColor: "#3f7f7a" }} />
  </>;
}

// ---- M11 the climb: one flight from the front line to the board room, with you on your step ------------
const STEP = ["#8ddcae", "#7fcfc0", "#8fd0e8", "#7fb2e0", "#a9a4e4", "#d79ad0", "#ff9d7c", "#ffb35c", "#ffc845", "#f3f4ea"];
export const PLAYER_LOOK = { hairStyle: "curly", hairColor: "#3a2520", skin: "#b8794c", facialHair: "none", eyewear: "none", topColor: "#2f8a72", headset: false, badge: true, backpack: false } as const;
export function CareerSet({ rank = 0, ranks = 10 }: SetProps) {
  const d = 0.56; const rise = 0.155;
  const behind = Array.from({ length: ranks }, (_, i) => ranks - 1 - i); // painted from the top (back) to the first step (front)
  return <>
    <Room floor="boards" wall="#e9e5d5" band="#2f6d65" height={2.75} left={[{ from: 5.9, to: 8.2 }]} right={[{ from: 5.4, to: 7.6, high: 2.2 }]} />
    <OnWall a={3.1} z={2.45} len={1.9}><rect width="60" height="25" fill="#17403d" /><path d="M6 19l12-6 10 3 12-9 13-3" fill="none" stroke="#ffc845" strokeWidth="3" strokeLinejoin="round" /><path d="M46 2l9 1-4 8" fill="none" stroke="#ffc845" strokeWidth="3" /></OnWall>
    {behind.map((k) => {
      const y = 0.4 + (ranks - 1 - k) * d; const h = 0.14 + k * rise; const reached = k <= rank;
      return <g key={k}>
        <IsoBox x={0.35} y={y} w={2.3} d={d} h={h} color={reached ? "#ece6d4" : "#cfc6ae"} fillTop="url(#mat-oak)" />
        <polygon points={quadPoints(0.85, y, h + 0.004, 1.3, d)} fill={reached ? STEP[k % STEP.length] : "#7a5236"} opacity={reached ? 0.92 : 0.22} />
        {k === rank && <SceneActor who="player" role="manager" at={[1.5, y + 0.3]} z={h} yaw={1.05} gestures={["tidy", "chin"]} look={PLAYER_LOOK} />}
      </g>;
    })}
    <OfficePlant x={3.3} y={0.6} kind="palm" />
    <SceneActor who="rafa" role="manager" at={[3.15, 0.75 + (ranks - 1 - rank) * d]} yaw={2.7} act={rank >= ranks - 1 ? "clap" : "talk"} lookAt={[1.5, 0.7 + (ranks - 1 - rank) * d]} look={{ topColor: "#ffc845", hairStyle: "bob", hairColor: "#5b2f22", skin: "#cf9467", headset: true }} />
    <Sofa x={4.4} y={2.6} fabric={FABRIC.teal} />
  </>;
}

/** the photograph on the badge */
export function BadgePhoto() {
  return <><rect x="-200" y="-200" width="400" height="400" fill="#8fb9ae" /><rect x="-200" y="-40" width="400" height="60" fill="#7aa89c" /><SceneActor who="player" role="manager" at={[0, 0]} yaw={0.785} look={PLAYER_LOOK} gestures={["glasses"]} /></>;
}

// ---- the end of a shift: the same room, celebrating or picking itself up -------------------------------
export function ResultSet({ outcome = "victory" }: SetProps) {
  const won = outcome === "victory"; const left = outcome === "abandoned";
  const seat = won ? undefined : ("tired" as const);
  return <>
    <Room hour={won ? "dusk" : "night"} floor="carpet" wall={won ? "#e9e5d5" : "#9aa39f"} band={won ? "#2f6d65" : "#3a4750"} right={[{ from: 4.6, to: 7 }]} left={[{ from: 1, to: 3.4 }, { from: 4.2, to: 6.6 }]} />
    <WallScreen a={0.9} z={1.05} len={3.1} high={1.1} glass={won ? "#0f3a34" : "#1a1f29"}>
      {won ? <><Graph w={99} h={60} /><path d="M70 14l7 7 13-14" fill="none" stroke="#ffc845" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></> : left ? <path d="M36 30h28" stroke="#8d9ba2" strokeWidth="4" /> : <Graph w={99} h={60} down />}
    </WallScreen>
    {!won && <Dim color="#0d1a2c" amount={left ? 0.5 : 0.36} />}
    <Chair x={1.35} y={1.35} />{!left && <SceneActor who="hd-luiza" at={won ? [1.1, 1.35] : [1.35, 1.4]} sit={!won} face="sw" cheer={won} mood={seat} gestures={["yawn", "neck", "chin"]} look={{ headset: true, topColor: "#c8674a" }} />}
    <FrontDesk x={0.95} y={1.7} front={FABRIC.mustard} screens={[0.8]} />
    <Chair x={3.35} y={1.35} />{!left && <SceneActor who="hd-marcos" at={won ? [3.4, 1.35] : [3.35, 1.4]} sit={!won} face="sw" cheer={won} mood={seat} gestures={["chin", "neck"]} look={{ headset: false, topColor: "#4a7fb0" }} />}
    <FrontDesk x={2.95} y={1.7} front={FABRIC.mustard} screens={[0.8]}><PaperPile x={3.05} y={1.8} n={won ? 1 : 12} /></FrontDesk>
    {won && <>
      <SceneActor who="player" role="manager" at={[2.55, 3.15]} yaw={0.9} cheer look={PLAYER_LOOK} /><SceneActor who="hd-star" at={[1.6, 3.2]} yaw={0.3} act="clap" lookAt={[2.55, 3.15]} look={{ headset: true, topColor: "#ffc845", hairStyle: "bob", hairColor: "#5b2f22", skin: "#cf9467" }} />
      <SceneActor who="rafa2" at={[3.5, 3.0]} yaw={2.9} act="clap" lookAt={[2.55, 3.15]} look={{ topColor: "#a84862" }} />
      <Table x={2.05} y={3.85} w={1.1} d={0.7} /><IsoCylinder x={2.6} y={4.2} z={0.42} r={0.2} h={0.11} color="#f7e3c6" top="#fff6e4" /><path d={`M${pt(2.52, 4.2, 0.54)}v-7M${pt(2.68, 4.2, 0.54)}v-7`} stroke="#d9482e" strokeWidth="1.8" /><Mug x={2.2} y={4.0} /><Mug x={2.3} y={4.3} color="#ffc845" />
      {Array.from({ length: 26 }, (_, i) => { const c = project(1 + ((i * 1.37) % 3.6), 2.6 + ((i * 0.83) % 2.6)); return <path key={i} d={`M${c.x.toFixed(1)} ${c.y.toFixed(1)}l4 1.6`} stroke={CARD[i % 4]} strokeWidth="2.4" />; })}
    </>}
    {!won && <><Pool x={2.4} y={2.8} rx={120} ry={60} strength={0.4} /><SceneActor who="player" role="manager" at={left ? [4.2, 3.4] : [2.45, 3.05]} yaw={left ? 0.4 : 1.2} act={left ? undefined : "think"} mood="tired" look={left ? { ...PLAYER_LOOK, backpack: true } : PLAYER_LOOK} />{!left && <SceneActor who="hd-star" at={[1.5, 3.2]} yaw={0.1} act="talk" lookAt={[2.45, 3.05]} look={{ headset: true, topColor: "#ffc845", hairStyle: "bob", hairColor: "#5b2f22", skin: "#cf9467" }} />}</>}
  </>;
}

// the handover: the team lead passes the new badge across while the room claps
export function PromotionSet() {
  return <>
    <Room hour="dusk" floor="boards" wall="#e9e5d5" band="#2f6d65" right={[{ from: 0.8, to: 3.2, low: 0.45 }, { from: 3.6, to: 6, low: 0.45 }]} left={[{ from: 1, to: 3.4 }]} />
    <Rug x={0.9} y={1.5} w={3.4} d={2.5} field="#7d2d44" border="#ffc845" />
    <OfficePlant x={0.5} y={0.6} kind="palm" /><OfficePlant x={4.7} y={0.5} kind="fiddle" />
    <SceneActor who="pr-1" at={[1.2, 1.15]} yaw={1.1} act="clap" lookAt={[2.4, 2.5]} look={{ topColor: "#a84862" }} /><SceneActor who="pr-2" at={[2.1, 0.95]} yaw={1.4} act="clap" lookAt={[2.4, 2.5]} look={{ topColor: "#4a7fb0" }} /><SceneActor who="pr-3" at={[3.1, 1.1]} yaw={1.7} cheer look={{ topColor: "#c8674a" }} />
    <SceneActor who="rafa" role="manager" at={[1.95, 2.45]} yaw={0.1} act="talk" lookAt={[2.75, 2.55]} look={{ topColor: "#ffc845", hairStyle: "bob", hairColor: "#5b2f22", skin: "#cf9467", headset: true }} /><SceneActor who="player" role="manager" at={[2.75, 2.55]} yaw={2.8} act="listen" lookAt={[1.95, 2.45]} look={PLAYER_LOOK} />
    <Pendant x={1.6} y={2.2} z={1.8} tone="#ffc845" /><Pendant x={3.0} y={2.2} z={1.8} tone="#ffc845" />
    {Array.from({ length: 30 }, (_, i) => { const c = project(0.8 + ((i * 1.37) % 4), 1.4 + ((i * 0.83) % 3)); return <path key={i} d={`M${c.x.toFixed(1)} ${c.y.toFixed(1)}l4 1.6`} stroke={CARD[i % 4]} strokeWidth="2.4" />; })}
  </>;
}

// ---- M12 one desk, one day: today's page on the wall and colleagues around the attempt ----------------
export function DailySet({ day }: SetProps) {
  return <>
    <Room hour="dusk" floor="boards" wall="#c9566a" band="#7d2d44" left={[{ from: 3.8, to: 6.4 }]} />
    <OnWall a={1.25} z={2.16} len={2.4}><rect x="3" y="4" width="70" height="78" fill="#1d1b26" opacity=".28" /><rect width="70" height="78" fill="#fbfaf1" /><rect width="70" height="19" fill="#d9482e" /><path d="M14 -4v9M56 -4v9" stroke="#dfe5e2" strokeWidth="4" strokeLinecap="round" />
      <text x="35" y="62" textAnchor="middle" fill="#1a2b2a" style={{ font: "800 47px Gabarito, sans-serif" }}>{day ?? "?"}</text><path d="M70 78l-15 0q11-3 15-15z" fill="#d5dbcb" /></OnWall>
    <Dim color="#2a1030" amount={0.34} />
    <Person2 who="dy-1" at={[0.95, 3.0]} yaw={-0.3} act="clap" lookAt={[2.7, 2.8]} look={{ topColor: "#3f7f7a" }} /><Person2 who="dy-2" at={[1.2, 1.75]} yaw={0.6} act="think" lookAt={[2.6, 2.7]} />
    <Pool x={2.7} y={2.9} rx={150} ry={78} strength={0.8} />
    <Chair x={2.75} y={2.3} color="#d9482e" /><Person2 who="dy-star" at={[2.75, 2.35]} sit face="sw" typing look={{ headset: true, topColor: "#ffc845", hairStyle: "ponytail" }} /><FrontDesk x={2.3} y={2.67} len={1.4} front="#d9482e" screens={[0.94]}><IsoCylinder x={2.5} y={2.95} z={0.42} r={0.07} h={0.04} color="#ffc845" /><Mug x={2.68} y={3.05} /></FrontDesk>
    <Person2 who="dy-3" role="manager" at={[4.35, 1.95]} yaw={2.5} act="wait" lookAt={[2.8, 2.6]} />
    <Pendant x={2.8} y={2.8} z={1.8} tone="#ffc845" />
  </>;
}

// ---- M13 the whole company: racks, engineers and the wall that never sleeps ---------------------------
export function ClassicSet({ level }: SetProps) {
  return <>
    <Room floor="carpet" wall="#e6e2d3" band="#3a4a5c" />
    <g transform="matrix(1 .5 -1 .5 0 0)"><rect x="6" y="4" width="52" height="205" fill="url(#ms-raised)" stroke="#ffc845" strokeWidth="2.5" strokeDasharray="7 5" /></g>
    <WallScreen a={1.95} z={0.98} len={3.6} high={1.14} glass="#10303d">{[0, 1, 2, 3].map((i) => <g key={i} transform={`translate(${5 + i * 27.6} 7)`}><rect width="24" height="50" fill="#17495a" /><circle cx="5" cy="6" r="2.2" fill={i === 2 && level === "chaos" ? "#ff7a5c" : "#6df0b2"} /><g transform="translate(-2 12)"><Graph w={27} h={32} down={i === 2 && level !== "intern"} /></g></g>)}</WallScreen>
    {[0, 1, 2, 3, 4].map((i) => <Cabinet key={i} x={0.35} y={0.45 + i * 0.98} h={1.35} alarm={i === 2} />)}
    <Person2 who="cl-rack" role="technician" at={[1.55, 2.75]} yaw={Math.PI} act="diagnose" lookAt={[0.8, 2.7]} look={{ topColor: "#d9772e" }} />
    <BackDesk x={2.5} y={1.1} who="cl-1" seed={3} look={{ topColor: "#a84862" }} /><BackDesk x={3.9} y={1.1} who="cl-2" seed={8} act="phone" look={{ topColor: "#4a7fb0" }} />
    <Person2 who="cl-walk" role="manager" at={[2.2, 2.5]} route={[[5.2, 2.55], [2.3, 2.55]]} rest={2400} mug />
    <BackDesk x={2.5} y={2.95} who="cl-3" seed={14} screen={level === "chaos" ? "#ef4444" : "#10b981"} look={{ topColor: "#3f7f7a" }} /><BackDesk x={3.9} y={2.95} who="cl-4" seed={19} look={{ topColor: "#ffc845" }} />
  </>;
}

// ---- the Academy: a mentor, two newcomers and one thing to learn --------------------------------------
export function AcademySet({ lesson }: SetProps & { lesson: "triage" | "evidence" | "field" }) {
  return <>
    <Room floor="boards" wall="#e4ead9" band="#5f8a6a" left={[{ from: 0.9, to: 3.3 }, { from: 3.7, to: 6.1 }]} />
    <OnWall a={0.75} z={2.08} len={3.1}><rect x="-2.5" y="-2.5" width="104" height="67" fill="#8a5a3c" /><rect width="99" height="62" fill={lesson === "evidence" ? "#24413f" : "#fbfaf1"} />
      {lesson === "triage" && ["#d9482e", "#ffc845", "#8ddcae"].map((c, i) => <g key={c} transform={`translate(${7 + i * 30} 8)`}><rect width="25" height="8" fill={c} />{Array.from({ length: 3 - i }, (_, k) => <rect key={k} y={12 + k * 12} width="25" height="9" fill="#dfe5da" />)}</g>)}
      {lesson === "evidence" && <><g stroke="#f3f4ea" strokeWidth="1.5" fill="none"><circle cx="50" cy="31" r="10" />{[[14, 14], [14, 48], [86, 14], [86, 48]].map(([x, y]) => <g key={`${x}${y}`}><rect x={x - 9} y={y - 6} width="18" height="12" /><path d={`M${x + (x < 50 ? 9 : -9)} ${y}L${x < 50 ? 42 : 58} ${y < 31 ? 26 : 36}`} strokeDasharray="3 2" /></g>)}</g><path d="M46 31h8M50 27v8" stroke="#ffc845" strokeWidth="2" /></>}
      {lesson === "field" && <g stroke="#24413f" strokeWidth="1.6" fill="none"><rect x="10" y="18" width="30" height="22" /><path d="M15 40v8h20v-8M15 18v-6h20v6" /><path d="M46 29h14m-5-5l5 5l-5 5" stroke="#d9482e" /><rect x="66" y="16" width="24" height="26" fill="#ffc845" fillOpacity=".5" /><path d="M71 24h14M71 31h9" /></g>}</OnWall>
    <Person2 who="ac-mentor" role="manager" at={[3.75, 0.95]} yaw={1.8} act="present" lookAt={[2.2, 3]} look={{ topColor: "#2f6d65", skin: "#7a4a2b", eyewear: "round" }} />
    <Bookshelf x={4.6} y={0.1} len={1.3} h={1.25} /><OfficePlant x={0.5} y={4.3} kind="fiddle" />
    <Chair x={1.5} y={1.7} color="#5f8a6a" /><Person2 who={`ac-a-${lesson}`} at={[1.5, 1.75]} sit yaw={1.1} act="listen" lookAt={[3.6, 1]} look={{ headset: false, topColor: "#ffc845" }} /><FrontDesk x={1.0} y={2.08} len={1.2} front="#5f8a6a" screens={[]} laptop={0.75}><Paper x={1.12} y={2.3} w={0.26} /></FrontDesk>
    <Chair x={3.0} y={2.3} color="#5f8a6a" /><Person2 who={`ac-b-${lesson}`} at={[3.0, 2.35]} sit yaw={1.3} gestures={["chin", "tidy"]} lookAt={[3.7, 1]} look={{ headset: false, topColor: "#8a4f7d" }} /><FrontDesk x={2.5} y={2.68} len={1.2} front="#5f8a6a" screens={[]} laptop={0.75}>{lesson === "field" ? <Case x={2.55} y={2.78} z={0.42} open /> : <><Paper x={2.62} y={2.9} w={0.26} color="#ffe39a" /><Mug x={3.05} y={3.05} /></>}</FrontDesk>
  </>;
}
