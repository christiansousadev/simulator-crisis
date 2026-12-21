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
export default function EventBanner() {
  const t = useTranslation().support;
  const support = useGameStore((s) => s.telemetry.support);
  const sending = useSupportStore((s) => s.sending > 0);
  const events = ((support?.mode_state as { events?: DeckEvent[] } | undefined)?.events ?? []).filter(
    (e) => e.status !== "resolved" || (support && support.tick - e.deadline_tick <= 4)
  );
  if (!support || events.length === 0) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-20 z-30 flex w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-2" data-testid="event-banner">
      {events.map((e) => (
        <section key={e.event_id} role={e.status === "open" ? "alertdialog" : "status"} aria-label={t.deck.title}
          className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-lg backdrop-blur ${e.status === "open" ? "border-warn-400/60 bg-ink-900/95" : "border-ink-600/60 bg-ink-900/85"}`}>
          <p className="flex items-center gap-2 text-sm font-extrabold text-ink-50">
            {e.status === "open" ? <Zap className="h-4 w-4 text-warn-300" aria-hidden /> : <CalendarClock className="h-4 w-4 text-info-300" aria-hidden />}
            {t.deck.title}: {t.deck.card[e.code]?.title ?? e.code}
            <span className="ml-auto text-xs font-semibold text-ink-300">
              {e.status === "warned" ? t.deck.warning(clockAt(support, e.start_tick)) : e.status === "open" ? t.deck.decideBy(clockAt(support, e.deadline_tick)) : e.auto ? t.deck.automatic : ""}
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-200">{t.deck.card[e.code]?.body}</p>
          {e.status === "open" && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {e.options.map((o) => (
                <button key={o} type="button" disabled={sending} data-testid={`event-option-${o}`}
                  className={`iz-btn !px-2 !py-1 text-xs ${o === e.default_option ? "iz-btn-secondary" : "iz-btn-primary"}`}
                  onClick={() => void sendSupportCommand("respond_event", { event_id: e.event_id, option_id: o })}>
                  {t.deck.option[o] ?? o}
                </button>
              ))}
            </div>
          )}
          {e.status === "resolved" && e.choice && <p className="mt-1 text-xs text-ok-200">{t.deck.resolved(t.deck.option[e.choice] ?? e.choice)}</p>}
        </section>
      ))}
    </div>
  );
}
