import { Accessibility, Keyboard, Languages, Monitor, Music, Music4, Sparkles, Volume2, VolumeX } from "lucide-react";
import { LucideIcon } from "lucide-react";
import { Quality, useDisplay } from "../../store/useDisplay";
import { GRAPHICS_QUALITY_OPTIONS, GraphicsQualityPref, useGraphicsStore } from "../../store/useGraphicsStore";
import { IconTile } from "../common/ui";
import { ReactNode, useEffect, useState } from "react";
import { useTranslation } from "../../i18n/useTranslation";
import { ReducedMotionPref, useGameStore } from "../../store/useGameStore";
import LanguageSwitcher from "../common/LanguageSwitcher";
import Modal, { ModalBody, ModalFooter, ModalHeader } from "../common/Modal";
import {
  getAudioSettings,
  getMusicSettings,
  playUiConfirmSound,
  playUiHoverSound,
  setMasterVolume,
  setMusicMuted,
  setMusicVolume,
  setMuted,
} from "../../utils/sound";

function Section({ title, icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <section className="iz-card p-4">
      <h3 className="iz-label mb-3 flex items-center gap-2 !text-ink-200">
        <IconTile icon={icon} size="sm" tone="info" />
        {title}
      </h3>
      {children}
    </section>
  );
}

// a real checkbox (keeps its role and label for assistive tech and tests), drawn as a switch
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-[13px] font-medium text-ink-200 cursor-pointer hover:text-ink-50">
      {label}
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="iz-switch" />
    </label>
  );
}

// the presentation tier picked for useGraphicsStore also drives the legacy display budget
// (data-quality on <html>): Economy maps to "eco", Auto stays automatic, the rest are "full"
function displayQualityFor(pref: GraphicsQualityPref): Quality {
  return pref === "auto" ? "auto" : pref === "low" ? "eco" : "full";
}

const MOTION_OPTIONS: ReducedMotionPref[] = ["system", "on", "off"];

