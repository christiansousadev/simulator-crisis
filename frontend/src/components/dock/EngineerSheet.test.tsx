import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHARACTER_SHEET_STRINGS } from "../../i18n/characterSheetStrings";
import { useGameStore } from "../../store/useGameStore";
import type { AuditLogEntry, Engineer, Incident } from "../../types/game";
import {
  FOCUS_ACTOR_EVENT,
  LOCATE_ACTOR_EVENT,
  registerActor,
  setFollowedActor,
  STOP_FOLLOW_EVENT,
} from "../office/characters/actorRegistry";
import { useRosterStage } from "../office/rosterStage";
import EngineerRosterPanel from "./EngineerRosterPanel";
import EngineerSheet from "./EngineerSheet";
import { activityOf, incidentHistoryOf, locationOf, progressOf, recordOf } from "./engineerSheetModel";

vi.mock("../../services/api", () => ({
  api: { hireEngineer: vi.fn(), rotateShift: vi.fn() },
}));
vi.mock("../../utils/sound", () => ({
  playCashSound: vi.fn(),
  playClickSound: vi.fn(),
  playErrorSound: vi.fn(),
}));

const engineer = (over: Partial<Engineer> = {}): Engineer => ({
  id: "eng-1",
  session_id: "s",
  name: "Ada Lovelace",
  assigned_service_id: "srv-auth",
  core_competency: "auth",
  stress_index: 20,
  stamina: 80,
  on_call_status: "on_duty",
  hired_at_tick: 2,
  xp: 3,
  level: 2,
  xp_to_next: 2,
  ...over,
});

const incident = (over: Partial<Incident> = {}): Incident => ({
  id: "inc-1",
  session_id: "s",
  service_id: "srv-auth",
  severity: "P2_HIGH",
  title: "Login latency spike",
  root_cause: null,
  mtta_seconds: 12,
  mttr_seconds: 40,
  status: "active",
  created_tick: 5,
  acknowledged_tick: null,
  resolved_tick: null,
  triage_solved: false,
  ...over,
});

const audit = (over: Partial<AuditLogEntry>): AuditLogEntry => ({
  id: `a-${Math.random()}`,
  session_id: "s",
  timestamp: "",
  tick: 1,
  event_type: "ENGINEER_HIRED",
  actor: "VP_OF_INFRA",
  details: { engineer_id: "eng-1" },
  compliance_flag: true,
  ...over,
});

function seed(opts: { engineers?: Engineer[]; incidents?: Incident[]; audits?: AuditLogEntry[]; resolved?: Incident[]; language?: "en" | "pt-BR" | "es" } = {}) {
  useGameStore.setState({
    language: opts.language ?? "en",
    resolvedHistory: opts.resolved ?? [],
    telemetry: {
      ...useGameStore.getState().telemetry,
      tick: 10,
      engineers: opts.engineers ?? [engineer()],
      active_incidents: opts.incidents ?? [],
      recent_audits: opts.audits ?? [],
    },
  });
}

let unregister: (() => void) | null = null;
const putOnFloor = (id = "eng-1") => {
  unregister = registerActor({ id, label: "x", role: "engineer", position: () => ({ x: 0, y: 0, z: 0 }) });
};

beforeEach(() => {
  useRosterStage.setState({ walkers: [] });
  setFollowedActor(null);
});
afterEach(() => {
  cleanup();
  unregister?.();
  unregister = null;
  setFollowedActor(null);
});

