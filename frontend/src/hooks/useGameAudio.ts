import { useEffect, useRef } from "react";
import { useGameStore } from "../store/useGameStore";
import type { IncidentSeverity } from "../types/game";
import {
  playCriticalHeartbeat,
  playChaChing,
  playIncidentAlert,
  playMitigationMismatch,
  playRedAlertSiren,
  playRestoredChime,
  playUnlockSound,
  playUpgradeInstalled,
  setAmbienceActivity,
  setAmbienceRain,
  setAmbienceTraffic,
  stopCriticalHeartbeat,
  stopRedAlertSiren,
  topSeverity,
} from "../utils/sound";
import { isGameplayActive } from "../utils/audioMode";
import { getHourOfDay } from "../utils/officeClock";
import { weatherAt } from "../components/office/lighting";

const RED_ALERT_SIREN_INTERVAL_MS = 6500;
const CRITICAL_HEARTBEAT_INTERVAL_MS = 3200;
const LOW_RUNWAY_THRESHOLD = 15000;
// a jump bigger than this in one telemetry frame is a save being loaded, not a player action
const MAX_AUDIBLE_NEW_UPGRADES = 2;
const MAX_AUDIBLE_NEW_UNLOCKS = 3;
// how busy the floor sounds behind the title / pause menus
const IDLE_ACTIVITY = 0.2;
const NO_IDS: string[] = [];

// street traffic by in-game hour: rush hours busy, small hours almost empty
export function trafficForHour(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5) return 0.1;
  if (h < 7) return 0.35;
  if (h < 10) return 1;
  if (h < 16) return 0.7;
  if (h < 19) return 1;
  if (h < 22) return 0.5;
  return 0.25;
}

// THE ALERT TO PLAY FOR A FRAME'S NEW INCIDENTS: THE MOST SEVERE ONE. While the P1 siren loops it is
// the P1 cue, so only a fresh P2 still announces itself (P3/P4 would only clutter the alarm)
export function alertFor(fresh: IncidentSeverity[], sirenOn: boolean): IncidentSeverity | null {
  const top = topSeverity(fresh);
  if (!top) return null;
  if (sirenOn && top !== "P2_HIGH") return null;
  return top;
}

// watches the telemetry stream and turns it into sound: a per-severity alert on spawn, the P1 siren
// loop, a chime when a node recovers, purchase / unlock stingers, and the ambience inputs (office
// activity, rain, street traffic)
export function useGameAudio() {
  const incidents = useGameStore((s) => s.telemetry.active_incidents);
  const budget = useGameStore((s) => s.telemetry.budget);
  const status = useGameStore((s) => s.telemetry.status);
  const recentAudits = useGameStore((s) => s.telemetry.recent_audits);
  const isRunning = useGameStore((s) => s.telemetry.is_running);
  const upgrades = useGameStore((s) => s.telemetry.purchased_upgrades ?? NO_IDS);
  const achievements = useGameStore((s) => s.telemetry.achievements_unlocked ?? NO_IDS);
  const rain = useGameStore((s) => weatherAt(s.telemetry.tick ?? 0).rain);
  const hour = useGameStore((s) => Math.floor(getHourOfDay(s.telemetry.tick ?? 0)));
  const titleScreenVisible = useGameStore((s) => s.titleScreenVisible);
  const pauseMenuOpen = useGameStore((s) => s.pauseMenuOpen);
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const runId = useGameStore((s) => s.telemetry.run_id ?? s.telemetry.session_id);
  const previous = useRef<{
    runId: string; incidents: Map<string, string>; audits: Set<string>; upgrades: Set<string>; achievements: Set<string>;
  } | null>(null);

  const gameplayActive = isGameplayActive({ titleScreenVisible, pauseMenuOpen, settingsOpen, isRunning, status });
  const sirenOn = gameplayActive && incidents.some((i) => i.status === "active" && i.severity === "P1_CRITICAL");

  // Establish a silent baseline for every run and keep it current behind menus. A cascade
  // produces one leading cue. The repeating P1 alarm takes the place of its arrival alert.
  useEffect(() => {
    const before = previous.current;
    const next = {
      runId,
      incidents: new Map(incidents.map((i) => [i.id, i.service_id])),
      audits: new Set(recentAudits.map((a) => a.id)),
      upgrades: new Set(upgrades),
      achievements: new Set(achievements),
    };
    previous.current = next;
    if (!gameplayActive || !before || before.runId !== runId) return;

    const newUpgrades = upgrades.filter((u) => !before.upgrades.has(u)).length;
    if (newUpgrades > 0 && newUpgrades <= MAX_AUDIBLE_NEW_UPGRADES) playUpgradeInstalled();
    const newUnlocks = achievements.filter((a) => !before.achievements.has(a)).length;
    if (newUnlocks > 0 && newUnlocks <= MAX_AUDIBLE_NEW_UNLOCKS) playUnlockSound();

    const fresh = recentAudits.filter((a) => !before.audits.has(a.id));
    const freshIncidents = incidents.filter((i) => !before.incidents.has(i.id));
    if (fresh.some((a) => a.event_type === "RUNBOOK_EXECUTED" && a.details.fully_resolved === false)) {
      playMitigationMismatch();
    } else if (freshIncidents.length > 0) {
      const alert = alertFor(freshIncidents.map((i) => i.severity), sirenOn);
      if (alert) playIncidentAlert(alert);
    } else if (Array.from(before.incidents).some(([id, serviceId]) =>
      !next.incidents.has(id) && !incidents.some((i) => i.service_id === serviceId)
    )) {
      playRestoredChime();
    } else if (fresh.some((a) => a.event_type === "MONTHLY_AUDIT_CYCLE_SURVIVED")) {
      playChaChing();
    }
  }, [gameplayActive, incidents, recentAudits, runId, sirenOn, upgrades, achievements]);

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

  // the office ambience follows the game: a full floor while playing, rain with the weather and the
  // street with the hour of the day
  useEffect(() => {
    setAmbienceActivity(gameplayActive ? 1 : IDLE_ACTIVITY);
  }, [gameplayActive]);
  useEffect(() => {
    setAmbienceRain(rain);
  }, [rain]);
  useEffect(() => {
    setAmbienceTraffic(trafficForHour(hour));
  }, [hour]);
}
