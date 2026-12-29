import { Check, CornerDownRight, Lock, Sparkles } from "lucide-react";
import { memo, useMemo } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { UpgradeCategoryKey } from "../../i18n/translations";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { claimLocalSpend } from "../../utils/localSpendClaims";
import { playCashSound, playClickSound, playErrorSound } from "../../utils/sound";
import { runExclusive, usePendingActions } from "../../hooks/useAsyncAction";
import { useChangeSeq } from "../../hooks/useChangeSeq";
import { IconTile } from "../common/ui";
import { UpgradeDef, UPGRADES } from "./upgradeCatalog";

// one accent per branch, shown as the branch dot and its header colour
const CATEGORY_COLOR: Record<UpgradeCategoryKey, string> = {
  observability: "text-info-300",
  resilience: "text-violet-300",
  facility: "text-brand-300",
};

const CATEGORY_GROUPS: UpgradeCategoryKey[] = ["observability", "resilience", "facility"];

const upgradeKey = (id: string) => `upgrade:${id}`;

// dependency tree: list of { upgradeId, children } per category
function buildTree(upgrades: UpgradeDef[]): Map<string | null, UpgradeDef[]> {
  const map = new Map<string | null, UpgradeDef[]>();
  for (const upg of upgrades) {
    const key = upg.prerequisite;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(upg);
  }
  return map;
}

interface UpgradeCardProps {
  upg: UpgradeDef;
  budget: number;
  purchasedUpgrades: string[];
  pending: boolean;
  onPurchase: (upg: UpgradeDef) => void;
}

const UpgradeCard = memo(function UpgradeCard({ upg, budget, purchasedUpgrades, pending, onPurchase }: UpgradeCardProps) {
  const t = useTranslation();
  const Icon = upg.icon;
  const copy = t.upgrades.actions[upg.upgradeId];
  const owned = purchasedUpgrades.includes(upg.upgradeId);
  const prereqMet = !upg.prerequisite || purchasedUpgrades.includes(upg.prerequisite);
  const prereqName = upg.prerequisite ? t.upgrades.actions[upg.prerequisite].name : null;
  const affordable = budget >= upg.cost;
  const disabled = owned || !prereqMet || !affordable || pending;
  const price = `−$${upg.cost.toLocaleString()}`;
  // purchase confirmation: the card plays one short reward flourish the moment it becomes owned
  const ownedSeq = useChangeSeq(owned);
  const justBought = owned && ownedSeq > 0;

  return (
    <button
      type="button"
      onClick={() => onPurchase(upg)}
      disabled={disabled}
      aria-busy={pending}
      // the tooltip says why a locked / unaffordable card cannot be bought, not just its price
      title={
        owned
          ? copy.description
          : !prereqMet
          ? t.hud.upgrades.requires(prereqName ?? "")
          : !affordable
          ? t.hud.upgrades.shortBy(`$${(upg.cost - budget).toLocaleString()}`)
          : t.hud.upgrades.buyTitle(copy.name, price)
      }
      className={`iz-card group relative w-full overflow-hidden p-2.5 text-left transition-[background-color,border-color,box-shadow,transform] duration-base disabled:cursor-not-allowed ${
        owned
          ? "!border-ok-500/50 !bg-ok-950/35"
          : !prereqMet
          ? "opacity-70"
          : !affordable
          ? ""
          : "!border-ink-500/70 hover:-translate-y-px hover:!border-brand-400/60 hover:shadow-lift"
      }`}
    >
      {justBought && (
        <span key={ownedSeq} aria-hidden className="motion-only pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
          <span className="absolute inset-y-0 left-0 w-1/3 animate-reward-sheen bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        </span>
      )}
      <span className="mb-1.5 flex items-center gap-2">
        <span key={justBought ? ownedSeq : 0} className={`relative ${justBought ? "animate-reward-pop" : ""}`}>
          <IconTile icon={owned ? Check : Icon} tone={owned ? "ok" : prereqMet ? "brand" : "ink"} size="sm" />
          {justBought && <span aria-hidden className="motion-only absolute inset-0 rounded-lg ring-2 ring-ok-300 animate-reward-ring" />}
        </span>
        <span className={`truncate text-[13px] font-extrabold leading-tight ${prereqMet ? "text-ink-50" : "text-ink-400"}`}>{copy.name}</span>
        {justBought && (
          <span className="iz-chip ml-auto shrink-0 text-ok-300 animate-pop-in">
            <Sparkles className="h-3 w-3" aria-hidden />
            {t.flow.upgradeInstalled}
          </span>
        )}
      </span>

      <span className="mb-2 block line-clamp-2 text-caption leading-tight text-ink-300">{copy.description}</span>

      <span className="flex items-center justify-between gap-2 text-caption font-bold tabular-nums">
        {owned ? (
          <span className="flex items-center gap-1 text-ok-300">
            <Check className="h-3 w-3" aria-hidden /> {t.upgrades.owned}
          </span>
        ) : !prereqMet ? (
          <span className="flex min-w-0 items-center gap-1 text-ink-300">
            <Lock className="h-3 w-3 shrink-0" aria-hidden />
            <span className="truncate">{t.hud.upgrades.requires(prereqName ?? "")}</span>
          </span>
        ) : (
          <>
            {/* prices are a plain neutral: red is kept for alarms, a cost is not one */}
            <span className={`iz-chip ${affordable ? "text-brand-300" : "text-ink-400"}`}>{price}</span>
            {!affordable && <span className="text-warn-300">{t.hud.upgrades.shortBy(`$${(upg.cost - budget).toLocaleString()}`)}</span>}
          </>
        )}
      </span>
    </button>
  );
});

