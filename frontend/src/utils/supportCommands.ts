// THE SINGLE CLIENT PATH FOR SUPPORT DECISIONS. Every decision is an envelope to
// POST /api/support/commands carrying the revision the screen was showing; the server validates,
// applies and returns the new projection. Nothing is decided here and old decisions are never
// re-sent automatically after a conflict (B01) -- the screen is refreshed and the player decides again.

import { TRANSLATIONS } from "../i18n/translations";
import { ApiError, api } from "../services/api";
import { useGameStore } from "../store/useGameStore";
import { useSupportStore } from "../store/useSupportStore";
import type { SupportAction, SupportState } from "../types/support";

export function newCommandId(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// A FRAME IS STALE WHEN IT BELONGS TO THE SAME RUN BUT IS OLDER THAN WHAT THE SCREEN ALREADY SHOWS
export function isStaleSupport(current: SupportState | null | undefined, next: SupportState | null | undefined): boolean {
  if (!current || !next || current.run_id !== next.run_id) return false;
  return next.revision < current.revision || (next.revision === current.revision && next.tick < current.tick);
}

export function applySupportProjection(next: SupportState): void {
  useGameStore.setState((s) => {
    if (isStaleSupport(s.telemetry.support, next)) return {};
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
  try {
    useGameStore.getState().setTelemetry(await api.getState());
  } catch {
    // the socket will reconcile when the backend is back
  }
}

// decisions are serialized: the second one is sent with the revision the first one produced
let chain: Promise<unknown> = Promise.resolve();

export function sendSupportCommand(action: SupportAction, payload: Record<string, unknown>): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    const game = useGameStore.getState();
    const support = game.telemetry.support;
    if (!support) return false;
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
      applySupportProjection(response.support);
      return true;
    } catch (err) {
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
  for (const [action, payload] of steps) {
    if (!(await sendSupportCommand(action, payload))) return false;
  }
  return true;
}
