import { memo } from "react";
import { useChangeSeq } from "../../hooks/useChangeSeq";
import { useTranslation } from "../../i18n/useTranslation";
import { Translations } from "../../i18n/translations";
import { useGameStore } from "../../store/useGameStore";
import { DefconLevel, selectDefconLevel } from "../../utils/defcon";

const LEVEL_STYLE: Record<DefconLevel, { text: string; tile: string; pulse: boolean; glitch: boolean }> = {
  5: { text: "text-ok-300", tile: "text-ok-400", pulse: false, glitch: false },
  4: { text: "text-info-300", tile: "text-info-400", pulse: false, glitch: false },
  3: { text: "text-warn-300", tile: "text-warn-400", pulse: false, glitch: false },
  2: { text: "text-crit-300", tile: "text-crit-400", pulse: true, glitch: false },
  1: { text: "text-crit-200", tile: "text-crit-400", pulse: true, glitch: true },
};

function levelLabel(t: Translations, level: DefconLevel): string {
  switch (level) {
    case 5:
      return t.defcon.level5;
    case 4:
      return t.defcon.level4;
    case 3:
      return t.defcon.level3;
    case 2:
      return t.defcon.level2;
    case 1:
      return t.defcon.level1;
  }
}

// MILITARY-STYLE TACTICAL THREAT BADGE: DEFCON 5 (NOMINAL, NEON GREEN) DOWN TO DEFCON 1
// (IMMINENT COLLAPSE, PULSING RED WITH A GLITCH JITTER), DERIVED PURELY FROM LIVE TELEMETRY.
// Reserve the longest translated label at desktop widths so a level change never re-centers the kpi cluster;
// a change slides the digit in and flashes the badge once.
export default memo(function DefconMeter() {
  const t = useTranslation();
  const level = useGameStore(selectDefconLevel);
  const style = LEVEL_STYLE[level];
  const changeSeq = useChangeSeq(level);

  return (
    <div
      role="status"
      title={`${t.defcon.label} ${level} :: ${levelLabel(t, level)}`}
      className={`flex w-auto hd:w-[7rem] min-[1720px]:w-[8rem] shrink-0 items-center gap-2 transition-colors duration-slow ${style.text}`}
    >
      {/* the threat level as a big numeral in a framed tile (tinted from currentColor) */}
      <span className={`iz-icon-tile !h-8 !w-8 hd:!h-9 hd:!w-9 shrink-0 ${style.tile} ${style.pulse ? "animate-pulse" : ""}`}>
        <span
          key={changeSeq}
          className={`iz-num text-xl leading-none ${changeSeq > 0 ? "animate-slide-down-in" : ""} ${style.glitch ? "animate-defcon-glitch" : ""}`}
        >
          {level}
        </span>
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="iz-label !leading-none">{t.defcon.label}</span>
        {/* long level names ("COLAPSO IMINENTE") wrap onto a second balanced line instead of "COLAPSO …" */}
        <span data-part="level" className="hidden text-caption font-bold !leading-[0.8rem] [text-wrap:balance] hd:block">{levelLabel(t, level)}</span>
      </span>
    </div>
  );
});
