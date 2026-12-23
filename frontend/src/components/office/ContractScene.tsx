import { useEffect, useState } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import type { ManagementContract, ManagementModeState } from "../../types/support";
import { project } from "./isoMath";
import { COUNTER_TOP_Z } from "./officeGeometry";
import OfficeWorker from "./OfficeWorker";
import { hopDurationMs, NODE, OFFICE_GRAPH } from "./waypointGraph";
import "./officeLife.css";

// The portfolio is authoritative, even when the short public event history has rolled over.
// Only the actor's footsteps and gestures run on wall time. A proposal alone never starts a visit.
function useCompany() {
  return useGameStore(({ telemetry: { support } }) =>
    support?.mode_id === "managed_services" && support.phase !== "finished" ? support : null
  );
}

const DOOR = OFFICE_GRAPH.nodes.get(NODE.entrance)!;
const FRONT = OFFICE_GRAPH.nodes.get(NODE.receptionFront)!;
const DESK = { x: FRONT.x, y: FRONT.y - 0.48 };
const WALK = hopDurationMs(DOOR, DESK);
const STEPS = [
  ["enter", 90], ["approach", WALK], ["greet", 770], ["sign", 1300],
  ["thanks", 770], ["exit", WALK + 200], ["done", 0],
] as const;

type Location = { originX: number; originY: number };

// A two-line speech balloon placed above the actors, using the office's signal colours.
function ContractLabel({ x, y, client, caption, tone }: {
  x: number; y: number; client: string; caption: string; tone: string;
}) {
  const width = Math.max(68, Math.max(client.length, caption.length) * 4.6 + 14);
  return (
    <g transform={`translate(${x} ${y})`} pointerEvents="none" textAnchor="middle" fontSize={7.5} fontWeight={700}>
      <rect x={-width / 2} y={-25} width={width} height={24} rx={4} fill="#171b2a" stroke={tone} />
      <path d="M-4 -1L0 3L4 -1" fill={tone} />
      <text y={-15} fill="#f6f3ec">{client}</text>
      <text y={-5} fill={tone}>{caption}</text>
    </g>
  );
}

function Signing({ contract, originX, originY, fresh }: Location & { contract: ManagementContract; fresh: boolean }) {
  const reduced = useReducedMotion();
  const m = useTranslation().support.management;
  // Restoring a later tick keeps the pending contract, without replaying the visitor's arrival.
  const [index, setIndex] = useState(() => fresh && !reduced ? 0 : STEPS.length - 1);
  const [step, delay] = STEPS[index];
  useEffect(() => {
    if (reduced || !delay) return;
    const timer = setTimeout(() => setIndex((i) => i + 1), delay);
    return () => clearTimeout(timer);
  }, [delay, index, reduced]);

  const phase = reduced ? "signed" : step;
  if (phase === "done") return null;
  const leaving = phase === "exit";
  const travelling = phase === "approach" || leaving;
  const position = phase === "enter" || leaving ? DOOR : DESK;
  const counter = { x: originX + 0.79, y: originY + 0.5 };
  const paper = project(counter.x, counter.y, COUNTER_TOP_Z + 0.02);
  const customer = project(DESK.x, DESK.y);
  const client = m.client[contract.client_id] ?? contract.client_id;
  const caption = m.starts(contract.start_shift);
  return (
    <g data-testid="contract-visit" data-client={contract.client_id} data-step={phase}>
      <OfficeWorker
        actor="contract-visitor" role="visitor" seedKey={contract.client_id} shirtColor="#147e79"
        name={client} workerStatusText={caption} task={`contract-${phase}`}
        x={position.x} y={position.y} transitionMs={travelling ? WALK : 0}
        heading={leaving ? "sw" : "ne"} lookAt={leaving ? undefined : counter}
        activity={phase === "greet" ? "greet" : phase === "thanks" || reduced ? "listen" : undefined}
        leaning={phase === "sign"} mood={phase === "thanks" ? "happy" : "idle"}
        fadeIn={!reduced} gestures={[]}
      />
      {phase !== "enter" && phase !== "approach" && (
        <g transform={`translate(${paper.x} ${paper.y}) matrix(1 .5 -1 .5 0 0)`} pointerEvents="none">
          <rect x={-7} y={-6} width={14} height={12} rx={1} fill="#fff9e7" stroke="#624937" strokeWidth={0.6} />
          <path d="M-5 -3H3 M-5 -1H1" stroke="#728397" strokeWidth={0.9} />
          {phase !== "greet" && <path d="M-5 3Q-1 -2 -2 3T1 2Q2 5 5 2" fill="none" stroke="#136b85" strokeWidth={1.2}
            pathLength={1} className={phase === "sign" ? "ol-contract-ink" : undefined} />}
        </g>
      )}
      {!leaving && <ContractLabel x={customer.x} y={customer.y - 69} client={client} caption={caption} tone="#7debd1" />}
    </g>
  );
}

export function ContractVisit(props: Location) {
  const support = useCompany();
  if (!support) return null;
  const state = support.mode_state as unknown as ManagementModeState;
  const contract = state.contracts?.find((c) => c.status === "pending" && c.start_shift === state.shift + 1);
  if (!contract) return null;
  const fresh = support.events.some((e) => e.kind === "contract_signed" && e.data?.contract === contract.contract_id
    && e.tick >= support.tick - 1);
  return <Signing key={`${support.run_id}:${contract.contract_id}`} contract={contract} fresh={fresh} {...props} />;
}

// The executive already standing by the display takes the call. Keep it visible for the first
// ticks after the summary closes, when the office is back in focus. Prefer a cancellation if
// several reviews require attention. The summary lists every affected customer.
export function BoardroomContact({ x, y }: { x: number; y: number }) {
  const support = useCompany();
  const m = useTranslation().support.management;
  const state = support?.mode_state as unknown as ManagementModeState | undefined;
  const review = state?.phase === "summary" ? state.shift : (support?.shift_tick ?? 99) < 4 ? (state?.shift ?? 1) - 1 : 0;
  const contracts = review > 0 ? state?.contracts : undefined;
  const call = contracts?.find((c) => c.status === "cancelled" && c.ended_shift === review)
    ?? contracts?.find((c) => c.status === "at_risk");
  const client = call ? m.client[call.client_id] ?? call.client_id : undefined;
  const point = project(x, y);
  return (
    <g data-testid={call ? "contract-call" : undefined} data-client={call?.client_id} data-status={call?.status}>
      <OfficeWorker x={x} y={y} shirtColor="#111827" hairColor="#1c1917" role="executive" mood="idle"
        activity={call ? "phone" : undefined} task={call ? "contract-call" : undefined}
        workerStatusText={call ? `${client} · ${m.contractStatus[call.status]}` : undefined} />
      {call && client && <ContractLabel x={point.x} y={point.y - 68} client={client}
        caption={m.contractStatus[call.status]} tone={call.status === "cancelled" ? "#fca5a5" : "#fcd578"} />}
    </g>
  );
}
