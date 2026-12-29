import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { Clapperboard, CornerUpLeft, Gauge, MousePointerClick } from "lucide-react";
import { audioStrings } from "../../i18n/audioStrings";
import { cameraStrings } from "../../i18n/cameraStrings";
import { type Language, SUPPORTED_LANGUAGES } from "../../i18n/language";
import { useTranslation } from "../../i18n/useTranslation";
import { useCameraPrefsStore } from "../../store/useCameraPrefsStore";
import { Quality, useDisplay } from "../../store/useDisplay";
import { ReducedMotionPref, useGameStore } from "../../store/useGameStore";
import { GRAPHICS_QUALITY_OPTIONS, GraphicsQualityPref, useGraphicsStore } from "../../store/useGraphicsStore";
import CableNav, { CableOption } from "../menu/CableNav";
import { Bank, Choice, Rocker } from "../menu/Controls";
import ModeScene from "../menu/scenes/ModeScene";
import Stage from "../menu/Stage";
import AudioSettingsSection from "./AudioSettingsSection";
import "./settings.css";

const LANGUAGE_NAMES: Record<Language, string> = { en: "English", "pt-BR": "Português", es: "Español" };

// the presentation tier picked for useGraphicsStore also drives the legacy display budget
// (data-quality on <html>): Economy maps to "eco", Auto stays automatic, the rest are "full"
function displayQualityFor(pref: GraphicsQualityPref): Quality {
  return pref === "auto" ? "auto" : pref === "low" ? "eco" : "full";
}

const MOTION_OPTIONS: ReducedMotionPref[] = ["system", "on", "off"];

const DESK_VIEW = [-252, -53, 420, 140] as const;

function QualityMark({ tier }: { tier: GraphicsQualityPref }) {
  if (tier === "auto") return <Gauge size={20} aria-hidden="true" />;
  const count = GRAPHICS_QUALITY_OPTIONS.indexOf(tier);
  return (
    <svg width="23" height="20" viewBox="0 0 23 20" fill="currentColor" aria-hidden="true">
      {[5, 9, 13, 17].map((height, i) =>
        <rect key={i} x={i * 6} y={18 - height} width={4} height={height} rx={0.8} opacity={i < count ? 1 : .28} />)}
    </svg>
  );
}

// Match the two-column arrangement on phones. Home, End and the desktop
// layout continue to use the same navigation as the other stage menus.
function moveInGrid(event: KeyboardEvent<HTMLButtonElement>) {
  const menu = event.currentTarget.closest("nav");
  if (!menu || !event.key.startsWith("Arrow") || getComputedStyle(menu).display !== "grid") return;
  const items = Array.from(menu.querySelectorAll<HTMLButtonElement>("[data-menu-item]"));
  const i = items.indexOf(event.currentTarget);
  const step = event.key === "ArrowDown" ? 2 : event.key === "ArrowUp" ? -2 : i % 2 ? -1 : 1;
  event.preventDefault();
  event.stopPropagation();
  items[(i + step + items.length) % items.length]?.focus();
}

// All banks stay in the same tab order. The shortcut follows the focused bank, or the
// one at the reading line as the player scrolls past it with the wheel or touch.
function useCurrentBank(open: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState("audio");
  useEffect(() => {
    const desk = panel.current;
    if (!open || !desk) return;
    const stage = desk.closest<HTMLElement>(".m-settings");
    const sections = Array.from(desk.querySelectorAll<HTMLElement>(".m-bank"));
    const select = (bank?: Element | null) => {
      if (bank) setActive(bank.id.slice("settings-".length));
    };
    const read = () => {
      // Short banks may share the bottom of the scroll area. Always prefer a
      // focused control that's still on screen, even below the reading line.
      const target = document.activeElement;
      if (target && desk.contains(target)) {
        const box = target.getBoundingClientRect();
        if (box.bottom > 0 && box.top < window.innerHeight) return select(target.closest(".m-bank"));
      }
      if (desk.scrollTop > 0 && desk.scrollHeight - desk.scrollTop <= desk.clientHeight + 1) {
        return select(sections[sections.length - 1]);
      }
      const line = window.innerHeight * 0.28;
      select(sections.find((bank) => bank.getBoundingClientRect().bottom > line));
    };
    const focus = (event: FocusEvent) => select((event.target as Element).closest(".m-bank"));
    // A phone scrolls the entire dialog. The desktop scrolls only the console.
    // Transfer focus after the new scroller has its final dimensions.
    const scrollBox = () => getComputedStyle(desk).overflowY === "auto" ? desk : stage;
    let scroller = scrollBox();
    const resize = () => {
      const next = scrollBox();
      const target = document.activeElement;
      if (next && target && desk.contains(target)) {
        const box = target.getBoundingClientRect();
        if (next !== scroller || box.top < 0 || box.bottom > window.innerHeight) {
          if (scroller && scroller !== next) scroller.scrollTop = 0;
          target.closest(".m-bank")?.scrollIntoView({ block: "start", behavior: "instant" });
          target.scrollIntoView({ block: "nearest", behavior: "instant" });
        }
      }
      scroller = next;
      read();
    };
    read();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(desk);
    desk.addEventListener("focusin", focus);
    desk.addEventListener("scroll", read);
    stage?.addEventListener("scroll", read);
    return () => {
      observer?.disconnect();
      desk.removeEventListener("focusin", focus);
      desk.removeEventListener("scroll", read);
      stage?.removeEventListener("scroll", read);
    };
  }, [open]);
  return { panel, active };
}

