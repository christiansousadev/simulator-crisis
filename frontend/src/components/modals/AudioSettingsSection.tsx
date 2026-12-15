import { Bell, Gauge, MousePointerClick, Music, RotateCcw, Sparkles, Trees, Volume2, VolumeX } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useId } from "react";
import { audioStrings } from "../../i18n/audioStrings";
import { AUDIO_BUSES, useAudioStore, type AudioBusId } from "../../store/useAudioStore";
import { useGameStore } from "../../store/useGameStore";
import { playBusPreview, playUiConfirmSound, unlockAudio } from "../../utils/sound";
import { IconTile } from "../common/ui";

const BUS_ICONS: Record<AudioBusId, LucideIcon> = {
  master: Gauge,
  music: Music,
  ambience: Trees,
  ui: MousePointerClick,
  alerts: Bell,
  sfx: Sparkles,
};

function VolumeSlider({ bus, label, hint, value, muted, valueText }: {
  bus: AudioBusId;
  label: string;
  hint: string;
  value: number;
  muted: boolean;
  valueText: string;
}) {
  const id = useId();
  const setVolume = useAudioStore((s) => s.setVolume);
  const Icon = BUS_ICONS[bus];
  const percent = Math.round(value * 100);
  const preview = () => playBusPreview(bus);
  return (
    <div className="px-1 py-1.5" data-testid={`audio-bus-${bus}`}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <label htmlFor={id} className="flex items-center gap-2 text-[13px] font-medium text-ink-200">
          <Icon className="h-4 w-4 shrink-0 text-ink-300" aria-hidden="true" />
          {label}
        </label>
        <output htmlFor={id} className="w-10 text-right text-[11px] font-bold tabular-nums text-ink-300" aria-hidden="true">
          {percent}%
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        aria-valuetext={valueText}
        aria-describedby={`${id}-hint`}
        onChange={(e) => setVolume(bus, Number.parseInt(e.target.value, 10) / 100)}
        onPointerUp={preview}
        onKeyUp={(e) => {
          if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End" || e.key.startsWith("Page")) preview();
        }}
        className={`iz-range w-full ${muted ? "opacity-50" : ""}`}
      />
      <p id={`${id}-hint`} className="mt-0.5 text-[11px] text-ink-400">{hint}</p>
    </div>
  );
}

// SETTINGS > AUDIO: MASTER MUTE PLUS ONE SLIDER PER BUS (MASTER, MUSIC, AMBIENCE, INTERFACE, ALERTS,
// EFFECTS). Everything is read from and written to useAudioStore, which persists and drives the engine.
export default function AudioSettingsSection() {
  const language = useGameStore((s) => s.language);
  const s = audioStrings(language);
  const volumes = useAudioStore((st) => st.volumes);
  const muted = useAudioStore((st) => st.muted);
  const setMuted = useAudioStore((st) => st.setMuted);
  const resetVolumes = useAudioStore((st) => st.resetVolumes);
  const muteId = useId();

  const handleMute = (next: boolean) => {
    setMuted(next);
    if (!next) {
      unlockAudio();
      playUiConfirmSound();
    }
  };

  return (
    <section className="iz-card p-4" aria-labelledby={`${muteId}-title`} data-testid="audio-settings">
      <h3 id={`${muteId}-title`} className="iz-label mb-3 flex items-center gap-2 !text-ink-200">
        <IconTile icon={muted ? VolumeX : Volume2} size="sm" tone="info" />
        {s.section}
      </h3>
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-[13px] font-medium text-ink-200 hover:text-ink-50">
        {s.muteAll}
        <input
          type="checkbox"
          checked={muted}
          onChange={(e) => handleMute(e.target.checked)}
          aria-describedby={`${muteId}-hint`}
          className="iz-switch"
        />
      </label>
      <p id={`${muteId}-hint`} className="-mt-0.5 mb-2 px-1 text-[11px] text-ink-400">{s.muteAllHint}</p>

      <div role="group" aria-label={s.section} className="flex flex-col">
        {AUDIO_BUSES.map((bus) => (
          <VolumeSlider
            key={bus}
            bus={bus}
            label={s.buses[bus]}
            hint={s.hints[bus]}
            value={volumes[bus]}
            muted={muted}
            valueText={s.valueText(Math.round(volumes[bus] * 100), muted)}
          />
        ))}
      </div>

      <button type="button" onClick={resetVolumes} className="iz-btn mt-2 inline-flex items-center gap-1.5 text-[12px]">
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        {s.reset}
      </button>
    </section>
  );
}
