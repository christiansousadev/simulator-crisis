import { BarChart2, ChevronDown, ChevronUp, Coffee, Hourglass, Inbox, ListChecks, MapPin, Microscope, Moon, Package, ScrollText, LifeBuoy, Siren, Users, Briefcase, Network } from "lucide-react";
import { DeskGroups } from "./DeskGroups";
import { FieldDockPanel } from "./FieldPanels";
import { NightDockPanel } from "./NightPanels";
import { sortTickets, TimeDockPanel } from "./TimePanels";
import { SurvivalDockPanel } from "./SurvivalPanels";
import { ClientFilter, ManagementDockPanel } from "./ManagementPanels";
import { IspDockPanel } from "./IspPanels";
import { InvestigationDockPanel } from "./InvestigationPanels";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";
import { QueueFilter, QueueSort, SupportDockTab, useSupportStore } from "../../store/useSupportStore";
import type { SupportAgent, SupportState, SupportTicket } from "../../types/support";
import { sendSupportCommand } from "../../utils/supportCommands";
import { focusSupportAgent } from "./supportScene";
import { PRIORITY_SHAPE, PRIORITY_TONE, agentName, agentStatus, clockAt, deadlineState, formatRatio } from "./supportFormat";
import "./support.css";

const TABS: { id: SupportDockTab; icon: typeof Inbox; key: "queueTab" | "teamTab" | "indicatorsTab" | "logTab" | "field" | "investigation" | "night" | "clock" | "crisis" | "operation" | "management" | "network"; modes?: string[] }[] = [
  { id: "queue", icon: Inbox, key: "queueTab" },
  { id: "team", icon: Users, key: "teamTab" },
  { id: "night", icon: Moon, key: "night", modes: ["night_shift"] },
  { id: "clock", icon: Hourglass, key: "clock", modes: ["time_attack"] },
  { id: "field", icon: Package, key: "field", modes: ["field_support", "academy_visit", "night_shift", "it_management"] },
  { id: "investigations", icon: Microscope, key: "investigation", modes: ["help_desk", "technical_investigation", "academy_diagnosis", "night_shift", "it_management", "managed_services"] },
  { id: "investigations", icon: Siren, key: "crisis", modes: ["crisis_room", "survival"] },
  { id: "operation", icon: LifeBuoy, key: "operation", modes: ["survival"] },
  { id: "management", icon: Briefcase, key: "management", modes: ["it_management", "managed_services"] },
  { id: "network", icon: Network, key: "network", modes: ["isp_support"] },
  { id: "indicators", icon: BarChart2, key: "indicatorsTab" },
  { id: "log", icon: ScrollText, key: "logTab" },
];

function filterTickets(support: SupportState, filter: QueueFilter, agentId: string | null): SupportTicket[] {
  const byId = new Map(support.tickets.map((tk) => [tk.ticket_id, tk]));
  const ordered = support.queue_order.map((id) => byId.get(id)!).filter(Boolean);
  switch (filter) {
    case "overdue":
      return ordered.filter((tk) => deadlineState(tk) === "late");
    case "unassigned":
      return ordered.filter((tk) => !tk.agent_id && tk.status !== "closed");
    case "agent":
      return ordered.filter((tk) => agentId && (tk.agent_id === agentId || tk.last_agent_id === agentId));
    default:
      return ordered;
  }
}

