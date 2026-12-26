import { Gift, Lock, Trophy } from "lucide-react";
import { memo } from "react";
import { achievementCatalog, cosmeticCatalog, useCatalog } from "../../hooks/useCatalogs";
import { screenPolishStrings } from "../../i18n/screenPolishStrings";
import { useTranslation } from "../../i18n/useTranslation";
import { api } from "../../services/api";
import { useGameStore } from "../../store/useGameStore";
import { AchievementCatalogEntry } from "../../types/game";
import { playCashSound, playClickSound, playErrorSound } from "../../utils/sound";
import EmptyState from "../common/EmptyState";
import Spinner from "../common/Spinner";
import TransitionList from "../common/TransitionList";

const AchievementCard = memo(function AchievementCard({ entry, unlocked }: { entry: AchievementCatalogEntry; unlocked: boolean }) {
  const t = useTranslation();
  return (
    <div
      title={entry.description}
      className={`iz-card flex h-full items-start gap-2 p-2 transition-colors duration-slow ${
        unlocked ? "!border-brand-400/50 !bg-brand-950/30" : ""
      }`}
    >
      {/* medal: gold and lit once earned, a quiet locked tile before */}
      <span
        className={`iz-icon-tile !h-8 !w-8 !rounded-full ${unlocked ? "text-brand-300" : "text-ink-400"}`}
        role="img"
        aria-label={unlocked ? t.hud.achievements.unlocked : t.hud.achievements.locked}
      >
        {unlocked ? <Trophy className="h-4 w-4" aria-hidden /> : <Lock className="h-3.5 w-3.5" aria-hidden />}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className={`truncate text-caption font-extrabold ${unlocked ? "text-ink-50" : "text-ink-300"}`}>{entry.name}</span>
        <span className="line-clamp-2 text-micro leading-tight text-ink-400">{entry.description}</span>
        <span className={`text-micro font-bold tabular-nums ${unlocked ? "text-brand-300" : "text-ink-400"}`}>{t.hud.achievements.points(entry.prestige_points)}</span>
      </div>
    </div>
  );
});

// CAREER PROGRESSION TAB: ACHIEVEMENT CATALOG PLUS THE PRESTIGE-POINT COSMETIC SHOP. The catalogs
// come from a module-level cache (prefetched when the dock mounts), so reopening the tab never
// flashes an empty grid.
export default function AchievementsPanel() {
  const t = useTranslation();
  const unlocked = useGameStore((s) => s.telemetry.achievements_unlocked);
  const prestigePoints = useGameStore((s) => s.telemetry.prestige_points);
  const unlockedCosmetics = useGameStore((s) => s.telemetry.unlocked_cosmetics);
  const pushFloatingText = useGameStore((s) => s.pushFloatingText);
  const achievements = useCatalog(achievementCatalog);
  const cosmetics = useCatalog(cosmeticCatalog);
  const polish = screenPolishStrings(useGameStore((s) => s.language));

  const handleUnlockCosmetic = async (cosmeticId: string) => {
    playClickSound();
    try {
      await api.unlockCosmetic(cosmeticId);
      playCashSound();
    } catch (err) {
      playErrorSound();
      pushFloatingText(err instanceof Error && err.message ? err.message : t.achievements.insufficientPrestige, "danger");
    }
  };

  return (
    <div className="flex h-full">
      <div className="flex-1 overflow-y-auto p-2">
        {!achievements.data ? (
          achievements.error ? (
            <EmptyState icon={Trophy} title={t.hud.achievements.loadFailed}>
              <button
                type="button"
                onClick={achievements.reload}
                className="iz-btn iz-btn-secondary"
              >
                {t.hud.common.retry}
              </button>
            </EmptyState>
          ) : (
            <Spinner label={t.hud.achievements.loading} />
          )
        ) : achievements.data.length === 0 ? (
          <EmptyState icon={Trophy} title={t.hud.achievements.emptyTitle} hint={t.hud.achievements.emptyHint} />
        ) : (
          <TransitionList
            items={achievements.data}
            getKey={(a) => a.id}
            className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-1.5"
          >
            {(entry) => <AchievementCard entry={entry} unlocked={unlocked.includes(entry.id)} />}
          </TransitionList>
        )}
      </div>

      <div className="flex w-56 shrink-0 flex-col gap-1.5 overflow-y-auto border-l border-ink-700/60 bg-ink-950/25 p-2">
        <div className="iz-card flex items-center justify-between gap-2 px-2.5 py-2">
          <span className="iz-label">{t.achievements.prestigePoints}</span>
          <span className="iz-num text-lg leading-none text-brand-300">{prestigePoints}</span>
        </div>
        <p className="iz-label mt-1 px-0.5">{t.hud.achievements.cosmetics}</p>
        {!cosmetics.data && !cosmetics.error && <Spinner size="sm" label={t.hud.common.loading} />}
        {(cosmetics.data ?? []).map((c) => {
          const owned = unlockedCosmetics.includes(c.id);
          const missing = c.prestige_cost - prestigePoints;
          // why it cannot be bought yet: shown as the tooltip and read out with the button
          const reason = !owned && missing > 0 ? polish.needPrestige(missing) : null;
          return (
            <button
              type="button"
              key={c.id}
              onClick={() => handleUnlockCosmetic(c.id)}
              disabled={owned || prestigePoints < c.prestige_cost}
              title={reason ?? c.name}
              className={`iz-card iz-card-interactive flex items-center justify-between gap-1 px-2 py-1.5 text-left disabled:cursor-not-allowed disabled:hover:bg-ink-800/70 ${
                owned ? "!border-ok-500/40 disabled:cursor-default" : "disabled:opacity-70"
              }`}
            >
              <span className="flex min-w-0 items-center gap-1 truncate text-caption font-bold text-ink-100">
                <Gift className="h-3 w-3 shrink-0 text-ink-300" aria-hidden />
                {c.name}
              </span>
              <span className={`iz-chip shrink-0 !px-1.5 !py-0 !text-micro ${owned ? "text-ok-300" : reason ? "text-ink-300" : "text-brand-300"}`}>
                {reason && <Lock className="h-2.5 w-2.5" aria-hidden />}
                {owned ? t.achievements.owned : c.prestige_cost}
              </span>
              {reason && <span className="sr-only">{reason}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
