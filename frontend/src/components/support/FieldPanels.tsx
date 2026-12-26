import { CornerDownLeft, MapPin, Package, Route, Truck } from "lucide-react";
import { useTranslation } from "../../i18n/useTranslation";
import type { SupportStrings } from "../../i18n/supportStrings";
import { useGameStore } from "../../store/useGameStore";
import { useSupportStore } from "../../store/useSupportStore";
import type { FieldModeState, FieldPart, FieldVisit, SupportState, SupportTicket } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { agentName, clockAt } from "./supportFormat";

// M03 FIELD SUPPORT: dispatch with a part, follow the trip, keep the shelf stocked. Every number
// shown here comes from the server (phases, times, stock); nothing is decided in the browser.

export function fieldState(support: SupportState): FieldModeState | null {
  // M04 night shift reuses the same visit and shelf state for its 02:00 rack call
  return support.mode_id === "field_support" || support.mode_id === "academy_visit" || support.mode_id === "night_shift" || support.mode_id === "it_management" ? (support.mode_state as unknown as FieldModeState) : null;
}

export function destinationLabel(t: SupportStrings, dest: SupportTicket["destination"]): string {
  if (!dest) return "";
  const where = t.field.location[dest.location];
  return dest.service ? `${where} · ${t.field.team[dest.service] ?? dest.service}` : where;
}

function visitTimes(t: SupportStrings, support: SupportState, v: FieldVisit): string {
  if (v.phase === "outbound") return t.field.eta(clockAt(support, v.arrive_tick));
  if (v.phase === "return" && v.return_end !== null) return t.field.back(clockAt(support, v.return_end));
  if (v.phase === "repair" && v.repair_end) return clockAt(support, v.repair_end);
  if (v.phase === "test" && v.test_end) return clockAt(support, v.test_end);
  return "";
}

