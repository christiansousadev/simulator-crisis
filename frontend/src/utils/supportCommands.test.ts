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
});