// TECH TREE SHOP: VISUAL DEPENDENCY GRAPH + UPGRADE CARDS
export default function UpgradesTreePanel() {
  const t = useTranslation();
  const budget = useGameStore((s) => s.telemetry.budget);
  const purchasedUpgrades = useGameStore((s) => s.telemetry.purchased_upgrades);
  const pushFloatingText = useGameStore((s) => s.pushFloatingText);
  const pushKpiEvent = useGameStore((s) => s.pushKpiEvent);
  const pending = usePendingActions();

  const tree = useMemo(() => buildTree(UPGRADES), []);

  const handlePurchase = (upg: UpgradeDef) => {
    playClickSound();
    const copy = t.upgrades.actions[upg.upgradeId];
    void runExclusive(upgradeKey(upg.upgradeId), () => api.purchaseUpgrade(upg.upgradeId), {
      // pending until telemetry shows the upgrade as owned, so a double click cannot buy twice
      confirmed: (s) => s.telemetry.purchased_upgrades.includes(upg.upgradeId),
      onSuccess: () => {
        pushFloatingText(`-$${upg.cost.toLocaleString()} :: ${copy.name}`, "info");
        claimLocalSpend("UPGRADE_PURCHASED");
        pushKpiEvent("budget", -upg.cost, copy.name);
        playCashSound();
      },
      onError: (err) => {
        playErrorSound();
        pushFloatingText(err instanceof Error && err.message ? err.message : t.upgrades.insufficientBudget, "danger");
      },
    });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto p-3">
        {/* one column per tech branch on wide screens, so the whole tree is visible at a glance
            inside the short dock; narrow screens stack the branches */}
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {CATEGORY_GROUPS.map((cat) => {
            const rootNodes = (tree.get(null) ?? []).filter((u) => u.category === cat);
            if (rootNodes.length === 0) return null;

            return (
              <section key={cat}>
                <h3 className={`iz-label mb-2 flex items-center gap-2 !text-inherit ${CATEGORY_COLOR[cat]}`}>
                  <span aria-hidden className="h-2 w-2 rounded-full bg-current shadow-[0_0_8px_currentColor]" />
                  {t.upgrades.categories[cat]}
                </h3>

                <div className="grid grid-cols-1 gap-3">
                  {rootNodes.map((root) => {
                    const children = tree.get(root.upgradeId) ?? [];
                    return (
                      <div key={root.upgradeId} className="flex flex-col gap-2">
                        <UpgradeCard
                          upg={root}
                          budget={budget}
                          purchasedUpgrades={purchasedUpgrades}
                          pending={pending.has(upgradeKey(root.upgradeId))}
                          onPurchase={handlePurchase}
                        />
                        {children.length > 0 && (
                          <div className="ml-4 flex flex-col items-stretch gap-1 border-l-2 border-dashed border-ink-600/70 pl-3">
                            <span className="mb-0.5 flex items-center gap-1 text-micro text-ink-400">
                              <CornerDownRight className="h-3 w-3" aria-hidden />
                              {t.hud.upgrades.nextTier}
                            </span>
                            {children.map((child) => (
                              <UpgradeCard
                                key={child.upgradeId}
                                upg={child}
                                budget={budget}
                                purchasedUpgrades={purchasedUpgrades}
                                pending={pending.has(upgradeKey(child.upgradeId))}
                                onPurchase={handlePurchase}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
