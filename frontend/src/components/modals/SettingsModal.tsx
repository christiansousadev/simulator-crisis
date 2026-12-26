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

const LANGUAGE_NAMES: Record<Language, string> = { en: "English", "pt-BR": "Português", es: "Español" };

// the presentation tier picked for useGraphicsStore also drives the legacy display budget
// (data-quality on <html>): Economy maps to "eco", Auto stays automatic, the rest are "full"
function displayQualityFor(pref: GraphicsQualityPref): Quality {
  return pref === "auto" ? "auto" : pref === "low" ? "eco" : "full";
}

const MOTION_OPTIONS: ReducedMotionPref[] = ["system", "on", "off"];

// SETTINGS: a console in front of a working room. The cable on the wall jumps to a bank of controls;
// every change applies at once and shows in the room behind (motion, contrast, quality).
export default function SettingsModal() {
  const t = useTranslation();
  const open = useGameStore((s) => s.settingsOpen);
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
        <CableNav label={t.settings.title} hover={false} className="mt-[clamp(0.3rem,2vh,1.4rem)]">
          {banks.map(([key, name]) => <CableOption key={key} itemKey={key} label={name} onClick={() => goTo(key)} />)}
        </CableNav>
      }
      view={<ModeScene modeId="help_desk" shift={-96} />}
      sheet={
        <div className="m-console">
          <AudioSettingsSection id="settings-audio" />

          <Bank id="settings-graphics" title={visual[0]}>
            <p id="graphics-quality-label" className="m-bank-name">{t.flow.graphicsQuality}</p>
            <Choice labelledBy="graphics-quality-label" value={graphicsPref}
              // "quality-eco" / "quality-auto" are the ids the e2e suite already uses
              options={GRAPHICS_QUALITY_OPTIONS.map((pref) => ({ id: pref, label: t.flow.graphicsOptions[pref], testId: pref === "low" ? "quality-eco" : `quality-${pref}` }))}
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
            <ul className="m-bank-note list-disc pl-5"><li>{cam.followHint}</li><li>{cam.cinematicStart}</li><li>{cam.back}</li></ul>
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
                <div key={keys} className="contents">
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