// THE TICKET'S FIELD SECTION: destination, dispatch with a part, trip progress and call-back
export function FieldTicketSection({ ticket, support, disabled }: { ticket: SupportTicket; support: SupportState; disabled: boolean }) {
  const t = useTranslation().support;
  const field = fieldState(support);
  if (!field || !ticket.destination) return null;
  const actions = new Set(ticket.allowed_actions);
  const visit = ticket.visit_id ? field.visits.find((v) => v.visit_id === ticket.visit_id) : undefined;
  const holder = ticket.agent_id ? support.agents.find((a) => a.agent_id === ticket.agent_id) : undefined;
  return (
    <section className="border-t border-ink-700/60 px-4 py-3" data-testid="ticket-field">
      <h3 className="iz-label mb-2 flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden />{destinationLabel(t, ticket.destination)}</h3>
      <p className="text-xs text-ink-300">
        {ticket.travel_ticks !== undefined ? t.field.travel(ticket.travel_ticks * 5) : ""}
        {ticket.destination_busy_until !== null && ticket.destination_busy_until !== undefined
          ? ` · ${t.field.busyUntil(clockAt(support, ticket.destination_busy_until))}`
          : ""}
      </p>
      {visit && (
        <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-info-200" role="status" data-testid="ticket-visit">
          <Route className="h-4 w-4" aria-hidden />
          {agentName(support, visit.agent_id)} · {t.field.phase[visit.phase]} · {t.field.part[visit.part_id]} {visitTimes(t, support, visit)}
        </p>
      )}
      {actions.has("recall_visit") && visit && (
        <button type="button" className="iz-btn iz-btn-secondary mt-2 !px-2 !py-1 text-xs" disabled={disabled} data-testid="recall-visit"
          onClick={() => void sendSupportCommand("recall_visit", { visit_id: visit.visit_id })}>
          <CornerDownLeft className="h-3.5 w-3.5" aria-hidden /> {t.field.recall}
        </button>
      )}
      {ticket.scheduled_visit_tick != null && !ticket.reserved_part && (
        <p className="mt-2 text-xs text-info-200">{t.deck.option.schedule_visit} · {t.field.ordered(clockAt(support, ticket.scheduled_visit_tick))}</p>
      )}
      {ticket.status === "triaged" && <p className="mt-2 text-xs text-ink-400">{t.field.assignFirst}</p>}
      {actions.has("dispatch_visit") && holder && (
        <div className="mt-2">
          <p className="mb-1.5 text-xs text-ink-400">{t.field.dispatchHint}</p>
          <ul className="space-y-1.5">
            {(ticket.compatible_parts ?? []).map((part) => {
              const stock = field.stock[part];
              const reserved = ticket.reserved_part === part;
              const available = stock.free + Number(reserved);
              const recommended = ticket.hints.recommended_part === part;
              return (
                <li key={part}>
                  <button type="button" disabled={disabled || available < 1} data-testid={`dispatch-${part}`}
                    className={`iz-card iz-card-interactive flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm disabled:opacity-50 ${recommended ? "ring-1 ring-brand-400/70" : ""}`}
                    onClick={() => void sendSupportCommand("dispatch_visit", { ticket_id: ticket.ticket_id, agent_id: holder.agent_id, part_id: part })}>
                    <span className="flex items-center gap-2 font-semibold text-ink-50">
                      <Truck className="h-4 w-4 text-brand-300" aria-hidden />
                      {t.field.dispatch}: {t.field.part[part]}
                      {reserved && <span className="iz-chip text-[10px] text-ok-200">{t.deck.reserved}</span>}
                      {recommended && <span className="iz-chip text-[10px] text-brand-200">{t.field.recommended}</span>}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-ink-300">{available}/{stock.capacity}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

// THE DOCK'S FIELD TAB: the shelf (order a consumed part) and the trips of the shift
export function FieldDockPanel({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const field = fieldState(support);
  const select = useSupportStore((s) => s.selectTicket);
  const connected = useGameStore((s) => s.connected);
  if (!field) return null;
  const finished = support.phase === "finished";
  const visits = [...field.visits].reverse();
  return (
    <div className="grid h-full min-h-0 gap-3 overflow-y-auto px-2 pb-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]" data-testid="support-field">
      <section>
        <h3 className="iz-label mb-2 flex items-center gap-1.5"><Package className="h-3.5 w-3.5" aria-hidden />{t.field.stock}</h3>
        <ul className="space-y-1.5">
          {field.parts.map((part: FieldPart) => {
            const s = field.stock[part];
            const order = field.orders.find((o) => o.part_id === part);
            const full = s.free + s.reserved + (order ? 1 : 0) >= s.capacity;
            return (
              <li key={part} className="iz-well flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                <span className="min-w-0">
                  <span className="font-semibold text-ink-50">{t.field.part[part]}</span>
                  <span className="block text-xs tabular-nums text-ink-300">{t.field.stockLine(s.free, s.reserved, s.capacity)}</span>
                </span>
                {order ? (
                  <span className="shrink-0 text-xs text-info-200">{t.field.ordered(clockAt(support, order.due_tick))}</span>
                ) : (
                  <button type="button" className="iz-btn iz-btn-secondary shrink-0 !px-2 !py-1 text-xs" data-testid={`order-${part}`}
                    disabled={finished || full || !connected} onClick={() => void sendSupportCommand("order_part", { part_id: part })}>
                    {t.field.order}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h3 className="iz-label mb-2 flex items-center gap-1.5"><Route className="h-3.5 w-3.5" aria-hidden />{t.field.visits}</h3>
        {visits.length === 0 && <p className="text-sm text-ink-400">{t.field.noVisits}</p>}
        <ol className="space-y-1 text-sm">
          {visits.map((v) => (
            <li key={v.visit_id}>
              <button type="button" className="flex w-full flex-wrap items-center gap-x-2 rounded-md px-2 py-1 text-left hover:bg-ink-700/50" onClick={() => select(v.ticket_id)}>
                <span className="font-num text-ink-400">{clockAt(support, v.depart_tick)}</span>
                <span className="font-bold text-ink-50">{v.ticket_id}</span>
                <span className="text-ink-200">{agentName(support, v.agent_id)} · {t.field.part[v.part_id]}</span>
                <span className={v.outcome === "wrong_part" ? "text-crit-300" : v.outcome === "fixed" ? "text-ok-300" : "text-info-200"}>
                  {v.outcome ? t.field.outcome[v.outcome] : t.field.phase[v.phase]} {visitTimes(t, support, v)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