describe("EngineerSheet", () => {
  it("opens from the roster card portrait and shows the engineer's telemetry", async () => {
    seed();
    render(<EngineerRosterPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Open Ada Lovelace's character sheet" }));

    const dialog = await screen.findByRole("dialog", { name: "Character sheet: Ada Lovelace" });
    const d = within(dialog);
    expect(d.getByTestId("sheet-name")).toHaveTextContent("Ada Lovelace");
    expect(d.getByTestId("sheet-role")).toHaveTextContent("Identity & Auth");
    expect(d.getByTestId("sheet-shift")).toHaveTextContent("On Duty");
    expect(d.getByRole("progressbar", { name: "Energy" })).toHaveAttribute("aria-valuenow", "80");
    expect(d.getByRole("progressbar", { name: "Stress" })).toHaveAttribute("aria-valuenow", "20");
    expect(d.getByTestId("sheet-xp")).toHaveTextContent("3 / 5 XP");
    expect(d.getByTestId("sheet-xp")).toHaveTextContent("2 XP to level 3");
    expect(d.getByRole("progressbar", { name: "Experience" })).toHaveAttribute("aria-valuenow", "60");
    expect(d.getByTestId("sheet-mood")).toHaveTextContent("Steady");
    expect(d.getByTestId("sheet-activity")).toHaveTextContent("Monitoring");
    expect(d.getByTestId("sheet-location")).toHaveTextContent("Desk");
    expect(d.getByTestId("sheet-assignment")).toHaveTextContent("Specialist match");
    expect(d.getByTestId("sheet-joined")).toHaveTextContent("8 h on the team");
  });

  it("locate and follow dispatch the actor-registry camera events", () => {
    seed();
    putOnFloor();
    const locate = vi.fn();
    const focus = vi.fn();
    window.addEventListener(LOCATE_ACTOR_EVENT, locate);
    window.addEventListener(FOCUS_ACTOR_EVENT, focus);
    render(<EngineerSheet engineerId="eng-1" onClose={() => {}} />);

    fireEvent.click(screen.getByTestId("sheet-locate"));
    fireEvent.click(screen.getByTestId("sheet-follow"));
    expect((locate.mock.calls[0][0] as CustomEvent).detail).toEqual({ id: "eng-1" });
    expect((focus.mock.calls[0][0] as CustomEvent).detail).toEqual({ id: "eng-1" });
    expect(screen.queryByTestId("sheet-camera-reason")).toBeNull();
    window.removeEventListener(LOCATE_ACTOR_EVENT, locate);
    window.removeEventListener(FOCUS_ACTOR_EVENT, focus);
  });

  it("disables the camera buttons with a reason when the person is not on the office floor", () => {
    seed();
    render(<EngineerSheet engineerId="eng-1" onClose={() => {}} />);
    const locate = screen.getByTestId("sheet-locate");
    expect(locate).toBeDisabled();
    expect(screen.getByTestId("sheet-follow")).toBeDisabled();
    const reason = screen.getByTestId("sheet-camera-reason");
    expect(reason).toHaveTextContent("Switch to the office view");
    expect(locate).toHaveAttribute("aria-describedby", reason.id);
  });

  it("shows the following state and stops following", () => {
    seed();
    putOnFloor();
    const stop = vi.fn();
    window.addEventListener(STOP_FOLLOW_EVENT, stop);
    render(<EngineerSheet engineerId="eng-1" onClose={() => {}} />);
    expect(screen.queryByTestId("sheet-following-chip")).toBeNull();

    act(() => setFollowedActor("eng-1"));
    expect(screen.getByTestId("sheet-following-chip")).toHaveTextContent("Following");
    expect(screen.queryByTestId("sheet-follow")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Stop following" }));
    expect(stop).toHaveBeenCalledTimes(1);

    act(() => setFollowedActor(null));
    expect(screen.getByTestId("sheet-follow")).toBeInTheDocument();
    window.removeEventListener(STOP_FOLLOW_EVENT, stop);
  });

  it("marks the followed engineer on the roster card", () => {
    seed();
    render(<EngineerRosterPanel />);
    expect(screen.queryByTestId("engineer-following")).toBeNull();
    act(() => setFollowedActor("eng-1"));
    expect(screen.getByTestId("engineer-following")).toHaveTextContent("Following");
  });

  it("says what is missing instead of inventing it", () => {
    seed({ engineers: [engineer({ level: undefined, xp: undefined, xp_to_next: undefined, assigned_service_id: null })] });
    render(<EngineerSheet engineerId="eng-1" onClose={() => {}} />);
    expect(screen.getByTestId("sheet-xp")).toHaveTextContent("No progression data");
    expect(screen.getByTestId("sheet-history-empty")).toHaveTextContent("Not covering a service");
    expect(screen.getByTestId("sheet-record-empty")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-assignment")).toHaveTextContent("Reserve, no service");
    expect(screen.getByTestId("sheet-activity")).toHaveTextContent("On standby");
  });

  it("lists incidents on their service and the ledgered events for this engineer", () => {
    seed({
      incidents: [incident({ status: "acknowledged" }), incident({ id: "other", service_id: "srv-payment", title: "Not theirs" })],
      resolved: [incident({ id: "old", title: "Token cache miss", status: "resolved", resolved_tick: 4 })],
      audits: [
        audit({ tick: 2 }),
        audit({ tick: 6, event_type: "ENGINEER_LEVELED_UP", details: { engineer_id: "eng-1", level: 2, xp: 2 } }),
        audit({ tick: 7, event_type: "SHIFT_ROTATED", details: { engineer_id: "someone-else", new_status: "resting" } }),
      ],
    });
    render(<EngineerSheet engineerId="eng-1" onClose={() => {}} />);
    const history = screen.getByTestId("sheet-history");
    expect(within(history).getAllByRole("listitem")).toHaveLength(2);
    expect(history).toHaveTextContent("Login latency spike");
    expect(history).toHaveTextContent("Token cache miss");
    expect(history).not.toHaveTextContent("Not theirs");
    expect(screen.getByTestId("sheet-activity")).toHaveTextContent("Working the incident “Login latency spike”");
    expect(screen.getByTestId("sheet-location")).toHaveTextContent("Server room");
    const record = screen.getByTestId("sheet-record");
    expect(within(record).getAllByRole("listitem")).toHaveLength(2);
    expect(record).toHaveTextContent("Reached level 2");
    expect(record).toHaveTextContent("Hired");
  });

  it("prefers the live office walker for the location", () => {
    seed();
    useRosterStage.setState({
      walkers: [{ id: "eng-1", nodeId: "n", x: 0, y: 0, z: 0, hopMs: 0, facing: "left", heading: "se", easing: "linear", seated: false, band: "w0", place: "entering", destination: "desk", mug: false }],
    } as never);
    render(<EngineerSheet engineerId="eng-1" onClose={() => {}} />);
    expect(screen.getByTestId("sheet-location")).toHaveTextContent("Arriving at reception · Walking to: At their desk");
  });

  it("closes on Escape", async () => {
    seed();
    const onClose = vi.fn();
    render(<EngineerSheet engineerId="eng-1" onClose={onClose} />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("explains when the engineer has left the roster", () => {
    seed({ engineers: [] });
    render(<EngineerSheet engineerId="eng-1" onClose={() => {}} />);
    expect(screen.getByRole("status")).toHaveTextContent("no longer on the roster");
  });

  it.each([
    ["pt-BR", "Ficha do personagem: Ada Lovelace", "Localizar no escritório", "Acompanhar"],
    ["es", "Ficha del personaje: Ada Lovelace", "Ubicar en la oficina", "Seguir"],
  ] as const)("renders in %s", async (language, title, locate, follow) => {
    seed({ language });
    putOnFloor();
    render(<EngineerSheet engineerId="eng-1" onClose={() => {}} />);
    await waitFor(() => expect(screen.getByRole("dialog", { name: title })).toBeInTheDocument());
    expect(screen.getByTestId("sheet-locate")).toHaveTextContent(locate);
    expect(screen.getByTestId("sheet-follow")).toHaveTextContent(follow);
  });

  it("keeps the three languages complete", () => {
    const keys = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v).map((c) => `${k}.${c}`) : [k])).sort();
    const en = keys(CHARACTER_SHEET_STRINGS.en);
    expect(keys(CHARACTER_SHEET_STRINGS["pt-BR"])).toEqual(en);
    expect(keys(CHARACTER_SHEET_STRINGS.es)).toEqual(en);
  });
});

describe("roster rotate reason", () => {
  it("disables return-to-duty below the stamina floor and says why", () => {
    seed({ engineers: [engineer({ on_call_status: "resting", stamina: 30 })] });
    render(<EngineerRosterPanel />);
    const rotate = screen.getByRole("button", { name: /Resting/ });
    expect(rotate).toBeDisabled();
    expect(screen.getByTestId("rotate-reason")).toHaveTextContent("Stamina too low to return to duty");
    expect(rotate).toHaveAttribute("aria-describedby", screen.getByTestId("rotate-reason").id);
  });

  it("keeps sending an on-duty engineer to rest regardless of stamina", () => {
    seed({ engineers: [engineer({ stamina: 10 })] });
    render(<EngineerRosterPanel />);
    expect(screen.getByRole("button", { name: /On Duty/ })).toBeEnabled();
    expect(screen.queryByTestId("rotate-reason")).toBeNull();
  });
});

describe("engineerSheetModel", () => {
  it("derives XP progress without the backend thresholds", () => {
    expect(progressOf({ level: 2, xp: 3, xp_to_next: 2 })).toMatchObject({ ratio: 0.6, toNext: 2 });
    expect(progressOf({ level: 5, xp: 20, xp_to_next: null })).toMatchObject({ ratio: 1, toNext: null });
    expect(progressOf({})).toBeNull();
  });

  it("maps duty and incidents to an activity", () => {
    expect(activityOf(engineer({ on_call_status: "off_duty" }), [])).toEqual({ kind: "off_shift" });
    expect(activityOf(engineer({ on_call_status: "resting" }), [])).toEqual({ kind: "resting" });
    expect(activityOf(engineer(), [incident()])).toEqual({ kind: "alarm", serviceId: "srv-auth" });
  });

  it("puts resting staff in the lounge, per the office plan", () => {
    const e = engineer({ on_call_status: "resting" });
    expect(locationOf(e, [e], [])?.place).toBe("lounge");
  });

  it("caps the history and ignores other services", () => {
    const many = Array.from({ length: 10 }, (_, i) => incident({ id: `r${i}`, status: "resolved" }));
    expect(incidentHistoryOf(engineer(), [], many)).toHaveLength(6);
    expect(incidentHistoryOf(engineer({ assigned_service_id: null }), [incident()], many)).toEqual([]);
  });

  it("orders the record newest first and skips malformed rows", () => {
    const rows = recordOf("eng-1", [
      audit({ tick: 1 }),
      audit({ tick: 3, event_type: "SHIFT_ROTATED", details: { engineer_id: "eng-1", new_status: "resting" } }),
      audit({ tick: 4, event_type: "SHIFT_ROTATED", details: { engineer_id: "eng-1", new_status: "bogus" } }),
    ]);
    expect(rows.map((r) => r.kind)).toEqual(["rotated", "hired"]);
  });
});