// SETTINGS: the mixer and the other controls share one continuous desk.
export default function SettingsModal() {
  const t = useTranslation();
  const open = useGameStore((s) => s.settingsOpen);
  const { panel, active } = useCurrentBank(open);
  const closeSettings = useGameStore((s) => s.closeSettings);
  const highContrast = useGameStore((s) => s.highContrast);
  const setHighContrast = useGameStore((s) => s.setHighContrast);
  const colorblindSafe = useGameStore((s) => s.colorblindSafe);
  const setColorblindSafe = useGameStore((s) => s.setColorblindSafe);
  const reducedMotionPref = useGameStore((s) => s.reducedMotionPref);
  const setReducedMotionPref = useGameStore((s) => s.setReducedMotionPref);
  const language = useGameStore((s) => s.language);
  const setLanguage = useGameStore((s) => s.setLanguage);
  const display = useDisplay();
  const cam = cameraStrings(useGameStore((s) => s.language));
  const autoFocusP1 = useCameraPrefsStore((s) => s.autoFocusP1);
  const setAutoFocusP1 = useCameraPrefsStore((s) => s.setAutoFocusP1);
  const graphicsPref = useGraphicsStore((s) => s.pref);
  const graphicsTier = useGraphicsStore((s) => s.tier);
  const setGraphicsPref = useGraphicsStore((s) => s.setPref);
  const visual = {
    en: ["Graphics", "Automatic", "Economy", "Full", "Camera shake", "Sparks and impact flashes", "Larger panel text"],
    "pt-BR": ["Gráficos", "Automático", "Econômico", "Completo", "Tremor de câmera", "Faíscas e flashes de impacto", "Texto maior nos painéis"],
    es: ["Gráficos", "Automático", "Económico", "Completo", "Vibración de cámara", "Chispas y destellos", "Texto grande en paneles"],
  }[language];
  const motionLabels: Record<ReducedMotionPref, string> = {
    system: t.flow.motionSystem,
    on: t.flow.motionReduced,
    off: t.flow.motionFull,
  };

  const shortcuts: Array<[string, string]> = [
    ["Esc", t.flow.shortcutPause],
    ["Space", t.flow.shortcutRun],
    ["1 · 2 · 5", t.flow.shortcutSpeed],
    ["[ · ]", t.flow.shortcutCycle],
    ["I M C U R A G W", t.flow.shortcutTabs],
    ["D", t.flow.shortcutDock],
    ["? · H", t.flow.shortcutHelp],
  ];

  const banks = [
    ["audio", audioStrings(language).section],
    ["graphics", visual[0]],
    ["camera", cam.cameraSection],
    ["access", t.settings.accessibilitySection],
    ["language", t.settings.languageSection],
    ["keys", t.flow.shortcutsSection],
  ] as const;
  const goTo = (key: string) => {
    const bank = document.getElementById(`settings-${key}`);
    // Enter follows the shortcut into its controls. Skip unselected options in groups.
    bank?.querySelector<HTMLElement>('input:enabled, button:enabled:not([aria-checked="false"]):not([aria-pressed="false"]), [tabindex="0"]')
      ?.focus({ preventScroll: true });
    bank?.scrollIntoView?.({ block: "start" });
  };

  return (
    <Stage
      open={open}
      onClose={closeSettings}
      labelledBy="settings-title"
      layer="system"
      className="m-settings"
      back={{ label: t.settings.close, onClick: closeSettings }}
      heading={<h2 id="settings-title" className="m-stage-title">{t.settings.title}</h2>}
      wall={
        <CableNav label={t.settings.title} hover={false} activeKey={active} className="mt-[clamp(0.3rem,2vh,1.4rem)]">
          {banks.map(([key, name]) => (
            <CableOption key={key} itemKey={key} label={name} onClick={() => goTo(key)} onKeyDown={moveInGrid}
              aria-controls={`settings-${key}`} />
          ))}
        </CableNav>
      }
      view={<ModeScene modeId="help_desk" view={DESK_VIEW} />}
      sheet={
        <div className="m-console" ref={panel}>
          <AudioSettingsSection id="settings-audio" />

          <Bank id="settings-graphics" title={visual[0]}>
            <p id="graphics-quality-label" className="m-bank-name">{t.flow.graphicsQuality}</p>
            <Choice labelledBy="graphics-quality-label" value={graphicsPref}
              // "quality-eco" / "quality-auto" are the ids the e2e suite already uses
              options={GRAPHICS_QUALITY_OPTIONS.map((pref) => ({
                id: pref, label: <><QualityMark tier={pref} />{t.flow.graphicsOptions[pref]}</>,
                testId: pref === "low" ? "quality-eco" : `quality-${pref}`,
              }))}
              onPick={(pref) => {
                setGraphicsPref(pref);
                useDisplay.setState({ quality: displayQualityFor(pref) });
              }} />
            <p className="m-bank-note mb-3">
              {t.flow.graphicsQualityHint}{" "}
              {graphicsPref === "auto" && <strong>{t.flow.graphicsAutoTier(t.flow.graphicsOptions[graphicsTier])}</strong>}
            </p>
            <Rocker label={visual[4]} checked={display.shake} onChange={(shake) => useDisplay.setState({ shake })} />
            <Rocker label={visual[5]} checked={display.effects} onChange={(effects) => useDisplay.setState({ effects })} />
            <Rocker label={visual[6]} checked={display.largeText} onChange={(largeText) => useDisplay.setState({ largeText })} />
          </Bank>

          <Bank id="settings-camera" title={cam.cameraSection}>
            <Rocker label={cam.autoFocus} checked={autoFocusP1} onChange={setAutoFocusP1} />
            <p className="m-bank-note !mt-0" data-testid="camera-autofocus-hint">{cam.autoFocusHint}</p>
            <ul className="m-bank-note camera-keys">
              <li><MousePointerClick aria-hidden="true" size={18} />{cam.followHint}</li>
              <li><Clapperboard aria-hidden="true" size={18} />{cam.cinematicStart}</li>
              <li><CornerUpLeft aria-hidden="true" size={18} />{cam.back}</li>
            </ul>
          </Bank>

          <Bank id="settings-access" title={t.settings.accessibilitySection}>
            <Rocker label={t.settings.highContrast} checked={highContrast} onChange={setHighContrast} />
            <Rocker label={t.settings.colorblindSafe} checked={colorblindSafe} onChange={setColorblindSafe} />
            <p id="motion-label" className="m-bank-name">{t.flow.motionLabel}</p>
            <Choice labelledBy="motion-label" value={reducedMotionPref} onPick={setReducedMotionPref}
              options={MOTION_OPTIONS.map((id) => ({ id, label: motionLabels[id] }))} />
            <p className="m-bank-note">{t.flow.motionHint}</p>
          </Bank>

          <Bank id="settings-language" title={t.settings.languageSection}>
            <div role="group" aria-label={t.hud.language.label} className="m-pick">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button key={lang} type="button" lang={lang} aria-pressed={language === lang} onClick={() => setLanguage(lang)}>{LANGUAGE_NAMES[lang]}</button>
              ))}
            </div>
          </Bank>

          <Bank id="settings-keys" title={t.flow.shortcutsSection}>
            <dl className="m-keys" tabIndex={0} aria-labelledby="settings-keys-title">
              {shortcuts.map(([keys, action]) => (
                <div key={keys}>
                  <dt>{keys.split(" ").filter((k) => k !== "·").map((k) => <kbd key={k}>{k}</kbd>)}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </Bank>
        </div>
      }
    />
  );
}
