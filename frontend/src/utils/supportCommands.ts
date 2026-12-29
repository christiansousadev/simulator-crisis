// THE SINGLE CLIENT PATH FOR SUPPORT DECISIONS. Every decision is an envelope to
// POST /api/support/commands carrying the revision the screen was showing; the server validates,
// applies and returns the new projection. Nothing is decided here and old decisions are never
// re-sent automatically after a conflict (B01) -- the screen is refreshed and the player decides again.

import { TRANSLATIONS } from "../i18n/translations";
import { ApiError, api } from "../services/api";
import { useGameStore } from "../store/useGameStore";
import { useSupportStore } from "../store/useSupportStore";
import type { SupportAction, SupportState } from "../types/support";
import { isStaleSupport } from "./supportRevision";

export { isStaleSupport };

export function newCommandId(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function applySupportProjection(next: SupportState): void {
  useGameStore.setState((s) => {
    if (s.telemetry.support?.run_id !== next.run_id || isStaleSupport(s.telemetry.support, next)) return s;
    return { telemetry: { ...s.telemetry, support: next, game_mode: "support" } };
  });
}

export function supportErrorMessage(err: unknown): string {
  const t = TRANSLATIONS[useGameStore.getState().language].support;
  if (err instanceof ApiError) {
    if (err.code && err.code in t.errors) return t.errors[err.code];
    return t.errors.generic;
  }
  return t.errors.network;
}

export async function refreshState(): Promise<void> {
  const active = useGameStore.getState().telemetry.support?.run_id;
  try {
    const fresh = await api.getState();
    const game = useGameStore.getState();
    if (game.telemetry.support?.run_id === active) game.setTelemetry(fresh);
  } catch {
    // the socket will reconcile when the backend is back
  }
}

// decisions are serialized: the second one is sent with the revision the first one produced
let chain: Promise<unknown> = Promise.resolve();

export function sendSupportCommand(action: SupportAction, payload: Record<string, unknown>): Promise<boolean> {
  // Ticket and agent IDs are reused in every game. Never re-target a queued
  // decision or its late response to a different session.
  const intendedRun = useGameStore.getState().telemetry.support?.run_id;
  const run = async (): Promise<boolean> => {
    const game = useGameStore.getState();
    const support = game.telemetry.support;
    if (!support || support.run_id !== intendedRun) return false;
    if (!game.connected) {
      game.pushFloatingText(TRANSLATIONS[game.language].support.errors.network, "danger");
      return false;
    }
    const ui = useSupportStore.getState();
    ui.beginSend();
    try {
      const response = await api.supportCommand({
        command_id: newCommandId(),
        run_id: support.run_id,
        expected_revision: support.revision,
        action,
        payload,
      });
      if (useGameStore.getState().telemetry.support?.run_id !== intendedRun || response.support.run_id !== intendedRun) return false;
      applySupportProjection(response.support);
      return true;
    } catch (err) {
      if (useGameStore.getState().telemetry.support?.run_id !== intendedRun) return false;
      useGameStore.getState().pushFloatingText(supportErrorMessage(err), "danger");
      if (err instanceof ApiError && (err.code === "stale_revision" || err.code === "run_not_active" || err.code === "run_finished")) {
        await refreshState();
      }
      return false;
    } finally {
      useSupportStore.getState().endSend();
    }
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}

// a short sequence of decisions (e.g. assign -> start); stops at the first refusal
export async function sendSupportSequence(steps: Array<[SupportAction, Record<string, unknown>]>): Promise<boolean> {
  const intendedRun = useGameStore.getState().telemetry.support?.run_id;
  for (const [action, payload] of steps) {
    if (useGameStore.getState().telemetry.support?.run_id !== intendedRun) return false;
    if (!(await sendSupportCommand(action, payload))) return false;
  }
  return true;
}
