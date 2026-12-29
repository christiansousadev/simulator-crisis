import {
  AlertTriangle,
  Bell,
  Bot,
  Check,
  CheckCircle2,
  Circle,
  Film,
  Gavel,
  Pause,
  Play,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  Target,
  Users,
  Wrench,
  Zap,
  LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { screenPolishStrings } from "../../i18n/screenPolishStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { AuditLogEntry } from "../../types/game";
import { useDialogSounds } from "../../hooks/useDialogSounds";
import { usePresence } from "../../hooks/usePresence";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { eventLabel, prettifyActor, replayDelayMs, ReplayIconKey, replayEventMeta, ReplayTone } from "../../utils/replayEvents";
import { playUiConfirmSound } from "../../utils/sound";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";

const TITLE_ID = "incident-replay-title";

const ICONS: Record<ReplayIconKey, LucideIcon> = {
  alert: AlertTriangle,
  bell: Bell,
  search: Search,
  target: Target,
  wrench: Wrench,
  shield: ShieldAlert,
  gavel: Gavel,
  bot: Bot,
  zap: Zap,
  check: CheckCircle2,
  users: Users,
  dot: Circle,
};

const NODE_TONE: Record<ReplayTone, string> = {
  critical: "border-crit-500 bg-crit-500/15 text-crit-300",
  warning: "border-warn-500 bg-warn-500/15 text-warn-300",
  success: "border-ok-500 bg-ok-500/15 text-ok-300",
  info: "border-info-500 bg-info-500/15 text-info-300",
};

// FAST-FORWARD REPLAY OF EVERY LEDGER EVENT CORRELATED TO ONE INCIDENT, SCRUBBED TICK BY TICK
export default function IncidentReplayModal() {
  const t = useTranslation();
  const copy = t.gameplayModals.replay;
  const polish = screenPolishStrings(useGameStore((s) => s.language));
  const incidentId = useGameStore((s) => s.replayIncidentId);
  const close = useGameStore((s) => s.closeIncidentReplay);
  const pushFloatingText = useGameStore((s) => s.pushFloatingText);
  const reduced = useReducedMotion();
  const [allAudits, setAllAudits] = useState<AuditLogEntry[] | null>(null);
  const [visibleCount, setVisibleCount] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [copied, setCopied] = useState(false);
  const endRef = useRef<HTMLLIElement>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: heldId } = usePresence(incidentId);
  const open = incidentId !== null;
  useDialogSounds(open, "back");

  useEffect(() => {
    if (!incidentId) return;
    let cancelled = false;
    setAllAudits(null);
    setVisibleCount(1);
    setPlaying(true);
    api
      .getAllAudits()
      .then((rows) => {
        if (!cancelled) setAllAudits(rows);
      })
      .catch(() => {
        if (!cancelled) setAllAudits([]);
      });
    return () => {
      cancelled = true;
    };
  }, [incidentId]);

  // Match the same explicit identifier as the postmortem, including for older short IDs.
  const events = useMemo(() => {
    if (!heldId || !allAudits) return [];
    return allAudits
      .filter((entry) => entry.details?.incident_id === heldId)
      .sort((a, b) => a.tick - b.tick);
  }, [allAudits, heldId]);

  useEffect(() => {
    if (!playing || !open || !allAudits) return;
    if (visibleCount >= events.length) {
      setPlaying(false);
      return;
    }
    const gap = events[visibleCount].tick - events[visibleCount - 1].tick;
    const timer = setTimeout(() => setVisibleCount((v) => v + 1), replayDelayMs(gap, speed));
    return () => clearTimeout(timer);
  }, [playing, visibleCount, events, speed, open, allAudits]);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    []
  );

  // follow the newest node while the timeline plays
  useEffect(() => {
    if (open) endRef.current?.scrollIntoView?.({ block: "nearest", behavior: reduced || !playing ? "auto" : "smooth" });
  }, [visibleCount, playing, reduced, open]);

  if (!heldId) return null;

  const visibleEvents = events.slice(0, visibleCount);
  const finished = events.length > 0 && visibleCount >= events.length && !playing;

  const handleExportReplay = async () => {
    try {
      const payload = {
        incidentId: heldId,
        exportedAt: new Date().toISOString(),
        totalEvents: events.length,
        timeline: events.map((e) => ({
          tick: e.tick,
          event_type: e.event_type,
          actor: e.actor,
          details: e.details,
          compliance_flag: e.compliance_flag,
        })),
      };
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      playUiConfirmSound();
      setCopied(true);
      pushFloatingText(copy.copiedToast, "success");
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      pushFloatingText(copy.copyFailedToast, "danger");
    }
  };

  const restart = () => {
    setVisibleCount(1);
    setPlaying(true);
  };

  return (
    <Modal open={open} onClose={close} labelledBy={TITLE_ID} layer="system" size="md">
      <ModalHeader
        id={TITLE_ID}
        title={t.incidentReplay.title(heldId.length > 14 ? heldId.slice(0, 12) + "…" : heldId)}
        icon={<Film className="w-4 h-4 text-info-400 shrink-0" />}
        onClose={close}
        closeLabel={t.common.close}
      />

      <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-2 border-b border-ink-800 text-[10px] text-ink-400">
        <span className="tabular-nums font-semibold uppercase tracking-wide">{copy.eventCount(events.length)}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-ok-500" aria-hidden="true" />
            {copy.compliant}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-crit-500" aria-hidden="true" />
            {copy.flagged}
          </span>
        </span>
      </div>

      <ModalBody className="px-5 py-4" aria-busy={allAudits === null}>
        {allAudits && events.length === 0 && <p className="text-center text-xs text-ink-400 py-8">{t.incidentReplay.empty}</p>}
        <ol aria-label={copy.timelineLabel} className="relative flex flex-col">
          {visibleEvents.map((event, idx) => {
            const meta = replayEventMeta(event.event_type, event.compliance_flag);
            const Icon = ICONS[meta.icon];
            const gap = idx ? event.tick - events[idx - 1].tick : 0;
            const last = idx === visibleEvents.length - 1 && !finished;
            return (
              <li key={event.id} className="relative flex gap-3 pb-4 last:pb-0 animate-item-in">
                {/* rail segment to the next node; the newest node ends the rail */}
                {idx < events.length - 1 && <span aria-hidden="true" className="absolute left-[13px] top-7 bottom-0 w-px bg-ink-700" />}
                <span
                  className={`relative z-10 w-7 h-7 shrink-0 rounded-full border flex items-center justify-center ${NODE_TONE[meta.tone]} ${
                    last && !reduced ? "ring-2 ring-offset-2 ring-offset-ink-900 ring-white/15" : ""
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-ink-100">{eventLabel(event.event_type, copy.events)}</span>
                    <span className="text-[10px] font-num tabular-nums text-ink-400 shrink-0">
                      {gap > 1 && <span className="mr-2 text-warn-300">+{gap}t</span>}
                      T+{event.tick}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-ink-400">
                    <span>
                      {copy.actorLabel} {prettifyActor(event.actor)}
                    </span>
                    <span className={event.compliance_flag ? "text-ok-500" : "text-crit-400"}>
                      {event.compliance_flag ? copy.compliant : copy.flagged}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
          <li ref={endRef} aria-hidden="true" className="h-px" />
        </ol>
        {finished && <p className="iz-label mt-3 text-center text-ink-400">{copy.finished}</p>}
      </ModalBody>

      <ModalFooter className="flex-wrap !justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            disabled={events.length === 0 || finished}
            title={events.length === 0 ? polish.replayNoEvents : finished ? polish.replayFinished : undefined}
            className="iz-btn iz-btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            {playing ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
            {playing ? t.incidentReplay.pause : t.incidentReplay.play}
          </button>
          <button
            type="button"
            onClick={restart}
            disabled={events.length === 0}
            aria-label={copy.restart}
            title={copy.restart}
            className="iz-icon-btn"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        <input
          type="range"
          min={1}
          max={Math.max(events.length, 1)}
          value={Math.min(visibleCount, Math.max(events.length, 1))}
          disabled={events.length < 2}
          aria-label={copy.timelineLabel}
          aria-valuetext={copy.eventCount(visibleEvents.length)}
          className="flex-1 min-w-[4rem] h-5 cursor-pointer accent-info-400"
          onChange={(e) => {
            setPlaying(false);
            setVisibleCount(Number(e.currentTarget.value));
          }}
        />
        <div className="flex items-center gap-1" role="group" aria-label={copy.speed}>
          {([1, 2] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={speed === s}
              onClick={() => setSpeed(s)}
              className={`px-2 py-1 rounded text-micro font-bold transition-colors duration-fast ${
                speed === s ? "bg-ink-700 text-white" : "text-ink-300 hover:bg-ink-800 hover:text-ink-100"
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleExportReplay}
          disabled={events.length === 0}
          title={events.length === 0 ? polish.replayNoEvents : copy.shareTitle}
          className="iz-btn iz-btn-secondary !px-2.5 !py-1 !text-info-200"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-ok-400" aria-hidden="true" /> : <Share2 className="w-3.5 h-3.5" aria-hidden="true" />}
          {copied ? copy.copied : copy.share}
        </button>
      </ModalFooter>
    </Modal>
  );
}
