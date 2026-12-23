import { KeyboardEvent, useEffect, useState } from "react";
import type { CosmeticIdKey } from "../../i18n/translations";
import { useTranslation } from "../../i18n/useTranslation";
import {
  sentence,
  translateDifficulty,
  translateObjective,
  translateOperatorRank,
  translateOutcome,
} from "../../i18n/dynamicContent";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { CareerRecord, CareerSummary, CosmeticCatalogEntry } from "../../types/game";
import { playUiConfirmSound } from "../../utils/sound";
import { menuStrings } from "../../i18n/menuStrings";
import CableNav, { CableOption } from "../menu/CableNav";
import { Choice } from "../menu/Controls";
import Key from "../menu/Key";
import Stage from "../menu/Stage";
import { DecorPiece, Trophy } from "../menu/Trophy";
import { scenarioName } from "../../utils/scenarioName";

type LeaderboardScope = "mine" | "global";
type OrderByMode = "recorded_at" | "days_survived" | "sla";
type HallTab = "records" | "cosmetics";

// stable fallback so the selector never hands React a fresh [] on every store update
const NO_COSMETICS: string[] = [];

// mirrors app.engine.cosmetics.COSMETIC_CATALOG: shown when the catalog endpoint is unreachable so
// the shop still renders (names and descriptions are replaced by the localized copy anyway)
export const DEFAULT_COSMETICS: CosmeticCatalogEntry[] = [
  { id: "golden_coffee_machine", name: "Golden Coffee Machine", description: "", prestige_cost: 200 },
  { id: "executive_leather_sofa", name: "Executive Leather Sofa", description: "", prestige_cost: 150 },
  { id: "marble_reception_desk", name: "Marble Reception Desk", description: "", prestige_cost: 300 },
];

// THE TROPHY SHELF. Every finished classic game stands on it as an object: a cup for a victory (its
// metal is the level), a scorched server for a lost mission, a packed box for a bankruptcy. Choosing
// one opens its record on the ledge. The second tab is the decor shop.
const SHELF_PLACES = 10;

