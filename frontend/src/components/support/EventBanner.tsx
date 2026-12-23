import { CalendarClock, Zap } from "lucide-react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { DeckEvent } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { clockAt } from "./supportFormat";

// B04 UNEXPECTED EVENTS: a compact banner under the top bar (never over the pause button). A warned
// card shows when it comes; an open card offers its options until the deadline, then the server
// applies the automatic choice. The last resolved card stays readable for a few ticks.
export default function EventBanner({ inSummary = false }: { inSummary?: boolean }) {
  const t = useTranslation().support;
  const support = useGameStore((s) => s.telemetry.support);
  const sending = useSupportStore((s) => s.sending > 0);
  const connected = useGameStore((s) => s.connected);
  const events = ((support?.mode_state as { events?: DeckEvent[] } | undefined)?.events ?? []).filter(
    (e) => e.status !== "resolved" || (support && support.tick - e.deadline_tick <= 4)
  );
  if (!support || support.phase === "finished" || events.length === 0) return null;
  // The day summary holds focus and the game clock. Keep decisions inside its dialog.
  const inReview = support.mode_id === "managed_services" && support.mode_state.phase === "summary";
  if (inReview !== inSummary) return null;
  return (
    <div className={inSummary ? "space-y-2" : "pointer-events-none absolute left-1/2 top-20 z-30 flex max-h-[48vh] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-2 overflow-y-auto"} data-testid="event-banner">
      {events.map((e) => (
        <section key={e.event_id} data-event={e.code} data-status={e.status} role={e.status === "open" ? "alertdialog" : "status"} aria-label={t.deck.title}
          className={inSummary ? "m-sticky" : `pointer-events-auto rounded-xl border px-4 py-3 shadow-lg backdrop-blur ${e.status === "open" ? "border-warn-400/60 bg-ink-900/95" : "border-ink-600/60 bg-ink-900/85"}`}>
          <p className="flex items-center gap-2 text-sm font-extrabold text-ink-50">
            {e.status === "open" ? <Zap className="h-4 w-4 text-warn-300" aria-hidden /> : <CalendarClock className="h-4 w-4 text-info-300" aria-hidden />}
            {t.deck.title} · {t.deck.card[e.code]?.title ?? e.code}
            <span className="ml-auto text-xs font-semibold text-ink-300">
              {e.status === "warned" ? t.deck.warning(clockAt(support, e.start_tick)) : e.status === "open" ? (inReview ? t.deck.beforeNextDay : t.deck.decideBy(clockAt(support, e.deadline_tick))) : e.auto ? t.deck.automatic : ""}
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-200">{t.deck.card[e.code]?.body}</p>
          <p className="text-xs font-bold text-info-200">
            {[e.client_id && t.management.client[e.client_id], e.incident_id, e.ticket_ids?.join(", "), e.part && t.field.part[e.part]].filter(Boolean).join(" · ")}
          </p>
          {e.status === "open" && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {e.options.map((o) => {
                const unavailable = (o === "single_route" && e.route_available === false) ||
                  (o === "reserve_part" && e.part_available === false);
                const label = o === "offer_credit" && e.credit_cents != null
                  ? t.management.credit(e.credit_cents) : t.deck.option[o] ?? o;
                return (
                  <button key={o} type="button" disabled={sending || !connected || unavailable} data-testid={`event-option-${o}`}
                    className={`iz-btn !px-2 !py-1 text-xs ${o === e.default_option ? "iz-btn-secondary" : "iz-btn-primary"}`}
                    onClick={() => void sendSupportCommand("respond_event", { event_id: e.event_id, option_id: o })}>
                    {label}{unavailable && ` · ${t.deck.unavailable}`}
                  </button>
                );
              })}
            </div>
          )}
          {e.status === "resolved" && e.choice && <p className="mt-1 text-xs text-ok-200">{t.deck.resolved(t.deck.option[e.choice] ?? e.choice)}</p>}
        </section>
      ))}
    </div>
  );
}
