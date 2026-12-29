import { useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import type { SupportState, SupportTicket } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";

function Audience({ id, tickets, disabled }: { id: string; tickets: SupportTicket[]; disabled: boolean }) {
  const t = useTranslation().support;
  const [selection, setSelection] = useState<string[]>([]);
  const [template, setTemplate] = useState("investigating");
  const ids = tickets.filter((ticket) => selection.includes(ticket.ticket_id)).map((ticket) => ticket.ticket_id);
  const send = async () => {
    if (await sendSupportCommand("publish_group", { incident_id: id, ticket_ids: ids, template_id: template })) {
      setSelection([]);
    }
  };
  return (
    <fieldset className="iz-card flex flex-col gap-2 p-2" disabled={disabled}>
      <legend className="font-bold text-info-200">{id}</legend>
      {tickets.map(({ ticket_id, requester, report_id }) => (
        <div key={ticket_id} className="flex flex-wrap items-center gap-2">
          <label className="flex flex-1 items-center gap-2">
            <input type="checkbox" data-testid={`recipient-${ticket_id}`} checked={ids.includes(ticket_id)}
              onChange={(e) => setSelection(e.currentTarget.checked ? [...ids, ticket_id] : ids.filter((key) => key !== ticket_id))} />
            {ticket_id} · {t.report[report_id]?.(requester.name) ?? requester.name}
          </label>
          <button type="button" className="iz-btn iz-btn-ghost !py-1 text-xs"
            onClick={() => void sendSupportCommand("unlink_incident", { ticket_id })}>
            {t.investigation.unlink}
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <select className="rounded bg-ink-800 p-1" aria-label={t.investigation.contactGroup}
          value={template} onChange={(e) => setTemplate(e.target.value)}>
          {["acknowledge", "investigating"].map((key) => <option key={key} value={key}>{t.template[key]}</option>)}
        </select>
        <button type="button" className="iz-btn iz-btn-primary !py-1 text-xs" disabled={!ids.length}
          data-testid={`publish-${id}`} onClick={() => void send()}>
          {t.investigation.contactGroup} ({ids.length})
        </button>
      </div>
    </fieldset>
  );
}

export function DeskGroups({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const active = support.tickets.filter((ticket) => ticket.status !== "closed" && ticket.status !== "resolved");
  const groups = [...new Set(active.map((ticket) => ticket.incident_id).filter((id): id is string => Boolean(id)))];
  const suggestions = support.mode_state.suggestions as { key: string; tickets: string[] }[] | undefined;
  const disabled = support.phase === "finished";
  return (
    <div className="flex h-full flex-col gap-2 overflow-y-auto px-3 pb-2 text-sm text-ink-100">
      <p className="text-ink-300">{t.investigation.groupHelp}</p>
      {suggestions?.map(({ key, tickets }) => (
        <p key={key} className="text-info-200">{t.investigation.suggestion(tickets.length)} {tickets.join(", ")}</p>
      ))}
      {!active.length && <p>{t.hud.emptyQueue}</p>}
      {active.filter((ticket) => !ticket.incident_id).map(({ ticket_id, report_id, requester }) => (
        <div key={ticket_id} className="flex flex-wrap items-center gap-2">
          <span className="flex-1">{ticket_id} · {t.report[report_id]?.(requester.name) ?? requester.name}</span>
          {groups.map((incident_id) => (
            <button type="button" className="iz-btn iz-btn-secondary !py-1 text-xs" key={incident_id} disabled={disabled}
              data-testid={`group-${ticket_id}-${incident_id}`}
              onClick={() => void sendSupportCommand("link_incident", { ticket_id, incident_id })}>
              {t.investigation.link} {incident_id}
            </button>
          ))}
          <button type="button" className="iz-btn iz-btn-secondary !py-1 text-xs" disabled={disabled}
            data-testid={`open-group-${ticket_id}`} onClick={() => void sendSupportCommand("open_investigation", { ticket_id })}>
            {t.investigation.openGroup}
          </button>
        </div>
      ))}
      {groups.map((id) => (
        <Audience key={id} id={id} tickets={active.filter((ticket) => ticket.incident_id === id)} disabled={disabled} />
      ))}
    </div>
  );
}