export const TicketRow = memo(function TicketRow({ ticket, support, fresh, delay = 0 }: { ticket: SupportTicket; support: SupportState; fresh: boolean; delay?: number }) {
  const t = useTranslation().support;
  const selected = useSupportStore((s) => s.selectedTicketId === ticket.ticket_id);
  const select = useSupportStore((s) => s.selectTicket);
  const urgency = deadlineState(ticket);
  const priority = ticket.priority_declared ?? ticket.impact;
  const risk = ticket.breach_risk;
  return (
    <li>
      <button
        type="button"
        data-testid={`ticket-${ticket.ticket_id}`}
        data-urgency={urgency}
        data-selected={selected}
        onClick={() => select(selected ? null : ticket.ticket_id)}
        aria-pressed={selected}
        style={fresh && delay ? ({ "--arrive-delay": `${delay}ms` } as CSSProperties) : undefined}
        className={`ticket-row ${fresh ? "is-new" : ""} grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-0.5 rounded-lg px-3 py-2 text-left hover:bg-ink-700/50`}
      >
        <span
          className={`row-span-2 grid h-9 min-w-[2.6rem] place-items-center rounded-md px-1 text-xs font-black ring-1 ring-inset ${PRIORITY_TONE[priority ?? "P4"]}`}
          title={priority ? t.priority[priority] : t.impactUnknown}
        >
          <span aria-hidden>{priority ? PRIORITY_SHAPE[priority] : "?"}</span>
          {priority ?? "—"}
        </span>
        <span className="min-w-0 truncate text-sm font-bold text-ink-50">
          <span className="mr-2 font-num text-ink-400">{ticket.ticket_id}</span>
          {t.report[ticket.report_id]?.(ticket.requester.name) ?? ticket.report_id}
        </span>
        <span className={`text-right text-xs font-bold tabular-nums ${urgency === "late" ? "text-crit-300" : urgency === "soon" ? "text-warn-300" : "text-ink-300"}`}>
          {ticket.status === "closed"
            ? t.ticket.closedWith(ticket.csat ?? 0)
            : risk === null
              ? ""
              : risk < 0
                ? t.ticket.overdueBy(-risk)
                : t.ticket.inTicks(risk)}
        </span>
        <span className="min-w-0 truncate text-xs text-ink-300">
          {t.status[ticket.status]} · {t.sector[ticket.requester.sector] ?? ticket.requester.sector} · {t.channel[ticket.channel]} · {clockAt(support, ticket.created_tick)}
        </span>
        <span className="text-right text-xs text-ink-300">{ticket.agent_id ? agentName(support, ticket.agent_id) : ticket.status === "closed" ? "" : t.ticket.unassigned}</span>
      </button>
    </li>
  );
});

function QueuePanel({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const filter = useSupportStore((s) => s.filter);
  const setFilter = useSupportStore((s) => s.setFilter);
  const agentId = useSupportStore((s) => s.selectedAgentId);
  const sort = useSupportStore((s) => s.sort);
  const setSort = useSupportStore((s) => s.setSort);
  const sortable = support.mode_id === "time_attack";
  const [client, setClient] = useState("");
  const [priority, setPriority] = useState("");
  const tickets = useMemo(() => {
    const list = filterTickets(support, filter, agentId);
    if (priority && support.mode_id === "help_desk") {
      return list.filter((ticket) => (ticket.priority_declared ?? ticket.impact) === priority);
    }
    return sortTickets(client && support.mode_id === "managed_services" ? list.filter((tk) => tk.client_id === client) : list,
      sortable ? sort : "risk");
  }, [support, filter, agentId, sort, sortable, client, priority]);
  const seen = useRef<Set<string>>(new Set(support.tickets.map((tk) => tk.ticket_id)));
  const fresh = new Set(support.tickets.filter((tk) => !seen.current.has(tk.ticket_id)).map((tk) => tk.ticket_id));
  // a wave's cards come in one after another (M09), never all in the same frame
  const freshOrder = tickets.filter((tk) => fresh.has(tk.ticket_id)).map((tk) => tk.ticket_id);
  useEffect(() => {
    for (const tk of support.tickets) seen.current.add(tk.ticket_id);
  });
  const filters: { id: QueueFilter; label: string }[] = [
    { id: "all", label: t.hud.filterAll },
    { id: "overdue", label: t.hud.filterOverdue },
    { id: "unassigned", label: t.hud.filterUnassigned },
    ...(agentId ? [{ id: "agent" as QueueFilter, label: `${t.hud.filterMine}: ${agentName(support, agentId)}` }] : []),
  ];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div role="radiogroup" aria-label={t.hud.queueTab} className="flex flex-wrap gap-1 px-2 pb-2">
        {filters.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}
            className={`rounded-md px-2 py-1 text-xs font-bold ${filter === f.id ? "bg-brand-400 text-ink-950" : "bg-ink-800 text-ink-200 hover:bg-ink-700"}`}>
            {f.label}
          </button>
        ))}
        <ClientFilter support={support} value={client} onChange={setClient} />
        {support.mode_id === "help_desk" && (
          <label className="flex items-center gap-1 text-xs text-ink-300">
            {t.ticket.priority}
            <select className="rounded-md bg-ink-800 px-1.5 py-1 text-xs text-ink-50" value={priority}
              data-testid="queue-priority" onChange={(event) => setPriority(event.target.value)}>
              <option value="">{t.hud.filterAll}</option>
              {Object.entries(t.priority).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        )}
        {sortable && (
          <label className="flex items-center gap-1 text-xs text-ink-300">
            {t.time.sort}
            <select className="rounded-md bg-ink-800 px-1.5 py-1 text-xs text-ink-50" value={sort} data-testid="queue-sort"
              onChange={(e) => setSort(e.target.value as QueueSort)}>
              {(Object.keys(t.time.sorts) as QueueSort[]).map((k) => <option key={k} value={k}>{t.time.sorts[k]}</option>)}
            </select>
          </label>
        )}
        <span className="ml-auto self-center text-xs tabular-nums text-ink-400">
          {t.metrics.backlog}: {support.metrics.backlog.open} · {t.metrics.overdue(support.metrics.backlog.overdue)}
        </span>
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-2" aria-label={t.hud.queueTab} data-testid="support-queue">
        {tickets.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-400">{t.hud.emptyQueue}</li>}
        {tickets.map((tk) => (
          <TicketRow key={tk.ticket_id} ticket={tk} support={support} fresh={fresh.has(tk.ticket_id)} delay={freshOrder.indexOf(tk.ticket_id) * 90} />
        ))}
      </ul>
    </div>
  );
}

