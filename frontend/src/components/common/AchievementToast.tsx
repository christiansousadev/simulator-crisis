import { Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { usePresence } from "../../hooks/usePresence";
import { useTranslation } from "../../i18n/useTranslation";
import { useGameStore } from "../../store/useGameStore";

const AUTO_DISMISS_MS = 5000;
const EXIT_MS = 220;

// CELEBRATORY GOLD TOAST FOR A NEWLY UNLOCKED CAREER ACHIEVEMENT. Sits top-centre, clear of the
// objective tracker and incident alerts in the top-right and the camera controls in the top-left,
// and the combat-text stack that lives above the dock.
export default function AchievementToast() {
  const t = useTranslation();
  const toast = useGameStore((s) => s.achievementToast);
  const dismiss = useGameStore((s) => s.dismissAchievementToast);
  const { data, mounted, closing } = usePresence(toast, EXIT_MS);
  // the reward stays up while the player is reading it (pointer over it or keyboard focus on it);
  // the countdown restarts once they move on
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(dismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [toast, dismiss, held]);

  useEffect(() => {
    if (!toast) setHeld(false);
  }, [toast]);

  if (!mounted || !data) return null;

  return (
    <div className="achievement-toast pointer-events-none fixed inset-x-0 top-28 z-toast flex justify-center px-4">
      <button
        type="button"
        role="status"
        aria-live="polite"
        onClick={dismiss}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        className={`iz-pop pointer-events-auto relative flex items-center gap-3.5 overflow-hidden !rounded-2xl !border-brand-400/70 py-3 pl-3 pr-5 text-left ${
          closing ? "animate-item-out" : "animate-pop-in"
        }`}
      >
        {/* one light sweep across the card: the reward flourish (off with reduced motion) */}
        <span aria-hidden className="motion-only pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-reward-sheen bg-gradient-to-r from-transparent via-brand-200/25 to-transparent" />
        <span className="relative">
          <span aria-hidden className="motion-only absolute inset-0 rounded-full ring-2 ring-brand-300 animate-reward-ring" />
          <span className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-b from-brand-300 to-brand-500 text-ink-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_6px_18px_-6px_rgb(var(--brand-500)/0.8)] animate-reward-pop">
            <Trophy className="h-6 w-6" strokeWidth={2.25} aria-hidden />
          </span>
        </span>
        <span className="relative block">
          <span className="iz-label block !text-brand-300">{t.achievements.unlockedToast}</span>
          <span className="iz-title block text-base leading-tight">{data.name}</span>
          <span className="mt-0.5 inline-flex items-center gap-1 text-caption font-bold tabular-nums text-brand-200">
            +{data.prestigePoints} {t.achievements.prestigePoints}
          </span>
        </span>
      </button>
    </div>
  );
}
