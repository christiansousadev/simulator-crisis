import { describe, expect, it } from "vitest";
import { DESK_ORDER } from "./officeGeometry";
import { NODE, OFFICE_GRAPH, findPath, rackStandNodeId, seatFrontNodeId, seatNodeId } from "./waypointGraph";
import { supportEngineerInputs } from "./supportRoster";
import type { SupportState } from "../../types/support";

// M03: every field destination the server can name is reachable from every support desk and from
// the logical base, through corridors and the server-room door (never through walls or furniture)
const DESTINATIONS = ["reception-front", ...DESK_ORDER.map((s) => seatFrontNodeId(s)), ...DESK_ORDER.map((s) => rackStandNodeId(s))];
const ORIGINS = [NODE.hallBay, ...DESK_ORDER.map((s) => seatNodeId(s))];

describe("field support routes", () => {
  it("connects every origin to every destination", () => {
    for (const from of ORIGINS) {
      for (const to of DESTINATIONS) {
        expect(OFFICE_GRAPH.nodes.has(to), to).toBe(true);
        const path = findPath(OFFICE_GRAPH, from, to);
        expect(path.length, `${from} -> ${to}`).toBeGreaterThan(0);
        expect(path[path.length - 1].id).toBe(to);
      }
    }
  });

  it("puts a visiting technician at the real destination, with the toolkit and the phase gesture", () => {
    const visit = {
      visit_id: "V-001", ticket_id: "T-003", agent_id: "A-02", part_id: "network_cable", destination: rackStandNodeId("srv-payment"),
      location: "rack", phase: "repair", depart_tick: 0, arrive_tick: 3, inspect_end: 4, return_end: null, frees_at: 8, travel: 3,
      outcome: null, recalled: false,
    } as const;
    const support = {
      tick: 5, events: [], tickets: [], metrics: { backlog: { overdue: 0 } },
      agents: [
        { agent_id: "A-01", tier: "N1", energy: 90, seat: 0, ticket_id: null, task: null, visit: null },
        { agent_id: "A-02", tier: "N2", energy: 90, seat: 1, ticket_id: null, task: { task_id: "K-1", kind: "visit", start_tick: 0, end_tick: 11 }, visit },
      ],
    } as unknown as SupportState;
    const [desk, onSite] = supportEngineerInputs(support, true);
    expect(desk.baseline.place).toBe("desk");
    expect(onSite.baseline).toMatchObject({ nodeId: rackStandNodeId("srv-payment"), place: "server" });
    expect(onSite.duty).toMatchObject({ fieldKit: true, activity: "diagnose", hurry: true });
    const back = supportEngineerInputs({ ...support, agents: [support.agents[0], { ...support.agents[1], visit: { ...visit, phase: "return" } }] } as SupportState);
    expect(back[1].baseline.nodeId).toBe(seatNodeId("srv-payment"));
    expect(back[1].duty).toMatchObject({ fieldKit: true, typing: true });
  });
});
