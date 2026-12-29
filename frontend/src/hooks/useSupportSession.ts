import { useEffect, useRef } from "react";
import { TRANSLATIONS } from "../i18n/translations";
import { api } from "../services/api";
import { useGameStore } from "../store/useGameStore";
import { useSupportStore } from "../store/useSupportStore";
import type { SupportEvent } from "../types/support";
import {
  playDefeatSting,
  playErrorSound,
  playIncidentChirp,
  playKeyboardClatter,
  playRestoredChime,
  playVictoryFanfare,
} from "../utils/sound";

// SESSION-LEVEL BEHAVIOUR OF A SUPPORT GAME (B01/B03/B05):
// - hiding the tab asks the server to pause the active game (it never resumes on its own);
// - each new public event is voiced once (sound + one screen-reader announcement); a reconnect, a
//   restored slot or a new game starts from the current sequence, so old sounds never replay.
export function useSupportSession(): string {
  const runId = useGameStore((s) => s.telemetry.support?.run_id ?? null);
  const events = useGameStore((s) => s.telemetry.support?.events);
  const phase = useGameStore((s) => s.telemetry.support?.phase);
  const outcome = useGameStore((s) => s.telemetry.support?.result?.outcome);
  const lastSeq = useRef<{ run: string | null; seq: number }>({ run: null, seq: 0 });
  const announcement = useRef("");

  // pause when the tab is hidden (only for a game that is actually running)
  useEffect(() => {
    if (!runId) return;
    const onVisibility = () => {
      const t = useGameStore.getState().telemetry;
      if (document.hidden && t.support && t.is_running) void api.pauseSimulation().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [runId]);

  // a new run (start, restore) starts the sound/announcement cursor at its latest event
  useEffect(() => {
    const latest = events?.length ? events[events.length - 1].seq : 0;
    if (lastSeq.current.run !== runId) {
      lastSeq.current = { run: runId, seq: latest };
      useSupportStore.getState().resetForRun();
    }
  }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!events || lastSeq.current.run !== runId) return;
    const fresh = events.filter((e) => e.seq > lastSeq.current.seq);
    if (!fresh.length) return;
    lastSeq.current.seq = fresh[fresh.length - 1].seq;
    voice(fresh, announcement);
  }, [events, runId]);

  useEffect(() => {
    if (phase !== "finished") return;
    if (outcome === "victory") playVictoryFanfare();
    else playDefeatSting();
  }, [phase, outcome]);

  return announcement.current;
}

function voice(fresh: SupportEvent[], announcement: { current: string }): void {
  const lang = useGameStore.getState().language;
  const t = TRANSLATIONS[lang].support;
  // consolidate: one sound per kind per frame, the most important first
  const kinds = new Set(fresh.map((e) => e.kind));
  const p1 = fresh.some((e) => e.kind === "ticket_arrived" && e.data?.priority === "P1");
  if (kinds.has("ticket_arrived")) playIncidentChirp(p1);
  if (kinds.has("confirmation_accepted")) playRestoredChime();
  if (kinds.has("confirmation_refused") || kinds.has("violation_resolution") || kinds.has("violation_response")) playErrorSound();
  if (kinds.has("solution_started")) playKeyboardClatter();
  const lines: string[] = [];
  for (const e of fresh) {
    const id = e.ticket_id ?? "";
    if (e.kind === "ticket_arrived") lines.push(t.announce.newTicket(id, String(e.data?.priority ?? "")));
    else if (e.kind === "violation_response" || e.kind === "violation_resolution") lines.push(t.announce.breach(id));
    else if (e.kind === "confirmation_accepted") lines.push(t.announce.closed(id));
    else if (e.kind === "confirmation_refused") lines.push(t.announce.refused(id));
  }
  if (lines.length) {
    announcement.current = lines.slice(-3).join(". ");
    const region = document.getElementById("support-announcer");
    if (region) region.textContent = announcement.current;
  }
}
