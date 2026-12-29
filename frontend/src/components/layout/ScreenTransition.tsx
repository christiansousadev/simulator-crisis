import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { useFlowStore } from "../../store/useFlowStore";
import { useGameStore } from "../../store/useGameStore";
import { getDayNumber, getHourOfDay } from "../../utils/officeClock";
import { usePresence } from "../../hooks/usePresence";
import "../menu/menu.css";
import Wordmark from "../menu/Wordmark";

const BANNER_MS = 2600;
const DOOR_OPEN_MS = 540;

// THE LAYER THAT STITCHES SCREENS TOGETHER. While a shift is prepared the reception wall slides shut
// over everything; when the server answers it opens on the new office (nothing is waited for: the door
// opens the moment the run is ready). When the clock starts, a plate with the day drops in. Every piece
// is pointer-events-none, so it can never swallow a click, even mid-animation.
export default function ScreenTransition() {
  const t = useTranslation();
  const deploying = useFlowStore((s) => s.deploying);
  const shiftBannerSeq = useFlowStore((s) => s.shiftBannerSeq);
  const door = usePresence(deploying, DOOR_OPEN_MS);
  const [banner, setBanner] = useState<{ seq: number; text: string } | null>(null);
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    if (shiftBannerSeq === 0) return;
    // the clock is read once, when the plate appears, so it never ticks under the player's eyes
    const tick = useGameStore.getState().telemetry.tick;
    const text = tRef.current.flow.shiftStarted(getDayNumber(tick), `${getHourOfDay(tick).toString().padStart(2, "0")}:00`);
    setBanner({ seq: shiftBannerSeq, text });
    const timer = setTimeout(() => setBanner(null), BANNER_MS);
    return () => clearTimeout(timer);
  }, [shiftBannerSeq]);

  return (
    <>
      {door.mounted && door.data && (
        <div role="status" aria-live="polite" className="m-door z-system" data-closing={door.closing || undefined}>
          <div className="m-door-leaf">
            <Wordmark as="p" />
            <p>{t.flow.deploying(door.data.label)}</p>
            <div className="m-door-line" aria-hidden="true"><i /></div>
          </div>
        </div>
      )}

      {banner && (
        <div className="fixed inset-x-0 top-20 z-system pointer-events-none flex justify-center px-4">
          <div key={banner.seq} role="status" aria-live="polite" className="m-plate m-shift">{banner.text}</div>
        </div>
      )}
    </>
  );
}
