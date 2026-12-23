import { beforeEach, describe, expect, it, vi } from "vitest";

const { supportCommand, getState } = vi.hoisted(() => ({ supportCommand: vi.fn(), getState: vi.fn() }));
vi.mock("../services/api", async () => {
  const actual = await vi.importActual<typeof import("../services/api")>("../services/api");
  return { ...actual, api: { ...actual.api, supportCommand, getState } };
});

import { ApiError } from "../services/api";
import { useGameStore } from "../store/useGameStore";
import { useSupportStore } from "../store/useSupportStore";
import { sendSupportCommand, sendSupportSequence, supportErrorMessage } from "./supportCommands";

const base = { run_id: "a".repeat(32), revision: 4, tick: 3 };

beforeEach(() => {
  supportCommand.mockReset();
  getState.mockReset();
  useGameStore.setState((s) => ({ connected: true, telemetry: { ...s.telemetry, support: base as never } }));
});

describe("support decisions", () => {
  it("sends the revision the screen shows and applies the returned projection", async () => {
    supportCommand.mockResolvedValue({ receipt: { revision: 5 }, support: { ...base, revision: 5 } });
    expect(await sendSupportCommand("triage_ticket", { ticket_id: "T-001", category_id: "printing", priority: "P4" })).toBe(true);
    const envelope = supportCommand.mock.calls[0][0];
    expect(envelope).toMatchObject({ run_id: base.run_id, expected_revision: 4, action: "triage_ticket" });
    expect(envelope.command_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(useGameStore.getState().telemetry.support?.revision).toBe(5);
    expect(useSupportStore.getState().sending).toBe(0);
  });

  it("serializes a sequence and stops at the first refusal, refreshing after a conflict", async () => {
    const conflict = new ApiError("stale_revision", 409);
    conflict.code = "stale_revision";
    supportCommand.mockRejectedValueOnce(conflict);
    getState.mockResolvedValue({ ...useGameStore.getState().telemetry, support: { ...base, revision: 9 } });
    expect(await sendSupportSequence([["assign_ticket", { ticket_id: "T-001", agent_id: "A-01" }], ["start_work", { ticket_id: "T-001" }]])).toBe(false);
    expect(supportCommand).toHaveBeenCalledTimes(1);
    expect(getState).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().telemetry.support?.revision).toBe(9);
  });

  it("never sends while disconnected and localizes errors", async () => {
    useGameStore.setState({ connected: false });
    expect(await sendSupportCommand("publish_update", { ticket_id: "T-001", template_id: "acknowledge" })).toBe(false);
    expect(supportCommand).not.toHaveBeenCalled();
    const err = new ApiError("tier_too_low", 409);
    err.code = "tier_too_low";
    expect(supportErrorMessage(err)).toBe("That person doesn't have the required level.");
    expect(supportErrorMessage(new TypeError("fetch failed"))).toMatch(/No connection/);
  });

  it("does not roll back an accepted decision on an older socket frame, but allows a slot restore", () => {
    const game = useGameStore.getState();
    game.setTelemetry({ ...game.telemetry, support: { ...base, revision: 3, tick: 5 } as never });
    expect(useGameStore.getState().telemetry.support).toEqual(base);
    game.setTelemetry({ ...game.telemetry, support: { ...base, revision: 5, tick: 1 } as never });
    expect(useGameStore.getState().telemetry.support).toMatchObject({ revision: 5, tick: 1 });
  });

  it.each(["classic", "support"])("drops in-flight and queued decisions after switching to %s", async (mode) => {
    let finish!: () => void;
    supportCommand.mockReturnValueOnce(new Promise((resolve) => {
      finish = () => resolve({ support: { ...base, revision: 5 } });
    }));
    const first = sendSupportCommand("assign_ticket", { ticket_id: "T-001", agent_id: "A-01" });
    const second = sendSupportCommand("start_work", { ticket_id: "T-001" });
    await vi.waitFor(() => expect(supportCommand).toHaveBeenCalledOnce());
    const replacement = mode === "classic" ? null : { ...base, run_id: "b".repeat(32) };
    useGameStore.setState((s) => ({ telemetry: { ...s.telemetry, support: replacement as never } }));
    finish();
    expect(await Promise.all([first, second])).toEqual([false, false]);
    expect(supportCommand).toHaveBeenCalledOnce();
    expect(useGameStore.getState().telemetry.support).toEqual(replacement);
    expect(useSupportStore.getState().sending).toBe(0);
  });
});
