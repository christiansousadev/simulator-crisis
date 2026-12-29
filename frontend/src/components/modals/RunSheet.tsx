import { useEffect, useState } from "react";
import { sentence, translateDifficulty } from "../../i18n/dynamicContent";
import { menuStrings } from "../../i18n/menuStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { getDayNumber, getHourOfDay } from "../../utils/officeClock";
import { companies } from "../../utils/playerId";
import { scenarioName } from "../../utils/scenarioName";
import { formatClock } from "../support/supportFormat";

// THE SHIFT SHEET OF THE RUN THAT IS WAITING: who, which operation, when, how it stands and what is
// left to do. Every line is live server data; a line without data is not printed.
export default function RunSheet({ player }: { player: string }) {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const m = menuStrings(language);
  const tick = useGameStore((s) => s.telemetry.tick);
  const sla = useGameStore((s) => s.telemetry.sla_percentage);
  const budget = useGameStore((s) => s.telemetry.budget);
  const difficulty = useGameStore((s) => s.telemetry.difficulty);
  const scenarioId = useGameStore((s) => s.telemetry.active_scenario?.scenario_id ?? null);
  const openIncidents = useGameStore((s) => s.telemetry.active_incidents.length);
  const support = useGameStore((s) => s.telemetry.support ?? null);
  const [rank, setRank] = useState<string | null>(null);

  // the role belongs to the career file on the server; a player without a career has no role line
  useEffect(() => {
    let live = true;
    api.getCareer().then((view) => live && setRank(view.started ? view.rank_id ?? null : null)).catch(() => undefined);
    return () => { live = false; };
  }, [player]);

  const company = companies().find((row) => row.id === player)?.name;
  const goal = support?.objectives.find((o) => !o.met);
  const rows: [string, string][] = [];
  if (company) rows.push([m.runCompany, company]);
  if (rank && t.career.ranks[rank]) rows.push([m.runRole, t.career.ranks[rank].title]);
  if (support) {
    rows.push([m.runClock, `${t.support.hud.shift(support.shift_index)}, ${formatClock(support.clock_minute)}`]);
    rows.push([m.runNow, m.runTickets(support.metrics.backlog.open)]);
    if (support.metrics.sla.value !== null) rows.push([t.support.metrics.sla, `${support.metrics.sla.value.toFixed(1)}%`]);
  } else {
    rows.push([m.runClock, `${t.common.day} ${getDayNumber(tick)}, ${getHourOfDay(tick).toString().padStart(2, "0")}:00`]);
    rows.push([m.runNow, t.flow.incidentsOpen(openIncidents)]);
    rows.push([t.flow.slaLabel, `${sla.toFixed(1)}%`]);
    rows.push([t.flow.cashLabel, `$${Math.round(budget).toLocaleString(language)}`]);
  }

  return (
    <section className="m-run m-paper m-clip" data-testid={support ? "continue-support" : "continue-classic"} aria-label={m.runSheet}>
      <h2>{support ? t.support.modes[support.mode_id]?.title ?? support.mode_id : scenarioName(t, scenarioId)}</h2>
      <p className="text-[0.9375rem]" style={{ color: "var(--m-ink-soft)" }}>
        {support ? t.support.difficulty[support.difficulty].name : sentence(translateDifficulty(difficulty ?? "standard", language))}
      </p>
      <hr className="m-rule" />
      <dl>
        {rows.map(([k, v]) => (
          <div key={k} className="contents"><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      {goal && (
        <p className="mt-3 border-l-4 pl-3 text-[0.9375rem] leading-snug" style={{ borderColor: "var(--m-sun-deep)" }}>
          <span className="block font-bold">{m.runGoal}</span>
          {t.support.objectives[goal.id]?.(String(goal.value ?? "—"), String(goal.target))}
        </p>
      )}
    </section>
  );
}