// The server credits a closed ticket once, to its final assignee. Keep the sample
// visible so a new hire or a restored save is not mistaken for a full shift.
export function AgentPerformance({ agent }: { agent: SupportAgent }) {
  const t = useTranslation().support;
  const language = useGameStore((s) => s.language);
  if (agent.service_ticks == null || agent.closed_count == null || agent.quality_count == null) return null;
  const decimal = (value: number) => value.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <div data-testid={`performance-${agent.agent_id}`} className="space-y-0.5 border-t border-ink-700 pt-1 text-xs tabular-nums text-ink-300">
      <p className="flex flex-wrap justify-between gap-x-2">
        {t.agent.perHour}
        <strong className="text-ink-100">{agent.productivity_per_hour == null ? t.metrics.noSample : decimal(agent.productivity_per_hour)}</strong>
      </p>
      <p className="text-ink-400">{t.agent.service(agent.closed_count, 5 * agent.service_ticks)}</p>
      <p className="flex flex-wrap justify-between gap-x-2">
        {t.agent.keptSla}
        <strong className="text-ink-100">{agent.quality_pct == null ? t.metrics.noSample :
          `${decimal(agent.quality_pct)}% (${agent.quality_count}/${agent.closed_count})`}</strong>
      </p>
      {Boolean(agent.metrics_since_tick) && <p className="text-info-200">{t.agent.sampleSince(agent.metrics_since_tick!)}</p>}
    </div>
  );
}

