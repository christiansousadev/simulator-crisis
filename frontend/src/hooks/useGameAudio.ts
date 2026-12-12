import { useEffect, useRef } from "react";
import { useGameStore } from "../store/useGameStore";
import {
  playCriticalHeartbeat,
  playChaChing,
  playIncidentChirp,
  playMitigationMismatch,
  playRedAlertSiren,
  playRestoredChime,
  stopCriticalHeartbeat,
  stopRedAlertSiren,
} from "../utils/sound";
import { isGameplayActive } from "../utils/audioMode";

const RED_ALERT_SIREN_INTERVAL_MS = 6500;
const CRITICAL_HEARTBEAT_INTERVAL_MS = 3200;
const LOW_RUNWAY_THRESHOLD = 15000;

// watches the incident stream and chirps an alarm on spawn, a chime when a node recovers
export function useGameAudio() {
  const incidents = useGameStore((s) => s.telemetry.active_incidents);
  const budget = useGameStore((s) => s.telemetry.budget);
  const status = useGameStore((s) => s.telemetry.status);
  const recentAudits = useGameStore((s) => s.telemetry.recent_audits);
  const isRunning = useGameStore((s) => s.telemetry.is_running);
  const titleScreenVisible = useGameStore((s) => s.titleScreenVisible);
  const pauseMenuOpen = useGameStore((s) => s.pauseMenuOpen);
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const runId = useGameStore((s) => s.telemetry.run_id ?? s.telemetry.session_id);
  const previous = useRef<{
    runId: string; incidents: Map<string, string>; audits: Set<string>;
  } | null>(null);

  const gameplayActive = isGameplayActive({ titleScreenVisible, pauseMenuOpen, settingsOpen, isRunning, status });
  const sirenOn = gameplayActive && incidents.some((i) => i.status === "active" && i.severity === "P1_CRITICAL");

  // Establish a silent baseline for every run and keep it current behind menus. A cascade
  // produces one leading cue. The repeating P1 alarm takes the place of its arrival chirp.
  useEffect(() => {
    const before = previous.current;
    const next = {
      runId,
      incidents: new Map(incidents.map((i) => [i.id, i.service_id])),
      audits: new Set(recentAudits.map((a) => a.id)),
    };
    previous.current = next;
    if (!gameplayActive || !before || before.runId !== runId) return;
    const fresh = recentAudits.filter((a) => !before.audits.has(a.id));
    if (fresh.some((a) => a.event_type === "RUNBOOK_EXECUTED" && a.details.fully_resolved === false)) {
      playMitigationMismatch();
    } else if (incidents.some((i) => !before.incidents.has(i.id))) {
      if (!sirenOn) playIncidentChirp(false);
    } else if (Array.from(before.incidents).some(([id, serviceId]) =>
      !next.incidents.has(id) && !incidents.some((i) => i.service_id === serviceId)
    )) {
      playRestoredChime();
    } else if (fresh.some((a) => a.event_type === "MONTHLY_AUDIT_CYCLE_SURVIVED")) {
      playChaChing();
    }
  }, [gameplayActive, incidents, recentAudits, runId, sirenOn]);

  // ACK releases the siren even while the service remains down.
  useEffect(() => {
    if (!sirenOn) return;
    playRedAlertSiren();
    const interval = setInterval(playRedAlertSiren, RED_ALERT_SIREN_INTERVAL_MS);
    return () => {
      clearInterval(interval);
      stopRedAlertSiren();
    };
  }, [sirenOn, runId]);

  // tense cardiac-monitor beep while the runway is nearly exhausted, same stable-boolean guard
  const heartbeatOn = budget < LOW_RUNWAY_THRESHOLD && !sirenOn && gameplayActive;
  useEffect(() => {
    if (!heartbeatOn) return;
    playCriticalHeartbeat();
    const interval = setInterval(playCriticalHeartbeat, CRITICAL_HEARTBEAT_INTERVAL_MS);
    return () => {
      clearInterval(interval);
      stopCriticalHeartbeat();
    };
  }, [heartbeatOn]);
}
