import { useEffect, useRef, useState } from "react";

// how long an engineer stops and stares at the failing rack when an alarm first hits
export const NOTICE_MS = 2600;

// THE "WHAT WAS THAT?" BEAT. On the rising edge of an alarm the engineer stops typing and looks at
// the failing rack for `durationMs`. The beat must end in every case, so it is cleared:
//   * when its timer runs out;
//   * as soon as the alarm clears (an incident resolved in less than the beat used to leave the
//     timer cancelled by the effect cleanup and `noticing` stuck at true forever — a person that
//     never typed again);
//   * on unmount (fired, transferred to another sprite, new game, loaded save).
// The returned flag is additionally gated by `active`, so even a stale state can never keep someone
// staring at a healthy rack. A second alarm while the first is still on does not restart the beat.
export function useAlarmNotice(active: boolean, durationMs: number = NOTICE_MS): boolean {
  const [noticing, setNoticing] = useState(false);
  const prev = useRef(active);
  const duration = useRef(durationMs);
  duration.current = durationMs;
  useEffect(() => {
    const was = prev.current;
    prev.current = active;
    if (!active) {
      setNoticing(false);
      return;
    }
    if (was) return;
    setNoticing(true);
    const timer = setTimeout(() => setNoticing(false), duration.current);
    return () => {
      clearTimeout(timer);
      // whatever re-runs this effect (the alarm clearing, unmount) also ends the beat
      setNoticing(false);
    };
  }, [active]);
  return noticing && active;
}