function TeamPanel({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const selectedAgent = useSupportStore((s) => s.selectedAgentId);
  const selectAgent = useSupportStore((s) => s.selectAgent);
  const setFilter = useSupportStore((s) => s.setFilter);
  const finished = support.phase === "finished";
  return (
    <ul className="grid h-full min-h-0 gap-2 overflow-y-auto px-2 pb-2 sm:grid-cols-2 xl:grid-cols-4" data-testid="support-team">
      {support.agents.map((a) => {
        const selected = selectedAgent === a.agent_id;
        const ends = a.task ? Math.max(0, a.task.end_tick - support.tick) : null;
        return (
          <li key={a.agent_id} className={`iz-card flex flex-col gap-1.5 p-3 ${selected ? "ring-2 ring-brand-400" : ""}`} data-testid={`agent-${a.agent_id}`}>
            <button type="button" className="flex items-center justify-between gap-2 text-left" aria-pressed={selected}
              onClick={() => {
                selectAgent(selected ? null : a.agent_id);
                setFilter(selected ? "all" : "agent");
              }}>
              <span className="font-extrabold text-ink-50">{a.name}</span>
              <span className="iz-chip text-[11px]">{t.tier[a.tier]}</span>
            </button>
            <span className={`text-xs font-semibold ${a.busy_reason ? "text-warn-200" : "text-ok-200"}`}>
              {agentStatus(a, t)}
              {a.ticket_id ? ` · ${t.agent.workingOn(a.ticket_id)}` : ""}
              {ends !== null ? ` · ${t.ticket.ticks(ends)}` : ""}
            </span>
            <span className="flex items-center gap-2 text-xs text-ink-300">
              {t.agent.energy}
              <span className="energy-bar iz-meter h-1.5 flex-1" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={a.energy} aria-label={`${t.agent.energy} ${a.energy}`}>
                <span className={`block h-full ${a.energy < 20 ? "bg-crit-400" : a.energy < 50 ? "bg-warn-400" : "bg-ok-400"}`} style={{ width: `${a.energy}%` }} />
              </span>
              <span className="tabular-nums">{a.energy}</span>
            </span>
            <AgentPerformance agent={a} />
            {a.tired && <span className="text-[11px] text-crit-200">{t.agent.tired}</span>}
            <span className="mt-auto flex flex-wrap gap-1.5">
              <button type="button" className="iz-btn iz-btn-secondary !px-2 !py-1 text-xs" disabled={finished || Boolean(a.busy_reason) || a.energy >= 100}
                title={t.agent.breakHint} data-testid={`break-${a.agent_id}`}
                onClick={() => void sendSupportCommand("schedule_break", { agent_id: a.agent_id })}>
                <Coffee className="h-3.5 w-3.5" aria-hidden /> {t.agent.breakBtn}
              </button>
              <button type="button" className="iz-btn iz-btn-ghost !px-2 !py-1 text-xs" onClick={() => focusSupportAgent(a.agent_id)}>
                <MapPin className="h-3.5 w-3.5" aria-hidden /> {t.hud.followAgent}
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="iz-well p-3">
      <dt className="iz-label">{label}</dt>
      <dd className="mt-1 text-lg font-extrabold tabular-nums text-ink-50">{value}</dd>
      {detail && <dd className="text-xs tabular-nums text-ink-400">{detail}</dd>}
    </div>
  );
}

export function IndicatorsGrid({ metrics }: { metrics: SupportState["metrics"] }) {
  const t = useTranslation().support;
  const frac = (r: { numerator: number; denominator: number }) => t.metrics.fraction(Math.round(r.numerator * 10) / 10, r.denominator);
  return (
    <dl className="grid gap-2 sm:grid-cols-3 xl:grid-cols-4" data-testid="support-indicators">
      <Stat label={t.metrics.sla} value={metrics.sla.value === null ? t.metrics.noSample : `${formatRatio(metrics.sla, t)}%`} detail={frac(metrics.sla)} />
      <Stat label={t.metrics.csat} value={formatRatio(metrics.csat, t)} detail={`n=${metrics.csat.denominator}`} />
      <Stat label={t.metrics.tme} value={metrics.tme_minutes.value === null ? t.metrics.noSample : t.metrics.minutes(formatRatio(metrics.tme_minutes, t))} detail={`n=${metrics.tme_minutes.denominator}`} />
      <Stat label={t.metrics.tma} value={metrics.tma_minutes.value === null ? t.metrics.noSample : t.metrics.minutes(formatRatio(metrics.tma_minutes, t))} detail={`n=${metrics.tma_minutes.denominator}`} />
      <Stat label={t.metrics.lead} value={metrics.lead_time_minutes.value === null ? t.metrics.noSample : t.metrics.minutes(formatRatio(metrics.lead_time_minutes, t))} />
      <Stat label={t.metrics.fcr} value={metrics.fcr.value === null ? t.metrics.noSample : `${formatRatio(metrics.fcr, t)}%`} detail={frac(metrics.fcr)} />
      <Stat label={t.metrics.reopen} value={metrics.reopen_rate.value === null ? t.metrics.noSample : `${formatRatio(metrics.reopen_rate, t)}%`} detail={t.metrics.refusals(metrics.refusals_total)} />
      <Stat
        label={t.metrics.backlog}
        value={String(metrics.backlog.open)}
        detail={`${t.metrics.overdue(metrics.backlog.overdue)} · P1 ${metrics.backlog.by_priority.P1} · P2 ${metrics.backlog.by_priority.P2} · P3 ${metrics.backlog.by_priority.P3} · P4 ${metrics.backlog.by_priority.P4}`}
      />
    </dl>
  );
}

function LogPanel({ support }: { support: SupportState }) {
  const t = useTranslation().support;
  const events = [...support.events].reverse();
  return (
    <ol className="h-full min-h-0 space-y-1 overflow-y-auto px-3 pb-2 text-sm" aria-label={t.hud.logTab} data-testid="support-log">
      {events.map((e) => (
        <li key={e.seq} className="flex gap-3 text-ink-200">
          <span className="font-num text-xs text-ink-400">{clockAt(support, e.tick)}</span>
          <span>{t.events[e.kind]?.({ ticket: e.ticket_id, agent: agentName(support, e.agent_id), data: e.data }) ?? e.kind}</span>
        </li>
      ))}
    </ol>
  );
}

export default function SupportDock() {
  const tr = useTranslation();
  const t = tr.support;
  const support = useGameStore((s) => s.telemetry.support);
  const tab = useSupportStore((s) => s.dockTab);
  const setTab = useSupportStore((s) => s.setDockTab);
  const collapsed = useSupportStore((s) => s.dockCollapsed);
  const setCollapsed = useSupportStore((s) => s.setDockCollapsed);
  const rootRef = useRef<HTMLElement>(null);
  const mounted = Boolean(support);
  // publish the dock's height so side panels and toasts sit right above it (same contract as BottomDock)
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty("--dock-height", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    publish();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    return () => observer.disconnect();
  }, [mounted]);
  if (!support) return null;
  const openCount = support.metrics.backlog.open;
  return (
    <section ref={rootRef} className="hud-dock relative z-20 flex flex-col border-t border-ink-700/60 bg-ink-900/90" aria-label={t.hud.objectives} data-testid="support-dock">
      <div role="tablist" aria-label={t.hud.objectives} className="flex items-center gap-1 overflow-x-auto px-2 pt-1.5 [scrollbar-width:none]">
        {TABS.filter((tab) => !tab.modes || tab.modes.includes(support.mode_id)).map(({ id, icon: Icon, key }) => (
          <button key={id} type="button" role="tab" id={`support-tab-${id}`} aria-selected={tab === id} aria-controls={`support-panel-${id}`}
            data-testid={`support-tab-${id}`}
            onClick={() => setTab(id)}
            className={`hud-dock-tab flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold ${tab === id ? "text-brand-200" : "text-ink-300"}`}>
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {key === "field" ? t.field.tab : key === "investigation" ? t.investigation.tab : key === "night" ? t.night.tab : key === "clock" ? t.time.tab : key === "crisis" ? t.crisis.tab : key === "operation" ? t.survival.tab : key === "management" ? t.management.tab : key === "network" ? t.isp.tab : t.hud[key]}
            {id === "queue" && openCount > 0 && <span className="rounded-full bg-crit-500 px-1.5 text-[10px] text-white tabular-nums">{openCount}</span>}
          </button>
        ))}
        <span className="ml-auto hidden items-center gap-1 text-xs text-ink-400 md:flex">
          <ListChecks className="h-3.5 w-3.5" aria-hidden />
          {t.metrics.sla} {support.metrics.sla.value === null ? t.metrics.noSample : `${support.metrics.sla.value.toFixed(1)}%`} · {t.metrics.csat} {formatRatio(support.metrics.csat, t)}
        </span>
        <button type="button" className="iz-icon-btn" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed}
          aria-label={collapsed ? tr.common.expandDock : tr.common.collapseDock}>
          {collapsed ? <ChevronUp className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4" aria-hidden />}
        </button>
      </div>
      {!collapsed && (
        <div id={`support-panel-${tab}`} role="tabpanel" aria-labelledby={`support-tab-${tab}`} className="h-56 min-h-0 pt-2 [@media(max-height:820px)]:h-44">
          {tab === "queue" && <QueuePanel key={support.run_id} support={support} />}
          {tab === "team" && <TeamPanel support={support} />}
          {tab === "indicators" && <div className="h-full overflow-y-auto px-2 pb-2"><IndicatorsGrid metrics={support.metrics} /></div>}
          {tab === "log" && <LogPanel support={support} />}
          {tab === "field" && <FieldDockPanel support={support} />}
          {tab === "investigations" && (support.mode_id === "help_desk" ? <DeskGroups key={support.run_id} support={support} /> : <InvestigationDockPanel support={support} />)}
          {tab === "night" && <NightDockPanel support={support} />}
          {tab === "clock" && <TimeDockPanel support={support} />}
          {tab === "operation" && <SurvivalDockPanel support={support} />}
          {tab === "management" && <ManagementDockPanel support={support} />}
          {tab === "network" && <IspDockPanel support={support} />}
        </div>
      )}
    </section>
  );
}