export default function HallOfFameModal() {
  const t = useTranslation();
  const language = useGameStore((s) => s.language);
  const open = useGameStore((s) => s.hallOfFameOpen);
  const close = useGameStore((s) => s.closeHallOfFame);

  const [scope, setScope] = useState<LeaderboardScope>("mine");
  const [orderBy, setOrderBy] = useState<OrderByMode>("recorded_at");
  const [selectedScenario, setSelectedScenario] = useState<string>("all");
  const [records, setRecords] = useState<CareerRecord[]>([]);
  const [careerSummary, setCareerSummary] = useState<CareerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<HallTab>("records");
  const [cosmeticsCatalog, setCosmeticsCatalog] = useState<CosmeticCatalogEntry[]>([]);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockNotice, setUnlockNotice] = useState<string | null>(null);

  const prestigePoints = useGameStore((s) => s.telemetry.prestige_points ?? 0);
  const unlockedCosmetics = useGameStore((s) => s.telemetry.unlocked_cosmetics ?? NO_COSMETICS);
  const shop = t.hallOfFame.shop;

  // the catalog is static for the app's lifetime: fetch it once per opening, not on every
  // leaderboard filter change like the records below
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setUnlockError(null);
    setUnlockNotice(null);
    api
      .getCosmeticCatalog()
      .then((cat) => {
        if (!cancelled && cat?.length) setCosmeticsCatalog(cat);
      })
      .catch(() => {
        // offline or older backend: the bundled DEFAULT_COSMETICS keep the shop usable
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);

    const scenarioFilter = selectedScenario === "all" ? undefined : selectedScenario;

    const fetcher =
      scope === "global"
        ? () => api.getGlobalCareerRecords(orderBy)
        : () => api.getCareerRecords(orderBy, scenarioFilter);

    Promise.all([fetcher().then((recs) => ({ recs, ok: true })).catch(() => ({ recs: [] as CareerRecord[], ok: false })), api.getCareerSummary().catch(() => null)])
      .then(([result, summary]) => {
        if (!cancelled) {
          setRecords(result.recs);
          setFailed(!result.ok);
          setCareerSummary(summary);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, scope, orderBy, selectedScenario, reloadSeq]);

  // localized copy keyed by id; an id this client does not know yet keeps the backend's own text
  const localize = (entry: CosmeticCatalogEntry): CosmeticCatalogEntry => {
    const copy = shop.items[entry.id as CosmeticIdKey];
    return copy ? { ...entry, name: copy.name, description: copy.description } : entry;
  };
  const catalogItems = (cosmeticsCatalog.length > 0 ? cosmeticsCatalog : DEFAULT_COSMETICS).map(localize);

  const handleUnlockCosmetic = async (item: CosmeticCatalogEntry) => {
    if (unlockingId) return;
    setUnlockingId(item.id);
    setUnlockError(null);
    setUnlockNotice(null);
    try {
      const res = await api.unlockCosmetic(item.id);
      if (!res.success) throw new Error("unlock rejected");
      playUiConfirmSound();
      // optimistic mirror of the server's answer; the next telemetry frame carries the same values
      useGameStore.setState((prev) => {
        const owned = prev.telemetry.unlocked_cosmetics ?? [];
        return {
          telemetry: {
            ...prev.telemetry,
            prestige_points: res.prestige_points,
            unlocked_cosmetics: owned.includes(item.id) ? owned : [...owned, item.id],
          },
        };
      });
      setUnlockNotice(shop.unlockedToast(item.name));
    } catch {
      setUnlockError(shop.unlockFailed);
    } finally {
      setUnlockingId(null);
    }
  };

  // roving tab focus: Left / Right / Home / End move between the two views
  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const order: HallTab[] = ["records", "cosmetics"];
    const index = order.indexOf(activeTab);
    let next: HallTab | null = null;
    if (e.key === "ArrowRight") next = order[(index + 1) % order.length];
    else if (e.key === "ArrowLeft") next = order[(index - 1 + order.length) % order.length];
    else if (e.key === "Home") next = order[0];
    else if (e.key === "End") next = order[order.length - 1];
    if (!next) return;
    e.preventDefault();
    setActiveTab(next);
    document.getElementById(`hof-tab-${next}`)?.focus();
  };

  const toggleExpand = (id: string) => {
    playUiConfirmSound();
    setExpandedRecordId((prev) => (prev === id ? null : id));
  };

  const scenarioOptions = [
    { id: "all", label: t.hallOfFame.allScenarios },
    { id: "sandbox", label: t.hallOfFame.sandbox },
    { id: "black_friday_rush", label: t.scenarios.names.black_friday_rush },
    { id: "chaos_engineering_drill", label: t.scenarios.names.chaos_engineering_drill },
    { id: "ransomware_infiltration", label: t.scenarios.names.ransomware_infiltration },
    ...["deployment_rollback", "third_party_outage", "ddos_global", "custom"].map((id) => ({ id, label: scenarioName(t, id) })),
  ];

  const m = menuStrings(language);
  const active = records.find((r) => r.id === expandedRecordId) ?? null;
  const nameOf = (r: CareerRecord) => (r.scenario_id ? scenarioName(t, r.scenario_id) : t.hallOfFame.sandbox);
  const dateOf = (r: CareerRecord) => {
    if (!r.recorded_at) return "";
    const d = new Date(r.recorded_at);
    return Number.isNaN(d.getTime()) ? r.recorded_at : d.toLocaleDateString(language, { day: "numeric", month: "short", year: "numeric" });
  };
  const kindOf = (r: CareerRecord) => (r.outcome === "victory" ? "cup" : r.outcome === "scenario_defeat" ? "server" : "box") as "cup" | "server" | "box";
  const tab = (id: HallTab) => ({
    role: "tab" as const,
    id: `hof-tab-${id}`,
    "aria-selected": activeTab === id,
    "aria-controls": `hof-panel-${id}`,
    tabIndex: activeTab === id ? 0 : -1,
    preselected: activeTab === id,
    itemKey: id,
    onClick: () => setActiveTab(id),
  });

  return (
    <Stage
      open={open}
      onClose={close}
      labelledBy="hof-title"
      layer="system"
      className="m-hall"
      back={{ label: t.common.close, onClick: close }}
      heading={<h2 id="hof-title" className="m-stage-title">{t.hallOfFame.title}</h2>}
      wall={
        <>
          <CableNav label={t.hallOfFame.viewsLabel} hover={false} onCurrent={(key) => setActiveTab(key as HallTab)}>
            <div role="tablist" aria-orientation="vertical" aria-label={t.hallOfFame.viewsLabel} onKeyDown={handleTabKeyDown}>
              <CableOption {...tab("records")} label={t.hallOfFame.rankings} />
              <CableOption {...tab("cosmetics")} label={shop.tab} />
            </div>
          </CableNav>
          {careerSummary && (
            <div className="m-side">
              <p><strong>{translateOperatorRank(careerSummary.operator_rank_key, careerSummary.operator_rank, language)}</strong></p>
              <dl className="m-dials !mt-3">
                <div><dt>{t.flow.runs}</dt><dd>{careerSummary.total_runs}</dd></div>
                <div><dt>{m.victories}</dt><dd>{careerSummary.victories}</dd></div>
                <div><dt>{t.flow.prestige}</dt><dd>{careerSummary.lifetime_prestige}</dd></div>
              </dl>
            </div>
          )}
        </>
      }
      board={activeTab === "records" && active ? (
        <div id={`hof-details-${active.id}`} key={active.id} className="m-record m-swap">
          <div>
            <h3>{nameOf(active)}</h3>
            <p>{sentence(translateOutcome(active.outcome, language))}, {translateDifficulty(active.difficulty ?? "standard", language).toLowerCase()}</p>
          </div>
          <dl className="m-lines">
            <div><dt>SLA</dt><dd>{active.final_sla_percentage.toFixed(2)}%</dd></div>
            <div><dt>{t.hallOfFame.incidentsLabel}</dt><dd>{t.hallOfFame.resolvedOfTotal(active.incidents_resolved ?? 0, active.incidents_total ?? 0)}</dd></div>
            <div><dt>{t.hallOfFame.techDebtRepLabel}</dt><dd>{active.final_tech_debt ?? "–"} / {active.final_reputation?.toFixed(0) ?? "–"}</dd></div>
            <div><dt>{t.debrief.remainingBudget}</dt><dd>${active.final_budget.toLocaleString(language, { maximumFractionDigits: 0 })}</dd></div>
            <div><dt>{t.hallOfFame.recordedAtLabel}</dt><dd>{dateOf(active) || "–"}</dd></div>
          </dl>
          {active.objectives && active.objectives.length > 0 && (
            <div>
              <h4>{t.hallOfFame.objectivesSnapshot}</h4>
              <ul className="m-tasks">{active.objectives.map((o) => <li key={o.id} data-met={o.done}><i aria-hidden="true" /><span>{translateObjective(o.id, o.description, language)}</span></li>)}</ul>
            </div>
          )}
        </div>
      ) : undefined}
      sheet={activeTab === "cosmetics" ? (
        <div id="hof-panel-cosmetics" role="tabpanel" aria-labelledby="hof-tab-cosmetics" className="m-cabinet">
          <header>
            <div>
              <h3>{shop.heading}</h3>
              <p>{shop.intro}</p>
            </div>
            <dl className="m-dials !m-0 !border-0 !p-0">
              <div><dt>{shop.balance}</dt><dd data-testid="shop-balance">{prestigePoints} {t.flow.prestige}</dd></div>
            </dl>
          </header>
          {/* unlock outcome: errors interrupt, confirmations are announced politely */}
          {unlockError && <p role="alert" className="m-warn">{unlockError}</p>}
          <p role="status" className={unlockNotice ? "m-note" : "sr-only"} data-tone="ok">{unlockNotice ?? ""}</p>
          <ul className="m-window-shop">
            {catalogItems.map((item) => {
              const isUnlocked = unlockedCosmetics.includes(item.id);
              const canAfford = prestigePoints >= item.prestige_cost;
              return (
                <li key={item.id} data-testid={`cosmetic-${item.id}`} data-owned={isUnlocked || undefined}>
                  <DecorPiece id={item.id} />
                  <div>
                    <h4>{item.name}</h4>
                    <p>{item.description}</p>
                    {isUnlocked ? <p className="m-owned">{shop.installed}</p> : (
                      <>
                        <Key size="sm" tone="go" disabled={!canAfford || unlockingId !== null} aria-busy={unlockingId === item.id}
                          aria-label={`${shop.unlock(item.prestige_cost)}: ${item.name}`}
                          aria-describedby={canAfford ? undefined : `hof-need-${item.id}`}
                          onClick={() => void handleUnlockCosmetic(item)}>{shop.unlock(item.prestige_cost)}</Key>
                        {!canAfford && <p id={`hof-need-${item.id}`}>{shop.needMore(item.prestige_cost - prestigePoints)}</p>}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="m-bank-note">{shop.installedCount(catalogItems.filter((c) => unlockedCosmetics.includes(c.id)).length, catalogItems.length)}</p>
        </div>
      ) : (
        <div id="hof-panel-records" role="tabpanel" aria-labelledby="hof-tab-records" className="m-cabinet">
          <div className="m-filters">
            <div role="group" aria-label={t.flow.scopeLabel} className="m-pick">
              <button type="button" aria-pressed={scope === "mine"} onClick={() => setScope("mine")}>{t.hallOfFame.myRecords}</button>
              <button type="button" aria-pressed={scope === "global"} onClick={() => setScope("global")}>{t.hallOfFame.global}</button>
            </div>
            <Choice label={t.flow.sortLabel} value={orderBy} onPick={setOrderBy}
              options={[{ id: "recorded_at", label: t.hallOfFame.recentRuns }, { id: "days_survived", label: t.debrief.survivalDuration }, { id: "sla", label: "SLA" }]} />
            {scope === "mine" && (
              <select className="m-field" aria-label={t.hallOfFame.filterScenario} value={selectedScenario} onChange={(e) => setSelectedScenario(e.target.value)}>
                {scenarioOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            )}
          </div>
          <div aria-live="polite" aria-busy={loading}>
            {loading && <p className="m-note">{t.flow.loading}</p>}
            {!loading && failed && (
              <div className="m-shelf-empty">
                <p>{t.flow.loadFailed}</p>
                <Key onClick={() => setReloadSeq((n) => n + 1)}>{t.flow.retry}</Key>
              </div>
            )}
            {!loading && !failed && records.length === 0 && <div className="m-shelf-empty"><p>{t.hallOfFame.empty}</p></div>}
          </div>
          {!loading && !failed && records.length > 0 && (
            <ol className="m-shelves">
              {records.map((r, i) => (
                <li key={r.id}>
                  <button type="button" aria-expanded={expandedRecordId === r.id} aria-controls={`hof-details-${r.id}`} onClick={() => toggleExpand(r.id)}>
                    <Trophy kind={kindOf(r)} level={r.difficulty ?? "standard"} />
                    <span className="m-engraved">
                      <strong>{nameOf(r)}</strong>
                      <span>SLA {r.final_sla_percentage.toFixed(2)}%, {t.hallOfFame.daysSurvived(r.days_survived)}</span>
                      <span>{r.prestige_legacy ? "" : `+${shop.cost(r.prestige_earned)}`}{scope === "global" ? ` ${t.hallOfFame.anonymousPlayer(r.player_id.slice(0, 6))}` : ""}</span>
                    </span>
                    {orderBy !== "recorded_at" && <b className="m-place">{i + 1}</b>}
                  </button>
                </li>
              ))}
              {/* the cabinet has room for more: bare boards, nothing to read or reach */}
              {Array.from({ length: Math.max(0, SHELF_PLACES - records.length) }, (_, i) => <li key={`free-${i}`} className="m-vacant" role="presentation" aria-hidden="true" />)}
            </ol>
          )}
          {!loading && !failed && records.length > 0 && !active && <p className="m-bank-note">{m.shelfHint}</p>}
        </div>
      )}
    />
  );
}