// SETTINGS: AUDIO (MASTER MUTE, SFX, MUSIC), ACCESSIBILITY (INCLUDING MOTION), LANGUAGE, SHORTCUTS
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
  const display = useDisplay();
  const graphicsPref = useGraphicsStore((s) => s.pref);
  const graphicsTier = useGraphicsStore((s) => s.tier);
  const setGraphicsPref = useGraphicsStore((s) => s.setPref);
  const visual = {
    en: ["Graphics", "Automatic", "Economy", "Full", "Camera shake", "Sparks and impact flashes", "Larger panel text"],
    "pt-BR": ["Gráficos", "Automático", "Econômico", "Completo", "Tremor de câmera", "Faíscas e flashes de impacto", "Texto maior nos painéis"],
    es: ["Gráficos", "Automático", "Económico", "Completo", "Vibración de cámara", "Chispas y destellos", "Texto grande en paneles"],
  }[language];
  const [audio, setAudio] = useState(() => getAudioSettings());
  const [music, setMusic] = useState(() => getMusicSettings());

  // the title screen's mute chip can change these while this dialog is closed
  useEffect(() => {
    if (!open) return;
    setAudio(getAudioSettings());
    setMusic(getMusicSettings());
  }, [open]);

  const handleMasterMute = (next: boolean) => {
    setMuted(next);
    setAudio((prev) => ({ ...prev, muted: next }));
    if (!next) playUiConfirmSound();
  };

  const handleVolumeChange = (value: number) => {
    setMasterVolume(value);
    setAudio((prev) => ({ ...prev, volume: value }));
  };

  const handleMusicVolumeChange = (value: number) => {
    setMusicVolume(value);
    setMusic((prev) => ({ ...prev, volume: value }));
  };

  const handleMusicMute = (next: boolean) => {
    setMusicMuted(next);
    setMusic((prev) => ({ ...prev, muted: next }));
  };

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
    ["B", t.flow.shortcutBuild],
    ["? · H", t.flow.shortcutHelp],
  ];

  return (
    <Modal open={open} onClose={closeSettings} title={t.settings.title} size="md" layer="system">
      <ModalHeader title={t.settings.title} onClose={closeSettings} closeLabel={t.settings.close} />

      <ModalBody className="p-4 flex flex-col gap-3">
        <Section title={t.settings.audioSection} icon={Volume2}>
          <Toggle label={t.flow.muteEverything} checked={audio.muted} onChange={handleMasterMute} />
          <p className="text-[11px] text-ink-400 -mt-0.5 mb-3 px-1">{t.flow.muteEverythingHint}</p>

          <div className="flex items-center gap-3 px-1">
            <span className="shrink-0 text-ink-300" aria-hidden="true">
              {audio.muted || audio.volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.volume}
              disabled={audio.muted}
              aria-label={t.settings.sfxVolume}
              onChange={(e) => handleVolumeChange(Number.parseFloat(e.target.value))}
              className="iz-range flex-1 disabled:opacity-40"
            />
            <span className="text-[11px] font-bold tabular-nums text-ink-300 w-9 text-right">{Math.round(audio.volume * 100)}%</span>
          </div>
          <p className="text-[11px] text-ink-400 mt-1 ml-8">{t.settings.sfxVolume}</p>

          <div className="flex items-center gap-3 mt-4 px-1">
            <span className="shrink-0 text-ink-300" aria-hidden="true">
              {music.muted || audio.muted || music.volume === 0 ? <Music4 className="w-4 h-4" /> : <Music className="w-4 h-4" />}
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={music.volume}
              disabled={music.muted || audio.muted}
              aria-label={t.settings.musicSection}
              onChange={(e) => handleMusicVolumeChange(Number.parseFloat(e.target.value))}
              className="iz-range flex-1 disabled:opacity-40"
            />
            <span className="text-[11px] font-bold tabular-nums text-ink-300 w-9 text-right">{Math.round(music.volume * 100)}%</span>
          </div>
          <p className="text-[11px] text-ink-400 mt-1 ml-8">{t.settings.musicSection}</p>
          <Toggle label={t.settings.muteMusic} checked={music.muted} onChange={handleMusicMute} />
        </Section>

        <Section title={visual[0]} icon={Monitor}>
          <p id="graphics-quality-label" className="mb-1.5 px-1 text-[13px] font-semibold text-ink-100">{t.flow.graphicsQuality}</p>
          <div role="radiogroup" aria-labelledby="graphics-quality-label" className="iz-segment mb-1.5">
            {GRAPHICS_QUALITY_OPTIONS.map((pref) => (
              <button
                key={pref}
                type="button"
                role="radio"
                aria-checked={graphicsPref === pref}
                // "quality-eco" / "quality-auto" are the ids the e2e suite already uses
                data-testid={pref === "low" ? "quality-eco" : `quality-${pref}`}
                onMouseEnter={playUiHoverSound}
                onClick={() => {
                  setGraphicsPref(pref);
                  useDisplay.setState({ quality: displayQualityFor(pref) });
                }}
              >
                {t.flow.graphicsOptions[pref]}
              </button>
            ))}
          </div>
          <p className="mb-3 px-1 text-[11px] text-ink-400">
            {t.flow.graphicsQualityHint}
            {graphicsPref === "auto" && <span className="ml-1 font-semibold text-info-300">{t.flow.graphicsAutoTier(t.flow.graphicsOptions[graphicsTier])}</span>}
          </p>
          <p className="iz-label mb-1 mt-4 flex items-center gap-1.5 px-1">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {t.flow.effectsSection}
          </p>
          <Toggle label={visual[4]} checked={display.shake} onChange={(shake) => useDisplay.setState({ shake })} />
          <Toggle label={visual[5]} checked={display.effects} onChange={(effects) => useDisplay.setState({ effects })} />
          <Toggle label={visual[6]} checked={display.largeText} onChange={(largeText) => useDisplay.setState({ largeText })} />
        </Section>
        <Section title={t.settings.accessibilitySection} icon={Accessibility}>
          <Toggle label={t.settings.highContrast} checked={highContrast} onChange={setHighContrast} />
          <Toggle label={t.settings.colorblindSafe} checked={colorblindSafe} onChange={setColorblindSafe} />

          <div className="mt-3 px-1">
            <p id="motion-label" className="text-[13px] font-semibold text-ink-100 mb-1.5">
              {t.flow.motionLabel}
            </p>
            <div role="radiogroup" aria-labelledby="motion-label" className="iz-segment">
              {MOTION_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={reducedMotionPref === opt}
                  onMouseEnter={playUiHoverSound}
                  onClick={() => setReducedMotionPref(opt)}
                >
                  {motionLabels[opt]}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-ink-400 mt-1.5">{t.flow.motionHint}</p>
          </div>
        </Section>

        <Section title={t.settings.languageSection} icon={Languages}>
          <LanguageSwitcher />
        </Section>

        <Section title={t.flow.shortcutsSection} icon={Keyboard}>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 px-1 text-xs">
            {shortcuts.map(([keys, action]) => (
              <div key={keys} className="contents">
                <dt className="flex flex-wrap gap-1 whitespace-nowrap">
                  {keys.split(" ").map((k, i) =>
                    k === "·" ? <span key={i} className="text-ink-500" aria-hidden="true">/</span> : <kbd key={i} className="iz-kbd">{k}</kbd>
                  )}
                </dt>
                <dd className="text-ink-300">{action}</dd>
              </div>
            ))}
          </dl>
        </Section>
      </ModalBody>

      <ModalFooter>
        <button
          type="button"
          onClick={closeSettings}
          className="iz-btn iz-btn-primary"
        >
          {t.settings.close}
        </button>
      </ModalFooter>
    </Modal>
  );
}
