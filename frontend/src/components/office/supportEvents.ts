import type { DeckEvent, SupportState } from "../../types/support";

// These are projections of visible Help Desk cards only. No schedule, RNG
// or local timer: slot restores and a paused decision show the same scene.
function visibleCards(support: SupportState): DeckEvent[] {
  const cards = support.mode_state.events;
  return Array.isArray(cards) ? cards : [];
}

export function supportPowerOutage(support?: SupportState | null): boolean {
  if (support?.mode_id !== "help_desk" || support.phase === "finished") return false;
  const blockedUntil = support.mode_state.blocked_until;
  return (typeof blockedUntil === "number" && support.tick < blockedUntil)
    || support.agents.some((agent) => agent.task?.kind === "backup_power")
    || visibleCards(support).some((event) => event.code === "power_outage" && event.status === "open");
}

export interface ReceptionVisitor {
  key: string;
  name?: string;
  code: string;
  seat: number;
}

export function supportReceptionVisitors(support?: SupportState | null): ReceptionVisitor[] {
  if (support?.mode_id !== "help_desk" || support.phase === "finished") return [];
  const visitors: ReceptionVisitor[] = [];
  for (const event of visibleCards(support)) {
    if (event.code !== "new_hires" && event.code !== "back_from_vacation") continue;
    if (event.status === "warned") continue;
    // Two colleagues arrive before the player's decision. Afterwards only
    // the actual requesters whose cases remain open stay in the lobby.
    const ids = event.effect?.tickets;
    const tickets = Array.isArray(ids) ? ids : [];
    for (let slot = 0; slot < 2; slot++) {
      const ticket = support.tickets.find((t) => t.ticket_id === tickets[slot]);
      if (event.status === "resolved" && (!ticket || ticket.status === "closed")) continue;
      const seat = visitors.some((visitor) => visitor.seat === slot) ? 1 - slot : slot;
      visitors.push({ key: `${event.event_id}:${slot}`, name: ticket?.requester.name, code: event.code, seat });
      if (visitors.length === 2) return visitors;
    }
  }
  return visitors;
}
